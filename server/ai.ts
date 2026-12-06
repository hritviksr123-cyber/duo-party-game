import { db, safeJsonParse, uuid } from './db.js';
import {
  validateAnswerStructure,
  detectPromptDomain,
  checkCrossDomainMismatch,
} from './validation.js';

export interface ScoringTier {
  key: string;
  label: string;
  potionName: string;
  min: number;
  max: number;
  points: number;
  color: string;
}

export interface ScoringConfig {
  ai_enabled: boolean;
  fallback_enabled: boolean;
  global_multiplier: number;
  duplicate_rule: 'split' | 'zero' | 'half';
  top_shelf_bonus: number;
  tiers: ScoringTier[];
}

export interface EvaluatedAnswerItem {
  answerId?: string;
  evaluationId?: string;
  playerToken?: string;
  nickname?: string;
  raw_answer: string;
  valid: boolean;
  normalized_answer: string;
  equivalence_group: string;
  rarity_score: number;
  base_points: number;
  points: number;
  rarity_label: string;
  potion_name: string;
  tier_color: string;
  is_duplicate: boolean;
  duplicate_count: number;
  explanation: string;
  provider: string;
  confidence: number;
  was_generated: boolean;
  similar_existing_answers: string[];
  cached?: boolean;
}

const ABBREVIATIONS: Record<string, string> = {
  usa: 'united states',
  us: 'united states',
  'u.s.': 'united states',
  'u.s.a.': 'united states',
  america: 'united states',
  uk: 'united kingdom',
  'u.k.': 'united kingdom',
  britain: 'united kingdom',
  'great britain': 'united kingdom',
  uae: 'united arab emirates',
  nyc: 'new york city',
  la: 'los angeles',
  sf: 'san francisco',
  dc: 'washington dc',
  tv: 'television',
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  cpp: 'c++',
  csharp: 'c#',
  ps5: 'playstation 5',
  ps4: 'playstation 4',
  ps2: 'playstation 2',
  ps1: 'playstation',
  n64: 'nintendo 64',
  snes: 'super nintendo',
  nes: 'nintendo entertainment system',
  trex: 'tyrannosaurus rex',
  't-rex': 'tyrannosaurus rex',
  hippo: 'hippopotamus',
  rhino: 'rhinoceros',
  croc: 'crocodile',
  gator: 'alligator',
  chimp: 'chimpanzee',
  roo: 'kangaroo',
  pb: 'peanut butter',
  oj: 'orange juice',
  lotr: 'lord of the rings',
  hp: 'harry potter',
  got: 'game of thrones',
  b99: 'brooklyn nine-nine',
  himym: 'how i met your mother',
  iasip: 'its always sunny in philadelphia',
  gbbo: 'great british bake off',
  pingpong: 'ping pong',
  'table tennis': 'ping pong',
  'soccer': 'soccer',
  futbol: 'soccer',
  vw: 'volkswagen',
  chevy: 'chevrolet',
  merc: 'mercedes-benz',
  mercedes: 'mercedes-benz',
  bimmer: 'bmw',
  lambo: 'lamborghini',
  alfa: 'alfa romeo',
};

const IRREGULAR_SINGULARS: Record<string, string> = {
  mice: 'mouse',
  geese: 'goose',
  teeth: 'tooth',
  feet: 'foot',
  children: 'child',
  men: 'man',
  women: 'woman',
  cacti: 'cactus',
  octopi: 'octopus',
  octopuses: 'octopus',
  wolves: 'wolf',
  knives: 'knife',
  leaves: 'leaf',
  loaves: 'loaf',
  halves: 'half',
  elves: 'elf',
  fungi: 'fungus',
  platypi: 'platypus',
  platypuses: 'platypus',
  moose: 'moose',
  sheep: 'sheep',
  deer: 'deer',
  fish: 'fish',
  species: 'species',
  berries: 'berry',
  cherries: 'cherry',
  strawberries: 'strawberry',
  blueberries: 'blueberry',
  raspberries: 'raspberry',
  blackberries: 'blackberry',
  tomatoes: 'tomato',
  potatoes: 'potato',
  mangoes: 'mango',
  mangos: 'mango',
  avocados: 'avocado',
  hippos: 'hippopotamus',
  rhinos: 'rhinoceros',
  kangaroos: 'kangaroo',
  emus: 'emu',
  kiwis: 'kiwi',
  dodos: 'dodo',
};

