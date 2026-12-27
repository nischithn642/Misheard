import type { Fact } from './types.ts';
import { plain, whole } from './text.ts';

/** Places around Mumbai and Pune. Add a line to cover more. A place that is not listed here is never checked. */
const PLACES: [name: string, spellings: string][] = [
  ['Andheri', 'andheri|अंधेरी|अन्धेरी'],
  ['Bandra', 'bandra|बांद्रा|बान्द्रा'],
  ['Belapur', 'belapur|बेलापुर|बेलापूर'],
  ['Bhandup', 'bhandup|भांडुप|भान्डुप'],
  ['Bhiwandi', 'bhiwandi|bhivandi|भिवंडी'],
  ['Borivali', 'borivali|borivli|बोरीवली|बोरिवली|बोरीवाली'],
  ['Chandivali', 'chandiv[ae]li|चांदिवली|चांदीवली|चंदिवली'],
  ['Chembur', 'chembur|चेंबूर|चेम्बूर|चेंबुर'],
  ['Dadar', 'dadar|दादर'],
  ['Dahisar', 'dahisar|दहिसर'],
  ['Dombivli', 'dombiv[ai]?li|डोंबिवली|डोम्बिवली'],
  ['Ghatkopar', 'ghatkopar|घाटकोपर'],
  ['Goregaon', 'goregaon|गोरेगांव|गोरेगाव'],
  ['Jogeshwari', 'jogeshwari|जोगेश्वरी'],
  ['Juhu', 'juhu|जुहू'],
  ['Juinagar', 'jui\\s?nagar|जुई\\s?नगर|जुही\\s?नगर|जूही\\s?नगर'],
  ['Kalyan', 'kalyan|कल्याण|कल्यान'],
  ['Kamothe', 'kamothe|कामोठे'],
  ['Kandivali', 'kandivali|kandivli|कां[दड][िीे]वा?ली|कान्द[िी]वली|कांदविली'],
  ['Kharghar', 'kharghar|खारघर'],
  ['Kurla', 'kurla|कुर्ला'],
  ['Lower Parel', 'lower\\s?parel|लोअर\\s?परेल|लोअर\\s?परळ'],
  ['Mahim', 'mahim|माहिम|माहीम|महिम'],
  ['Malad', 'malad|मलाड|मालाड'],
  ['Marine Drive', 'marine\\s?drive|मरीन\\s?ड्राइव|मरीन\\s?ड्राइव्ह'],
  ['Matunga', 'matunga|माटुंगा|माटुंग'],
  ['Manpada', 'manpada|मानपाडा|मानपाड्या'],
  ['Mira Road', 'mira\\s?road|मीरा\\s?रोड'],
  ['Mulund', 'mulund|मुलुंड|मुलुन्ड'],
  ['Navi Mumbai', '(?:navi|new|nayi)\\s?(?:mumbai|bombay)|(?:नवी|नई|न्यू)\\s?(?:मुंबई|मुम्बई|बॉम्बे)'],
  ['Nerul', 'nerul|नेरुल|नेरूल'],
  ['Panvel', 'panvel|पनवेल'],
  ['Powai', 'powai|पवई'],
  ['Sanpada', 'sanpada|सानपाडा|सानपाड्या'],
  ['Santacruz', 'santa\\s?cruz|सांताक्रुज|सांताक्रूज'],
  ['South Mumbai', 'south\\s?(?:mumbai|bombay)|साउथ\\s?(?:मुंबई|मुम्बई|बॉम्बे)|दक्षिण\\s?मुंबई'],
  ['Thane', 'thane|thana|thanay|ठाणे|ठाने|थाने|ठाणा|थाना|ठाण्या'],
  ['Vasai', 'vasai|वसई'],
  ['Vashi', 'vashi|वाशी'],
  ['Vikhroli', 'vikhroli|विक्रोली|विख्रोली'],
  ['Vile Parle', '(?:vile\\s?)?parle|(?:विले\\s?)?पार्ले'],
  ['Virar', 'virar|विरार'],
  ['Wadala', 'wadala|vadala|वडाला|वडाळा|वडाळ्या'],
  ['Worli', 'worli|वर्ली|वरळी'],
  ['Aundh', 'aundh|औंध'],
  ['Balewadi', 'balewadi|बालेवाडी'],
  ['Baner', 'baner|बाणेर|बानेर'],
  ['Hadapsar', 'hadapsar|हडपसर'],
  ['Hinjewadi', 'hinje?wadi|hinjawadi|हिंजेवाडी|हिंजवडी'],
  ['Kharadi', 'kharadi|खराडी'],
  ['Kothrud', 'kothrud|कोथरूड|कोथरुड'],
  ['Mahalunge', 'mahalunge|महालुंगे|म्हाळुंगे'],
  ['Viman Nagar', 'viman\\s?nagar|विमान\\s?नगर'],
  ['Wagholi', 'wagholi|वाघोली'],
  ['Wakad', 'wakad|वाकड'],
];
/** Marathi joins words like "in" and "of" to the end of a place name: "in Vashi" is वाशीत. */
const ENDING = '(?:च्या|चा|ची|चे|तल्या|तला|तली|मध्ये|मधे|ला|त)?च?';
export const PLACE_COUNT = PLACES.length;
export const PLACE_NAMES = PLACES.map(([name]) => name);
const PLACE_PATTERNS = PLACES.map(([name, spellings]) => ({ name, pattern: whole(`(?:${spellings})${ENDING}`) }));

