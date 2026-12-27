import type { Call, Fact, Flag, FlagType, Result, Turn } from './types.ts';
import { bareNumbers, facts, heardAs, overlap, PLACE_NAMES, sameNumber, spoken } from './facts.ts';
import { namesIn, NOTHING, type Context } from './names.ts';
import { agreed, BUDGET, decide, EMPTY } from './decide.ts';
import { alike, plain, remember, whole, words } from './text.ts';

/** Below this, two phrases do not sound alike enough to show side by side. */
const ALIKE = 0.6;
/** A learned name can be an ordinary word, so it has to sound closer. */
const ALIKE_NAME = 0.66;
/** With no notes to back it up, only a very close sound counts. */
const ALIKE_ALONE = 0.8;
/** Very fast talking. Normal talk is nearer 2.5 words a second, so this only catches the impossible. */
const FASTEST = 4;

const SAY_AGAIN = /didn.?t (quite )?(catch|get|hear)|say that again|repeat that|फिर से (बोल|बता|कह)|दोबारा (बोल|बता|कह)|सुनाई नहीं|समझ नहीं (पाई|पाया|आया)/iu;
const STILL_THERE = /still there/i;
/** Everyday words that no place name contains. Without this, ordinary English can sound like a place. */
const COMMON = new Set(('i ll m s you know the a an we will would let is it its in on at for of and or but not can have has your my me so what ' +
  'where when which just call that this there yes no okay में के की का है हैं पास तो और या को से मैं ये वो हाँ जी नहीं ' +
  'send thank thanks bank number madam visit thing things something nothing anything already then than them they their he she him his her was were been be do does did done go going get got make made ' +
  'like want need looking look near side from with about here some any more most much many very too also only other one ones if as by up down out over after before again back now today please sorry said say tell told ask home office family father mother wife ' +
  'करना करो करा कर कितना कितने कितनी कीमत किंमत अगले आकर देख कौन सा टाइम time think दिन मिला माहिती आता मला सांगतो सांगा').split(' ').map(plain));
