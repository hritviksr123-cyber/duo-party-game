import { db, safeJsonParse, uuid } from './db.js';
import { canonicalizeText, getScoringConfig, mapScoreToTier, toTitleCase } from './ai.js';

export interface GeneratedAnswerDraft {
  original_answer: string;
  normalized_answer: string;
  explanation: string;
  rarity_score: number;
  confidence: number;
  alternative_spellings: string[];
}

type JobEventListener = (event: {
  type: 'ai_job_updated';
  jobId: string;
  questionId: string;
  status: string;
  generatedCount: number;
  error?: string | null;
}) => void;

const jobListeners = new Set<JobEventListener>();
export function onAiJobUpdate(fn: JobEventListener): () => void {
  jobListeners.add(fn);
  return () => jobListeners.delete(fn);
}

function emitJobUpdate(payload: Parameters<JobEventListener>[0]): void {
  for (const fn of jobListeners) {
    try {
      fn(payload);
    } catch {
      // ignore listener errors
    }
  }
}

// Rich domain banks so offline/fallback answer generation produces genuinely diverse, realistic pools
const DOMAIN_ANSWER_BANKS: Array<{
  match: RegExp;
  answers: Array<{ a: string; r: number; exp: string; alt?: string[] }>;
}> = [
  {
    match: /car\s*brand|automaker|vehicle\s*maker|car\s*manufacturer/i,
    answers: [
      { a: 'Toyota', r: 6, exp: 'One of the world’s top-selling and most recognized automakers.', alt: ['Toyoda'] },
      { a: 'Ford', r: 8, exp: 'Iconic American automaker that almost everyone recalls first.' },
      { a: 'Honda', r: 10, exp: 'Ubiquitous global car manufacturer.' },
      { a: 'BMW', r: 14, exp: 'Widely recognized German luxury automaker.', alt: ['Bimmer', 'Bayerische Motoren Werke'] },
      { a: 'Mercedes-Benz', r: 16, exp: 'Mainstream luxury car brand.', alt: ['Mercedes', 'Merc'] },
      { a: 'Tesla', r: 18, exp: 'Prominent electric vehicle manufacturer.' },
      { a: 'Volkswagen', r: 24, exp: 'Major European automaker.', alt: ['VW'] },
      { a: 'Subaru', r: 30, exp: 'Well-known Japanese automaker favored for AWD vehicles.' },
      { a: 'Volvo', r: 36, exp: 'Swedish brand known for automotive safety.' },
      { a: 'Mazda', r: 34, exp: 'Popular Japanese automaker.' },
      { a: 'Alfa Romeo', r: 52, exp: 'Historic Italian performance brand with niche everyday recall.', alt: ['Alfa'] },
      { a: 'Maserati', r: 56, exp: 'Italian luxury sports car marque.' },
      { a: 'Suzuki', r: 44, exp: 'Known globally for compact cars and motorcycles.' },
      { a: 'Saab', r: 64, exp: 'Defunct Swedish marque remembered by enthusiasts.' },
      { a: 'Lancia', r: 72, exp: 'Storied Italian rally marque rarely mentioned by casual players.' },
      { a: 'Koenigsegg', r: 76, exp: 'Swedish hypercar specialist.' },
      { a: 'Pagani', r: 78, exp: 'Boutique Italian hypercar manufacturer.' },
      { a: 'Rimac', r: 84, exp: 'Croatian electric hypercar manufacturer.' },
      { a: 'Spyker', r: 89, exp: 'Dutch hand-built sports car maker.' },
      { a: 'Wiesmann', r: 95, exp: 'Ultra-niche German bespoke sports car builder.' },
      { a: 'Donkervoort', r: 96, exp: 'Boutique Dutch lightweight sports car manufacturer.' },
    ],
  },
  {
    match: /\banimal\b|\bcreature\b|\bmammal\b|\bwoodland\b/i,
    answers: [
      { a: 'Dog', r: 5, exp: 'First domestic animal most players think of.', alt: ['Canine', 'Puppy'] },
      { a: 'Cat', r: 6, exp: 'Extremely common household animal.', alt: ['Feline', 'Kitten'] },
      { a: 'Elephant', r: 14, exp: 'Iconic large mammal.' },
      { a: 'Lion', r: 12, exp: 'Classic big cat with high immediate recall.' },
      { a: 'Fox', r: 24, exp: 'Familiar woodland mammal.' },
      { a: 'Owl', r: 28, exp: 'Well-known nocturnal bird.' },
      { a: 'Raccoon', r: 32, exp: 'Common nocturnal North American mammal.' },
      { a: 'Platypus', r: 48, exp: 'Distinctive egg-laying mammal.' },
      { a: 'Capybara', r: 52, exp: 'Popular internet-famous rodent.' },
      { a: 'Axolotl', r: 64, exp: 'Unique Mexican salamander.' },
      { a: 'Pangolin', r: 74, exp: 'Scaly nocturnal mammal rarely named first.' },
      { a: 'Okapi', r: 82, exp: 'Elusive forest relative of the giraffe.' },
      { a: 'Saiga Antelope', r: 88, exp: 'Rare Central Asian antelope with a distinctive snout.', alt: ['Saiga'] },
      { a: 'Aye-Aye', r: 91, exp: 'Nocturnal Madagascan lemur.', alt: ['Aye Aye'] },
      { a: 'Tardigrade', r: 95, exp: 'Microscopic extremophile invertebrate.', alt: ['Water Bear'] },
      { a: 'Kinkajou', r: 96, exp: 'Obscure nocturnal rainforest mammal.' },
    ],
  },
  {
    match: /\bfruit\b/i,
    answers: [
      { a: 'Apple', r: 4, exp: 'Most common fruit answer worldwide.' },
      { a: 'Banana', r: 6, exp: 'Everyday staple fruit.' },
      { a: 'Orange', r: 8, exp: 'Classic citrus fruit.' },
      { a: 'Mango', r: 24, exp: 'Popular tropical fruit.' },
      { a: 'Kiwi', r: 36, exp: 'Recognizable fuzzy green fruit.', alt: ['Kiwifruit'] },
      { a: 'Pomegranate', r: 48, exp: 'Seed-filled fruit with moderate recall.' },
      { a: 'Dragonfruit', r: 58, exp: 'Vibrant tropical cactus fruit.', alt: ['Pitaya'] },
      { a: 'Lychee', r: 68, exp: 'Sweet Asian tropical fruit.' },
      { a: 'Persimmon', r: 74, exp: 'Autumn fruit less commonly recalled.' },
      { a: 'Rambutan', r: 86, exp: 'Hairy Southeast Asian fruit related to lychee.' },
      { a: 'Mangosteen', r: 88, exp: 'Purple tropical fruit prized in Southeast Asia.' },
      { a: 'Jabuticaba', r: 96, exp: 'Rare Brazilian grape-like fruit that grows directly on tree trunks.' },
      { a: 'Salak', r: 95, exp: 'Snake-skinned palm fruit native to Indonesia.', alt: ['Snake Fruit'] },
    ],
  },
  {
    match: /country|nation/i,
    answers: [
      { a: 'United States', r: 6, exp: 'One of the first countries named globally.', alt: ['USA', 'America'] },
      { a: 'France', r: 9, exp: 'Widely recognized European country.' },
      { a: 'Japan', r: 12, exp: 'Major island nation with high recall.' },
      { a: 'Brazil', r: 16, exp: 'Largest South American nation.' },
      { a: 'Sweden', r: 30, exp: 'Familiar Nordic nation.' },
      { a: 'Iceland', r: 38, exp: 'Distinctive North Atlantic island country.' },
      { a: 'Croatia', r: 48, exp: 'Adriatic European country.' },
      { a: 'Slovenia', r: 66, exp: 'Central European nation often overlooked.' },
      { a: 'Estonia', r: 68, exp: 'Baltic nation with moderate trivia recall.' },
      { a: 'Andorra', r: 82, exp: 'Pyrenean microstate.' },
      { a: 'Liechtenstein', r: 86, exp: 'Alpine microstate between Austria and Switzerland.' },
      { a: 'Sao Tome and Principe', r: 96, exp: 'Small Central African island nation.' },
      { a: 'Tuvalu', r: 95, exp: 'Remote Polynesian island nation.' },
    ],
  },
  {
    match: /programming\s*language|coding\s*language/i,
    answers: [
      { a: 'Python', r: 8, exp: 'Most widely recalled modern programming language.' },
      { a: 'JavaScript', r: 9, exp: 'Ubiquitous language of the web.', alt: ['JS'] },
      { a: 'Java', r: 12, exp: 'Long-standing enterprise language.' },
      { a: 'C++', r: 16, exp: 'Classic systems programming language.', alt: ['CPP'] },
      { a: 'TypeScript', r: 24, exp: 'Typed superset of JavaScript.', alt: ['TS'] },
      { a: 'Rust', r: 38, exp: 'Modern memory-safe systems language.' },
      { a: 'Go', r: 34, exp: 'Google’s concurrent systems language.', alt: ['Golang'] },
      { a: 'Kotlin', r: 48, exp: 'JVM and Android language.' },
      { a: 'Haskell', r: 72, exp: 'Purely functional programming language.' },
      { a: 'Elixir', r: 76, exp: 'Functional language on the Erlang VM.' },
      { a: 'Zig', r: 86, exp: 'Emerging low-level systems language.' },
      { a: 'APL', r: 95, exp: 'Historic array-oriented language with custom glyphs.' },
      { a: 'Malbolge', r: 97, exp: 'Notoriously esoteric programming language.' },
    ],
  },
];