/** True when the whole text is a built-in place, so it does not have to be learned. */
export const isPlace = (text: string): boolean => PLACE_PATTERNS.some(({ pattern }) => pattern.test(plain(text)));

/** Areas that are part of a bigger one, so naming both is not a mismatch. */
const PART_OF: Record<string, string[]> = {
  'Navi Mumbai': ['Belapur', 'Juinagar', 'Kamothe', 'Kharghar', 'Nerul', 'Panvel', 'Sanpada', 'Vashi'],
  'South Mumbai': ['Lower Parel', 'Marine Drive', 'Worli'],
  Thane: ['Manpada'],
};
export const overlap = (a: Fact, b: Fact) => a.kind === 'place' && b.kind === 'place' &&
  Boolean(PART_OF[a.label]?.includes(b.label) || PART_OF[b.label]?.includes(a.label));

const list = (value: number, spellings: string): [string, number][] => spellings.split(' ').map(s => [plain(s), value]);

export const NUMBER = new Map<string, number>([
  ...list(0, 'zero shunya जीरो शून्य'),
  ...list(1, 'one ek एक वन'), ...list(2, 'two do दो टू'), ...list(3, 'three teen तीन थ्री'),
  ...list(4, 'four char chaar चार फोर'), ...list(5, 'five paanch panch पांच पाँच फाइव'),
  ...list(6, 'six chhe che chhah छह छः छे सिक्स'), ...list(7, 'seven saat सात सेवन'),
  ...list(8, 'eight aath आठ एट'), ...list(9, 'nine nau नौ नाइन'), ...list(10, 'ten das दस टेन'),
  ...list(11, 'eleven gyarah ग्यारह'), ...list(12, 'twelve barah बारह'), ...list(15, 'fifteen pandrah पंद्रह'),
  ...list(20, 'twenty bees बीस'), ...list(25, 'pachees pachchees पच्चीस'), ...list(30, 'thirty tees तीस'),
  ...list(40, 'forty chaalis chalis चालीस'), ...list(50, 'fifty pachaas pachas पचास'), ...list(60, 'sixty साठ'),
  ...list(70, 'seventy sattar सत्तर'), ...list(75, 'pachhattar pachattar पचहत्तर'), ...list(80, 'eighty assi अस्सी'),
  ...list(90, 'ninety nabbe नब्बे'), ...list(95, 'pachanve पचानवे पंचानवे'),
  ...list(1.5, 'dedh डेढ़'), ...list(2.5, 'dhai ढाई'),
  // Marathi, where it differs from Hindi. "don" and "did" in English letters are left out: they are English words too.
  ...list(1.5, 'दीड'), ...list(2, 'दोन'), ...list(2.5, 'अडीच adich'), ...list(5, 'पाच'), ...list(6, 'सहा'), ...list(9, 'नऊ'),
  ...list(10, 'दहा'), ...list(20, 'वीस'),
]);
// "Saade teen" is three and a half, "paune do" is one and three quarters.
const SHIFT = new Map([...list(0.5, 'saade sadhe साढ़े साडे'), ...list(0.25, 'sava savva सवा सव्वा'), ...list(-0.25, 'paune पौने पावणे')]);
const POINT = new Set(['point', 'पॉइंट', 'पॉइन्ट', 'प्वाइंट'].map(plain));
const JOIN = new Set(['to', 'or', 'and', 'se', 'te', 'ya', 'aur', 'से', 'ते', 'या', 'और'].map(plain));

type Num = { value: number; next: number };

function readNumber(t: string[], i: number): Num | null {
  const shift = SHIFT.get(t[i] ?? '');
  if (shift !== undefined) {
    const n = readNumber(t, i + 1);
    return n && { value: n.value + shift, next: n.next };
  }
  const digits = /^\d+(\.\d+)?$/.test(t[i] ?? '');
  let value = digits ? Number(t[i]) : NUMBER.get(t[i] ?? '');
  if (value === undefined) return null;
  let next = i + 1;
  const small = NUMBER.get(t[next] ?? '');
  if (!digits && value >= 20 && value % 10 === 0 && small && small < 10 && Number.isInteger(small)) {
    value += small;
    next++;
  }
  if (t[next] === 'and' && t[next + 1] === 'a' && t[next + 2] === 'half') return { value: value + 0.5, next: next + 3 };
  if (POINT.has(t[next] ?? '')) {
    let decimals = '';
    let j = next + 1;
    for (; j < t.length; j++) {
      const d = /^\d+$/.test(t[j]!) ? t[j]! : NUMBER.get(t[j]!);
      if (d === undefined || (typeof d === 'number' && (d > 9 || !Number.isInteger(d)))) break;
      decimals += d;
    }
    if (decimals) return { value: Number(`${value}.${decimals}`), next: j };
  }
  return { value, next };
}

