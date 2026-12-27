import type { Decision, Flag, Kind, Result, Turn } from './types.ts';
import { bareNumbers, facts } from './facts.ts';
import { plain, words } from './text.ts';

type Undecided = Omit<Flag, 'decision'>;

/** Words that answer nothing on their own. */
export const EMPTY = new Set(('hello hallo hi yes no ok okay haan han ji hmm uh um thank you thanks bye ' +
  'हेलो हैलो हॅलो हां हाँ जी नहीं ओके अच्छा हम्म').split(' ').map(plain));
export const BUDGET = /budget|figure|बजट|बजेट|कितने का/iu;

/** Polite replies. After a question, they do not mean that an answer was lost. */
const POLITE = new Set('ठीक है हैं मैम मैडम मॅडम सर sir madam mam fine sure right बोलिए बोलो बोला boliye'.split(' ').map(plain));

const ASKED: Record<Kind, { by: RegExp; name: string }> = {
  place: { by: /which (?:side|area|part|location)|what area|where are you looking|किस (?:तरफ|area|एरिया|इलाके)|कौन ?सा (?:area|एरिया)|कौन ?सी तरफ|कोणत्या (?:भाग|area|एरिया)|kis (?:taraf|area)/iu, name: 'which area' },
  money: { by: BUDGET, name: 'for a budget' },
  size: { by: /(?:which|what) size|how many (?:bhk|bedrooms?)|कितने (?:bhk|बीएचके|कमरे)/iu, name: 'for a home size' },
};
const NAMES_NO: Record<Kind, string> = { place: 'names no place', money: 'has no amount in it', size: 'has no home size in it' };
const REAL: Record<Kind, string> = { place: 'real places', money: 'possible amounts', size: 'possible sizes' };

const NO = /^[\s,.]*(?:no|not|nahi|nahin|nako|नहीं|नही|नाही|नको)(?![\p{L}\p{M}])/iu;
const YES = /^[\s,.]*(?:yes|yeah|yep|right|correct|sure|okay|ok|haan|han|ji|हाँ|हां|जी|ठीक|हो|होय|बरोबर|सही)(?![\p{L}\p{M}])/iu;
/** From this many places up, the agent is reading out a list, not repeating what it heard. */
const LIST = 5;

const names = (text: string, label: string, kind: Kind): boolean => {
  const found = facts(text).filter(f => f.kind === kind);
  return found.length < LIST && found.some(f => f.label === label);
};

/** True when one of the agent's next two replies names it. With "unopposed", the customer must also speak again and not say no. */
function repeated(label: string, flag: Undecided, turns: Turn[], unopposed = false): boolean {
  let replies = 0;
  for (let i = (flag.line ?? 0) + 1; i < turns.length && replies < 2; i++) {
    if (turns[i]!.who !== 'agent') continue;
    replies++;
    if (!names(turns[i]!.text, label, flag.kind)) continue;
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
function lostAnswer(kind: Kind, turns: Turn[]): string | null {
  for (const [i, turn] of turns.entries()) {
    if (turn.who !== 'agent' || !ASKED[kind].by.test(turn.text)) continue;
    const until = turns.findIndex((t, j) => j > i && t.who === 'agent');
    const reply = turns.slice(i + 1, until < 0 ? undefined : until).map(t => t.text).join(' ');
    const real = words(plain(reply)).filter(w => !EMPTY.has(w) && !POLITE.has(w)).length;
    if (real > 0 && real <= 4 && !facts(reply).length && !(kind === 'money' && bareNumbers(reply).length)) return reply.trim().replace(/[\s.।,?]+$/u, '');
  }
  return null;
}

/**
 * Works out who was most likely wrong, from the text alone, and says why.
 * "summary" means the notes are right, "live" means what the agent heard is right, "unsure" means the text cannot settle it.
 */
export function decide(flag: Undecided, turns: Turn[], { tooShort }: Pick<Result, 'tooShort'>): Decision {
  const { type, kind, after } = flag;
  // A plain "28" is what was heard, not an amount yet.
  const heard = flag.heard && /^[\d.]+$/.test(flag.heard) ? `“${flag.heard}”` : flag.heard;
  const unsure = (why: string): Decision => ({ verdict: 'unsure', understood: false, why });

  if (type === 'sounds-like') {
    const real = facts(heard!).some(f => f.kind === kind && f.label !== after);
    if (repeated(after!, flag, turns)) return { verdict: 'summary', understood: true, why: `“${heard}” sounds like ${after}, the notes say ${after}, and so did the AI agent in its reply.` };
    if (real) return unsure(`“${heard}” and ${after} are both ${REAL[kind]}, and they sound alike.`);
    return { verdict: 'summary', understood: false, why: `“${heard}” sounds like ${after}, and the notes say ${after}.` };
  }
  if (type === 'left-out') {
    if (repeated(heard!, flag, turns, true)) return { verdict: 'live', understood: false, why: `The AI agent said ${heard} back, and the customer did not correct it.` };
    if (turns.filter(t => t.who === 'caller' && facts(t.text).some(f => f.label === heard)).length > 1) return { verdict: 'live', understood: false, why: `The customer said ${heard} more than once.` };
    return unsure(`${heard} was heard once, and nobody repeated it.`);
  }
  if (type === 'different') {
    if (repeated(heard!, flag, turns, true)) return { verdict: 'live', understood: false, why: `The AI agent said ${heard} back, and the customer did not correct it.` };
    if (repeated(after!, flag, turns, true)) return { verdict: 'summary', understood: true, why: `The AI agent said ${after} back, and the customer did not correct it.` };
    return unsure(`${heard} and ${after} are both ${REAL[kind]}. Nothing else on the call shows which is right.`);
  }
  // Only the notes have it: "silent", "missing" and "agent-only".
  if (tooShort) return { verdict: 'live', understood: false, why: `The call lasted ${tooShort.had} seconds. Saying everything in the notes, and what the AI agent said, takes about ${tooShort.needs}, even when talking very fast.` };
  const lost = type === 'silent' ? null : lostAnswer(kind, turns);
  if (lost) return { verdict: 'summary', understood: false, why: `The AI agent asked ${ASKED[kind].name}. The answer it heard, “${lost}”, ${NAMES_NO[kind]}.` };
  return unsure(type === 'agent-only' ? `On the call, only the AI agent said ${after}.` : `The AI agent never heard ${after}, and nothing else on the call explains why.`);
}
