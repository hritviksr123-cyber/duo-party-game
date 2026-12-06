import { db, uuid } from './db.js';

export interface ExpandedTopicDef {
  slug: string;
  name: string;
  group: string;
  description: string;
  color: string;
  sortOrder: number;
  questions: Array<{ prompt: string; hint: string; difficulty: 'easy' | 'medium' | 'hard' | 'niche'; common: string[]; rare: string[] }>;
}

export const CATEGORY_GROUP_MAP: Record<string, string> = {
  // Original 14
  'general-knowledge': 'General Knowledge',
  animals: 'Science & Nature',
  geography: 'Geography',
  food: 'Food & Drink',
  movies: 'Entertainment',
  television: 'Entertainment',
  music: 'Entertainment',
  sports: 'Sports',
  science: 'Science & Nature',
  history: 'History',
  'video-games': 'Entertainment',
  technology: 'Technology',
  nature: 'Science & Nature',
  'pop-culture': 'Entertainment',
};

export const EXPANDED_TOPICS: ExpandedTopicDef[] = [
  // General Knowledge
  {
    slug: 'everyday-objects', name: 'Everyday Objects', group: 'General Knowledge', color: '#659BFF', sortOrder: 20,
    description: 'Things you see, hold, and use every single day.',
    questions: [
      { prompt: 'Name something found in a bathroom', hint: 'Toiletries or fixtures', difficulty: 'easy', common: ['toothbrush', 'soap', 'towel', 'mirror'], rare: ['loofah', 'bidet', 'pumice stone', 'dental floss'] },
      { prompt: 'Name something with buttons', hint: 'Clothing, devices, or appliances', difficulty: 'easy', common: ['shirt', 'remote', 'phone', 'elevator'], rare: ['accordion', 'coat', 'microwave', 'calculator'] },
    ],
  },
  {
    slug: 'brands', name: 'Brands & Logos', group: 'General Knowledge', color: '#659BFF', sortOrder: 21,
    description: 'Iconic companies, car makers, retail giants, and labels.',
    questions: [
      { prompt: 'Name a car manufacturer', hint: 'Global or boutique automakers', difficulty: 'easy', common: ['toyota', 'ford', 'honda', 'bmw', 'tesla'], rare: ['koenigsegg', 'pagani', 'rivian', 'rimac', 'spyker', 'wiesmann'] },
      { prompt: 'Name a luxury fashion brand', hint: 'Design houses and couture', difficulty: 'medium', common: ['gucci', 'louis vuitton', 'prada', 'chanel'], rare: ['bottega veneta', 'loewe', 'balmain', 'maison margiela'] },
    ],
  },
  {
    slug: 'famous-people', name: 'Famous People', group: 'General Knowledge', color: '#659BFF', sortOrder: 22,
    description: 'Icons, innovators, authors, and household names.',
    questions: [
      { prompt: 'Name a famous author', hint: 'Classic or contemporary writers', difficulty: 'easy', common: ['shakespeare', 'stephen king', 'jk rowling', 'jane austen'], rare: ['ursula k le guin', 'jorge luis borges', 'octavia butler', 'haruki murakami'] },
    ],
  },
  {
    slug: 'inventions', name: 'Inventions', group: 'General Knowledge', color: '#659BFF', sortOrder: 23,
    description: 'Breakthroughs and tools that reshaped modern life.',
    questions: [
      { prompt: 'Name an invention from the 20th century', hint: '1900–1999', difficulty: 'medium', common: ['airplane', 'television', 'internet', 'computer'], rare: ['velcro', 'transistor', 'microwave oven', 'gps', 'post-it note'] },
    ],
  },
  {
    slug: 'language-words', name: 'Language & Words', group: 'General Knowledge', color: '#659BFF', sortOrder: 24,
    description: 'Palindromes, rhymes, idioms, and world languages.',
    questions: [
      { prompt: 'Name a palindrome word', hint: 'Reads the same forwards and backwards', difficulty: 'medium', common: ['racecar', 'level', 'radar', 'kayak', 'madam'], rare: ['rotator', 'deified', 'reviver', 'redivider', 'civic'] },
      { prompt: 'Name a spoken world language', hint: 'Any living or historic language', difficulty: 'easy', common: ['english', 'spanish', 'french', 'mandarin', 'german'], rare: ['basque', 'icelandic', 'swahili', 'quechua', 'esperanto', 'georgian'] },
    ],
  },
  {
    slug: 'jobs-careers', name: 'Jobs & Careers', group: 'General Knowledge', color: '#659BFF', sortOrder: 25,
    description: 'Professions, trades, and specialized vocations.',
    questions: [
      { prompt: 'Name a profession that wears a uniform', hint: 'Public service, medical, or travel', difficulty: 'easy', common: ['police officer', 'doctor', 'nurse', 'pilot', 'firefighter'], rare: ['sommelier', 'beefeater', 'astronaut', 'park ranger', 'referee'] },
    ],
  },

  // Entertainment
  {
    slug: 'animated-movies', name: 'Animated Movies', group: 'Entertainment', color: '#9B7BFF', sortOrder: 30,
    description: 'Pixar, DreamWorks, Disney, and international animation.',
    questions: [
      { prompt: 'Name an animated movie with talking animals', hint: 'Any animation studio', difficulty: 'easy', common: ['lion king', 'zootopia', 'finding nemo', 'shrek', 'madagascar'], rare: ['fantastic mr fox', 'watership down', 'rango', 'wolfwalkers'] },
    ],
  },
  {
    slug: 'anime', name: 'Anime & Manga', group: 'Entertainment', color: '#9B7BFF', sortOrder: 31,
    description: 'Shonen classics, mecha, slice-of-life, and manga hits.',
    questions: [
      { prompt: 'Name an anime series', hint: 'Classic or modern Japanese animation', difficulty: 'easy', common: ['naruto', 'one piece', 'dragon ball', 'attack on titan', 'demon slayer'], rare: ['mushishi', 'monster', 'paranoia agent', 'ping pong the animation', 'odd taxi'] },
    ],
  },
  {
    slug: 'gaming-characters', name: 'Gaming Characters', group: 'Entertainment', color: '#9B7BFF', sortOrder: 32,
    description: 'Heroes, sidekicks, and iconic villains from video games.',
    questions: [
      { prompt: 'Name a playable Super Smash Bros character', hint: 'Any entry in the series', difficulty: 'medium', common: ['mario', 'pikachu', 'link', 'kirby', 'sonic'], rare: ['mr game and watch', 'ice climbers', 'shulk', 'terry', 'duck hunt'] },
    ],
  },
  {
    slug: 'books-literature', name: 'Books & Literature', group: 'Entertainment', color: '#9B7BFF', sortOrder: 33,
    description: 'Novels, sci-fi epics, mysteries, and literary classics.',
    questions: [
      { prompt: 'Name a famous book or novel', hint: 'Fiction or non-fiction', difficulty: 'easy', common: ['harry potter', '1984', 'the great gatsby', 'to kill a mockingbird', 'dune'], rare: ['house of leaves', 'piranesi', 'the name of the wind', 'solaris'] },
    ],
  },
  {
    slug: 'fictional-characters', name: 'Fictional Characters', group: 'Entertainment', color: '#9B7BFF', sortOrder: 34,
    description: 'Beloved protagonists, wizards, robots, and sidekicks.',
    questions: [
      { prompt: 'Name a fictional robot or AI', hint: 'Film, TV, books, or games', difficulty: 'medium', common: ['r2-d2', 'wall-e', 'terminator', 'optimus prime', 'c-3po'], rare: ['hal 9000', 'glados', 'marvin', 'data', 'cortana', 'baymax'] },
    ],
  },
  {
    slug: 'music-artists', name: 'Artists & Bands', group: 'Entertainment', color: '#9B7BFF', sortOrder: 35,
    description: 'Solo legends, rock bands, pop stars, and indie icons.',
    questions: [
      { prompt: 'Name a solo music artist known by one name', hint: 'Mononyms like Adele or Prince', difficulty: 'easy', common: ['beyonce', 'adele', 'madonna', 'prince', 'drake', 'rihanna'], rare: ['bjork', 'enya', 'sade', 'lorde', 'mitski', 'beck', 'cher'] },
    ],
  },
  {
    slug: 'internet-culture', name: 'Internet Culture', group: 'Entertainment', color: '#9B7BFF', sortOrder: 36,
    description: 'Viral trends, creators, gaming lore, and web history.',
    questions: [
      { prompt: 'Name a famous website or web app', hint: 'Current or historic', difficulty: 'easy', common: ['google', 'youtube', 'wikipedia', 'amazon', 'reddit'], rare: ['neopets', 'newgrounds', 'internet archive', 'wolfram alpha', 'geocities'] },
    ],
  },

  // Science & Nature
  {
    slug: 'space-astronomy', name: 'Space & Astronomy', group: 'Science & Nature', color: '#72E5FF', sortOrder: 40,
    description: 'Stars, nebulae, space missions, and cosmic phenomena.',
    questions: [
      { prompt: 'Name a famous star or constellation', hint: 'Visible in the night sky', difficulty: 'medium', common: ['sun', 'polaris', 'orion', 'sirius', 'big dipper'], rare: ['betelgeuse', 'rigel', 'antares', 'cassiopeia', 'aldebaran', 'proxima centauri'] },
    ],
  },
  {
    slug: 'chemistry', name: 'Chemistry', group: 'Science & Nature', color: '#72E5FF', sortOrder: 41,
    description: 'Elements, compounds, reactions, and molecules.',
    questions: [
      { prompt: 'Name a metal on the periodic table', hint: 'Alkali, transition, or rare earth', difficulty: 'easy', common: ['gold', 'silver', 'iron', 'copper', 'aluminum'], rare: ['osmium', 'tungsten', 'gallium', 'palladium', 'rhodium', 'neodymium'] },
    ],
  },
  {
    slug: 'physics', name: 'Physics', group: 'Science & Nature', color: '#72E5FF', sortOrder: 42,
    description: 'Forces, particles, laws of motion, and optics.',
    questions: [
      { prompt: 'Name a branch or concept in physics', hint: 'Classical, quantum, or astrophysics', difficulty: 'medium', common: ['gravity', 'magnetism', 'electricity', 'thermodynamics'], rare: ['entropy', 'superconductivity', 'quantum entanglement', 'refraction'] },
    ],
  },
  {
    slug: 'biology', name: 'Biology', group: 'Science & Nature', color: '#72E5FF', sortOrder: 43,
    description: 'Ecosystems, genetics, microbes, and living organisms.',
    questions: [
      { prompt: 'Name a type of insect', hint: 'Six-legged arthropods', difficulty: 'easy', common: ['ant', 'bee', 'butterfly', 'mosquito', 'beetle'], rare: ['praying mantis', 'cicada', 'earwig', 'katydid', 'atlas moth', 'weevil'] },
    ],
  },
  {
    slug: 'dinosaurs', name: 'Dinosaurs & Fossils', group: 'Science & Nature', color: '#72E5FF', sortOrder: 44,
    description: 'Mesozoic giants, raptors, and ancient reptiles.',
    questions: [
      { prompt: 'Name a dinosaur', hint: 'Triassic, Jurassic, or Cretaceous', difficulty: 'easy', common: ['tyrannosaurus rex', 'triceratops', 'velociraptor', 'stegosaurus', 'brachiosaurus'], rare: ['ankylosaurus', 'spinosaurus', 'parasaurolophus', 'therizinosaurus', 'carnotaurus'] },
    ],
  },
  {
    slug: 'human-body', name: 'Human Body', group: 'Science & Nature', color: '#72E5FF', sortOrder: 45,
    description: 'Organs, muscles, bones, and human physiology.',
    questions: [
      { prompt: 'Name an internal organ in the human body', hint: 'Major or minor organs', difficulty: 'easy', common: ['heart', 'brain', 'lungs', 'liver', 'stomach', 'kidney'], rare: ['spleen', 'pancreas', 'gallbladder', 'thymus', 'thyroid', 'appendix'] },
    ],
  },
  {
    slug: 'plants-botany', name: 'Plants & Botany', group: 'Science & Nature', color: '#72E5FF', sortOrder: 46,
    description: 'Houseplants, herbs, cacti, and botanical wonders.',
    questions: [
      { prompt: 'Name a popular houseplant', hint: 'Indoor foliage or succulents', difficulty: 'medium', common: ['cactus', 'aloe vera', 'fern', 'succulent', 'orchid'], rare: ['monstera', 'pothos', 'snake plant', 'calathea', 'string of pearls', 'fiddle leaf fig'] },
    ],
  },
  {
    slug: 'weather-climate', name: 'Weather & Climate', group: 'Science & Nature', color: '#72E5FF', sortOrder: 47,
    description: 'Storms, clouds, winds, and atmospheric phenomena.',
    questions: [
      { prompt: 'Name a natural disaster or extreme weather event', hint: 'Meteorological or geological', difficulty: 'easy', common: ['earthquake', 'tornado', 'hurricane', 'tsunami', 'volcano', 'flood'], rare: ['derecho', 'lahar', 'avalanche', 'sinkhole', 'haboob', 'blizzard'] },
    ],
  },

  // Geography
  {
    slug: 'countries', name: 'Countries', group: 'Geography', color: '#4CE0B3', sortOrder: 50,
    description: 'Sovereign nations across every continent.',
    questions: [
      { prompt: 'Name a country in Asia', hint: 'East, South, Southeast, Central, or West Asia', difficulty: 'easy', common: ['china', 'japan', 'india', 'south korea', 'thailand'], rare: ['bhutan', 'kyrgyzstan', 'brunei', 'timor-leste', 'laos', 'oman'] },
    ],
  },
  {
    slug: 'capital-cities', name: 'Capital Cities', group: 'Geography', color: '#4CE0B3', sortOrder: 51,
    description: 'World capitals from Paris to Thimphu.',
    questions: [
      { prompt: 'Name a European capital city', hint: 'National capitals in Europe', difficulty: 'easy', common: ['paris', 'london', 'rome', 'berlin', 'madrid'], rare: ['ljubljana', 'tallinn', 'vaduz', 'valletta', 'chisinau', 'podgorica'] },
    ],
  },
  {
    slug: 'world-cities', name: 'World Cities', group: 'Geography', color: '#4CE0B3', sortOrder: 52,
    description: 'Metropolises, coastal hubs, and historic towns.',
    questions: [
      { prompt: 'Name a major city that is NOT a national capital', hint: 'Famous non-capital cities', difficulty: 'medium', common: ['new york', 'los angeles', 'sydney', 'toronto', 'barcelona', 'dubai'], rare: ['osaka', 'lyon', 'krakow', 'valparaiso', 'bergen', 'fukuoka'] },
    ],
  },
  {
    slug: 'landmarks', name: 'Landmarks & Wonders', group: 'Geography', color: '#4CE0B3', sortOrder: 53,
    description: 'Monuments, bridges, towers, and natural wonders.',
    questions: [
      { prompt: 'Name a famous world landmark', hint: 'Man-made or natural icons', difficulty: 'easy', common: ['eiffel tower', 'statue of liberty', 'taj mahal', 'colosseum', 'big ben'], rare: ['angkor wat', 'neuschwanstein castle', 'hagia sophia', 'sagrada familia', 'petra'] },
    ],
  },
  {
    slug: 'rivers-mountains', name: 'Rivers, Mountains & Islands', group: 'Geography', color: '#4CE0B3', sortOrder: 54,
    description: 'Peaks, waterways, archipelagos, and seas.',
    questions: [
      { prompt: 'Name a famous island (not a continent)', hint: 'Large or small islands worldwide', difficulty: 'medium', common: ['hawaii', 'greenland', 'madagascar', 'iceland', 'cuba'], rare: ['sardinia', 'corsica', 'tasmania', 'socotra', 'zanzibar', 'borneo'] },
    ],
  },

  // Food & Drink
  {
    slug: 'desserts-sweets', name: 'Desserts & Candy', group: 'Food & Drink', color: '#FFD466', sortOrder: 60,
    description: 'Cakes, pastries, chocolates, and sweet treats.',
    questions: [
      { prompt: 'Name an ice cream flavor', hint: 'Classic or creative scoop', difficulty: 'easy', common: ['vanilla', 'chocolate', 'strawberry', 'mint chocolate chip', 'cookies and cream'], rare: ['ube', 'black sesame', 'pistachio', 'matcha', 'spumoni', 'stracciatella'] },
    ],
  },
  {
    slug: 'drinks-beverages', name: 'Drinks & Beverages', group: 'Food & Drink', color: '#FFD466', sortOrder: 61,
    description: 'Teas, coffees, sodas, smoothies, and global drinks.',
    questions: [
      { prompt: 'Name a hot or cold beverage', hint: 'Any non-alcoholic or traditional drink', difficulty: 'easy', common: ['water', 'coffee', 'tea', 'orange juice', 'milk', 'soda'], rare: ['horchata', 'yerba mate', 'lassi', 'kombucha', 'chai', 'rooibos'] },
    ],
  },
  {
    slug: 'fruits-vegetables', name: 'Fruits & Vegetables', group: 'Food & Drink', color: '#FFD466', sortOrder: 62,
    description: 'Produce from orchards, gardens, and tropical markets.',
    questions: [
      { prompt: 'Name a vegetable', hint: 'Roots, greens, gourds, or stems', difficulty: 'easy', common: ['carrot', 'broccoli', 'potato', 'spinach', 'onion', 'lettuce'], rare: ['kohlrabi', 'romanesco', 'jicama', 'fennel', 'artichoke', 'bok choy'] },
    ],
  },
  {
    slug: 'restaurants-cuisine', name: 'Restaurants & World Cuisine', group: 'Food & Drink', color: '#FFD466', sortOrder: 63,
    description: 'Global dishes, street food, and restaurant chains.',
    questions: [
      { prompt: 'Name a fast-food or restaurant chain', hint: 'Burgers, coffee, pizza, or global chains', difficulty: 'easy', common: ['mcdonalds', 'burger king', 'wendys', 'subway', 'taco bell', 'kfc'], rare: ['jollibee', 'culvers', 'nandos', 'whataburger', 'bojangles', 'raising canes'] },
    ],
  },

  // Sports
  {
    slug: 'athletes-teams', name: 'Athletes & Teams', group: 'Sports', color: '#FF8A65', sortOrder: 70,
    description: 'Legendary players, clubs, and franchises.',
    questions: [
      { prompt: 'Name a famous athlete from any sport', hint: 'Active or retired legends', difficulty: 'easy', common: ['michael jordan', 'lebron james', 'lionel messi', 'cristiano ronaldo', 'serena williams'], rare: ['simone biles', 'shohei ohtani', 'magnus carlsen', 'ayrton senna', 'nadiya comaneci'] },
    ],
  },
  {
    slug: 'championships', name: 'Championships & Events', group: 'Sports', color: '#FF8A65', sortOrder: 71,
    description: 'World Cups, Grand Slams, and major tournaments.',
    questions: [
      { prompt: 'Name a major annual or quadrennial sporting event', hint: 'Cups, tours, slams, or finals', difficulty: 'medium', common: ['super bowl', 'world cup', 'olympics', 'wimbledon', 'world series'], rare: ['tour de france', 'le mans', 'ryder cup', 'iditarod', 'masters tournament'] },
    ],
  },

  // History
  {
    slug: 'historical-figures', name: 'Historical Figures', group: 'History', color: '#D47BFF', sortOrder: 80,
    description: 'Leaders, explorers, philosophers, and pioneers.',
    questions: [
      { prompt: 'Name a famous explorer from history', hint: 'Sea, land, polar, or space', difficulty: 'medium', common: ['christopher columbus', 'marco polo', 'neil armstrong', 'ferdinand magellan'], rare: ['roald amundsen', 'ernest shackleton', 'zheng he', 'ibn battuta', 'amelia earhart'] },
    ],
  },
  {
    slug: 'empires-events', name: 'Empires & Historical Events', group: 'History', color: '#D47BFF', sortOrder: 81,
    description: 'Dynasties, revolutions, and turning points.',
    questions: [
      { prompt: 'Name a historical empire or dynasty', hint: 'Ancient through modern eras', difficulty: 'medium', common: ['roman empire', 'british empire', 'ottoman empire', 'mongol empire'], rare: ['byzantine empire', 'mali empire', 'inca empire', 'gupta empire', 'ming dynasty'] },
    ],
  },

  // Technology
  {
    slug: 'ai-software', name: 'AI & Software', group: 'Technology', color: '#659BFF', sortOrder: 90,
    description: 'Apps, cloud tools, AI models, and developer platforms.',
    questions: [
      { prompt: 'Name a major technology company', hint: 'Hardware, cloud, AI, or software', difficulty: 'easy', common: ['apple', 'google', 'microsoft', 'amazon', 'meta', 'nvidia'], rare: ['asml', 'cloudflare', 'databricks', 'tsmc', 'stripe', 'palantir'] },
    ],
  },
  {
    slug: 'computer-hardware', name: 'Hardware & Electronics', group: 'Technology', color: '#659BFF', sortOrder: 91,
    description: 'Chips, peripherals, connectors, and gadgets.',
    questions: [
      { prompt: 'Name a cable or connector type', hint: 'Audio, video, power, or data ports', difficulty: 'medium', common: ['usb', 'hdmi', 'usb-c', 'ethernet', 'aux', 'lightning'], rare: ['displayport', 'thunderbolt', 'xlr', 'sata', 'vga', 'firewire', 'toslink'] },
    ],
  },

  // Special Packs
  {
    slug: 'hard-mode-pack', name: 'Hard Mode', group: 'Special Packs', color: '#FF6B8A', sortOrder: 100,
    description: 'Challenging prompts built for trivia veterans.',
    questions: [
      { prompt: 'Name a Nobel Prize category or laureate', hint: 'Physics, Chemistry, Peace, Literature, etc.', difficulty: 'hard', common: ['peace', 'physics', 'chemistry', 'albert einstein', 'marie curie'], rare: ['richard feynman', 'kofi annan', 'malala yousafzai', 'linus pauling', 'subrahmanyan chandrasekhar'] },
    ],
  },
  {
    slug: 'expert-knowledge', name: 'Expert Knowledge', group: 'Special Packs', color: '#FF6B8A', sortOrder: 101,
    description: 'Deep cuts, niche facts, and specialist trivia.',
    questions: [
      { prompt: 'Name an architectural style', hint: 'Classical, medieval, or modern design', difficulty: 'niche', common: ['gothic', 'modern', 'victorian', 'art deco', 'baroque'], rare: ['brutalist', 'bauhaus', 'rococo', 'romanesque', 'neoclassical', 'deconstructivism'] },
    ],
  },
  {
    slug: 'unusual-answers', name: 'Unusual Answers', group: 'Special Packs', color: '#9B7BFF', sortOrder: 102,
    description: 'Lateral-thinking prompts where weirdness wins.',
    questions: [
      { prompt: 'Name something that comes in pairs', hint: 'Clothing, anatomy, tools, or idioms', difficulty: 'easy', common: ['shoes', 'socks', 'gloves', 'eyes', 'ears'], rare: ['chopsticks', 'dice', 'twins', 'bookends', 'cufflinks', 'earrings'] },
    ],
  },
  {
    slug: 'family-trivia', name: 'Family Trivia', group: 'Special Packs', color: '#72E5FF', sortOrder: 103,
    description: 'Fun, accessible prompts for all ages together.',
    questions: [
      { prompt: 'Name something you pack for a beach vacation', hint: 'Sun, sand, and water gear', difficulty: 'easy', common: ['towel', 'sunscreen', 'swimsuit', 'sunglasses', 'flip flops'], rare: ['snorkel', 'boogie board', 'parasol', 'aloe gel', 'waterproof pouch'] },
    ],
  },
  {
    slug: 'school-friendly', name: 'School Friendly', group: 'Special Packs', color: '#4CE0B3', sortOrder: 104,
    description: 'Classroom-safe learning prompts across subjects.',
    questions: [
      { prompt: 'Name a geometric shape', hint: '2D polygons or 3D solids', difficulty: 'easy', common: ['circle', 'square', 'triangle', 'rectangle', 'star'], rare: ['dodecahedron', 'trapezoid', 'rhombus', 'icosahedron', 'torus', 'heptagon'] },
    ],
  },
];