// Curated baseline rarity map (score 0-100) for fallback enrichment across common trivia domains
const CURATED_RARITY_HINTS: Record<string, number> = {
  // Animals
  dog: 5, cat: 6, lion: 10, tiger: 12, elephant: 14, bear: 14, horse: 15, cow: 16, bird: 12,
  monkey: 18, rabbit: 18, fox: 22, wolf: 22, panda: 24, zebra: 24, giraffe: 20, penguin: 22,
  dolphin: 26, shark: 22, whale: 24, kangaroo: 28, koala: 30, snake: 20, frog: 24, turtle: 25,
  owl: 28, eagle: 26, octopus: 35, platypus: 48, hedgehog: 46, llama: 42, alpaca: 48,
  flamingo: 40, sloth: 42, capybara: 52, narwhal: 58, chinchilla: 58, lemur: 55,
  axolotl: 64, pangolin: 72, quokka: 74, okapi: 80, cassowary: 78, kakapo: 86,
  'saiga antelope': 88, tardigrade: 91, 'aye-aye': 89, shoebill: 87, coelacanth: 93,
  'goblin shark': 84, 'vampire squid': 85, 'dumbo octopus': 76, 'yeti crab': 92,
  colugo: 94, 'malayan tapir': 90, 'blue-ringed octopus': 77, 'cone snail': 88,
  // Fruits
  apple: 4, banana: 5, orange: 7, strawberry: 10, grape: 12, watermelon: 15, pineapple: 22,
  mango: 24, peach: 22, pear: 24, cherry: 26, blueberry: 25, lemon: 22, kiwi: 36,
  plum: 38, papaya: 46, fig: 52, pomegranate: 48, guava: 54, apricot: 44,
  dragonfruit: 58, passionfruit: 56, lychee: 66, starfruit: 68, persimmon: 72,
  durian: 74, kumquat: 77, rambutan: 86, mangosteen: 85, cherimoya: 90,
  loquat: 88, jabuticaba: 96, feijoa: 92, salak: 94,
  // Countries
  'united states': 6, france: 9, germany: 11, spain: 12, italy: 10, 'united kingdom': 10,
  canada: 9, mexico: 12, china: 10, japan: 12, brazil: 16, australia: 15, india: 14,
  portugal: 28, greece: 25, sweden: 30, norway: 32, switzerland: 28, poland: 34,
  ireland: 26, iceland: 38, belgium: 35, austria: 36, finland: 38, denmark: 36,
  croatia: 48, hungary: 46, romania: 48, bulgaria: 54, serbia: 56, slovakia: 58,
  slovenia: 64, estonia: 66, latvia: 68, lithuania: 68, malta: 72, luxembourg: 62,
  moldova: 78, montenegro: 74, andorra: 82, liechtenstein: 86, 'san marino': 88,
  tuvalu: 92, nauru: 94, palau: 89, kiribati: 93, comoros: 95, suriname: 84,
  // Science / Elements / Space
  oxygen: 6, hydrogen: 8, gold: 9, silver: 12, carbon: 14, iron: 14, helium: 15, nitrogen: 18,
  sodium: 26, neon: 28, calcium: 26, copper: 24, mercury: 30, potassium: 32, uranium: 38,
  titanium: 40, lithium: 36, argon: 48, platinum: 42, cobalt: 52, xenon: 64, krypton: 62,
  bismuth: 74, gallium: 72, tungsten: 68, molybdenum: 84, ruthenium: 88, ytterbium: 93, oganesson: 91,
  mars: 6, earth: 5, jupiter: 9, saturn: 10, venus: 12, uranus: 18, neptune: 18, pluto: 20,
  moon: 8, titan: 62, europa: 66, ganymede: 76, enceladus: 82, io: 74, ceres: 78, triton: 81,
  makemake: 92, haumea: 94, phobos: 84,
  // Programming / Tech
  python: 8, javascript: 9, java: 11, 'c++': 14, typescript: 22, 'c#': 24, ruby: 34,
  go: 32, rust: 38, swift: 34, kotlin: 44, php: 28, sql: 26,
  scala: 62, haskell: 72, elixir: 74, erlang: 78, clojure: 80, zig: 84, ocaml: 82,
  fortran: 66, cobol: 64, prolog: 79, apl: 90, brainfuck: 88,
  chrome: 5, safari: 10, firefox: 14, edge: 16, opera: 34, brave: 38,
  vivaldi: 66, arc: 58, lynx: 84, 'tor browser': 62, netscape: 64, mosaic: 86,
  // Music
  guitar: 5, piano: 6, drums: 8, violin: 12, flute: 16, trumpet: 18, saxophone: 22,
  cello: 32, clarinet: 30, trombone: 36, harp: 38, banjo: 42, ukulele: 35,
  oboe: 56, bassoon: 66, harpsichord: 74, theremin: 82, 'hurdy-gurdy': 91,
  kalimba: 72, dulcimer: 84, erhu: 88, didgeridoo: 70, 'glass harmonica': 95,
};

const KNOWN_SHORT_TERMS = new Set([
  'c', 'r', 'go', 'io', 'up', 'it', 'us', 'uk', 'tv', 'pc', 'cd', 'dj', 'ai', 'vr', 'ar', 'vw', 'gm', 'mg',
  'ox', 'ax', 'pi', 'si', 'li', 'he', 'ne', 'fe', 'au', 'ag', 'cu', 'na', 'cl', 'hg',
  'ip', 'os', 'ui', 'ux', '3d', '2d', 'x', 'her', 'ski', 'gym', 'run', 'box', 'tea', 'pie',
  'ham', 'jam', 'egg', 'fig', 'pea', 'nut', 'yam', 'cod', 'eel', 'owl', 'bat', 'cat', 'dog',
  'cow', 'pig', 'fox', 'rat', 'ant', 'bee', 'fly', 'emu', 'yak', 'elk', 'pug', 'ram', 'hen',
  'jay', 'koi', 'gar', 'asp', 'ibis', 'oryx', 'tuba', 'harp', 'lute', 'gong', 'fife', 'oboe',
  'css', 'sql', 'php', 'xml', 'pdf', 'png', 'jpg', 'gif', 'zip', 'mp3', 'mp4', 'txt', 'csv',
  'svg', 'tar', 'exe', 'dmg', 'iso', 'apk', 'ssh', 'ftp', 'dns', 'tcp', 'udp', 'bgp', 'ntp',
  'arp', 'rpg', 'fps', 'mmo', 'rts', 'nba', 'nfl', 'nhl', 'mlb', 'mma', 'ufc', 'red', 'tan',
  'rib', 'jaw', 'oak', 'elm', 'ash', 'fir', 'yew', 'bay', 'rye', 'oat', 'soy',
]);

