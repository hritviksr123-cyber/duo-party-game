// Strict Answer Validation, Gibberish Detection, Family-Friendly Filter, & Domain Relevance Engine

const KEYBOARD_SMASH_SUBSTRINGS = [
  'qwerty', 'wertyu', 'ertyui', 'rtyuio', 'tyuiop',
  'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl',
  'zxcv', 'xcvb', 'cvbn', 'vbnm',
  'qazw', 'wsxe', 'edcr', 'rfvt', 'tgby',
  'fdsa', 'rewq', 'vcxz', 'lkjh', 'poiu',
  '1234', '2345', '3456', '4567', '5678', '6789',
  'abcd', 'bcde', 'cdef', 'defg', 'xyzabc', 'abcdef',
];

const IMPOSSIBLE_BIGRAMS = [
  'qj', 'jq', 'qx', 'xq', 'qz', 'zq', 'jx', 'xj', 'jz', 'zj',
  'vq', 'qv', 'vx', 'xv', 'wx', 'xw', 'zx', 'xz', 'bx', 'fx',
  'gx', 'hx', 'kx', 'mx', 'px', 'tx', 'vb', 'vf', 'vg', 'vh',
  'vj', 'vk', 'vm', 'vp', 'vw', 'vz', 'fq', 'gq', 'hq', 'kq',
  'pq', 'tq', 'wq', 'mq',
];

const GENERIC_NON_ANSWERS = new Set([
  'idk', 'none', 'nothing', 'anything', 'something', 'everything', 'whatever',
  'test', 'testing', 'hello', 'hi', 'hey', 'lol', 'lmao', 'bruh', 'nah', 'nope',
  'yes', 'no', 'maybe', 'idk man', 'no idea', 'random', 'stuff', 'thing', 'things',
  'word', 'words', 'answer', 'answers', 'question', 'prompt', 'null', 'undefined',
  'true', 'false', 'spam', 'gibberish', 'asdfghjk', 'qwerty123', 'blah', 'blahblah',
]);

const PROFANITY_LIST = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'pussy', 'slut',
  'whore', 'nigger', 'faggot', 'retard', 'porn', 'hentai', 'cocaine', 'heroin', 'meth',
];

const ALLOWED_ALPHANUMERIC = new Set([
  'ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'n64', 'f1', '3d', '2d', '7up', 'c4', 'b52',
  '30 rock', '100 grand', 'hal 9000', 'babylon 5', 'apollo 11', 'apollo 13',
  'take 5', 'mp3', 'mp4', 'turbografx-16', '2001 a space odyssey', 'model 3',
  'model s', 'model x', 'model y', '911', 'm3', 'a4', 'i8', 'id4', 'ev6', 'rx7',
  'g35', 'x5', 'q7', 'c63', 'gt40', 'r34', 's2000', 'f150', 'crv', 'rav4',
]);

