// lib/hsk-components.ts

export type RadicalId =
  | '宀'
  | '亻'
  | '氵'
  | '扌'
  | '讠'
  | '艹'
  | '纟'
  | '钅'
  | '忄'
  | '灬'
  | '饣'
  | '礻'
  | '犭'
  | '阝'
  | '辶'
  | '冫'
  | '刂'
  | '广'
  | '疒'
  | '土';

// Human-readable info for each radical we actively care about
export const RADICAL_INFO: Record<
  RadicalId,
  { label: string; hint: string }
> = {
  宀: {
    label: 'roof / house',
    hint: 'Home, building, things under a roof.',
  },
  亻: {
    label: 'person (side form)',
    hint: 'Often related to people or actions by a person.',
  },
  氵: {
    label: 'water (side form)',
    hint: 'Liquid, rivers, things related to water.',
  },
  扌: {
    label: 'hand (side form)',
    hint: 'Actions done with the hand: hold, hit, push…',
  },
  讠: {
    label: 'speech (side form)',
    hint: 'Speaking, language, communication.',
  },
  艹: {
    label: 'grass / plant',
    hint: 'Plants, grass, things that grow.',
  },
  纟: {
    label: 'silk (side form)',
    hint: 'Threads, cloth, fine detail.',
  },
  钅: {
    label: 'metal (side form)',
    hint: 'Metal, tools, money.',
  },
  忄: {
    label: 'heart (side form)',
    hint: 'Feelings, emotions, inner state.',
  },
  灬: {
    label: 'fire (bottom form)',
    hint: 'Heat, fire, cooking, burning.',
  },
  饣: {
    label: 'food / eat',
    hint: 'Eating, food, hunger.',
  },
  礻: {
    label: 'spirit / altar',
    hint: 'Rituals, belief, symbols.',
  },
  犭: {
    label: 'animal (side form)',
    hint: 'Animals, especially mammals.',
  },
  阝: {
    label: 'hill / place (side)',
    hint: 'Places, towns, areas.',
  },
  辶: {
    label: 'movement / walk',
    hint: 'Walking, roads, going somewhere.',
  },
  冫: {
    label: 'ice',
    hint: 'Cold, ice, frozen things.',
  },
  刂: {
    label: 'knife (side form)',
    hint: 'Cutting, dividing, sharp things.',
  },
  广: {
    label: 'shelter / building',
    hint: 'Buildings, shops, wide spaces.',
  },
  疒: {
    label: 'sickness',
    hint: 'Illness, health problems.',
  },
  土: {
    label: 'earth / soil',
    hint: 'Ground, land, base, soil.',
  },
};

// Which radicals we actually TEACH in each HSK level
// (word info modal can still show more; this list controls MCQ “radical cards”)
export const LEVEL_COMPONENTS: Record<number, RadicalId[]> = {
  1: [
    '宀',
    '亻',
    '氵',
    '扌',
    '讠',
    '艹',
    '纟',
    '钅',
    '忄',
    '灬',
    '饣',
    '礻',
    '犭',
    '辶',
    '冫',
    '阝',
    '刂',
    '广',
    '疒',
    '土', // you can drop this from MCQ later if you prefer
  ],
  // we can extend 2,3,… later
};

// Components per character.
// This drives BOTH:
// - the radical info in the modal (all entries here can show there);
// - and which characters can trigger a radical MCQ card (only those whose radicals
//   also appear in LEVEL_COMPONENTS[level]).
export const CHAR_COMPONENTS: Record<string, string[]> = {
  // HSK1-ish common examples (adjust/extend as we go)

  家: ['宀'],
  安: ['宀'],
  字: ['宀'],

  你: ['亻'],
  他: ['亻'],
  她: ['亻'],
  们: ['亻'],

  河: ['氵'],
  汉: ['氵'],
  洗: ['氵'],
  没: ['氵'],

  打: ['扌'],
  找: ['扌'],
  拿: ['扌'],

  说: ['讠'],
  语: ['讠'],
  请: ['讠'],
  话: ['讠'],

  花: ['艹'],
  草: ['艹'],
  菜: ['艹'],

  红: ['纟'],
  级: ['纟'],
  给: ['纟'],

  钱: ['钅'],
  错: ['钅'],

  忙: ['忄'],
  想: ['忄'],
  情: ['忄'],

  热: ['灬'],
  点: ['灬'],

  饭: ['饣'],
  饮: ['饣'],
  饱: ['饣'],

  神: ['礻'],
  礼: ['礻'],

  狗: ['犭'],
  猫: ['犭'],

  近: ['辶'],
  这: ['辶'],
  远: ['辶'],

  冷: ['冫'],
  凉: ['冫'],

  别: ['刂'],
  到: ['刂'],

  店: ['广'],
  床: ['广'],

  病: ['疒'],
  疼: ['疒'],

  // A few with 土 so 块 gets something in the info modal
  块: ['土'],
  地: ['土'],
  场: ['土'],
};
