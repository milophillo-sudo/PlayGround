// ---------------------------------------------------------------------------
// Sakura Scrap — game data: palettes, toon options, powers, personalities
// ---------------------------------------------------------------------------

export const BODY_COLORS = [
  { id: 'cream', hex: 0xfff2df, css: '#fff2df', name: 'Cream' },
  { id: 'snow', hex: 0xfffdf8, css: '#fffdf8', name: 'Snow' },
  { id: 'sakura', hex: 0xffd4e2, css: '#ffd4e2', name: 'Sakura' },
  { id: 'peach', hex: 0xffd8bb, css: '#ffd8bb', name: 'Peach' },
  { id: 'butter', hex: 0xffefb4, css: '#ffefb4', name: 'Butter' },
  { id: 'mint', hex: 0xccefdc, css: '#ccefdc', name: 'Mint' },
  { id: 'sky', hex: 0xcbe7ff, css: '#cbe7ff', name: 'Sky' },
  { id: 'lilac', hex: 0xe4d8ff, css: '#e4d8ff', name: 'Lilac' },
  { id: 'cocoa', hex: 0xd9b79b, css: '#d9b79b', name: 'Cocoa' },
  { id: 'matcha', hex: 0xe0f0c2, css: '#e0f0c2', name: 'Matcha' },
];

export const HAIR_COLORS = [
  { id: 'cherry', hex: 0xff9cbd, css: '#ff9cbd', name: 'Cherry' },
  { id: 'plum', hex: 0x6d4066, css: '#6d4066', name: 'Plum' },
  { id: 'honey', hex: 0xf5c665, css: '#f5c665', name: 'Honey' },
  { id: 'chestnut', hex: 0x9d6049, css: '#9d6049', name: 'Chestnut' },
  { id: 'sky', hex: 0x82c8ef, css: '#82c8ef', name: 'Sky' },
  { id: 'mint', hex: 0x86ddc4, css: '#86ddc4', name: 'Mint' },
  { id: 'silver', hex: 0xd8ddf0, css: '#d8ddf0', name: 'Silver' },
  { id: 'ink', hex: 0x3a3350, css: '#3a3350', name: 'Ink' },
  { id: 'lilac', hex: 0xb79be8, css: '#b79be8', name: 'Lilac' },
  { id: 'snow', hex: 0xfff4e2, css: '#fff4e2', name: 'Snow' },
];

export const OUTFIT_COLORS = [
  { id: 'sakura', hex: 0xffa9c6, css: '#ffa9c6', name: 'Sakura' },
  { id: 'crimson', hex: 0xe75d68, css: '#e75d68', name: 'Crimson' },
  { id: 'teal', hex: 0x4cc2b5, css: '#4cc2b5', name: 'Teal' },
  { id: 'navy', hex: 0x455d99, css: '#455d99', name: 'Navy' },
  { id: 'gold', hex: 0xf2c96b, css: '#f2c96b', name: 'Gold' },
  { id: 'lilac', hex: 0xa98ce2, css: '#a98ce2', name: 'Lilac' },
  { id: 'forest', hex: 0x70ad7c, css: '#70ad7c', name: 'Forest' },
  { id: 'ink', hex: 0x4b4159, css: '#4b4159', name: 'Ink' },
  { id: 'white', hex: 0xfff8f0, css: '#fff8f0', name: 'White' },
  { id: 'cocoa', hex: 0xab7457, css: '#ab7457', name: 'Cocoa' },
];

export const EYE_COLORS = [
  { id: 'rose', hex: 0xd45f86, css: '#d45f86', name: 'Rose' },
  { id: 'amber', hex: 0xd99a3e, css: '#d99a3e', name: 'Amber' },
  { id: 'sky', hex: 0x4f9fd4, css: '#4f9fd4', name: 'Sky' },
  { id: 'mint', hex: 0x49b394, css: '#49b394', name: 'Mint' },
  { id: 'violet', hex: 0x8d6cc9, css: '#8d6cc9', name: 'Violet' },
  { id: 'cocoa', hex: 0x7b4f3a, css: '#7b4f3a', name: 'Cocoa' },
];

export const HAIR_STYLES = [
  { id: 'bob', name: 'Soft Bob', icon: '🍡' },
  { id: 'twintails', name: 'Twin Tails', icon: '🎀' },
  { id: 'spiky', name: 'Spiky', icon: '⚡' },
  { id: 'long', name: 'Long Hime', icon: '🌸' },
  { id: 'bun', name: 'Dango Bun', icon: '🍥' },
];

