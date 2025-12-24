// components/Pinyin.ts
export const TONES: Record<string, string[]> = {
  a: ['ā','á','ǎ','à'], e: ['ē','é','ě','è'], i: ['ī','í','ǐ','ì'],
  o: ['ō','ó','ǒ','ò'], u: ['ū','ú','ǔ','ù'], ü: ['ǖ','ǘ','ǚ','ǜ'],
  A: ['Ā','Á','Ǎ','À'], E: ['Ē','É','Ě','È'], I: ['Ī','Í','Ǐ','Ì'],
  O: ['Ō','Ó','Ǒ','Ò'], U: ['Ū','Ú','Ǔ','Ù'], Ü: ['Ǖ','Ǘ','Ǚ','Ǜ'],
};
const VOWELS = ['a','e','o','i','u','ü','A','E','O','I','U','Ü'];

/** Convert ai4 -> ài (supports v->ü). Leaves words without tone numbers unchanged. */
export function numberToTone(pinyin: string): string {
  return pinyin.split(/\s+/).map(syll => {
    const m = syll.match(/^([a-zA-ZüÜ:]+)([1-5])$/);
    if (!m) return syll.replace(/v/g,'ü').replace(/V/g,'Ü');
    let base = m[1].replace(/v/g,'ü').replace(/V/g,'Ü');
    const tone = parseInt(m[2],10);
    if (tone===5) return base;
    // Place tone: a/e > o > last vowel
    let idx = -1;
    for (const pref of ['a','A','e','E','o','O']) {
      const i = base.indexOf(pref);
      if (i!==-1) { idx = i; break; }
    }
    if (idx===-1) {
      for (let i=base.length-1;i>=0;i--) if (VOWELS.includes(base[i])) { idx = i; break; }
    }
    if (idx===-1) return base;
    const ch = base[idx]; const set = TONES[ch as keyof typeof TONES];
    if (!set) return base;
    const rep = set[tone-1];
    return base.slice(0,idx) + rep + base.slice(idx+1);
  }).join(' ');
}

/** Comparison normalizer:
 * - lowercase
 * - strip spaces and common separators (space, hyphen, apostrophe)
 * - strip diacritics
 * - ü -> v
 */
export function normalizeForCompare(s: string): string {
  const noSep = s.replace(/[\s\-’'`]+/g, ''); // remove spaces & separators
  const ascii = noSep.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  return ascii.replace(/ü/g,'v');
}
