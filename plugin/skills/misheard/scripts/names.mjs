
import { facts, isPlace, PLACE_NAMES } from './facts.mjs';
import { alikeSounds, plain, sound, whole, words } from './text.mjs';

/** A name learned from the calls themselves: a product, a project, a town, a medicine. */










/** What all the calls together say. One call on its own cannot show this. */







export const NOTHING          = { names: [], usual: {} };

/** Written with a capital letter, but not a name that gets misheard. */
const NOT_NAMES = new Set(('i ok okay ai sir madam mr mrs ms miss mister doctor dr bhk emi crore lakh hindi english marathi india indian whatsapp facebook google instagram email sms customer agent user client caller lead notes budget looking wants ' +
  'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december ' +
  'hello hi yes no thank thanks please sorry the a an and or but not this that it he she they we you his her their my our your is was are has had have will would can could if when where what which who why how there here in on at to for from with of by as so also then than').split(' '));
const HINDI = /[\u0900-\u097f]/;
/** From this score up, a word in Hindi letters and one in English letters are the same word. So are two spellings of a name in the notes. */
const SAME_WORD = 0.8;
const CAPITALS = /(?<![\p{L}\p{M}\p{N}[])\p{Lu}[\p{L}\p{M}]*[\p{Ll}\p{M}][\p{L}\p{M}'’-]*(?:[ \t]+\p{Lu}[\p{L}\p{M}]*[\p{Ll}\p{M}][\p{L}\p{M}'’-]*)*/gu;

/** Words written like a name. The first word of a sentence always has a capital, so on its own it proves nothing. */
function capitals(text        )                                      {
  return text.split(/(?<=[.?!:।])\s+|\n+/u).flatMap(sentence => [...sentence.matchAll(CAPITALS)].flatMap(m => {
    let label = m[0];
    let first = !sentence.slice(0, m.index).trim();
    // "Is Jaipur ..." and "Sorry Jaipur ...": the ordinary word in front is not part of the name.
    for (let w = words(label); w.length && NOT_NAMES.has(plain(w[0] )); w = words(label)) { label = label.slice(w[0] .length).trim(); first = false; }
    for (let w = words(label); w.length && NOT_NAMES.has(plain(w.at(-1) )); w = words(label)) label = label.slice(0, label.lastIndexOf(w.at(-1) )).trim();
    // "Needs Metformin": the first word may only have its capital because it comes first, so the rest counts as well.
    const rest = label.slice(words(label)[0]?.length ?? 0).trim();
    return [{ label, first }, ...(first && rest ? [{ label: rest, first: false }] : [])].filter(n => sound(n.label).length >= 4 && !isPlace(n.label));
  }));
}

/**
 * Learns the names that matter from the calls, so nobody has to type a list.
 * The agent writes its own lines, so a name it brings up by itself is spelled right. A name it only repeats after the customer could be the misheard one.
 */