export const EAR_OPTIONS = [
  { id: 'none', name: 'None', icon: '・' },
  { id: 'bunny', name: 'Bunny', icon: '🐰' },
  { id: 'cat', name: 'Cat', icon: '🐱' },
  { id: 'dog', name: 'Puppy', icon: '🐶' },
  { id: 'fox', name: 'Fox', icon: '🦊' },
  { id: 'bear', name: 'Bear', icon: '🐻' },
  { id: 'mouse', name: 'Mouse', icon: '🐭' },
  { id: 'horns', name: 'Oni Horns', icon: '😈' },
  { id: 'elf', name: 'Elf', icon: '🧝' },
];

export const HEADWEAR_OPTIONS = [
  { id: 'none', name: 'None', icon: '・' },
  { id: 'halo', name: 'Halo', icon: '😇' },
  { id: 'crown', name: 'Crown', icon: '👑' },
  { id: 'wizard', name: 'Wizard Hat', icon: '🧙' },
  { id: 'samurai', name: 'Kasa Hat', icon: '🎋' },
  { id: 'headband', name: 'Headband', icon: '🎐' },
  { id: 'flower', name: 'Flower Pin', icon: '🌺' },
  { id: 'beanie', name: 'Knit Cap', icon: '🧶' },
  { id: 'strawhat', name: 'Straw Hat', icon: '👒' },
  { id: 'ribbonbow', name: 'Big Ribbon', icon: '🎀' },
];

export const BACK_OPTIONS = [
  { id: 'none', name: 'None', icon: '・' },
  { id: 'cape', name: 'Hero Cape', icon: '🦸' },
  { id: 'angelwings', name: 'Angel Wings', icon: '🕊️' },
  { id: 'demonwings', name: 'Demon Wings', icon: '🦇' },
  { id: 'scarf', name: 'Long Scarf', icon: '🧣' },
  { id: 'satchel', name: 'Travel Bag', icon: '🎒' },
];

export const FACE_OPTIONS = [
  { id: 'none', name: 'None', icon: '・' },
  { id: 'glasses', name: 'Glasses', icon: '👓' },
  { id: 'shades', name: 'Shades', icon: '🕶️' },
  { id: 'monocle', name: 'Monocle', icon: '🧐' },
  { id: 'eyepatch', name: 'Eyepatch', icon: '🏴‍☠️' },
  { id: 'foxmask', name: 'Fox Mask', icon: '🎭' },
  { id: 'whiskers', name: 'Whiskers', icon: '😺' },
  { id: 'mustache', name: 'Mustache', icon: '🥸' },
];

export const OUTFIT_OPTIONS = [
  { id: 'default', name: 'Base Toon', icon: '🐣' },
  { id: 'dress', name: 'Sunday Dress', icon: '👗' },
  { id: 'medieval', name: 'Knight Tunic', icon: '⚔️' },
  { id: 'angelrobe', name: 'Angel Robe', icon: '😇' },
  { id: 'demonarmor', name: 'Oni Armor', icon: '🔥' },
  { id: 'hoodie', name: 'Furry Hoodie', icon: '🧸' },
  { id: 'ninja', name: 'Ninja Wrap', icon: '🥷' },
  { id: 'magical', name: 'Magical Frills', icon: '✨' },
];

export const PERSONALITIES = [
  {
    id: 'cheery', name: 'Cheery', icon: '🌞', mood: 'happy',
    blurb: 'Bouncy, friendly, always ready to play.',
    taunts: ['Let\'s have fun!', 'Yay, a fight!', 'Here I go!', 'Tee-hee!'],
  },
  {
    id: 'dreamy', name: 'Dreamy', icon: '🌙', mood: 'sleepy',
    blurb: 'Soft-spoken, sleepy, secretly strong.',
    taunts: ['Mmm... five more minutes.', 'So sleepy...', 'I\'ll try my best...', 'Aaah...'],
  },
  {
    id: 'mischief', name: 'Mischief', icon: '😼', mood: 'smug',
    blurb: 'Cheeky, quick, loves a good prank.',
    taunts: ['Too slow~', 'Hehe, gotcha!', 'Nya nya!', 'Catch me if you can!'],
  },
  {
    id: 'grumpy', name: 'Grumpy', icon: '😤', mood: 'grumpy',
    blurb: 'Small body, huge attitude.',
    taunts: ['Hmph.', 'You woke me up.', 'Don\'t hold back.', 'Tch.'],
  },
];