async function generateDiverseAnswersWithLLM(
  prompt: string,
  categoryName: string,
  hint: string,
  rulesNote: string
): Promise<{ drafts: GeneratedAnswerDraft[]; provider: string } | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (!geminiKey && !openaiKey) return null;

  const ws = db.prepare(`SELECT ai_provider, ai_model FROM website_settings WHERE id = 'default'`).get() as
    | { ai_provider: string; ai_model: string }
    | undefined;
  const providerPref = ws?.ai_provider ?? 'auto';
  const modelPref = ws?.ai_model ?? 'gemini-2.5-flash';

  const useGemini = (providerPref === 'gemini' && geminiKey) || (providerPref === 'auto' && geminiKey);
  const useOpenAI = !useGemini && Boolean(openaiKey);

  const instruction = `Generate a diverse database of 18 valid answers for the trivia question:
Question: "${prompt}"
Category: "${categoryName}"
Hint: "${hint}"
Rules: "${rulesNote || 'Any accurate, real answer fitting the prompt.'}"

Include answers spanning ALL 6 rarity bands:
- 3 Extremely Common (0-19)
- 3 Common (20-39)
- 3 Uncommon (40-59)
- 3 Rare (60-79)
- 3 Very Rare (80-94)
- 3 Extremely Rare (95-100)

Return strict JSON: { "answers": [ { "original_answer": string, "normalized_answer": string, "explanation": string, "rarity_score": integer (0-100), "confidence": number (0.5-1.0), "alternative_spellings": string[] } ] }`;

  try {
    if (useGemini && geminiKey) {
      const model = modelPref.startsWith('gemini') ? modelPref : (process.env.GEMINI_MODEL || 'gemini-2.5-flash');
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: instruction }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.5 },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const parsed = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}') as { answers?: any[] };
        if (Array.isArray(parsed.answers) && parsed.answers.length > 0) {
          return {
            provider: `gemini:${model}`,
            drafts: parsed.answers.map((a) => ({
              original_answer: String(a.original_answer || a.normalized_answer || '').trim(),
              normalized_answer: String(a.normalized_answer || a.original_answer || '').trim(),
              explanation: String(a.explanation || 'Valid answer.').slice(0, 220),
              rarity_score: Math.max(0, Math.min(100, Math.round(Number(a.rarity_score ?? 50)))),
              confidence: Math.max(0.5, Math.min(1, Number(a.confidence ?? 0.9))),
              alternative_spellings: Array.isArray(a.alternative_spellings) ? a.alternative_spellings.map(String) : [],
            })),
          };
        }
      }
    } else if (useOpenAI && openaiKey) {
      const model = modelPref.startsWith('gpt') ? modelPref : (process.env.OPENAI_MODEL || 'gpt-4o-mini');
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: instruction }],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? '{}') as { answers?: any[] };
        if (Array.isArray(parsed.answers) && parsed.answers.length > 0) {
          return {
            provider: `openai:${model}`,
            drafts: parsed.answers.map((a) => ({
              original_answer: String(a.original_answer || a.normalized_answer || '').trim(),
              normalized_answer: String(a.normalized_answer || a.original_answer || '').trim(),
              explanation: String(a.explanation || 'Valid answer.').slice(0, 220),
              rarity_score: Math.max(0, Math.min(100, Math.round(Number(a.rarity_score ?? 50)))),
              confidence: Math.max(0.5, Math.min(1, Number(a.confidence ?? 0.9))),
              alternative_spellings: Array.isArray(a.alternative_spellings) ? a.alternative_spellings.map(String) : [],
            })),
          };
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

function generateFallbackDiverseAnswers(q: {
  prompt: string;
  sampleCommon: string[];
  sampleRare: string[];
}): GeneratedAnswerDraft[] {
  const out: GeneratedAnswerDraft[] = [];
  const seen = new Set<string>();

  const pushAnswer = (raw: string, rarity: number, exp: string, alt: string[] = [], conf = 0.88) => {
    const canon = canonicalizeText(raw);
    if (!canon || seen.has(canon)) return;
    seen.add(canon);
    out.push({
      original_answer: raw,
      normalized_answer: toTitleCase(raw),
      explanation: exp,
      rarity_score: Math.max(0, Math.min(100, Math.round(rarity))),
      confidence: conf,
      alternative_spellings: alt,
    });
  };

  // 1. Check domain banks
  for (const bank of DOMAIN_ANSWER_BANKS) {
    if (bank.match.test(q.prompt)) {
      for (const item of bank.answers) {
        pushAnswer(item.a, item.r, item.exp, item.alt ?? [], 0.93);
      }
      break;
    }
  }

  // 2. Include question's sample common answers
  q.sampleCommon.forEach((ans, idx) => {
    pushAnswer(
      ans,
      Math.min(34, 8 + idx * 5),
      `Frequently recalled common answer for "${q.prompt}".`,
      [],
      0.92
    );
  });

  // 3. Include question's sample rare answers
  q.sampleRare.forEach((ans, idx) => {
    pushAnswer(
      ans,
      Math.min(97, 68 + ((idx * 6) % 29)),
      `Unusual or niche answer that scores high rarity.`,
      [],
      0.9
    );
  });

  return out;
}

export function enqueueAnswerGenerationJob(questionId: string, forceRegenerate = false): {
  jobId: string;
  status: string;
  duplicatePrevented: boolean;
} {
  // Prevent duplicate active jobs for the same question
  const existingActive = db
    .prepare(`SELECT id, status FROM ai_generation_jobs WHERE question_id = ? AND status IN ('pending', 'processing') LIMIT 1`)
    .get(questionId) as { id: string; status: string } | undefined;

  if (existingActive) {
    return { jobId: existingActive.id, status: existingActive.status, duplicatePrevented: true };
  }

  const jobId = uuid();
  db.prepare(`
    INSERT INTO ai_generation_jobs (id, question_id, status, generated_count, attempts)
    VALUES (?, ?, 'pending', 0, 0)
  `).run(jobId, questionId);

  emitJobUpdate({ type: 'ai_job_updated', jobId, questionId, status: 'pending', generatedCount: 0 });

  // Run asynchronously so the HTTP response returns immediately
  setImmediate(() => {
    void processGenerationJob(jobId, questionId, forceRegenerate);
  });

  return { jobId, status: 'pending', duplicatePrevented: false };
}

async function processGenerationJob(jobId: string, questionId: string, forceRegenerate: boolean, attempt = 1): Promise<void> {
  try {
    db.prepare(`
      UPDATE ai_generation_jobs
      SET status = 'processing', attempts = ?, started_at = COALESCE(started_at, datetime('now'))
      WHERE id = ?
    `).run(attempt, jobId);

    emitJobUpdate({ type: 'ai_job_updated', jobId, questionId, status: 'processing', generatedCount: 0 });

    const q = db
      .prepare(`
        SELECT q.*, c.name as category_name
        FROM questions q
        JOIN question_categories c ON c.id = q.category_id
        WHERE q.id = ?
      `)
      .get(questionId) as Record<string, unknown> | undefined;

    if (!q) {
      throw new Error('Question no longer exists.');
    }

    const llmRes = await generateDiverseAnswersWithLLM(
      String(q.prompt),
      String(q.category_name ?? 'General'),
      String(q.hint ?? ''),
      String(q.rules_note ?? '')
    );

    const drafts =
      llmRes?.drafts ??
      generateFallbackDiverseAnswers({
        prompt: String(q.prompt),
        sampleCommon: safeJsonParse<string[]>(String(q.sample_common_answers), []),
        sampleRare: safeJsonParse<string[]>(String(q.sample_rare_answers), []),
      });
    const provider = llmRes?.provider ?? 'semantic-synthesizer';

    if (forceRegenerate) {
      // Preserve manually created answers while refreshing AI-generated ones
      db.prepare(`DELETE FROM generated_answers WHERE question_id = ? AND is_manual = 0`).run(questionId);
    }

    const scoring = getScoringConfig();
    const upsert = db.prepare(`
      INSERT INTO generated_answers (
        id, question_id, original_answer, normalized_answer, equivalence_group,
        explanation, rarity_score, rarity_category, confidence, alternative_spellings, status, is_manual
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 0)
      ON CONFLICT(question_id, equivalence_group) DO UPDATE SET
        normalized_answer = excluded.normalized_answer,
        explanation = excluded.explanation,
        rarity_score = excluded.rarity_score,
        rarity_category = excluded.rarity_category,
        confidence = excluded.confidence,
        alternative_spellings = excluded.alternative_spellings,
        updated_at = datetime('now')
      WHERE generated_answers.is_manual = 0
    `);

    let savedCount = 0;
    for (const d of drafts) {
      if (!d.normalized_answer) continue;
      const eq = canonicalizeText(d.normalized_answer);
      if (!eq) continue;
      const tier = mapScoreToTier(d.rarity_score, scoring);
      upsert.run(
        uuid(),
        questionId,
        d.original_answer,
        d.normalized_answer,
        eq,
        d.explanation,
        d.rarity_score,
        tier.label,
        d.confidence,
        JSON.stringify(d.alternative_spellings ?? [])
      );
      savedCount++;
    }

    db.prepare(`
      UPDATE ai_generation_jobs
      SET status = 'completed', generated_count = ?, provider = ?, error_message = NULL, completed_at = datetime('now')
      WHERE id = ?
    `).run(savedCount, provider, jobId);

    emitJobUpdate({ type: 'ai_job_updated', jobId, questionId, status: 'completed', generatedCount: savedCount });
  } catch (err) {
    const errMsg = (err as Error).message;
    if (attempt < 2) {
      setTimeout(() => {
        void processGenerationJob(jobId, questionId, forceRegenerate, attempt + 1);
      }, 1200);
      return;
    }
    db.prepare(`
      UPDATE ai_generation_jobs
      SET status = 'failed', error_message = ?, completed_at = datetime('now')
      WHERE id = ?
    `).run(errMsg, jobId);

    emitJobUpdate({
      type: 'ai_job_updated',
      jobId,
      questionId,
      status: 'failed',
      generatedCount: 0,
      error: errMsg,
    });
  }
}