export const DOMAIN_KNOWLEDGE: Record<string, Set<string>> = {
  cars: new Set([
    'toyota', 'ford', 'honda', 'bmw', 'mercedes-benz', 'mercedes', 'audi', 'volkswagen', 'vw',
    'chevrolet', 'chevy', 'nissan', 'hyundai', 'kia', 'subaru', 'mazda', 'volvo', 'tesla',
    'porsche', 'ferrari', 'lamborghini', 'maserati', 'alfa romeo', 'fiat', 'jeep', 'dodge',
    'chrysler', 'cadillac', 'buick', 'gmc', 'lincoln', 'lexus', 'infiniti', 'acura', 'genesis',
    'jaguar', 'land rover', 'mini', 'bentley', 'rolls-royce', 'rolls royce', 'aston martin',
    'mclaren', 'bugatti', 'pagani', 'koenigsegg', 'lotus', 'peugeot', 'renault', 'citroen',
    'opel', 'vauxhall', 'skoda', 'seat', 'cupra', 'dacia', 'saab', 'lancia', 'abarth',
    'mitsubishi', 'suzuki', 'isuzu', 'daihatsu', 'ram', 'hummer', 'pontiac', 'oldsmobile',
    'saturn', 'plymouth', 'mercury', 'scion', 'delorean', 'rivian', 'lucid', 'lucid motors',
    'polestar', 'rimac', 'spyker', 'wiesmann', 'donkervoort', 'zenvo', 'caterham', 'morgan',
    'tvr', 'noble', 'ariel', 'ginetta', 'pininfarina', 'byd', 'nio', 'geely', 'chery', 'xpeng',
    'vinfast', 'tata', 'mahindra', 'maruti', 'proton', 'perodua', 'holden', 'lada', 'tatra',
    'trabant', 'yugo', 'studebaker', 'packard', 'duesenberg', 'hudson', 'nash', 'amc', 'datsun',
    'maybach', 'smart', 'fisker', 'karma', 'hennessey', 'saleen', 'shelby', 'alpine', 'mg',
    'rover', 'triumph', 'daimler', 'ssangyong', 'gumpert', 'vector', 'venturi', 'de tomaso',
    'mitsuoka', 'hino', 'ds', 'brabus', 'alpina', 'ruf', 'singer', 'zagato', 'wartburg',
  ]),
  food: new Set([
    'pizza', 'burger', 'hamburger', 'pasta', 'sushi', 'taco', 'burrito', 'steak', 'chicken',
    'salad', 'soup', 'sandwich', 'bread', 'rice', 'noodles', 'ramen', 'curry', 'lasagna',
    'spaghetti', 'macaroni', 'cheese', 'cheddar', 'mozzarella', 'parmesan', 'brie', 'gouda',
    'cake', 'pie', 'cookie', 'brownie', 'ice cream', 'chocolate', 'donut', 'pancake', 'waffle',
    'bacon', 'egg', 'eggs', 'toast', 'cereal', 'oatmeal', 'yogurt', 'butter', 'milk', 'coffee',
    'tea', 'juice', 'soda', 'water', 'beer', 'wine', 'apple', 'banana', 'orange', 'strawberry',
    'grape', 'watermelon', 'mango', 'pineapple', 'peach', 'pear', 'cherry', 'lemon', 'lime',
    'kiwi', 'plum', 'fig', 'lychee', 'rambutan', 'durian', 'mangosteen', 'papaya', 'guava',
    'carrot', 'broccoli', 'spinach', 'potato', 'tomato', 'onion', 'garlic', 'pepper', 'salt',
    'basil', 'oregano', 'cinnamon', 'saffron', 'tiramisu', 'gelato', 'macaron', 'churros',
    'baklava', 'mochi', 'kimchi', 'sauerkraut', 'kombucha', 'natto', 'tempeh', 'miso', 'kefir',
    'fries', 'hot dog', 'popcorn', 'pretzel', 'chips', 'candy', 'snickers', 'kit kat', 'twix',
  ]),
  animals: new Set([
    'dog', 'cat', 'lion', 'tiger', 'elephant', 'bear', 'horse', 'cow', 'pig', 'sheep', 'goat',
    'bird', 'eagle', 'owl', 'penguin', 'ostrich', 'emu', 'kiwi', 'dodo', 'cassowary', 'kakapo',
    'chicken', 'duck', 'goose', 'turkey', 'parrot', 'flamingo', 'crow', 'raven', 'sparrow',
    'whale', 'shark', 'dolphin', 'octopus', 'squid', 'jellyfish', 'crab', 'lobster', 'fish',
    'salmon', 'tuna', 'goldfish', 'seahorse', 'starfish', 'seal', 'walrus', 'otter', 'narwhal',
    'monkey', 'ape', 'gorilla', 'chimpanzee', 'orangutan', 'lemur', 'sloth', 'koala', 'kangaroo',
    'wombat', 'platypus', 'echidna', 'panda', 'zebra', 'giraffe', 'hippopotamus', 'rhinoceros',
    'fox', 'wolf', 'deer', 'moose', 'elk', 'rabbit', 'hare', 'squirrel', 'raccoon', 'skunk',
    'badger', 'beaver', 'hedgehog', 'bat', 'mouse', 'rat', 'hamster', 'capybara', 'chinchilla',
    'snake', 'cobra', 'rattlesnake', 'python', 'lizard', 'chameleon', 'iguana', 'gecko',
    'crocodile', 'alligator', 'turtle', 'tortoise', 'frog', 'toad', 'salamander', 'axolotl',
    'bee', 'ant', 'spider', 'scorpion', 'butterfly', 'moth', 'beetle', 'firefly', 'mosquito',
    'pangolin', 'okapi', 'quokka', 'saiga antelope', 'tardigrade', 'aye-aye', 'shoebill',
    'coelacanth', 'goblin shark', 'vampire squid', 'yeti crab', 'colugo', 'kinkajou', 'tapir',
  ]),
  geography: new Set([
    'united states', 'canada', 'mexico', 'brazil', 'argentina', 'chile', 'peru', 'colombia',
    'france', 'germany', 'italy', 'spain', 'portugal', 'united kingdom', 'ireland', 'sweden',
    'norway', 'finland', 'denmark', 'iceland', 'switzerland', 'austria', 'belgium', 'netherlands',
    'poland', 'greece', 'turkey', 'russia', 'ukraine', 'croatia', 'slovenia', 'estonia', 'latvia',
    'lithuania', 'malta', 'luxembourg', 'andorra', 'liechtenstein', 'san marino', 'monaco',
    'china', 'japan', 'south korea', 'india', 'thailand', 'vietnam', 'indonesia', 'philippines',
    'australia', 'new zealand', 'egypt', 'south africa', 'nigeria', 'kenya', 'morocco', 'ethiopia',
    'paris', 'london', 'tokyo', 'washington dc', 'rome', 'berlin', 'madrid', 'lisbon', 'athens',
    'reykjavik', 'oslo', 'stockholm', 'helsinki', 'cairo', 'nairobi', 'ottawa', 'canberra',
    'sahara', 'gobi', 'mojave', 'atacama', 'kalahari', 'nile', 'amazon', 'mississippi', 'danube',
    'thames', 'himalayas', 'andes', 'alps', 'rockies', 'pyrenees', 'urals', 'california', 'texas',
    'florida', 'new york', 'hawaii', 'alaska', 'tuvalu', 'nauru', 'palau', 'kiribati', 'suriname',
  ]),
  colors: new Set([
    'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'black', 'white', 'gray', 'grey',
    'brown', 'cyan', 'magenta', 'gold', 'silver', 'bronze', 'indigo', 'violet', 'maroon', 'navy',
    'teal', 'turquoise', 'aqua', 'coral', 'crimson', 'scarlet', 'burgundy', 'plum', 'lilac',
    'lavender', 'mint', 'olive', 'khaki', 'beige', 'tan', 'ivory', 'cream', 'peach', 'amber',
    'ochre', 'saffron', 'fuchsia', 'chartreuse', 'vermilion', 'viridian', 'cerulean', 'cobalt',
    'azure', 'auburn', 'mahogany', 'ebony', 'charcoal', 'slate', 'mauve', 'periwinkle', 'sepia',
  ]),
  sports: new Set([
    'soccer', 'football', 'american football', 'basketball', 'baseball', 'tennis', 'golf',
    'volleyball', 'hockey', 'ice hockey', 'field hockey', 'cricket', 'rugby', 'badminton',
    'ping pong', 'table tennis', 'pickleball', 'squash', 'lacrosse', 'bowling', 'boxing',
    'wrestling', 'mma', 'karate', 'judo', 'taekwondo', 'fencing', 'archery', 'swimming',
    'diving', 'surfing', 'rowing', 'kayaking', 'sailing', 'skiing', 'snowboarding', 'curling',
    'figure skating', 'speed skating', 'biathlon', 'luge', 'bobsled', 'skeleton', 'gymnastics',
    'track', 'cycling', 'triathlon', 'water polo', 'handball', 'padel', 'bocce', 'capoeira',
    'kendo', 'sumo', 'aikido', 'sepak takraw', 'jai alai',
  ]),
  tech: new Set([
    'python', 'javascript', 'typescript', 'java', 'c', 'c++', 'c#', 'go', 'rust', 'ruby', 'php',
    'swift', 'kotlin', 'scala', 'haskell', 'elixir', 'erlang', 'clojure', 'zig', 'ocaml', 'fortran',
    'cobol', 'lisp', 'prolog', 'lua', 'perl', 'r', 'sql', 'dart', 'julia', 'apl', 'assembly',
    'chrome', 'safari', 'firefox', 'edge', 'opera', 'brave', 'vivaldi', 'arc', 'lynx', 'tor browser',
    'windows', 'macos', 'linux', 'ubuntu', 'android', 'ios', 'arch linux', 'fedora', 'debian',
    'nixos', 'freebsd', 'alpine', 'gentoo', 'cpu', 'gpu', 'ram', 'ssd', 'nvme', 'motherboard',
    'http', 'https', 'tcp', 'udp', 'ssh', 'ftp', 'dns', 'bgp', 'quic', 'mqtt', 'smtp', 'imap',
  ]),
};

