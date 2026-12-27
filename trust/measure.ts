/**
 * Measures how often Misheard is right, on calls where the true words are known.
 * Usage: node trust/measure.ts [tune]
 * Without "tune" it uses the names and lines that the rules were never tuned on, and saves the numbers in src/measured.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Basis, Call, Flag, Verdict } from '../src/types.ts';
import { withResults } from '../src/clean.ts';
import { facts } from '../src/facts.ts';
import { plain } from '../src/text.ts';
import { careful, LINE } from '../src/trust.ts';
import { testCalls, type Truth } from './calls.ts';

export type Count = { n: number; right: number };
const add = (c: Count, right: boolean) => { c.n++; if (right) c.right++; };

/** What a perfect listener would have answered. */
export function answer(flag: Flag, truth: Truth): Verdict {
  const said = (label: string | null) => label !== null && truth.said.some(s => s.kind === flag.kind && (s.label === label || facts(label).some(f => f.label === s.label) || plain(label) === plain(s.label)));
  if (flag.after !== null && said(flag.after)) return 'summary';
  if (flag.type === 'left-out') return said(flag.heard) ? 'live' : 'summary';
  if (flag.type === 'different' && !said(flag.heard) || flag.type === 'sounds-like') return said(flag.heard) ? 'live' : 'neither';
  return 'live';
}

/** With the line at 0, every kind of proof decides, so each can be measured. Without it, this is what people get. */
export function measure(calls: Call[], truth: Truth[], line?: number) {
  /** The same recording can be in many calls. Here it counts once, so a lucky one cannot make a proof look better than it is. */
  const once = new Map<string, boolean>();
  const byBasis: Partial<Record<Basis, Count>> = {};
  const decided = { n: 0, right: 0 }, words = { n: 0, right: 0 }, found = { n: 0, right: 0 }, settled = { n: 0, right: 0 }, falseAlarm = { n: 0, right: 0 }, notes = { n: 0, right: 0 };
  let unsure = 0;
  const wrong: { call: string; flag: Flag; truth: Verdict }[] = [];
  withResults(calls, [], line).forEach((call, i) => {
    const t = truth[i]!;
    for (const f of call.result.flags) {
      const { verdict, basis } = f.decision;
      if (verdict === 'unsure') { unsure++; continue; }
      const ok = verdict === answer(f, t);
      add(decided, ok);
      const key = [basis, f.type, f.heard, f.after, basis === 'lost' ? f.decision.why : '', ok].join('|');
      if (!once.has(key)) { once.set(key, ok); add(byBasis[basis] ??= { n: 0, right: 0 }, ok); }
      if (f.type === 'sounds-like' && verdict === 'summary') add(words, ok);
      if (!ok) wrong.push({ call: call.id, flag: f, truth: answer(f, t) });
    }
    // Every word the AI wrote down wrong: did a finding point at the right word?
    for (const s of t.said.filter(s => !s.right)) add(found, call.result.flags.some(f => f.kind === s.kind && f.after === s.label));
    for (const label of t.wrongNotes) add(notes, call.result.flags.some(f => f.after === label));
    const clean = t.said.every(s => s.right) && !t.wrongNotes.length && !t.leftOut.length;
    if (clean) add(falseAlarm, call.result.flags.length > 0);
    add(settled, !call.result.flags.some(f => f.decision.verdict === 'unsure'));
  });
  return { decided, words, found, notes, settled, falseAlarm, unsure, byBasis, wrong };
}

type Proof = Partial<Record<Basis, Count>>;

/** How often each kind of proof was right, with and without notes to compare with. */
export function proof(set: 'tune' | 'test'): Proof {
  const { calls, truth } = testCalls(set);
  return { ...measure(calls, truth, 0).byBasis, ...measure(calls.map(c => ({ ...c, after: '' })), truth, 0).byBasis };
}

