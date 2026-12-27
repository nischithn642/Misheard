/**
 * Makes different spellings of the same word look alike.
 * Hindi letters with and without the dot below (ड़ and ड) become the same letter.
 */
export function plain(text        )         {
  return text
    .normalize('NFD')
    .replace(/\u093c/g, '')
    .replace(/\u0901/g, '\u0902')
    .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x0966))
    .toLowerCase();
}

const LETTER = '[\\p{L}\\p{M}\\p{N}]';

/** Like \b...\b, which only works for English letters. */
export const whole = (pattern        , flags = 'u') =>
  new RegExp(`(?<!${LETTER})(?:${pattern})(?!${LETTER})`, flags);

export const words = (text        )           => text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

// Hindi letters written roughly the way they sound, so "कंडी" can be compared with "Kandi".
const CONSONANT                         = {
  क: 'k', ख: 'k', ग: 'g', घ: 'g', ङ: 'n', च: 'c', छ: 'c', ज: 'j', झ: 'j', ञ: 'n', ट: 't', ठ: 't', ड: 'd', ढ: 'd', ण: 'n',
  त: 't', थ: 't', द: 'd', ध: 'd', न: 'n', प: 'p', फ: 'p', ब: 'b', भ: 'b', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v',
  श: 's', ष: 's', स: 's', ह: 'h',
};
const VOWEL                         = {
  अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'e', ओ: 'o', औ: 'o', ऑ: 'o', ऍ: 'e',
};
const SIGN                         = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o', 'ॉ': 'o', 'ॅ': 'e',
};

/** A rough "how it sounds" spelling. Only for comparing, never for showing. */
export const sound = (text        )         => spelled(text);
const spelled = remember(spell);

function spell(text        )         {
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

/** Remembers the answers for texts it has seen, because the same few words are compared again and again. */
export function remember   (work                     , most = 50_000)                      {
  const seen = new Map           ();
  return text => {
    let out = seen.get(text);
    if (out === undefined) {
      if (seen.size >= most) seen.clear();
      seen.set(text, out = work(text));
    }
    return out;
  };
}

// Pairs that are easily mixed up on a phone line, so swapping them counts as half a change.
const CLOSE = new Uint8Array(128 * 128);
for (const [a, b] of ['pb', 'td', 'kg', 'cj', 'mn', 'vb', 'ei', 'ou'].map(p => [p.charCodeAt(0), p.charCodeAt(1)]         )) CLOSE[a * 128 + b] = CLOSE[b * 128 + a] = 1;

/** How many letters have to change to turn one into the other. Both are "how it sounds" spellings, so only a-z and 0-9. */
function distance(a        , b        )         {
  let row = new Float64Array(b.length + 1).map((_, i) => i);
  let next = new Float64Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const x = a.charCodeAt(i - 1);
    next[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const y = b.charCodeAt(j - 1);
      const swap = row[j - 1]  + (x === y ? 0 : CLOSE[x * 128 + y] ? 0.5 : 1);
      const edit = Math.min(row[j] , next[j - 1] ) + 1;
      next[j] = swap < edit ? swap : edit;
    }
    [row, next] = [next, row];
  }
  return row[b.length] ;
}

const ratio = (a        , b        ) => (a || b ? 1 - distance(a, b) / Math.max(a.length, b.length) : 0);
const bones = remember(s => s.replace(/[aeiou]/g, ''));

/** 1 means the same sound, 0 means nothing alike. Consonants count twice: vowels are what gets lost on a phone line. */
export const alike = (a        , b        )         => alikeSounds(sound(a), sound(b));

/** The same, for two "how it sounds" spellings. */
export function alikeSounds(x        , y        )         {
  const p = bones(x), q = bones(y);
  // The end of a name is often cut off, so a good start counts for a little extra.
  const start = p.length >= 3 && p.slice(0, 3) === q.slice(0, 3) ? 0.08 : 0;
  return Math.min(1, (ratio(x, y) + 2 * ratio(p, q)) / 3 + start);
}

/** How close any one to four words in a row in the text come to one of the targets. */
export function closeness(text        , targets          )         {
  const w = words(text);
  let best = 0;
  for (let i = 0; i < w.length; i++) for (let n = 1; n <= 4 && i + n <= w.length; n++) {
    const piece = w.slice(i, i + n).join(' ');
    for (const target of targets) best = Math.max(best, alike(piece, target));
  }
  return best;
}