// One-tap coordinated looks. The fighter's name is deliberately left alone so
// players can keep their own character while trying a new fantasy.
export const THEME_SETS = [
  {
    id: 'sakura-angel', name: 'Sakura Angel', jp: '天使', icon: '🌸', css: '#ff9cbd',
    desc: 'Halo, angel robe and a petal cyclone.',
    set: {
      body: 'sakura', hair: 'cherry', eye: 'rose', outfitColor: 'sakura',
      hairStyle: 'twintails', ear: 'bunny', headwear: 'halo', back: 'angelwings',
      face: 'none', outfit: 'angelrobe', personality: 'cheery', power: 'angel',
    },
  },
  {
    id: 'shadow-oni', name: 'Shadow Oni', jp: '鬼', icon: '😈', css: '#a97bff',
    desc: 'Oni horns, demon wings and shadow step.',
    set: {
      body: 'cocoa', hair: 'ink', eye: 'amber', outfitColor: 'crimson',
      hairStyle: 'spiky', ear: 'horns', headwear: 'none', back: 'demonwings',
      face: 'shades', outfit: 'demonarmor', personality: 'mischief', power: 'shadow',
    },
  },
  {
    id: 'moon-ronin', name: 'Moon Ronin', jp: '浪人', icon: '🌙', css: '#8eb8ff',
    desc: 'Kasa hat, hero cape and a thunder strike.',
    set: {
      body: 'snow', hair: 'silver', eye: 'violet', outfitColor: 'navy',
      hairStyle: 'bob', ear: 'cat', headwear: 'samurai', back: 'cape',
      face: 'none', outfit: 'medieval', personality: 'grumpy', power: 'thunder',
    },
  },
  {
    id: 'frost-kitsune', name: 'Frost Kitsune', jp: '氷狐', icon: '❄️', css: '#8fe6ff',
    desc: 'Fox ears, long scarf and a frost bloom.',
    set: {
      body: 'snow', hair: 'sky', eye: 'sky', outfitColor: 'teal',
      hairStyle: 'long', ear: 'fox', headwear: 'none', back: 'scarf',
      face: 'whiskers', outfit: 'ninja', personality: 'dreamy', power: 'frost',
    },
  },
  {
    id: 'mochi-dream', name: 'Mochi Dream', jp: '夢', icon: '🍡', css: '#ffe0c2',
    desc: 'Bear ears, knit cap and a mochi meteor.',
    set: {
      body: 'butter', hair: 'honey', eye: 'cocoa', outfitColor: 'white',
      hairStyle: 'bun', ear: 'bear', headwear: 'beanie', back: 'satchel',
      face: 'none', outfit: 'hoodie', personality: 'dreamy', power: 'mochi',
    },
  },
  {
    id: 'festival-neko', name: 'Festival Neko', jp: '祭', icon: '🎐', css: '#ffcf6b',
    desc: 'Cat ears, headband, satchel and foxfire.',
    set: {
      body: 'peach', hair: 'plum', eye: 'amber', outfitColor: 'gold',
      hairStyle: 'bun', ear: 'cat', headwear: 'headband', back: 'satchel',
      face: 'whiskers', outfit: 'magical', personality: 'cheery', power: 'foxfire',
    },
  },
];

export const POWERS = [
  {
    id: 'foxfire', name: 'Foxfire Barrage', jp: 'KITSUNE BI', icon: '🦊',
    color: 0xff9a52, css: '#ff9a52', dark: '#c9622a',
    desc: 'Launch three homing spirit flames that chase your rival.',
    style: 'forward', duration: 1.05, tags: ['Homing', 'Ranged'], stats: [0.7, 0.9, 0.6],
  },
  {
    id: 'sakura', name: 'Petal Cyclone', jp: 'SAKURA FUUBU', icon: '🌸',
    color: 0xff8fbf, css: '#ff8fbf', dark: '#c45688',
    desc: 'Spin into a storm of petals. Hits all around and heals you.',
    style: 'spin', duration: 1.35, tags: ['Area', 'Heal'], stats: [0.8, 0.5, 0.5],
  },
  {
    id: 'thunder', name: 'Raijin Strike', jp: 'RAIJIN', icon: '⚡',
    color: 0xffd84d, css: '#ffd84d', dark: '#b98f16',
    desc: 'Call down a fat bolt of lightning on your rival. Zap!',
    style: 'raise', duration: 1.2, tags: ['Burst', 'Stun'], stats: [1.0, 0.8, 0.4],
  },
  {
    id: 'frost', name: 'Frost Bloom', jp: 'HYOURIN', icon: '❄️',
    color: 0x8fe6ff, css: '#8fe6ff', dark: '#3c93b8',
    desc: 'Send a wave of ice shards forward that chills and slows.',
    style: 'stomp', duration: 1.05, tags: ['Wave', 'Slow'], stats: [0.7, 0.8, 0.6],
  },
  {
    id: 'angel', name: 'Halo Blessing', jp: 'TENSHI', icon: '😇',
    color: 0xffe39a, css: '#ffe39a', dark: '#c49a37',
    desc: 'A warm halo bursts outward, damaging foes and healing you.',
    style: 'pray', duration: 1.25, tags: ['Heal', 'Area'], stats: [0.6, 0.5, 0.5],
  },
  {
    id: 'shadow', name: 'Shadow Step', jp: 'KAGE', icon: '🦇',
    color: 0xa97bff, css: '#a97bff', dark: '#6540a8',
    desc: 'Vanish, slash through your rival, and reappear behind them.',
    style: 'vanish', duration: 1.15, tags: ['Teleport', 'Burst'], stats: [0.9, 0.4, 0.8],
  },
  {
    id: 'mochi', name: 'Mochi Meteor', jp: 'MOCHI', icon: '🍡',
    color: 0xffe0c2, css: '#ffe0c2', dark: '#c8956b',
    desc: 'Rain giant sticky mochi on the arena. Squish!',
    style: 'dance', duration: 1.3, tags: ['Rain', 'Area'], stats: [0.8, 0.7, 0.4],
  },
  {
    id: 'star', name: 'Star Shower', jp: 'HOSHI', icon: '🌟',
    color: 0x8eb8ff, css: '#8eb8ff', dark: '#4a6fbf',
    desc: 'Summon a twinkling shower of stars across the whole arena.',
    style: 'raise', duration: 1.25, tags: ['Rain', 'Ranged'], stats: [0.7, 1.0, 0.5],
  },
];

