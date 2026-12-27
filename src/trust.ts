import type { Basis } from './types.ts';
import { MEASURED } from './measured.ts';

/** Below this chance of being right, out of 100, the tool does not decide. */
export const LINE = 75;

/**
 * A careful guess of how often something is right, from how often it was right in a test.
 * 9 right out of 9 does not prove "always", so a small test gives a lower number. (The low end of a Wilson interval: nine times in ten, the true share is above it.)
 */
export function careful({ n, right }: { n: number; right: number }): number {
  if (!n) return 0;
  const z = 1.2816;
  const p = right / n;
  return Math.floor((100 * (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n)))) / (1 + (z * z) / n));
}

/** The chance, out of 100, that a decision with this kind of proof is right. */
export const measured = (basis: Basis): number => careful(MEASURED.proof[basis] ?? { n: 0, right: 0 });
