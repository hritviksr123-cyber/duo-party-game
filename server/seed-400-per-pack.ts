import { db, uuid, initSchema } from './db.js';
import { getGroupForCategorySlug } from './expanded-topics.js';
import { seedDatabase } from './seed.js';

const LETTERS = 'ABCDEFGHIJKLMNOPRSTW'.split('');

const GROUP_SUBJECTS: Record<string, string[]> = {
  'General Knowledge': [
    'everyday object', 'household item', 'famous brand', 'well-known invention', 'profession or job',
    'English word', 'famous person', 'common tool', 'school subject', 'type of clothing',
    'musical or artistic term', 'mode of transportation', 'kitchen gadget', 'desk supply',
    'holiday or tradition', 'type of furniture', 'collectible item', 'gift idea', 'board or card game', 'public building',
  ],
  Entertainment: [
    'movie', 'TV series', 'animated film', 'anime series', 'video game', 'fictional character',
    'music artist or band', 'song or album', 'book or novel', 'superhero or villain',
    'movie franchise', 'streaming show', 'game character', 'iconic movie quote or scene', 'musical genre',
    'cartoon character', 'award-winning film', 'comedy show', 'sci-fi or fantasy world', 'internet meme or trend',
  ],
  'Science & Nature': [
    'animal', 'bird', 'marine creature', 'insect or bug', 'mammal', 'reptile or amphibian',
    'chemical element', 'planet, moon, or star', 'dinosaur or prehistoric creature', 'plant or flower',
    'tree species', 'weather phenomenon', 'mineral or gemstone', 'part of the human body', 'scientific concept',
    'ecosystem or biome', 'mushroom or fungus', 'astronomical object', 'nocturnal creature', 'natural wonder',
  ],
  Geography: [
    'country', 'capital city', 'major world city', 'island', 'river or lake',
    'mountain or volcano', 'famous landmark', 'desert or valley', 'national park', 'coastal destination',
    'European city', 'Asian city', 'American state or province', 'sea, bay, or strait', 'world heritage site',
    'tourist attraction', 'bordering nation', 'historic neighborhood', 'mountain range', 'peninsula or archipelago',
  ],
  'Food & Drink': [
    'dish or meal', 'fruit', 'vegetable', 'dessert or pastry', 'candy or sweet',
    'snack food', 'hot or cold drink', 'spice or herb', 'type of cheese', 'pasta or noodle dish',
    'breakfast food', 'street food', 'restaurant chain', 'bakery item', 'sauce or condiment',
    'ice cream flavor', 'soup or stew', 'international delicacy', 'pizza or sandwich topping', 'fermented food',
  ],
  Sports: [
    'sport', 'Olympic event', 'famous athlete', 'sports team or club', 'piece of sports equipment',
    'major championship', 'winter sport', 'water sport', 'martial art or combat sport', 'ball game',
    'racquet or paddle sport', 'track and field event', 'motorsport or racing event', 'stadium or arena', 'team position',
    'fitness exercise', 'outdoor adventure sport', 'extreme sport', 'classic yard game', 'sports term or move',
  ],
  History: [
    'historical figure', 'ancient civilization', 'historical empire or dynasty', 'famous invention from history', 'historic event',
    'famous explorer', 'ancient wonder or monument', 'historic ship or voyage', 'Renaissance artist or thinker', 'mythological figure',
    'medieval object or weapon', 'world leader from history', 'scientific pioneer', 'historic treaty or document', 'archaeological site',
    'ancient city', 'historic trade good', '20th-century milestone', 'cultural movement', 'historic landmark',
  ],
  Technology: [
    'programming language', 'technology company', 'web browser or app', 'computer component', 'file extension',
    'operating system', 'gadget or device', 'AI tool or concept', 'network protocol', 'cable or connector',
    'software category', 'social platform', 'cybersecurity term', 'cloud or developer tool', 'smart home device',
    'retro piece of tech', 'mobile phone brand', 'keyboard shortcut or key', 'gaming hardware', 'robotics or hardware term',
  ],
  'Special Packs': [
    'rarely mentioned trivia topic', 'unusual everyday thing', 'pair of matching things', 'thing found in nature', 'creative riddle answer',
    'family-friendly game item', 'vacation essential', 'classroom item', 'geometric or math term', 'architectural style',
    'unexpected hobby', 'famous museum exhibit', 'collector’s item', 'thing with a surprising origin', 'iconic symbol',
    'festival or celebration', 'classic toy', 'optical illusion or puzzle', 'world record category', 'niche trivia fact',
  ],
};

