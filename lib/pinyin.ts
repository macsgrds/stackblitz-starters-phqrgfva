// lib/pinyin.ts
const toneMap: Record<string, string> = {
  'ā':'a','á':'a','ǎ':'a','à':'a','ă':'a','â':'a',
  'ē':'e','é':'e','ě':'e','è':'e','ê':'e',
  'ī':'i','í':'i','ǐ':'i','ì':'i',
  'ō':'o','ó':'o','ǒ':'o','ò':'o','ô':'o',
  'ū':'u','ú':'u','ǔ':'u','ù':'u',
  'ǖ':'v','ǘ':'v','ǚ':'v','ǜ':'v','ü':'v'
};

export function normalizePinyin(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[āáǎàăâēéěèêīíǐìōóǒòôūúǔùǖǘǚǜü]/g, ch => toneMap[ch] || ch)
    .replace(/[1-5]/g, '')        // drop tone numbers if user typed ni3hao3
    .replace(/[^a-zA-Zv]+/g, '')  // remove spaces, apostrophes, punctuation
    .trim();
}
