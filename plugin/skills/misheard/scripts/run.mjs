
import { withResults } from './clean.mjs';
import { fixes, fixFile,            } from './fixes.mjs';
import { questions, withAnswers,               } from './questions.mjs';
import { chance, explain, score,                      } from './score.mjs';
import { callStatus, STATUSES,             } from './tally.mjs';

/** What the user told us, now or an earlier time. */












/** Everything in one go: checks the calls, uses what the user told us, writes the file, and picks the few questions that are left. */
export function run(calls        , told      , today        )          {
  // A name the user confirmed is a known name in every call, so the answers are read first.
  const first = withAnswers(withResults(calls, told.words), told.answers);
  const names = [...new Set([...told.words, ...first.names])];
  const { calls: done, own } = names.length > told.words.length ? withAnswers(withResults(calls, names), told.answers) : first;
  const f = fixes(done, {}, basis => chance(basis, own));
  const s = score(done, {}, own);
  const counts = Object.fromEntries(STATUSES.map(status => [status, done.filter(c => callStatus(c, {}) === status).length]))                          ;
  return { calls: done, counts, fixes: f, score: s, own, questions: questions(done, told.answers, own), file: fixFile(f, { calls: calls.length, madeUp: false, today, trust: explain(s) }) };
}