export const ARENAS = [
  {
    id: 'sakura', name: 'Sakura Meadow', jp: '桜の草原', icon: '🌸', css: '#ff8fbf',
    tag: 'CLASSIC', desc: 'Petal skies, a torii shrine and a lazy blue river.',
    hazard: 'water', hud: 'SAKURA MEADOW',
  },
  {
    id: 'beach', name: 'Coral Cove', jp: '珊瑚の浜', icon: '🏖️', css: '#38c9c4',
    tag: 'SUNNY', desc: 'Warm sand, leaning palms and a glittering lagoon.',
    hazard: 'water', hud: 'CORAL COVE',
  },
  {
    id: 'crystal', name: 'Crystal Hollow', jp: '水晶の洞', icon: '💎', css: '#a97bff',
    tag: 'FIERY', desc: 'Singing geodes, a stone bridge and a river of lava.',
    hazard: 'lava', hud: 'CRYSTAL HOLLOW',
  },
];

export const NAMES = ['Momo', 'Kuro', 'Mikan', 'Sora', 'Yuzu', 'Nori', 'Tama', 'Kiko', 'Riku', 'Hana', 'Pochi', 'Mochi', 'Sakura', 'Ren', 'Kumo', 'Umi', 'Chibi', 'Bao'];

export const STORAGE_KEY = 'sakura-scrap-v1';

export function defaultConfig(slot = 0) {
  if (slot === 1) {
    return {
      name: 'Kuro',
      body: 'cocoa',
      hair: 'ink',
      eye: 'amber',
      outfitColor: 'crimson',
      hairStyle: 'spiky',
      ear: 'fox',
      headwear: 'none',
      back: 'cape',
      face: 'none',
      outfit: 'medieval',
      personality: 'mischief',
      power: 'foxfire',
    };
  }
  return {
    name: 'Momo',
    body: 'cream',
    hair: 'cherry',
    eye: 'rose',
    outfitColor: 'sakura',
    hairStyle: 'twintails',
    ear: 'bunny',
    headwear: 'halo',
    back: 'angelwings',
    face: 'none',
    outfit: 'dress',
    personality: 'cheery',
    power: 'star',
  };
}

export function randomConfig(base = null) {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const cfg = base ? { ...base } : {};
  cfg.name = pick(NAMES);
  cfg.body = pick(BODY_COLORS).id;
  cfg.hair = pick(HAIR_COLORS).id;
  cfg.eye = pick(EYE_COLORS).id;
  cfg.outfitColor = pick(OUTFIT_COLORS).id;
  cfg.hairStyle = pick(HAIR_STYLES).id;
  cfg.ear = pick(EAR_OPTIONS).id;
  cfg.headwear = pick(HEADWEAR_OPTIONS).id;
  cfg.back = pick(BACK_OPTIONS).id;
  cfg.face = pick(FACE_OPTIONS).id;
  cfg.outfit = pick(OUTFIT_OPTIONS).id;
  cfg.personality = pick(PERSONALITIES).id;
  cfg.power = pick(POWERS).id;
  return cfg;
}

export function resolveColor(list, id) {
  return (list.find((c) => c.id === id) || list[0]).hex;
}
export function resolveEntry(list, id) {
  return list.find((c) => c.id === id) || list[0];
}
export function getPower(id) {
  return POWERS.find((p) => p.id === id) || POWERS[0];
}