export function detectPromptDomain(prompt: string, categoryName?: string): string | null {
  const text = `${prompt} ${categoryName || ''}`.toLowerCase();
  if (/car\s*(brand|maker|manufacturer|company)|automaker|vehicle\s*brand/.test(text)) return 'cars';
  if (/\bcolor\b|\bcolour\b/.test(text)) return 'colors';
  if (/\banimal\b|\bmammal\b|\bbird\b|\bdog\b|\bcreature\b|\bvenomous\b|\bdeep ocean\b|\bnocturnal\b/.test(text)) return 'animals';
  if (/\bfruit\b|\bcheese\b|\bpizza\b|\bdessert\b|\bspice\b|\bpasta\b|\bfood\b|\bfermented\b|\bvegetable\b|\bcandy\b|\bsnack\b|\bdrink\b|\bdish\b|\bcuisine\b/.test(text)) return 'food';
  if (/\bcountry\b|\bcapital\b|\bisland\b|\bstate\b|\bdesert\b|\briver\b|\bmountain\b|\bcity\b|\bcontinent\b|\bgeography\b/.test(text)) return 'geography';
  if (/\bsport\b|\bolympic\b|\bmartial art\b|\bathlete\b/.test(text)) return 'sports';
  if (/\bprogramming\b|\bweb browser\b|\boperating system\b|\bnetwork protocol\b|\bfile extension\b/.test(text)) return 'tech';
  return null;
}

