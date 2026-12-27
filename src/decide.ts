import type { Basis, Decision, Fact, Flag, Kind, Result, Turn } from './types.ts';
import { bareNumbers, facts, sameNumber, spoken } from './facts.ts';
import { closeness, plain, words } from './text.ts';
import { LINE, measured } from './trust.ts';

type Undecided = Omit<Flag, 'decision'>;

/** Words that answer nothing on their own. */
export const EMPTY = new Set(('hello hallo hi yes no ok okay haan han ji hmm uh um thank you thanks bye ' +
  'हेलो हैलो हॅलो हां हाँ जी नहीं ओके अच्छा हम्म').split(' ').map(plain));
export const BUDGET = /budget|figure|बजट|बजेट|कितने का/iu;

/** Polite replies. After a question, they do not mean that an answer was lost. */
const POLITE = new Set('ठीक है हैं मैम मैडम मॅडम सर sir madam mam fine sure right बोलिए बोलो बोला boliye'.split(' ').map(plain));

const ASKED: Record<Exclude<Kind, 'name'>, { by: RegExp; name: string }> = {
  place: { by: /which (?:side|area|part|location)|what area|where are you looking|किस (?:तरफ|area|एरिया|इलाके)|कौन ?सा (?:area|एरिया)|कौन ?सी तरफ|कोणत्या (?:भाग|area|एरिया)|kis (?:taraf|area)/iu, name: 'which area' },
  money: { by: BUDGET, name: 'for a budget' },
  size: { by: /(?:which|what) size|how many (?:bhk|bedrooms?)|कितने (?:bhk|बीएचके|कमरे)/iu, name: 'for a home size' },
};
const NAMES_NO: Record<Exclude<Kind, 'name'>, string> = { place: 'names no place', money: 'has no amount in it', size: 'has no home size in it' };
const REAL: Record<Kind, string> = { place: 'real places', money: 'possible amounts', size: 'possible sizes', name: 'real names' };

const NO = /^[\s,.]*(?:no|not|nahi|nahin|nako|नहीं|नही|नाही|नको)(?![\p{L}\p{M}])/iu;
const YES = /^[\s,.]*(?:yes|yeah|yep|right|correct|sure|okay|ok|haan|han|ji|हाँ|हां|जी|ठीक|हो|होय|बरोबर|सही)(?![\p{L}\p{M}])/iu;
/** From this many places up, the agent is reading out a list, not repeating what it heard. */
const LIST = 5;
/** From this score up, two phrases sound the same to most people. */
const CLOSE = 0.8;
/** One name has to turn up this many times more often than the other before that settles it. */
const USUAL = 4;
/** An answer that was lost still has to sound a little like what the notes say. */
const A_LITTLE = 0.4;

type Read = (text: string) => Fact[];

const names = (text: string, label: string, kind: Kind, read: Read = facts): boolean => {
  const found = read(text).filter(f => f.kind === kind);
  return found.length < LIST && found.some(f => f.label === label);
};

/** True when one of the agent's next two replies names it. With "unopposed", the customer must also speak again and not say no. */
function repeated(label: string, flag: Undecided, turns: Turn[], read: Read, unopposed = false): boolean {
  let replies = 0;
  for (let i = (flag.line ?? 0) + 1; i < turns.length && replies < 2; i++) {
    if (turns[i]!.who !== 'agent') continue;
    replies++;
    if (!names(turns[i]!.text, label, flag.kind, read)) continue;
    if (!unopposed) return true;
    const next = turns.slice(i + 1).find(t => t.who === 'caller');
    return Boolean(next && !NO.test(next.text));
  }
  return false;
}

/** The agent asked "Were you looking in Vashi?" and the customer said yes, so nobody misheard. */
export function agreed(label: string, kind: Kind, turns: Turn[]): boolean {
  return turns.some((t, i) => t.who === 'agent' && turns[i + 1]?.who === 'caller' && YES.test(turns[i + 1]!.text) &&
    t.text.split(/(?<=[.?!।])\s+/u).some(s => s.includes('?') && names(s, label, kind)));
}

/** A short reply to the agent's question that does not answer it. Something was lost there. */
function lostAnswer(kind: Exclude<Kind, 'name'>, turns: Turn[]): string | null {
  for (const [i, turn] of turns.entries()) {
    if (turn.who !== 'agent' || !ASKED[kind].by.test(turn.text)) continue;
    const until = turns.findIndex((t, j) => j > i && t.who === 'agent');
    const reply = turns.slice(i + 1, until < 0 ? undefined : until).map(t => t.text).join(' ');
    const real = words(plain(reply)).filter(w => !EMPTY.has(w) && !POLITE.has(w)).length;
    if (real > 0 && real <= 4 && !facts(reply).length && !(kind === 'money' && bareNumbers(reply).length)) return reply.trim().replace(/[\s.।,?]+$/u, '');
  }
  return null;
}