export function learnNames(calls        , own           = [])         {
  const found = new Map                                                                                        ();
  const add = (label        , first         , from                           ) => {
    const seen = found.get(plain(label)) ?? { label, agent: 0, notes: 0, middle: false, own: false };
    if (from === 'own') { seen.own = true; seen.label = label; } else seen[from]++;
    if (!first) seen.middle = true;
    found.set(plain(label), seen);
  };
  for (const word of own) if (sound(word).length >= 3 && !isPlace(word)) add(word.trim(), false, 'own');
  for (const { turns, after } of calls) {
    let heard = '';
    const here = new Map                 ();
    for (const { who, text } of turns) {
      if (who === 'caller') { heard += ` ${plain(text)} `; continue; }
      for (const { label, first } of capitals(text)) if (!heard.includes(plain(label))) here.set(label, (here.get(label) ?? true) && first);
    }
    for (const [label, first] of here) add(label, first, 'agent');
    const written = new Map                 ();
    for (const { label, first } of capitals(after)) written.set(label, (written.get(label) ?? true) && first);
    for (const [label, first] of written) add(label, first, 'notes');
  }
  // A word that is also written without a capital, like "home", is an ordinary word.
  const small = new Set(calls.flatMap(c => [c.after, ...c.turns.map(t => t.text)]).flatMap(text => text.match(/(?<![\p{L}\p{M}])\p{Ll}[\p{L}\p{M}'’-]+/gu) ?? []));
  const names = [...found.values()].filter(n => n.own || (n.middle && !small.has(n.label.toLowerCase())))
    .map(n => ({ ...n, sound: sound(n.label), sure: n.own || n.agent > 0 }));
  const places = PLACE_NAMES.map(label => ({ sound: sound(label), fact: { kind: 'place'         , key: `place:${label}`, label } }));
  return names.map(n => {
    // The step that writes the notes can misspell a name. A name that sounds the same, and is a real place or comes up far more often, is the right one.
    const better = n.sure ? [] : [...places, ...names.filter(o => o !== n && (o.sure || o.notes >= OFTEN * n.notes)).map(o => ({ sound: o.sound, fact: factOf(o.label) }))]
      .map(o => ({ ...o, score: alikeSounds(o.sound, n.sound) })).filter(o => o.score >= SAME_WORD).sort((a, b) => b.score - a.score);
    return { label: n.label, sound: n.sound, known: n.sure || n.notes > 1, pattern: whole(escape(plain(n.label)).replace(/\s+/g, '\\s+')), ...(better[0] && { really: better[0].fact }) };
  });
}
/** How many times more often the right spelling has to come up. */
const OFTEN = 3;
const factOf = (label        )       => ({ kind: 'name', key: `name:${plain(label)}`, label });
const escape = (s        ) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The learned names in a piece of text. A name in Hindi letters, or with a space in another place, is still that name. In the notes, a misspelled name counts as the right one. On the call it does not: that is what the AI misheard. */
export function namesIn(text        , names        , notes = false)         {
  if (!names.length) return [];
  let known = read.get(names);
  if (!known) read.set(names, known = new Map());
  const key = `${notes}${text}`;
  let found = known.get(key);
  if (!found) known.set(key, found = find(text, notes ? names : names.filter(n => !n.really)));
  return found;
}
/** The same line is read many times while a call is checked. */
const read = new WeakMap                             ();

function find(text        , names        )         {
  const p = plain(text);
  const w = words(p);
  const long = Math.min(4, Math.max(...names.map(n => words(n.label).length)) + 1);
  const spelled = w.map(sound);
  const joined = new Set        ();
  const hindi = new Set        ();
  for (let i = 0; i < w.length; i++) for (let n = 1, piece = ''; n <= long && i + n <= w.length; n++) {
    joined.add(w.slice(i, i + n).join(''));
    piece += spelled[i + n - 1];
    if (w.slice(i, i + n).some(x => HINDI.test(x))) hindi.add(piece);
  }
  const found = names.filter(n => n.pattern.test(p) || joined.has(words(plain(n.label)).join('')) || [...hindi].some(x =>
    x[0] === n.sound[0] && Math.abs(x.length - n.sound.length) <= 2 && alikeSounds(x, n.sound) >= SAME_WORD));
  // "Green Park Towers" also holds "Green Park". The longest one is what was meant.
  return found.filter(n => !found.some(o => o !== n && plain(o.label).includes(plain(n.label)))).map(n => n.really ?? factOf(n.label));
}

export function learn(calls        , own           = [])          {
  const names = learnNames(calls, own);
  const usual                         = {};
  const all = (text        , notes = false) => [...facts(text), ...namesIn(text, names, notes)].filter(f => f.kind === 'place' || f.kind === 'name');
  for (const { turns, after } of calls) {
    const said = new Set(all(turns.filter(t => t.who === 'caller').map(t => t.text).join('\n')).map(f => f.key));
    for (const f of new Map(all(after, true).map(f => [f.key, f])).values()) if (said.has(f.key)) usual[f.key] = (usual[f.key] ?? 0) + 1;
  }
  return { names, usual };
}