export function isInappropriateContent(raw: string): boolean {
  const lower = raw.toLowerCase().replace(/[^a-z\s]/g, ' ');
  return PROFANITY_LIST.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower));
}

export function validateAnswerStructure(
  raw: string,
  prompt: string,
  canonical: string,
  knownShortTerms: Set<string>,
  familyFriendly = true
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return 'Empty answer.';
  if (trimmed.length > 80) return 'Answer is too long (must be a concise name or phrase).';
  if (!canonical) return 'Answer contains no recognizable letters or numbers.';

  if (familyFriendly && isInappropriateContent(trimmed)) {
    return 'Blocked by Family-Friendly content filter.';
  }

  // Reject generic filler / non-answers
  if (GENERIC_NON_ANSWERS.has(canonical)) {
    return `"${trimmed}" is not a real answer.`;
  }

  // Reject echoing the prompt itself
  const cleanPrompt = prompt.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  if (canonical.length >= 8 && cleanPrompt.includes(canonical) && canonical.split(' ').length >= 3) {
    return 'Cannot submit the question prompt itself.';
  }

  // Reject keyboard smash / sequential junk anywhere in the string
  const compact = canonical.replace(/[\s-]/g, '');
  if (KEYBOARD_SMASH_SUBSTRINGS.some((s) => compact.includes(s))) {
    return `"${trimmed}" appears to be random keyboard gibberish.`;
  }

  // Reject repeated characters like "aaaa" or "zzzz"
  if (/(.)\1{3,}/i.test(compact)) {
    return `"${trimmed}" appears to be keyboard spam.`;
  }

  // Reject mixed letters + digits unless it's a recognized alphanumeric term
  if (/[a-z]/.test(compact) && /\d/.test(compact) && !ALLOWED_ALPHANUMERIC.has(canonical) && !ALLOWED_ALPHANUMERIC.has(compact)) {
    if (!/(year|model|movie|game|version|console|code|port|element)/i.test(prompt)) {
      return `"${trimmed}" is not a recognized real-world name.`;
    }
  }

  // Reject purely numeric unless prompt expects numbers
  if (/^\d+$/.test(compact) && !/(year|port|number|age|date)/i.test(prompt)) {
    return 'A descriptive name is required rather than just numbers.';
  }

  // Very short strings
  if (compact.length <= 2 && !knownShortTerms.has(canonical)) {
    return `"${trimmed}" is too short or unrecognized.`;
  }

  // Check each token for gibberish consonant soup or impossible letter combinations
  const words = canonical.split(/\s+/).filter(Boolean);
  for (const w of words) {
    const alpha = w.replace(/[^a-z]/g, '');
    if (alpha.length >= 4 && !knownShortTerms.has(alpha)) {
      const vowels = (alpha.match(/[aeiouy]/g) || []).length;
      if (vowels === 0) {
        return `"${trimmed}" appears to be gibberish (no vowels).`;
      }
      if (alpha.length >= 6 && vowels / alpha.length < 0.16) {
        return `"${trimmed}" does not look like a valid word or name.`;
      }
      if (IMPOSSIBLE_BIGRAMS.some((bg) => alpha.includes(bg))) {
        return `"${trimmed}" appears to be random gibberish.`;
      }
      // 5+ consecutive consonants without common digraphs
      const stripped = alpha.replace(/(sch|str|spr|spl|scr|thr|chr|ght|tch|nch|rch|rth|nth|rst|ngth|sh|ch|th|ph|wh|ck|ng)/g, 'a');
      if (/[bcdfghjklmnpqrstvwxz]{4,}/i.test(stripped)) {
        return `"${trimmed}" appears to be gibberish.`;
      }
    }
  }

  // Prompt-specific hard constraints
  const lower = trimmed.toLowerCase();
  if (/does not contain the letter ["']?e["']?/i.test(prompt) && /e/i.test(lower)) {
    return 'Violates prompt rule: answer cannot contain the letter "E".';
  }
  if (/one[- ]word/i.test(prompt) && trimmed.split(/\s+/).length > 1) {
    return 'Violates prompt rule: must be a single word.';
  }
  const startsMatch = prompt.match(/starts with ["']?([a-z])["']?/i);
  if (startsMatch && !lower.startsWith(startsMatch[1].toLowerCase())) {
    return `Violates prompt rule: must start with "${startsMatch[1].toUpperCase()}".`;
  }

  return null;
}

export function checkCrossDomainMismatch(
  canonical: string,
  promptDomain: string | null,
  prompt: string
): { status: 'domain_match' | 'cross_domain_reject' | 'neutral'; reason?: string } {
  if (!promptDomain) return { status: 'neutral' };

  const targetSet = DOMAIN_KNOWLEDGE[promptDomain];
  if (targetSet && targetSet.has(canonical)) {
    return { status: 'domain_match' };
  }

  // If the answer clearly belongs to a DIFFERENT known domain (e.g. "Pizza" on "Name a car brand") -> REJECT!
  for (const [otherDomain, otherSet] of Object.entries(DOMAIN_KNOWLEDGE)) {
    if (otherDomain === promptDomain) continue;
    // Allow minor overlaps (e.g. "jaguar" is both a car and an animal — already caught by targetSet above!)
    if (otherSet.has(canonical)) {
      return {
        status: 'cross_domain_reject',
        reason: `"${canonical}" is not a valid answer for "${prompt}" (unrelated category: ${otherDomain}).`,
      };
    }
  }

  // For strictly defined domains like cars & colors, reject common everyday unrelated nouns
  if (promptDomain === 'cars' && ['car', 'truck', 'vehicle', 'van', 'suv', 'bus', 'bike', 'wheel', 'engine', 'table', 'chair', 'house', 'book', 'phone', 'pencil', 'shoe', 'cloud', 'tree', 'rock', 'river', 'mountain'].includes(canonical)) {
    return {
      status: 'cross_domain_reject',
      reason: `"${canonical}" is not a car manufacturer.`,
    };
  }

  return { status: 'neutral' };
}