const BHK = whole('b\\.?\\s?h\\.?\\s?k|बी\\.?\\s?एच\\.?\\s?के', 'gu');
const CRORE = whole('crores?|cr|karod|koti|कोटी|करोड|करोडों|करोर|क्रोर', 'gu');
const LAKH = whole('lakhs?|lacs?|लाख', 'gu');

function tokens(text: string): string[] {
  return plain(text)
    .replace(BHK, ' bhk ')
    .replace(/(\d)\s*(?:b\.?\s?h\.?\s?k|बी\s?एच\s?के)/gu, '$1 bhk ')
    .replace(/(\d)\s*[-\u2013\u2014]\s*(?=\d)/g, '$1 to ')
    .replace(/(\d)(?=\p{L})/gu, '$1 ')
    // The live text sometimes splits "1.5" into "1. 5".
    .replace(/(\d)\.\s+(?=\d(?!\d|\s*bhk))/g, '$1.')
    .replace(CRORE, 'crore')
    .replace(LAKH, 'lakh')
    .match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? [];
}

export function money(lakh: number): string {
  const n = (x: number) => String(Number(x.toFixed(2)));
  return lakh >= 100 ? `₹${n(lakh / 100)} crore` : `₹${n(lakh)} lakh`;
}

/** Every place, amount of money and home size in a piece of text, in Hindi, English or both. */
export const facts = (text: string): Fact[] => read(text).found;

/** Numbers said with no unit. After "what is your budget?", people often answer just "2.5". */
export const bareNumbers = (text: string): number[] => read(text).bare;

function read(text: string): { found: Fact[]; bare: number[] } {
  const bare: number[] = [];
  const found = new Map<string, Fact>();
  const add = (f: Fact) => found.set(f.key, f);

  const p = plain(text);
  for (const { name, pattern } of PLACE_PATTERNS) if (pattern.test(p)) add({ kind: 'place', key: `place:${name}`, label: name });

  const t = tokens(text);
  for (let i = 0; i < t.length;) {
    const first = readNumber(t, i);
    if (!first) { i++; continue; }
    // "3 to 4 crore" and "do ya teen BHK" are two values that share one unit.
    const values = [first.value];
    let end = first.next;
    while (JOIN.has(t[end] ?? '')) {
      const more = readNumber(t, end + 1);
      if (!more) break;
      values.push(more.value);
      end = more.next;
    }
    const unit = t[end];
    if (unit === 'bhk') {
      for (const v of values) add({ kind: 'size', key: `size:${v}`, label: `${v} BHK` });
      i = end + 1;
    } else if (unit === 'crore' || unit === 'lakh') {
      const lakh = values.map(v => v * (unit === 'crore' ? 100 : 1));
      i = end + 1;
      // "1 crore 20 lakh" is one amount.
      const rest = unit === 'crore' ? readNumber(t, i) : null;
      if (rest && t[rest.next] === 'lakh') {
        lakh[lakh.length - 1]! += rest.value;
        i = rest.next + 1;
      }
      for (const v of lakh) add({ kind: 'money', key: `money:${Number(v.toFixed(2))}`, label: money(v) });
    } else {
      bare.push(...values);
      i = end;
    }
  }
  return { found: [...found.values()], bare };
}

/** Everyday words that a place is often written down as. They are too different, or too common, for the sound check to find. */
const HEARD_AS: Record<string, string[]> = { Thane: ['खाने'], 'Navi Mumbai': ['नहीं मुंबई'] };
export const heardAs = (fact: Fact): string[] => (fact.kind === 'place' ? HEARD_AS[fact.label] ?? [] : []);

/** "Ninety locks" can be ₹90 lakh, but it can never be ₹80 lakh. */
export function sameNumber(text: string, fact: Fact): boolean {
  const numbers = bareNumbers(text);
  const value = Number(fact.key.split(':')[1]);
  return !numbers.length || numbers.some(n => n === value || (fact.kind === 'money' && Number((n * 100).toFixed(2)) === value));
}

/** Ways a fact could be said out loud, to look for something that sounds like it. */
export function spoken(fact: Fact): string[] {
  if (fact.kind === 'place' || fact.kind === 'name') return [fact.label];
  const value = Number(fact.key.split(':')[1]);
  const big = fact.kind === 'money' && value >= 100;
  const amount = big ? Number((value / 100).toFixed(2)) : value;
  const units = fact.kind === 'size' ? ['bi ech ke'] : big ? ['crore', 'karod'] : ['lakh'];
  const names = [...NUMBER].filter(([w, v]) => v === amount && /^[a-z]+$/.test(w)).map(([w]) => w);
  return [`${amount} ${fact.kind === 'size' ? 'bhk' : units[0]}`, ...names.flatMap(n => units.map(u => `${n} ${u}`))];
}
