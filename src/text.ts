/**
 * Makes different spellings of the same word look alike.
 * Hindi letters with and without the dot below (ड़ and ड) become the same letter.
 */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\u093c/g, '')
    .replace(/\u0901/g, '\u0902')
    .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x0966))
    .toLowerCase();
}

const LETTER = '[\\p{L}\\p{M}\\p{N}]';

/** Like \b...\b, which only works for English letters. */
export const whole = (pattern: string, flags = 'u') =>
  new RegExp(`(?<!${LETTER})(?:${pattern})(?!${LETTER})`, flags);

export const words = (text: string): string[] => text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

// Hindi letters written roughly the way they sound, so "कंडी" can be compared with "Kandi".
const CONSONANT: Record<string, string> = {
  क: 'k', ख: 'k', ग: 'g', घ: 'g', ङ: 'n', च: 'c', छ: 'c', ज: 'j', झ: 'j', ञ: 'n', ट: 't', ठ: 't', ड: 'd', ढ: 'd', ण: 'n',
  त: 't', थ: 't', द: 'd', ध: 'd', न: 'n', प: 'p', फ: 'p', ब: 'b', भ: 'b', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v',
  श: 's', ष: 's', स: 's', ह: 'h',
};
const VOWEL: Record<string, string> = {
  अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'e', ओ: 'o', औ: 'o', ऑ: 'o', ऍ: 'e',
};
const SIGN: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o', 'ॉ': 'o', 'ॅ': 'e',
};

/** A rough "how it sounds" spelling. Only for comparing, never for showing. */
export function sound(text: string): string {
  const letters = [...plain(text)];
  let out = '';
  letters.forEach((ch, i) => {
    const next = letters[i + 1] ?? '';
    if (CONSONANT[ch]) {
      out += CONSONANT[ch];
      const bare = next === '\u094d' || next in SIGN || !/\p{L}|\u0902/u.test(next);
      if (!bare) out += 'a';
    } else if (ch in VOWEL) out += VOWEL[ch];
    else if (ch in SIGN) out += SIGN[ch];
    else if (ch === '\u0902') out += 'n';
    else if (/[a-z0-9]/.test(ch)) out += ch;
  });
  return out
    .replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ph|f/g, 'p').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k')
    .replace(/(?<=[a-z]{3})y$/, 'i')
    .replace(/([bcdgjkpst])h/g, '$1').replace(/(.)\1+/g, '$1');
}

// Pairs that are easily mixed up on a phone line, so swapping them counts as half a change.
const CLOSE = new Set(['pb', 'td', 'kg', 'cj', 'mn', 'vb', 'ei', 'ou'].flatMap(p => [p, p[1]! + p[0]!]));
const swap = (x: string, y: string) => (x === y ? 0 : CLOSE.has(x + y) ? 0.5 : 1);

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + swap(a[i - 1]!, b[j - 1]!));
    }
    row = next;
  }
  return row[b.length]!;
}

const ratio = (a: string, b: string) => (a || b ? 1 - distance(a, b) / Math.max(a.length, b.length) : 0);
const bones = (s: string) => s.replace(/[aeiou]/g, '');

/** 1 means the same sound, 0 means nothing alike. Consonants count twice: vowels are what gets lost on a phone line. */
export function alike(a: string, b: string): number {
  const x = sound(a), y = sound(b);
  const p = bones(x), q = bones(y);
  // The end of a name is often cut off, so a good start counts for a little extra.
  const start = p.length >= 3 && p.slice(0, 3) === q.slice(0, 3) ? 0.08 : 0;
  return Math.min(1, (ratio(x, y) + 2 * ratio(p, q)) / 3 + start);
}