export function getScoringConfig(): ScoringConfig {
  const row = db.prepare(`SELECT * FROM scoring_settings WHERE id = 'default'`).get() as Record<string, unknown> | undefined;
  const fallbackTiers: ScoringTier[] = [
    { key: 'extremely_common', label: 'Extremely Common', potionName: 'Murky', min: 0, max: 19, points: 100, color: '#8c9648' },
    { key: 'common', label: 'Common', potionName: 'Bubbly', min: 20, max: 39, points: 300, color: '#4aa3ff' },
    { key: 'uncommon', label: 'Uncommon', potionName: 'Glowing', min: 40, max: 59, points: 600, color: '#b6f24a' },
    { key: 'rare', label: 'Rare', potionName: 'Enchanted', min: 60, max: 74, points: 1000, color: '#b86bff' },
    { key: 'very_rare', label: 'Very Rare', potionName: 'Mystic', min: 75, max: 89, points: 1500, color: '#ff7bd5' },
    { key: 'extremely_niche', label: 'Extremely Niche', potionName: 'Primordial', min: 90, max: 100, points: 2500, color: '#ffd43b' },
  ];

  if (!row) {
    return {
      ai_enabled: true,
      fallback_enabled: true,
      global_multiplier: 1.0,
      duplicate_rule: 'split',
      top_shelf_bonus: 500,
      tiers: fallbackTiers,
    };
  }

  return {
    ai_enabled: Boolean(row.ai_enabled),
    fallback_enabled: Boolean(row.fallback_enabled),
    global_multiplier: Number(row.global_multiplier ?? 1.0),
    duplicate_rule: (row.duplicate_rule as 'split' | 'zero' | 'half') || 'split',
    top_shelf_bonus: Number(row.top_shelf_bonus ?? 500),
    tiers: safeJsonParse<ScoringTier[]>(String(row.tiers ?? '[]'), fallbackTiers),
  };
}

export function mapScoreToTier(rarityScore: number, config: ScoringConfig): {
  points: number;
  label: string;
  potionName: string;
  color: string;
} {
  const clamped = Math.max(0, Math.min(100, Math.round(rarityScore)));
  const sorted = [...config.tiers].sort((a, b) => a.min - b.min);
  const idx = sorted.findIndex((t) => clamped >= t.min && clamped <= t.max);
  const matchedIdx = idx >= 0 ? idx : Math.max(0, sorted.length - 1);
  const matched = sorted[matchedIdx] ?? {
    label: 'Extremely Common',
    potionName: 'Nebula Dust',
    min: 0,
    max: 19,
    points: 100,
    color: '#7D8AA8',
  };

  // Continuous strictly-increasing niche points curve:
  // Every extra point of rarity/nicheness earns more points, scaling steeper at ultra-niche 80-100!
  const nextTier = sorted[matchedIdx + 1];
  const span = Math.max(1, matched.max - matched.min);
  const progress = Math.max(0, Math.min(1, (clamped - matched.min) / span));
  const floorPts = matched.points;
  const ceilPts = nextTier ? Math.max(floorPts + 50, nextTier.points - 25) : Math.round(floorPts * 1.45);
  // Smooth convex curve so ultra-niche answers accelerate in reward
  const curved = Math.pow(progress, 1.15);
  const rawPoints = Math.round((floorPts + (ceilPts - floorPts) * curved) / 5) * 5;

  return {
    points: Math.max(10, Math.round(rawPoints * config.global_multiplier)),
    label: matched.label,
    potionName: matched.potionName || matched.label,
    color: matched.color || '#659BFF',
  };
}

export function canonicalizeText(input: string): string {
  let s = input
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  s = s.replace(/^(the|a|an)\s+/i, '').trim();
  if (ABBREVIATIONS[s]) return ABBREVIATIONS[s];

  if (IRREGULAR_SINGULARS[s]) return IRREGULAR_SINGULARS[s];

  // Basic plural stem on last token if length > 4
  const parts = s.split(' ');
  const last = parts[parts.length - 1];
  if (IRREGULAR_SINGULARS[last]) {
    parts[parts.length - 1] = IRREGULAR_SINGULARS[last];
    return parts.join(' ');
  }
  if (last.length > 4 && last.endsWith('ies')) {
    parts[parts.length - 1] = last.slice(0, -3) + 'y';
  } else if (last.length > 4 && last.endsWith('es') && /(sh|ch|x|z|ss)es$/.test(last)) {
    parts[parts.length - 1] = last.slice(0, -2);
  } else if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss') && !last.endsWith('us') && !last.endsWith('is')) {
    parts[parts.length - 1] = last.slice(0, -1);
  }

  const joined = parts.join(' ');
  return ABBREVIATIONS[joined] ?? joined;
}

export function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
}

function isFuzzySame(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.replace(/\s|-/g, '') === b.replace(/\s|-/g, '')) return true;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen <= 3) return false;
  const dist = damerauLevenshtein(a, b);
  if (maxLen <= 6) return dist <= 1;
  return dist <= 2;
}

