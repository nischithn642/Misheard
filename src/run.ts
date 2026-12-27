import type { Call } from './types.ts';
import { withResults } from './clean.ts';
import { fixes, fixFile, type Fixes } from './fixes.ts';
import { questions, withAnswers, type Question } from './questions.ts';
import { chance, explain, score, type Own, type Score } from './score.ts';
import { callStatus, STATUSES, type Status } from './tally.ts';

/** What the user told us, now or an earlier time. */
export type Told = { answers: Record<string, string>; words: string[] };

export type Outcome = {
  calls: ReturnType<typeof withResults>;
  counts: Record<Status, number>;
  fixes: Fixes;
  score: Score;
  own: Own;
  questions: Question[];
  file: string;
};

/** Everything in one go: checks the calls, uses what the user told us, writes the file, and picks the few questions that are left. */
export function run(calls: Call[], told: Told, today: string): Outcome {
  // A name the user confirmed is a known name in every call, so the answers are read first.
  const first = withAnswers(withResults(calls, told.words), told.answers);
  const names = [...new Set([...told.words, ...first.names])];
  const { calls: done, own } = names.length > told.words.length ? withAnswers(withResults(calls, names), told.answers) : first;
  const f = fixes(done, {}, basis => chance(basis, own));
  const s = score(done, {}, own);
  const counts = Object.fromEntries(STATUSES.map(status => [status, done.filter(c => callStatus(c, {}) === status).length])) as Record<Status, number>;
  return { calls: done, counts, fixes: f, score: s, own, questions: questions(done, told.answers, own), file: fixFile(f, { calls: calls.length, madeUp: false, today, trust: explain(s) }) };
}