export function getGroupForCategorySlug(slug: string): string {
  if (slug.startsWith('custom-')) return 'Custom Packs';
  if (CATEGORY_GROUP_MAP[slug]) return CATEGORY_GROUP_MAP[slug];
  const found = EXPANDED_TOPICS.find((t) => t.slug === slug);
  return found?.group ?? 'More Themes';
}

export function seedExpandedTopics(): void {
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO question_categories (id, slug, name, description, icon, color, is_enabled, sort_order)
    VALUES (?, ?, ?, ?, 'sparkles', ?, 1, ?)
  `);
  const insertQ = db.prepare(`
    INSERT INTO questions (id, category_id, prompt, hint, rules_note, difficulty, tags, is_enabled, family_friendly, sample_common_answers, sample_rare_answers)
    VALUES (?, ?, ?, ?, '', ?, ?, 1, 1, ?, ?)
  `);

  for (const topic of EXPANDED_TOPICS) {
    insertCat.run(uuid(), topic.slug, topic.name, topic.description, topic.color, topic.sortOrder);
    const catRow = db.prepare(`SELECT id FROM question_categories WHERE slug = ?`).get(topic.slug) as { id: string } | undefined;
    if (!catRow) continue;

    for (const q of topic.questions) {
      const exists = db
        .prepare(`SELECT id FROM questions WHERE lower(trim(prompt)) = lower(?) AND deleted_at IS NULL`)
        .get(q.prompt);
      if (exists) continue;
      insertQ.run(
        uuid(),
        catRow.id,
        q.prompt,
        q.hint,
        q.difficulty,
        JSON.stringify([topic.slug, topic.group.toLowerCase()]),
        JSON.stringify(q.common),
        JSON.stringify(q.rare)
      );
    }
  }
}
