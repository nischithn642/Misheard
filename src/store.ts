import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Call } from './types.ts';
import { callsIn } from './bring.ts';

const ROOT = join(import.meta.dirname, '..');
export const DATA = process.env.CALL_CHECK_DATA ?? join(ROOT, 'data');
export const CALLS = join(DATA, 'calls.json');
export const VERDICTS = ['live', 'summary', 'neither', 'unsure'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8').replace(/^\ufeff/, ''));

function save(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  // Written to the side first, so a crash cannot leave half a file.
  writeFileSync(`${path}.tmp`, JSON.stringify(value, null, 1));
  renameSync(`${path}.tmp`, path);
}

export const madeUpCalls = (): Call[] => callsIn(readFileSync(join(ROOT, 'samples', 'calls.json'), 'utf8')).calls;

export function loadCalls(): { madeUp: boolean; calls: Call[] } {
  if (existsSync(CALLS)) return { madeUp: false, calls: readJson(CALLS) as Call[] };
  return { madeUp: true, calls: madeUpCalls() };
}

/** Adds new calls and replaces ones it already has. */
export function addCalls(calls: Call[]): number {
  const all = new Map((existsSync(CALLS) ? (readJson(CALLS) as Call[]) : []).map(c => [c.id, c]));
  for (const c of calls) all.set(c.id, c);
  save(CALLS, [...all.values()]);
  return all.size;
}

const reviewsPath = (madeUp: boolean) => join(DATA, madeUp ? 'reviews-made-up.json' : 'reviews.json');

export function loadReviews(madeUp: boolean): Record<string, Verdict> {
  const path = reviewsPath(madeUp);
  return existsSync(path) ? (readJson(path) as Record<string, Verdict>) : {};
}

export function saveReview(madeUp: boolean, flagId: string, verdict: Verdict | null) {
  const reviews = loadReviews(madeUp);
  if (verdict) reviews[flagId] = verdict;
  else delete reviews[flagId];
  save(reviewsPath(madeUp), reviews);
}