const MODIFIERS: Array<{ phrase: string; difficulty: 'easy' | 'medium' | 'hard' | 'niche' }> = [
  { phrase: 'that almost everyone recognizes', difficulty: 'easy' },
  { phrase: 'that is surprisingly rare or obscure', difficulty: 'niche' },
  { phrase: 'with a one-word name', difficulty: 'easy' },
  { phrase: 'with a multi-word name', difficulty: 'medium' },
  { phrase: 'containing a double letter in its name', difficulty: 'medium' },
  { phrase: 'from Europe', difficulty: 'medium' },
  { phrase: 'from Asia', difficulty: 'medium' },
  { phrase: 'from North or South America', difficulty: 'medium' },
  { phrase: 'associated with the 1990s', difficulty: 'medium' },
  { phrase: 'associated with the 2000s', difficulty: 'medium' },
  { phrase: 'from the 21st century', difficulty: 'easy' },
  { phrase: 'that is over 50 years old', difficulty: 'medium' },
  { phrase: 'that people often misspell', difficulty: 'hard' },
  { phrase: 'known for being especially fast or energetic', difficulty: 'medium' },
  { phrase: 'known for being tiny or compact', difficulty: 'medium' },
  { phrase: 'known for being huge or iconic', difficulty: 'easy' },
  { phrase: 'commonly associated with red, blue, or green', difficulty: 'easy' },
  { phrase: 'that would make a great trivia deep cut', difficulty: 'niche' },
  { phrase: 'that you might see on vacation', difficulty: 'easy' },
  { phrase: 'that only experts usually remember first', difficulty: 'hard' },
];

export function generate400QuestionsPerPack(): { packsProcessed: number; totalInserted: number } {
  initSchema();
  seedDatabase();

  const categories = db
    .prepare(`SELECT id, slug, name, description FROM question_categories WHERE is_enabled = 1 ORDER BY sort_order ASC`)
    .all() as Array<{ id: string; slug: string; name: string; description: string }>;

  const insertQ = db.prepare(`
    INSERT INTO questions (
      id, category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, family_friendly,
      sample_common_answers, sample_rare_answers
    ) VALUES (?, ?, ?, ?, '', ?, ?, 1, 1, '[]', '[]')
  `);

  let totalInserted = 0;

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const cat of categories) {
      const existingRows = db
        .prepare(`SELECT lower(trim(prompt)) as p FROM questions WHERE category_id = ? AND deleted_at IS NULL`)
        .all(cat.id) as Array<{ p: string }>;
      const existingSet = new Set(existingRows.map((r) => r.p));

      const needed = Math.max(0, 400 - existingSet.size);
      if (needed === 0) continue;

      const group = getGroupForCategorySlug(cat.slug);
      const subjects = GROUP_SUBJECTS[group] ?? GROUP_SUBJECTS['General Knowledge'];
      const packLabel = cat.name;

      let addedForPack = 0;

      // Pass 1: Subject x Letter combinations (up to 20 x 20 = 400 distinct prompts!)
      for (let sIdx = 0; sIdx < subjects.length && addedForPack < needed; sIdx++) {
        const subj = subjects[sIdx];
        for (let lIdx = 0; lIdx < LETTERS.length && addedForPack < needed; lIdx++) {
          const letter = LETTERS[lIdx];
          const prompt = `Name a ${subj} in ${packLabel} that starts with "${letter}"`;
          const key = prompt.toLowerCase();
          if (existingSet.has(key)) continue;
          existingSet.add(key);
          const diff = lIdx % 4 === 0 ? 'easy' : lIdx % 4 === 1 ? 'medium' : lIdx % 4 === 2 ? 'hard' : 'niche';
          insertQ.run(
            uuid(),
            cat.id,
            prompt,
            `${packLabel} · Starts with ${letter}`,
            diff,
            JSON.stringify([cat.slug, group.toLowerCase(), `letter-${letter.toLowerCase()}`])
          );
          addedForPack++;
          totalInserted++;
        }
      }

      // Pass 2: Subject x Contextual Modifier combinations (up to 400 more if still needed)
      for (let sIdx = 0; sIdx < subjects.length && addedForPack < needed; sIdx++) {
        const subj = subjects[sIdx];
        for (let mIdx = 0; mIdx < MODIFIERS.length && addedForPack < needed; mIdx++) {
          const mod = MODIFIERS[mIdx];
          const prompt = `Name a ${subj} (${packLabel}) ${mod.phrase}`;
          const key = prompt.toLowerCase();
          if (existingSet.has(key)) continue;
          existingSet.add(key);
          insertQ.run(
            uuid(),
            cat.id,
            prompt,
            `${packLabel} · ${subj}`,
            mod.difficulty,
            JSON.stringify([cat.slug, group.toLowerCase()])
          );
          addedForPack++;
          totalInserted++;
        }
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return { packsProcessed: categories.length, totalInserted };
}

// Run when executed directly via `tsx server/seed-400-per-pack.ts`
const isDirect = process.argv[1]?.includes('seed-400-per-pack');
if (isDirect) {
  const start = Date.now();
  const res = generate400QuestionsPerPack();
  console.log(
    `Seeded ${res.totalInserted.toLocaleString()} new questions across ${res.packsProcessed} packs in ${Date.now() - start}ms.`
  );
}