/** "Not in Wadala": a place the caller turned down does not have to be in the notes. */
const REFUSED = /नहीं|नाही|नको|(?<!\p{L})(?:not|nahi|nahin|nako)(?!\p{L})/iu;
/** From this score up, small words like "of" may be part of the misheard name: "Dumb of lee" is Dombivli. */
const ANYWAY = 0.75;
/** Units on their own say nothing about which amount or size was meant. */
const UNIT = whole('crores?|cr|karod|koti|lakhs?|lacs?|bhk|करोड|कोटी|लाख', 'gu');
/** The caller talking about themselves. */
const ABOUT_ME = /^\s*(?:(?:yes|no|yeah|okay|haan|हाँ|हां|नहीं|जी)[\s,]+)*(?:i|i['’]m|my|we|main|mujhe|mera|मैं|मुझे|मेरा)(?![\p{L}\p{M}])/iu;

export function parseTranscript(text: string): Turn[] {
  const turns: Turn[] = [];
  for (const row of text.split('\n')) {
    const m = /^\s*(AGENT|USER):\s*(.*)$/.exec(row);
    if (m) turns.push({ who: m[1] === 'AGENT' ? 'agent' : 'caller', text: m[2]!.trim() });
    else if (row.trim() && turns.length) turns.at(-1)!.text += ` ${row.trim()}`;
  }
  return turns.filter(t => t.text);
}

/** "I am looking", "I want": the agent is a woman's voice, so only some of these are surely the caller. */
const I_AM = /(?:रहा|चाहता|चाहती|(?:देख|सोच|ढूंढ) रही)\s+हूं|(?:raha|chahta|chahti)\s+(?:hoon|hun|hu)/u;

/** The later text sometimes quotes the agent. Those sentences say nothing about the caller, so they are not checked. */
function withoutAgent(after: string, turns: Turn[]): string {
  const said = turns.filter(t => t.who === 'agent').map(t => ` ${words(plain(t.text)).join(' ')} `);
  return after.split(/(?<=[.?!।])\s+|\n+/u).filter(sentence => {
    if (ABOUT_ME.test(sentence) || I_AM.test(plain(sentence))) return true;
    const w = words(plain(sentence));
    // Four words in a row that the agent also said, making up a good part of the sentence.
    for (let size = w.length; size >= 4 && size >= w.length * 0.3; size--) {
      for (let i = 0; i + size <= w.length; i++) if (said.some(s => s.includes(` ${w.slice(i, i + size).join(' ')} `))) return false;
    }
    return true;
  }).join('\n');
}

type Heard = { text: string; line: number; score?: number };
const isWord = (fact: Fact) => fact.kind === 'place' || fact.kind === 'name';

/** Every one to four words in a row, and how many of them are ordinary words. */
const pieces = remember(text => {
  const w = words(text);
  const common = w.map(x => (COMMON.has(plain(x)) ? 1 : 0));
  const out: { text: string; plain: string; size: number; common: number }[] = [];
  for (let size = 1; size <= 4; size++) for (let i = 0; i + size <= w.length; i++) {
    const piece = w.slice(i, i + size).join(' ');
    out.push({ text: piece, plain: plain(piece), size, common: common.slice(i, i + size).reduce<number>((a, b) => a + b, 0) });
  }
  return out;
}, 5000);

/** The bit of the caller's words that sounds most like the fact. */
function closest(fact: Fact, turns: Turn[], least = fact.kind === 'name' ? ALIKE_NAME : ALIKE): Heard | null {
  const targets = spoken(fact);
  const known = heardAs(fact).map(plain);
  let best: (Heard & { score: number }) | null = null;
  turns.forEach((turn, line) => {
    if (turn.who !== 'caller') return;
    for (const { text, plain: letters, size, common } of pieces(turn.text)) {
      if (!best && known.includes(letters)) best = { text, line, score: ALIKE };
      if (isWord(fact) && common === size) continue;
      if (!isWord(fact) && !sameNumber(text, fact)) continue;
      // "Karadi" could be "crore", but it does not say how many.
      if (fact.kind === 'money' && !bareNumbers(text).length) continue;
      if (!isWord(fact) && words(letters.replace(UNIT, '')).every(x => COMMON.has(x) || EMPTY.has(x))) continue;
      for (const target of targets) {
        const score = alike(text, target);
        if (isWord(fact) && common && score < ANYWAY) continue;
        if (score >= least && score > (best?.score ?? 0)) best = { text, line, score };
      }
    }
  });
  return best;
}

/** Checks one call. The context is what all the calls together have shown. */
export function checkCall(call: Call, context: Context = NOTHING): Result {
  const { turns } = call;
  const read = (text: string, notes = false) => [...new Map([...facts(text), ...namesIn(text, context.names, notes)].map(f => [f.key, f])).values()];
  const seenOnce = (fact: Fact) => fact.kind === 'name' && !context.names.some(n => n.known && n.label === fact.label);
  const after = withoutAgent(call.after, turns);
  const askedAgain = turns.filter(t => t.who === 'agent' && SAY_AGAIN.test(t.text)).length;

  const agentText = turns.filter(t => t.who === 'agent').map(t => t.text).join(' \n ');
  const needs = Math.round((words(agentText).length + words(after).length) / FASTEST);
  const tooShort = call.seconds !== null && after && needs > call.seconds ? { needs, had: call.seconds } : null;

  const said = new Map<string, { fact: Fact; line: number }>();
  turns.forEach((t, line) => {
    if (t.who === 'caller') for (const fact of read(t.text)) if (!said.has(fact.key)) said.set(fact.key, { fact, line });
  });
  // Plain numbers count as money only when the talk was about the budget.
  const amounts = turns.flatMap((t, line) => {
    if (t.who !== 'caller') return [];
    const asked = turns.slice(0, line).findLast(p => p.who === 'agent' && !SAY_AGAIN.test(p.text) && !STILL_THERE.test(p.text))?.text ?? '';
    return BUDGET.test(t.text) || BUDGET.test(asked) ? bareNumbers(t.text).map(value => ({ value, line })) : [];
  });
  const matches = (value: number, fact: Fact) => fact.kind === 'money' && [value, value * 100].some(v => `money:${Number(v.toFixed(2))}` === fact.key);

  const written = new Map(read(after, true).map(f => [f.key, f]));
  // Anything in the notes counts as "not left out", even in a sentence that quotes the agent.
  const inNotes = read(call.after, true);
  const byAgent = new Set(read(agentText).map(f => f.key));
  const real = turns.filter(t => t.who === 'caller').flatMap(t => words(plain(t.text))).filter(w => !EMPTY.has(w));

  const flags: Flag[] = [];
  const flag = (type: FlagType, fact: Fact, afterLabel: string | null, heard: Heard | null) => {
    const found = { id: `${call.id}/${type}/${fact.key}`, type, kind: fact.kind, after: afterLabel, heard: heard?.text ?? null, line: heard?.line ?? null, ...(heard?.score && { score: Number(heard.score.toFixed(2)) }) };
    flags.push({ ...found, decision: decide(found, turns, { fact, seenOnce: seenOnce(fact), tooShort, read, usual: context.usual, line: context.line, notes: Boolean(after) }) });
  };

  const used = new Set<string>();
  const asked = (fact: Fact) => (context.usual[fact.key] ?? 0) > 0;
  for (const fact of written.values()) {
    if (said.has(fact.key) || amounts.some(a => matches(a.value, fact))) continue;
    // For a place, something that sounds close explains more than another place on the same call.
    const place = isWord(fact) ? closest(fact, turns) : null;
    if (place) {
      // "Chandivali" sounds like Kandivali and is a real place too. One question is enough for both.
      for (const f of read(place.text)) used.add(f.key);
      flag('sounds-like', fact, fact.label, place);
      continue;
    }
    // The notes can use a name that never came up on the call, like the name of the company. That alone is not a mistake.
    // It is one when customers ask for both names on other calls, and this call has one of them where the notes have the other.
    if (fact.kind === 'name' && (byAgent.has(fact.key) || !asked(fact) || ![...said.values()].some(s => s.fact.kind === 'name' && asked(s.fact) && !written.has(s.fact.key)))) continue;
    // Two words can still be a full answer, like "two crore".
    if (real.length <= 2 && !said.size && !amounts.length) { flag('silent', fact, fact.label, null); continue; }
    const other = [...said.values()].find(s => s.fact.kind === fact.kind && !written.has(s.fact.key) && (fact.kind !== 'name' || asked(s.fact)) && !overlap(s.fact, fact));
    if (other) {
      used.add(other.fact.key);
      flag('different', fact, fact.label, { text: other.fact.label, line: other.line });
      continue;
    }
    const number = fact.kind === 'money' && amounts.find(a => ![...written.values()].some(f => matches(a.value, f)));
    if (number) { flag('different', fact, fact.label, { text: String(number.value), line: number.line }); continue; }
    const near = closest(fact, turns);
    if (near) flag('sounds-like', fact, fact.label, near);
    else if (byAgent.has(fact.key) && agreed(fact.label, fact.kind, turns)) continue;
    else flag(byAgent.has(fact.key) ? 'agent-only' : 'missing', fact, fact.label, null);
  }
  if (after) {
    for (const [key, { fact, line }] of said) {
      if (fact.kind === 'name' || used.has(key) || inNotes.some(f => f.key === key || overlap(f, fact))) continue;
      if (fact.kind === 'place' && REFUSED.test(turns[line]!.text)) continue;
      flag('left-out', fact, null, { text: fact.label, line });
    }
  }

  if (!after) {
    // No notes at all. All that is left is a phrase that sounds just like a name people normally say on these calls.
    const known: Fact[] = [...PLACE_NAMES.map(label => ({ kind: 'place' as const, key: `place:${label}`, label })).filter(f => context.usual[f.key]),
      ...context.names.filter(n => n.known && !n.really).map(n => ({ kind: 'name' as const, key: `name:${plain(n.label)}`, label: n.label }))];
    const best = new Map<number, { fact: Fact; heard: Heard }>();
    for (const fact of known) {
      const heard = said.has(fact.key) ? null : closest(fact, turns, ALIKE_ALONE);
      if (heard && !read(heard.text).length && heard.score! > (best.get(heard.line)?.heard.score ?? 0)) best.set(heard.line, { fact, heard });
    }
    for (const { fact, heard } of best.values()) flag('sounds-like', fact, fact.label, heard);
  }

  const order: FlagType[] = ['silent', 'different', 'sounds-like', 'missing', 'agent-only', 'left-out'];
  flags.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  return { flags, askedAgain, tooShort };
}
