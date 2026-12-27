import type { Basis } from './types.ts';

type Count = { n: number; right: number };

/** Written by "npm run trust". Do not change by hand. */
export const MEASURED: { calls: number; decided: Count; words: Count; found: Count; alone: Count; falseAlarm: Count; bareWords: Count; bareFound: Count; proof: Partial<Record<Basis, Count>> } = {
  calls: 1000,
  /** Decisions that were right. */
  decided: { n: 569, right: 566 },
  /** Suggested words that were exactly what the customer said. */
  words: { n: 502, right: 499 },
  /** Misheard words it found. */
  found: { n: 939, right: 622 },
  /** Calls it settled without a person. */
  alone: { n: 1000, right: 742 },
  /** Calls with no mistake that it flagged anyway. */
  falseAlarm: { n: 119, right: 13 },
  /** The same, when there are no notes to compare with. */
  bareWords: { n: 195, right: 195 },
  bareFound: { n: 939, right: 195 },
  /** How often each kind of proof was right. Each recording counts once. */
  proof: {
    'echo': { n: 20, right: 20 },
    'kept': { n: 16, right: 16 },
    'lost': { n: 30, right: 23 },
    'seen-once': { n: 2, right: 0 },
    'sounds-close': { n: 53, right: 52 },
    'sounds-near': { n: 31, right: 29 },
    'sounds-number': { n: 5, right: 5 },
    'too-short': { n: 28, right: 28 },
    'unclear-heard': { n: 25, right: 25 },
    'usual': { n: 1, right: 1 },
  },
};
