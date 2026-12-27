
import { MEASURED } from './measured.mjs';
import { callStatus, hindi, verdictOf,              } from './tally.mjs';
import { measured } from './trust.mjs';


/** How often this user agreed with the tool, for each kind of proof. */


/** The test counts as this many answers. A few answers from the user can then move the score. */
const TEST_COUNTS_AS = 10;

/** The chance, out of 100, that a decision with this kind of proof is right: from the test, moved by the user's own answers. */
export function chance(basis       , own      = {})         {
  if (basis === 'person') return 100;
  const mine = own[basis] ?? { n: 0, right: 0 };
  return Math.round((measured(basis) * TEST_COUNTS_AS + 100 * mine.right) / (TEST_COUNTS_AS + mine.n));
}












export function score(calls           , reviews         , own      = {})        {
  const decided = calls.flatMap(c => c.result.flags).filter(f => verdictOf(f, reviews) !== 'unsure');
  const of = (f      ) => (reviews[f.id] ? 100 : chance(f.decision.basis, own));
  return {
    score: decided.length ? Math.round(decided.reduce((n, f) => n + of(f), 0) / decided.length) : null,
    decisions: decided.length,
    settled: calls.filter(c => callStatus(c, reviews) !== 'unsure').length,
    calls: calls.length,
    hindi: calls.filter(c => hindi(c) > 0.5).length,
  };
}

const percent = ({ n, right }                              ) => Math.round((100 * right) / n);

/** The score in words, with what it does not cover. */
export function explain(s       )           {
  const calls = (n        ) => `${n} ${n === 1 ? 'call' : 'calls'}`;
  return [
    s.score === null ? 'Trust score: none, because nothing had to be decided.' : `Trust score: ${s.score} out of 100. Of every 100 decisions like these, about ${s.score} or more should be right.`,
    `It settled ${s.settled} of ${calls(s.calls)} by itself.${s.settled < s.calls ? ' The rest are marked "not sure", and do not count in the score.' : ''}`,
    `The score comes from a test on ${MEASURED.calls.toLocaleString('en-US')} made-up calls where the true words are known. In that test ${percent(MEASURED.decided)}% of the decisions were right, and it found ${percent(MEASURED.found)}% of the misheard words. So some mistakes are not in this list.`,
    s.hindi > 0 && `The test calls are in English. In ${s.hindi} of your ${calls(s.calls)} the customer mostly spoke Hindi or Marathi, and the score is not tested for those.`,
  ].filter(x => typeof x === 'string');
}