function isLikelyGibberish(raw: string, prompt: string, familyFriendly = true): string | null {
  const canonical = canonicalizeText(raw);
  return validateAnswerStructure(raw, prompt, canonical, KNOWN_SHORT_TERMS, familyFriendly);
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

interface QuestionContext {
  id: string;
  prompt: string;
  hint?: string;
  rules_note?: string;
  categoryName?: string;
  sample_common_answers?: string[];
  sample_rare_answers?: string[];
  familyFriendly?: boolean;
}

function evaluateWithFallback(
  rawAnswer: string,
  q: QuestionContext
): {
  valid: boolean;
  normalized_answer: string;
  equivalence_group: string;
  rarity_score: number;
  explanation: string;
} {
  const invalidReason = isLikelyGibberish(rawAnswer, q.prompt, q.familyFriendly !== false);
  if (invalidReason) {
    return {
      valid: false,
      normalized_answer: rawAnswer.trim(),
      equivalence_group: canonicalizeText(rawAnswer),
      rarity_score: 0,
      explanation: invalidReason,
    };
  }

  const canonical = canonicalizeText(rawAnswer);
  const promptDomain = detectPromptDomain(q.prompt, q.categoryName);
  const domainCheck = checkCrossDomainMismatch(canonical, promptDomain, q.prompt);

  if (domainCheck.status === 'cross_domain_reject') {
    return {
      valid: false,
      normalized_answer: toTitleCase(canonical),
      equivalence_group: canonical,
      rarity_score: 0,
      explanation: domainCheck.reason || `"${rawAnswer}" does not fit this question.`,
    };
  }

  const commonList = (q.sample_common_answers ?? []).map((x) => canonicalizeText(x));
  const rareList = (q.sample_rare_answers ?? []).map((x) => canonicalizeText(x));

  // Fuzzy match against question's sample common answers
  for (let i = 0; i < commonList.length; i++) {
    if (isFuzzySame(canonical, commonList[i])) {
      const score = Math.min(35, 6 + i * 4);
      return {
        valid: true,
        normalized_answer: toTitleCase(commonList[i]),
        equivalence_group: commonList[i],
        rarity_score: score,
        explanation: `Very common top-of-mind answer for "${q.prompt}".`,
      };
    }
  }

  // Fuzzy match against question's sample rare answers
  for (let i = 0; i < rareList.length; i++) {
    if (isFuzzySame(canonical, rareList[i])) {
      const score = Math.min(97, 74 + ((i * 5) % 24));
      return {
        valid: true,
        normalized_answer: toTitleCase(rareList[i]),
        equivalence_group: rareList[i],
        rarity_score: score,
        explanation: `Creative, uncommon answer that few players immediately think of.`,
      };
    }
  }

  // Fuzzy match against curated lexicon (ONLY if not cross-domain rejected!)
  for (const [term, score] of Object.entries(CURATED_RARITY_HINTS)) {
    if (isFuzzySame(canonical, term)) {
      const labelDesc =
        score < 20
          ? 'Extremely common answer.'
          : score < 40
            ? 'Commonly recalled answer.'
            : score < 60
              ? 'Moderately uncommon choice.'
              : score < 80
                ? 'Rare pick among typical players.'
                : score < 95
                  ? 'Very rare and specific answer.'
                  : 'Extremely rare deep-cut answer!';
      return {
        valid: true,
        normalized_answer: toTitleCase(term),
        equivalence_group: term,
        rarity_score: score,
        explanation: labelDesc,
      };
    }
  }

  // Recognized domain match (e.g., Rivian, Lucid, Polestar on a car brand prompt!)
  if (domainCheck.status === 'domain_match') {
    const h = deterministicHash(`${q.id}:${canonical}`);
    const rarity = 52 + (h % 38); // 52..89 for valid domain entries outside top common list
    return {
      valid: true,
      normalized_answer: toTitleCase(canonical),
      equivalence_group: canonical,
      rarity_score: rarity,
      explanation: `Verified ${promptDomain} answer not in the most common top-of-mind list.`,
    };
  }

  // For strictly defined domains (cars, colors), do not accept random unknown words without AI confirmation
  if (promptDomain === 'cars' || promptDomain === 'colors') {
    return {
      valid: false,
      normalized_answer: toTitleCase(canonical),
      equivalence_group: canonical,
      rarity_score: 0,
      explanation: `"${rawAnswer}" could not be verified as a valid ${promptDomain === 'cars' ? 'car manufacturer' : 'color'}.`,
    };
  }

  // Open-ended general prompts: plausible non-gibberish word estimation (never rewarding long strings)
  const wordCount = canonical.split(' ').length;
  const h = deterministicHash(`${q.id}:${canonical}`);
  let baseRarity = 40 + (h % 34);
  if (/[qxz]/.test(canonical) && wordCount <= 2) baseRarity += 6;
  if (wordCount >= 4) baseRarity = Math.min(baseRarity, 46);

  const clamped = Math.max(12, Math.min(84, baseRarity));
  return {
    valid: true,
    normalized_answer: toTitleCase(canonical),
    equivalence_group: canonical,
    rarity_score: clamped,
    explanation:
      clamped >= 60
        ? 'Unusual and specific valid answer compared to mainstream picks.'
        : 'Valid answer with moderate everyday familiarity.',
  };
}

interface RawAiItem {
  raw?: string;
  valid?: boolean;
  normalized_answer?: string;
  equivalence_group?: string;
  rarity_score?: number;
  confidence?: number;
  similar_existing_answers?: string[];
  explanation?: string;
}

async function callExternalBatchAI(
  q: QuestionContext,
  rawAnswers: string[],
  providerPref: string,
  modelPref: string
): Promise<{ items: RawAiItem[]; provider: string } | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  const useGemini =
    (providerPref === 'gemini' && geminiKey) ||
    (providerPref === 'auto' && geminiKey);
  const useOpenAI =
    !useGemini &&
    ((providerPref === 'openai' && openaiKey) || (providerPref === 'auto' && openaiKey));

  if (!useGemini && !useOpenAI) return null;

  const systemPrompt = `You are the AI Rarity Judge for DUO, a real-time multiplayer trivia game.
Question: "${q.prompt}"
Category: "${q.categoryName ?? 'General'}"
Rules: "${q.rules_note ?? 'Any accurate, real answer fitting the prompt.'}"
Hint: "${q.hint ?? ''}"

IMPORTANT: Players may submit ANY valid answer, even rare or unexpected ones you have never seen before. Never reject a valid answer just because it is obscure.
For EACH submitted answer in the list, evaluate:
1. "valid": boolean — Is it factually valid and relevant to the question? Reject gibberish, unrelated words, or answers violating prompt constraints.
2. "normalized_answer": string — Cleanly formatted canonical spelling (fixing minor typos/capitalization).
3. "equivalence_group": string — Lowercase canonical key so equivalent answers (singular/plural, abbreviations like "USA"/"United States", minor misspellings, alternate names) share the EXACT SAME equivalence_group.
4. "rarity_score": integer 0-100 — How unusual is this answer compared to other valid answers for this exact question?
   - 0-19: Extremely common
   - 20-39: Common
   - 40-59: Uncommon
   - 60-79: Rare
   - 80-94: Very rare
   - 95-100: Extremely rare
   IMPORTANT: Never reward unrelated/incorrect answers or longer phrasing.
5. "confidence": number 0.0-1.0 — Your confidence in this evaluation.
6. "similar_existing_answers": string[] — Up to 3 closely related or equivalent known answers.
7. "explanation": string — Short 1-sentence reason for validity and rarity.

Return strictly JSON object: { "results": [ { "raw": string, "valid": boolean, "normalized_answer": string, "equivalence_group": string, "rarity_score": number, "confidence": number, "similar_existing_answers": string[], "explanation": string } ] }`;

  const userPayload = `Evaluate these ${rawAnswers.length} answers in order:\n${JSON.stringify(rawAnswers)}`;

  try {
    if (useGemini && geminiKey) {
      const model = modelPref.startsWith('gemini') ? modelPref : (process.env.GEMINI_MODEL || 'gemini-2.5-flash');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPayload}` }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2,
            },
          }),
        }
      );
      clearTimeout(timeout);
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return null;
      const parsed = JSON.parse(text) as { results?: RawAiItem[] } | RawAiItem[];
      const items = Array.isArray(parsed) ? parsed : parsed.results ?? [];
      if (items.length === rawAnswers.length) {
        return { items, provider: `gemini:${model}` };
      }
    }

    if (useOpenAI && openaiKey) {
      const model = modelPref.startsWith('gpt') ? modelPref : (process.env.OPENAI_MODEL || 'gpt-4o-mini');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPayload },
          ],
        }),
      });
      clearTimeout(timeout);
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content;
      if (!text) return null;
      const parsed = JSON.parse(text) as { results?: RawAiItem[] };
      const items = parsed.results ?? [];
      if (items.length === rawAnswers.length) {
        return { items, provider: `openai:${model}` };
      }
    }
  } catch {
    return null;
  }

  return null;
}

function updateAndCalibrateRarity(
  questionId: string,
  equivalenceGroup: string,
  normalizedAnswer: string,
  aiBaseRarity: number,
  playerToken: string
): number {
  if (!questionId || questionId === 'sandbox') return aiBaseRarity;

  const existing = db
    .prepare(`SELECT * FROM rarity_statistics WHERE question_id = ? AND equivalence_group = ?`)
    .get(questionId, equivalenceGroup) as
    | {
        id: string;
        total_submissions: number;
        unique_players: number;
        unique_player_tokens: string;
        ai_base_rarity: number;
      }
    | undefined;

  let tokens = existing ? safeJsonParse<string[]>(existing.unique_player_tokens, []) : [];
  if (playerToken && !tokens.includes(playerToken)) {
    tokens = [...tokens, playerToken].slice(-500);
  }
  const uniquePlayers = Math.max(1, tokens.length);
  const totalSubs = (existing?.total_submissions ?? 0) + 1;

  // Compute total unique players across ALL answers for this question
  const totalQRow = db
    .prepare(`SELECT SUM(unique_players) as total_u FROM rarity_statistics WHERE question_id = ?`)
    .get(questionId) as { total_u: number | null };
  const totalQPlayers = Number(totalQRow?.total_u ?? 0) + (existing ? 0 : 1);

  let calibrated = aiBaseRarity;
  // Blend AI estimate with empirical submission share once at least 5 unique player responses exist
  if (totalQPlayers >= 5) {
    const share = Math.min(1, uniquePlayers / totalQPlayers);
    const empiricalRarity = Math.round((1 - share) * 100);
    const weight = Math.min(0.7, totalQPlayers / 25);
    calibrated = Math.max(0, Math.min(100, Math.round(aiBaseRarity * (1 - weight) + empiricalRarity * weight)));
  }

  if (existing) {
    db.prepare(`
      UPDATE rarity_statistics
      SET total_submissions = ?, unique_players = ?, unique_player_tokens = ?,
          calibrated_rarity = ?, last_updated = datetime('now')
      WHERE id = ?
    `).run(totalSubs, uniquePlayers, JSON.stringify(tokens), calibrated, existing.id);
  } else {
    db.prepare(`
      INSERT INTO rarity_statistics (
        id, question_id, equivalence_group, normalized_answer, total_submissions,
        unique_players, unique_player_tokens, ai_base_rarity, calibrated_rarity
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(),
      questionId,
      equivalenceGroup,
      normalizedAnswer,
      totalSubs,
      uniquePlayers,
      JSON.stringify(tokens),
      aiBaseRarity,
      calibrated
    );
  }

  return calibrated;
}