/** Does the score mean what it says? The first half gives the score, the other half shows how many were really right. */
export function kept(): { said: number; right: Count } {
  const from = proof('tune');
  const { calls, truth } = testCalls('test');
  const { wrong } = measure(calls, truth, 0);
  const bad = new Set(wrong.map(w => w.flag.id));
  const chances = withResults(calls, [], 0).flatMap(c => c.result.flags).filter(f => f.decision.verdict !== 'unsure')
    .map(f => ({ chance: careful(from[f.decision.basis] ?? { n: 0, right: 0 }), ok: !bad.has(f.id) })).filter(f => f.chance >= LINE);
  return { said: Math.round(chances.reduce((n, f) => n + f.chance, 0) / chances.length), right: { n: chances.length, right: chances.filter(f => f.ok).length } };
}

const percent = (c: Count) => (c.n ? `${Math.round((100 * c.right) / c.n)}%`.padStart(4) : '   -');
const show = (name: string, c: Count) => console.log(name.padEnd(46), percent(c), `(${c.right} of ${c.n})`);

if (import.meta.main) {
  const set = process.argv[2] === 'tune' ? 'tune' : 'test';
  const { calls, truth } = testCalls(set);
  const table = proof(set);
  /** The limits come from the saved numbers, so when those change this has to run once more. */
  const save = (m: ReturnType<typeof measure>, bare: ReturnType<typeof measure>) => {
    const count = (c: Count) => `{ n: ${c.n}, right: ${c.right} }`;
    const text = `import type { Basis } from './types.ts';

type Count = { n: number; right: number };

/** Written by "npm run trust". Do not change by hand. */
export const MEASURED: { calls: number; decided: Count; words: Count; found: Count; alone: Count; falseAlarm: Count; bareWords: Count; bareFound: Count; proof: Partial<Record<Basis, Count>> } = {
  calls: ${calls.length},
  /** Decisions that were right. */
  decided: ${count(m.decided)},
  /** Suggested words that were exactly what the customer said. */
  words: ${count(m.words)},
  /** Misheard words it found. */
  found: ${count(m.found)},
  /** Calls it settled without a person. */
  alone: ${count(m.settled)},
  /** Calls with no mistake that it flagged anyway. */
  falseAlarm: ${count(m.falseAlarm)},
  /** The same, when there are no notes to compare with. */
  bareWords: ${count(bare.words)},
  bareFound: ${count(bare.found)},
  /** How often each kind of proof was right. Each recording counts once. */
  proof: {
${Object.entries(table).sort().map(([basis, c]) => `    '${basis}': ${count(c)},`).join('\n')}
  },
};
`;
    const file = join(import.meta.dirname, '..', 'src', 'measured.ts');
    const same = readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === text;
    writeFileSync(file, text);
    console.log(same ? '\nThe saved numbers in src/measured.ts are up to date.' : '\nSaved new numbers in src/measured.ts. The limits depend on them, so run this once more.');
  };
  const m = measure(calls, truth);
  const bare = measure(calls.map(c => ({ ...c, after: '' })), truth);
  console.log(`${calls.length} ${set} calls, as people get it`);
  show('Decisions that were right', m.decided);
  show('Suggested words that were exactly right', m.words);
  show('Misheard words it found', m.found);
  show('Wrong details in the notes it found', m.notes);
  show('Calls settled without a person', m.settled);
  show('Calls with no mistake, flagged anyway', m.falseAlarm);
  show('Without notes: suggested words exactly right', bare.words);
  show('Without notes: misheard words it found', bare.found);
  console.log('\nEach kind of proof, each recording counted once');
  for (const [basis, c] of Object.entries(table).sort((a, b) => b[1].n - a[1].n)) console.log(`  ${basis.padEnd(44)}`, percent(c), `(${c.right} of ${c.n}), careful: ${careful(c)}${careful(c) < LINE ? ', so not decided' : ''}`);
  if (set === 'test') { const k = kept(); console.log(`\nA score of ${k.said} from the tuning half: really right on the test half ${percent(k.right)} (${k.right.right} of ${k.right.n})`); save(m, bare); }
  else for (const w of measure(calls, truth, 0).wrong.slice(0, 25)) console.log(w.call, w.flag.type, w.flag.kind, `heard "${w.flag.heard}" notes "${w.flag.after}"`, w.flag.decision.verdict, w.flag.decision.basis, w.flag.score ?? '', '=> truth', w.truth);
}
