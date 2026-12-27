import type { Call, Flag, Result } from './types.ts';
import { facts } from './facts.ts';
import { chance, type Own } from './score.ts';
import { plain } from './text.ts';

type Checked = Call & { result: Result };

export type Question = {
  /** The two words, like "Power = Powai". The answer is sent back with it. */
  id: string;
  text: string;
  options: string[];
  /** How many calls the answer settles. */
  calls: number;
};

/** Never ask more than this. */
export const MOST = 3;
/** Calls times doubt. Below this, the answer would change too little to bother someone. */
const WORTH = 0.4;

const id = (f: Flag) => `${f.heard} = ${f.after}`;
const key = (text: string) => plain(text).replace(/\s+/g, ' ').trim();
/** Only names can be answered by someone who knows the business but did not hear the call. Nobody can know a budget that way. */
const canAsk = (f: Flag) => (f.kind === 'place' || f.kind === 'name') && f.heard !== null && f.after !== null;
/** Both words are names, so the question is which one. */
const bothReal = (f: Flag) => f.type === 'different' || facts(f.heard!).some(x => x.kind === f.kind);

/** The few questions that settle the most calls. */
export function questions(calls: Checked[], answers: Record<string, string>, own: Own = {}): Question[] {
  const asked = new Set(Object.keys(answers).map(key));
  const pairs = new Map<string, { flag: Flag; calls: Set<string>; doubt: number }>();
  for (const call of calls) for (const f of call.result.flags) {
    if (!canAsk(f) || asked.has(key(id(f))) || f.decision.basis === 'person') continue;
    const seen = pairs.get(key(id(f))) ?? { flag: f, calls: new Set(), doubt: 0 };
    seen.calls.add(call.id);
    seen.doubt += f.decision.verdict === 'unsure' ? 0.5 : 1 - chance(f.decision.basis, own) / 100;
    pairs.set(key(id(f)), seen);
  }
  return [...pairs.values()].filter(p => p.doubt >= WORTH).sort((a, b) => b.doubt - a.doubt).slice(0, MOST).map(({ flag: f, calls }) => {
    const where = `(${calls.size} ${calls.size === 1 ? 'call' : 'calls'})`;
    return bothReal(f)
      ? { id: id(f), text: `The AI heard “${f.heard}”, but the notes say “${f.after}” ${where}. Which one do your customers ask for?`, options: [f.after!, f.heard!, 'Both', 'Not sure'], calls: calls.size }
      : { id: id(f), text: `The AI wrote “${f.heard}”, and the notes say “${f.after}” ${where}. Is “${f.after}” the right name?`, options: ['Yes', 'No', 'Not sure'], calls: calls.size };
  });
}

/** What one answer means. Anything that is not one of the options is taken as the right name. */
function meaning(f: Flag, answer: string): { verdict: 'summary' | 'live' | 'neither'; name?: string } | null {
  const a = key(answer);
  if (/^(both|both are real|not sure|unsure|don'?t know|i don'?t know|skip|)$/.test(a)) return null;
  if (a === key(f.after!) || /^(yes|y|haan|han)$/.test(a)) return { verdict: 'summary', name: f.after! };
  if (a === key(f.heard!)) return { verdict: 'live', name: f.heard! };
  if (/^(no|n|nahi)$/.test(a)) return { verdict: 'neither' };
  return { verdict: 'summary', name: answer.trim() };
}

/** Uses the answers for every call with the same two words, and counts how often the tool had it right. */
export function withAnswers(calls: Checked[], answers: Record<string, string>): { calls: Checked[]; own: Own; names: string[] } {
  const byKey = new Map(Object.entries(answers).map(([k, v]) => [key(k), v]));
  const own: Own = {};
  const counted = new Set<string>();
  const names = new Set<string>();
  const done = calls.map(call => ({ ...call, result: { ...call.result, flags: call.result.flags.map(f => {
    const answer = canAsk(f) ? byKey.get(key(id(f))) : undefined;
    const means = answer === undefined ? null : meaning(f, answer);
    if (!means) return f;
    const same = means.verdict === 'summary' && key(means.name!) === key(f.after!);
    if (means.name) names.add(means.name);
    if (f.decision.verdict !== 'unsure' && !counted.has(key(id(f)))) {
      counted.add(key(id(f)));
      const c = (own[f.decision.basis] ??= { n: 0, right: 0 });
      c.n++;
      if (f.decision.verdict === (means.verdict === 'summary' && !same ? 'neither' : means.verdict)) c.right++;
    }
    return { ...f, ...(means.verdict === 'summary' && { after: means.name! }), decision: { verdict: means.verdict, basis: 'person' as const, understood: f.decision.understood && same, why: `You said ${means.name ?? `it is not ${f.after}`}.` } };
  }) } }));
  return { calls: done, own, names: [...names] };
}