export async function evaluateBatchForQuestion(
  question: QuestionContext,
  submissions: Array<{ answerId?: string; roundId?: string; profileId?: string | null; playerToken?: string; nickname?: string; rawAnswer: string }>,
  options: { persistEvaluations?: boolean } = {}
): Promise<EvaluatedAnswerItem[]> {
  const scoring = getScoringConfig();
  const ws = db.prepare(`SELECT ai_provider, ai_model FROM website_settings WHERE id = 'default'`).get() as
    | { ai_provider: string; ai_model: string }
    | undefined;

  const providerPref = ws?.ai_provider ?? 'auto';
  const modelPref = ws?.ai_model ?? 'gemini-2.5-flash';

  // Load approved AI-generated answers for this question (used for instant matching, NEVER to reject valid novel answers!)
  const generatedPool =
    question.id && question.id !== 'sandbox'
      ? (db
          .prepare(`SELECT * FROM generated_answers WHERE question_id = ? AND status = 'approved'`)
          .all(question.id) as Array<{
            normalized_answer: string;
            equivalence_group: string;
            explanation: string;
            rarity_score: number;
            confidence: number;
            alternative_spellings: string;
          }>)
      : [];

  const evaluatedRaw = new Map<
    number,
    {
      valid: boolean;
      normalized_answer: string;
      equivalence_group: string;
      rarity_score: number;
      explanation: string;
      provider: string;
      confidence: number;
      was_generated: boolean;
      similar_existing_answers: string[];
      cached: boolean;
    }
  >();

  const uncachedIndices: number[] = [];

  for (let i = 0; i < submissions.length; i++) {
    const canon = canonicalizeText(submissions[i].rawAnswer);

    // 1. Check generated_answers pool (exact, alternative spellings, or fuzzy match)
    const genMatch = generatedPool.find((g) => {
      if (isFuzzySame(canon, g.equivalence_group)) return true;
      const alts = safeJsonParse<string[]>(g.alternative_spellings, []);
      return alts.some((alt) => isFuzzySame(canon, canonicalizeText(alt)));
    });

    if (genMatch) {
      evaluatedRaw.set(i, {
        valid: true,
        normalized_answer: genMatch.normalized_answer,
        equivalence_group: genMatch.equivalence_group,
        rarity_score: Number(genMatch.rarity_score),
        explanation: genMatch.explanation || 'Matched curated answer pool.',
        provider: 'generated-pool',
        confidence: Number(genMatch.confidence ?? 0.94),
        was_generated: true,
        similar_existing_answers: safeJsonParse<string[]>(genMatch.alternative_spellings, []).slice(0, 3),
        cached: true,
      });
      continue;
    }

    // 2. Check AI evaluation cache for previously evaluated dynamic answers
    const cacheKey = `${question.id}:${canon}`;
    const cachedRow = db
      .prepare(`SELECT result FROM ai_evaluation_cache WHERE cache_key = ?`)
      .get(cacheKey) as { result: string } | undefined;

    if (cachedRow) {
      db.prepare(`UPDATE ai_evaluation_cache SET hit_count = hit_count + 1 WHERE cache_key = ?`).run(cacheKey);
      const parsed = safeJsonParse<{
        valid: boolean;
        normalized_answer: string;
        equivalence_group: string;
        rarity_score: number;
        explanation: string;
        provider: string;
        confidence?: number;
        similar_existing_answers?: string[];
      } | null>(cachedRow.result, null);
      if (parsed) {
        evaluatedRaw.set(i, {
          ...parsed,
          confidence: Number(parsed.confidence ?? 0.88),
          was_generated: false,
          similar_existing_answers: parsed.similar_existing_answers ?? [],
          cached: true,
        });
        continue;
      }
    }

    uncachedIndices.push(i);
  }

  // 3. Dynamically evaluate novel/uncached submissions (NEVER reject just because not in generated_answers!)
  if (uncachedIndices.length > 0) {
    const uncachedTexts = uncachedIndices.map((i) => submissions[i].rawAnswer);
    let aiResult: { items: RawAiItem[]; provider: string } | null = null;

    if (scoring.ai_enabled) {
      aiResult = await callExternalBatchAI(question, uncachedTexts, providerPref, modelPref);
    }

    for (let k = 0; k < uncachedIndices.length; k++) {
      const origIdx = uncachedIndices[k];
      const rawText = submissions[origIdx].rawAnswer;

      let chosen: {
        valid: boolean;
        normalized_answer: string;
        equivalence_group: string;
        rarity_score: number;
        explanation: string;
        provider: string;
        confidence: number;
        similar_existing_answers: string[];
      };

      if (aiResult && aiResult.items[k]) {
        const item = aiResult.items[k];
        const valid = Boolean(item.valid);
        const norm = (item.normalized_answer || toTitleCase(rawText)).trim();
        const eq = canonicalizeText(item.equivalence_group || norm);
        const rarity = valid ? Math.max(0, Math.min(100, Math.round(Number(item.rarity_score ?? 50)))) : 0;
        chosen = {
          valid,
          normalized_answer: norm,
          equivalence_group: eq,
          rarity_score: rarity,
          explanation: String(item.explanation || (valid ? 'Dynamically evaluated by AI.' : 'Invalid answer.')).slice(0, 240),
          provider: aiResult.provider,
          confidence: Math.max(0.1, Math.min(1, Number(item.confidence ?? 0.88))),
          similar_existing_answers: Array.isArray(item.similar_existing_answers)
            ? item.similar_existing_answers.map(String).slice(0, 3)
            : [],
        };
      } else {
        const fb = evaluateWithFallback(rawText, question);
        const similar = generatedPool
          .filter((g) => damerauLevenshtein(fb.equivalence_group, g.equivalence_group) <= 4)
          .map((g) => g.normalized_answer)
          .slice(0, 3);
        chosen = {
          ...fb,
          provider: 'dynamic-semantic',
          confidence: fb.valid ? 0.84 : 0.9,
          similar_existing_answers: similar,
        };
      }

      evaluatedRaw.set(origIdx, { ...chosen, was_generated: false, cached: false });

      // Cache result for future rounds/games
      const canon = canonicalizeText(rawText);
      const cacheKey = `${question.id}:${canon}`;
      if (question.id && question.id !== 'sandbox') {
        db.prepare(`
          INSERT OR REPLACE INTO ai_evaluation_cache (cache_key, question_id, normalized_input, result, hit_count)
          VALUES (?, ?, ?, ?, 1)
        `).run(cacheKey, question.id, canon, JSON.stringify(chosen));
      }
    }
  }

  // Fuzzy collapse equivalence groups across ALL valid answers in this round
  const canonicalGroups: string[] = [];
  const resolvedGroupForIndex = new Map<number, string>();

  for (let i = 0; i < submissions.length; i++) {
    const ev = evaluatedRaw.get(i)!;
    if (!ev.valid) {
      resolvedGroupForIndex.set(i, ev.equivalence_group);
      continue;
    }
    const existingGroup = canonicalGroups.find((g) => isFuzzySame(g, ev.equivalence_group));
    if (existingGroup) {
      resolvedGroupForIndex.set(i, existingGroup);
    } else {
      canonicalGroups.push(ev.equivalence_group);
      resolvedGroupForIndex.set(i, ev.equivalence_group);
    }
  }

  // Count unique players per equivalence group
  const groupCounts = new Map<string, Set<string>>();
  for (let i = 0; i < submissions.length; i++) {
    const ev = evaluatedRaw.get(i)!;
    if (!ev.valid) continue;
    const grp = resolvedGroupForIndex.get(i)!;
    const playerKey = submissions[i].playerToken || `idx-${i}`;
    if (!groupCounts.has(grp)) groupCounts.set(grp, new Set());
    groupCounts.get(grp)!.add(playerKey);
  }

  const finalResults: EvaluatedAnswerItem[] = [];
  const insertEval = db.prepare(`
    INSERT INTO answer_evaluations (
      id, answer_id, question_id, raw_answer, normalized_answer, equivalence_group,
      is_valid, rarity_score, base_points, final_points, rarity_label,
      is_duplicate, duplicate_count, explanation, provider, confidence, was_generated, similar_answers
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSubmissionLog = db.prepare(`
    INSERT INTO player_submissions (
      id, question_id, round_id, player_token, profile_id, raw_answer,
      normalized_answer, equivalence_group, is_valid, was_generated, rarity_score, rarity_category
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < submissions.length; i++) {
    const sub = submissions[i];
    const ev = evaluatedRaw.get(i)!;
    const grp = resolvedGroupForIndex.get(i)!;
    const dupCount = ev.valid ? Math.max(1, groupCounts.get(grp)?.size ?? 1) : 1;
    const isDuplicate = ev.valid && dupCount > 1;

    // Smart Historical Rarity Calibration (blends AI estimate with unique-player frequency)
    const calibratedRarity =
      ev.valid && options.persistEvaluations !== false
        ? updateAndCalibrateRarity(
            question.id,
            grp,
            ev.normalized_answer,
            ev.rarity_score,
            sub.playerToken ?? ''
          )
        : ev.rarity_score;

    const tier = ev.valid
      ? mapScoreToTier(calibratedRarity, scoring)
      : { points: 0, label: 'Invalid', potionName: 'Void', color: '#FF6B8A' };

    const basePoints = tier.points;
    let finalPoints = basePoints;
    if (isDuplicate) {
      if (scoring.duplicate_rule === 'split') {
        finalPoints = Math.round(basePoints / dupCount);
      } else if (scoring.duplicate_rule === 'zero') {
        finalPoints = 0;
      } else if (scoring.duplicate_rule === 'half') {
        finalPoints = Math.round(basePoints * 0.5);
      }
    }

    const evaluationId = uuid();
    if (options.persistEvaluations !== false) {
      insertEval.run(
        evaluationId,
        sub.answerId ?? null,
        question.id !== 'sandbox' ? question.id : null,
        sub.rawAnswer,
        ev.normalized_answer,
        grp,
        ev.valid ? 1 : 0,
        calibratedRarity,
        basePoints,
        finalPoints,
        tier.label,
        isDuplicate ? 1 : 0,
        dupCount,
        ev.explanation,
        ev.provider,
        ev.confidence,
        ev.was_generated ? 1 : 0,
        JSON.stringify(ev.similar_existing_answers ?? [])
      );

      if (question.id && question.id !== 'sandbox') {
        insertSubmissionLog.run(
          uuid(),
          question.id,
          sub.roundId ?? null,
          sub.playerToken ?? 'anon',
          sub.profileId ?? null,
          sub.rawAnswer,
          ev.normalized_answer,
          grp,
          ev.valid ? 1 : 0,
          ev.was_generated ? 1 : 0,
          calibratedRarity,
          tier.label
        );
      }
    }

    finalResults.push({
      answerId: sub.answerId,
      evaluationId,
      playerToken: sub.playerToken,
      nickname: sub.nickname,
      raw_answer: sub.rawAnswer,
      valid: ev.valid,
      normalized_answer: ev.normalized_answer,
      equivalence_group: grp,
      rarity_score: calibratedRarity,
      base_points: basePoints,
      points: finalPoints,
      rarity_label: tier.label,
      potion_name: tier.potionName,
      tier_color: tier.color,
      is_duplicate: isDuplicate,
      duplicate_count: dupCount,
      explanation: ev.explanation,
      provider: ev.provider,
      confidence: ev.confidence,
      was_generated: ev.was_generated,
      similar_existing_answers: ev.similar_existing_answers,
      cached: ev.cached,
    });
  }

  return finalResults;
}

export async function generateQuestionsWithAI(params: {
  categoryName: string;
  count: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'niche';
  style: string;
}): Promise<
  Array<{
    prompt: string;
    hint: string;
    rules_note: string;
    difficulty: 'easy' | 'medium' | 'hard' | 'niche';
    tags: string[];
    sample_common_answers: string[];
    sample_rare_answers: string[];
  }>
> {
  const count = Math.max(1, Math.min(15, params.count));
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  const instruction = `Generate ${count} open-ended party trivia questions for the category "${params.categoryName}".
Difficulty: "${params.difficulty}". Style: "${params.style}".
Each question must invite dozens of valid answers ranging from obvious to very obscure (e.g., "Name a ...").
Return strictly JSON: { "questions": [ { "prompt": string, "hint": string, "rules_note": string, "tags": string[], "sample_common_answers": string[], "sample_rare_answers": string[] } ] }`;

  try {
    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: instruction }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const parsed = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}') as { questions?: unknown[] };
        if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          return parsed.questions.map((q: any) => ({
            prompt: String(q.prompt || '').trim(),
            hint: String(q.hint || '').trim(),
            rules_note: String(q.rules_note || '').trim(),
            difficulty: params.difficulty,
            tags: Array.isArray(q.tags) ? q.tags.map(String) : [params.categoryName.toLowerCase()],
            sample_common_answers: Array.isArray(q.sample_common_answers) ? q.sample_common_answers.map(String) : [],
            sample_rare_answers: Array.isArray(q.sample_rare_answers) ? q.sample_rare_answers.map(String) : [],
          }));
        }
      }
    } else if (openaiKey) {
      const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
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
        const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? '{}') as { questions?: unknown[] };
        if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          return parsed.questions.map((q: any) => ({
            prompt: String(q.prompt || '').trim(),
            hint: String(q.hint || '').trim(),
            rules_note: String(q.rules_note || '').trim(),
            difficulty: params.difficulty,
            tags: Array.isArray(q.tags) ? q.tags.map(String) : [params.categoryName.toLowerCase()],
            sample_common_answers: Array.isArray(q.sample_common_answers) ? q.sample_common_answers.map(String) : [],
            sample_rare_answers: Array.isArray(q.sample_rare_answers) ? q.sample_rare_answers.map(String) : [],
          }));
        }
      }
    }
  } catch {
    // Fall through to creative template bank
  }

  // Creative offline generator templates customized by category & style
  const templates: Record<string, Array<{ prompt: string; hint: string; common: string[]; rare: string[] }>> = {
    Animals: [
      { prompt: 'Name an animal that changes color or camouflages', hint: 'Chameleons, cephalopods, arctic species', common: ['chameleon', 'octopus', 'arctic fox'], rare: ['cuttlefish', 'mimic octopus', 'ptarmigan', 'crab spider'] },
      { prompt: 'Name a prehistoric animal that is not a dinosaur', hint: 'Ice age mammals, marine reptiles, trilobites', common: ['woolly mammoth', 'saber-tooth tiger', 'megalodon'], rare: ['anomalocaris', 'hallucigenia', 'glyptodon', 'dunkleosteus'] },
      { prompt: 'Name an animal native to Australia', hint: 'Marsupials, monotremes, birds, or reptiles', common: ['kangaroo', 'koala', 'wombat'], rare: ['quokka', 'numbat', 'bilby', 'thorny devil', 'echidna'] },
    ],
    Geography: [
      { prompt: 'Name a landlocked country', hint: 'Completely surrounded by land', common: ['switzerland', 'austria', 'bolivia'], rare: ['bhutan', 'andorra', 'eswatini', 'kyrgyzstan', 'liechtenstein'] },
      { prompt: 'Name a city located on two continents or famous strait', hint: 'Transcontinental or strait cities', common: ['istanbul', 'cairo', 'london'], rare: ['baku', 'panama city', 'gibraltar', 'suez'] },
      { prompt: 'Name a US national park', hint: 'Official US National Parks', common: ['yellowstone', 'yosemite', 'grand canyon'], rare: ['isle royale', 'congaree', 'dry tortugas', 'kobuk valley'] },
    ],
    Food: [
      { prompt: 'Name a leafy green vegetable', hint: 'Salads, stir-fries, and braised greens', common: ['lettuce', 'spinach', 'kale'], rare: ['mizuna', 'tatsoi', 'watercress', 'purslane', 'sorrel'] },
      { prompt: 'Name a traditional soup from any country', hint: 'Broths, stews, or chilled soups', common: ['chicken noodle', 'tomato soup', 'ramen'], rare: ['pho', 'borscht', 'gazpacho', 'tom yum', 'avgolemono', 'laksa'] },
      { prompt: 'Name a type of mushroom people cook with', hint: 'Cultivated or wild edible fungi', common: ['portobello', 'shiitake', 'button'], rare: ['morel', 'chanterelle', 'maitake', 'matsutake', 'enoki'] },
    ],
    Science: [
      { prompt: 'Name a subatomic particle or boson', hint: 'Standard model or composite particles', common: ['proton', 'neutron', 'electron'], rare: ['muon', 'gluon', 'tau', 'positron', 'higgs boson', 'neutrino'] },
      { prompt: 'Name a constellation visible from Earth', hint: 'Zodiac or classical constellations', common: ['orion', 'ursa major', 'leo'], rare: ['cassiopeia', 'cygnus', 'boötes', 'lyra', 'triangulum'] },
      { prompt: 'Name a laboratory glassware or instrument', hint: 'Chemistry or biology lab gear', common: ['beaker', 'test tube', 'microscope'], rare: ['erlenmeyer flask', 'pipette', 'burette', 'centrifuge', 'desiccator'] },
    ],
  };

  const pool = templates[params.categoryName] ?? [
    { prompt: `Name a famous icon or landmark in ${params.categoryName}`, hint: `${params.style} ${params.categoryName} pick`, common: ['classic', 'popular'], rare: ['obscure gem', 'deep cut'] },
    { prompt: `Name an underrated classic in ${params.categoryName}`, hint: `Think beyond the top 5 answers`, common: ['mainstream'], rare: ['cult classic', 'hidden treasure'] },
    { prompt: `Name something from ${params.categoryName} starting with the letter "M"`, hint: `Any valid ${params.categoryName} entry starting with M`, common: ['magic', 'moon'], rare: ['mirage', 'monolith'] },
    { prompt: `Name a niche sub-topic or specialty within ${params.categoryName}`, hint: `Specific terms score higher`, common: ['basics'], rare: ['micro-niche'] },
  ];

  const out = [];
  for (let i = 0; i < count; i++) {
    const t = pool[i % pool.length];
    const suffix = i >= pool.length ? ` (Variant #${i + 1})` : '';
    out.push({
      prompt: `${t.prompt}${suffix}`,
      hint: t.hint,
      rules_note: `AI-assisted ${params.style} prompt (${params.difficulty}).`,
      difficulty: params.difficulty,
      tags: [params.categoryName.toLowerCase(), params.style.toLowerCase()],
      sample_common_answers: t.common,
      sample_rare_answers: t.rare,
    });
  }
  return out;
}