/** Everything around a finding that can help to settle it. */
type Around = Pick<Result, 'tooShort'> & { fact: Fact; seenOnce: boolean; read: Read; usual: Record<string, number>; notes: boolean; line?: number };

/**
 * Works out who was most likely wrong, from the text alone, and says why.
 * "summary" means the notes are right, "live" means what the agent heard is right, "unsure" means the text cannot settle it.
 */
export function decide(flag: Undecided, turns: Turn[], { fact, seenOnce, tooShort, read, usual, notes, line = LINE }: Around): Decision {
  const { type, kind, after } = flag;
  // A plain "28" is what was heard, not an amount yet.
  const heard = flag.heard && /^[\d.]+$/.test(flag.heard) ? `“${flag.heard}”` : flag.heard;
  const unsure = (why: string): Decision => ({ verdict: 'unsure', basis: 'none', understood: false, why });
  /** Only decided when this kind of proof was right often enough in the trust test. */
  const right = (verdict: 'live' | 'summary', basis: Basis, why: string, understood = false): Decision =>
    (measured(basis) >= line ? { verdict, basis, understood, why } : { ...unsure(`${why} But this kind of proof is not tested well enough to decide.`), lean: verdict });
  const twice = (label: string) => turns.filter(t => t.who === 'caller' && read(t.text).some(f => f.label === label)).length > 1;
  const back = (label: string, unopposed = false) => repeated(label, flag, turns, read, unopposed);

  /** Two real names. If customers often say one of them on the other calls, and hardly ever the other, it was most likely that one. */
  const byHabit = (): Decision | null => {
    const count = (text: string | null) => Math.max(0, ...read(text ?? '').filter(f => f.kind === kind).map(f => usual[f.key] ?? 0));
    const [a, b] = [count(after), count(flag.heard)];
    const often = (n: number) => `${n} other ${n === 1 ? 'call' : 'calls'}`;
    if (a >= USUAL * Math.max(1, b)) return right('summary', 'usual', `Customers say ${after} on ${often(a)}, and ${heard} on ${b || 'none'}.`);
    if (b >= USUAL * Math.max(1, a)) return right('live', 'usual', `Customers say ${heard} on ${often(b)}, and ${after} on ${a || 'none'}.`);
    return null;
  };

  if (type === 'sounds-like') {
    const real = read(heard!).some(f => f.kind === kind && f.label !== after);
    if (back(after!)) return right('summary', 'echo', `“${heard}” sounds like ${after}${notes ? `, the notes say ${after}, and so did the AI agent in its reply` : ', and the AI agent answered with it'}.`, true);
    if (real) return byHabit() ?? unsure(`“${heard}” and ${after} are both ${REAL[kind]}, and they sound alike.`);
    if (!notes) return right('summary', 'unclear-heard', `“${heard}” sounds like ${after}, which customers say on other calls.`);
    if (seenOnce) return right('summary', 'seen-once', `“${heard}” sounds like ${after}, but only the notes of this call have that name, so it could be misspelled.`);
    return right('summary', kind === 'money' || kind === 'size' ? 'sounds-number' : flag.score! >= CLOSE ? 'sounds-close' : 'sounds-near', `“${heard}” sounds like ${after}, and the notes say ${after}.`);
  }
  if (type === 'left-out') {
    if (back(heard!, true)) return right('live', 'kept', `The AI agent said ${heard} back, and the customer did not correct it.`);
    if (twice(heard!)) return right('live', 'twice', `The customer said ${heard} more than once.`);
    return unsure(`${heard} was heard once, and nobody repeated it.`);
  }
  if (type === 'different') {
    if (back(heard!, true)) return right('live', 'kept', `The AI agent said ${heard} back, and the customer did not correct it.`);
    if (back(after!, true)) return right('summary', 'corrected', `The AI agent said ${after} back, and the customer did not correct it.`, true);
    if (twice(heard!)) return right('live', 'twice', `The customer said ${heard} more than once.`);
    return unsure(`${heard} and ${after} are both ${REAL[kind]}. Nothing else on the call shows which is right.`);
  }
  // Only the notes have it: "silent", "missing" and "agent-only".
  if (tooShort) return right('live', 'too-short', `The call lasted ${tooShort.had} seconds. Saying everything in the notes, and what the AI agent said, takes about ${tooShort.needs}, even when talking very fast.`);
  const lost = type === 'silent' || kind === 'name' ? null : lostAnswer(kind, turns);
  if (lost && kind !== 'name' && (kind === 'place' || sameNumber(lost, fact)) && closeness(lost, spoken(fact)) >= A_LITTLE) return right('summary', 'lost', `The AI agent asked ${ASKED[kind].name}. The answer it heard, “${lost}”, ${NAMES_NO[kind]}.`);
  return unsure(type === 'agent-only' ? `On the call, only the AI agent said ${after}.` : `The AI agent never heard ${after}, and nothing else on the call explains why.`);
}
