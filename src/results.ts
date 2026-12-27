import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Call } from './types.ts';
import { withResults } from './clean.ts';
import { CALLS, loadCalls, loadReviews } from './store.ts';
import { hindi, tally } from './tally.ts';
import { DOCS } from './build.ts';

/** Counts only. Campaigns are numbered, because their names can name a client. */
export function publicResults(calls: Call[], reviews: Record<string, string>, today: string) {
  const start = performance.now();
  const checked = withResults(calls);
  return {
    updated: today,
    /** How long this computer took to check them all, in thousandths of a second. */
    ms: Math.round(performance.now() - start),
    someHindi: calls.filter(c => hindi(c) > 0).length,
    mostlyHindi: calls.filter(c => hindi(c) > 0.5).length,
    campaigns: tally(checked, reviews).map((t, i) => ({ ...t, campaign: `Campaign ${i + 1}` })),
  };
}

if (import.meta.main) {
  if (!existsSync(CALLS)) {
    console.error('There are no real calls on this computer, so there are no results to share.');
    process.exit(1);
  }
  const results = publicResults(loadCalls().calls, loadReviews(false), new Date().toISOString().slice(0, 10));
  writeFileSync(join(DOCS, 'results.json'), JSON.stringify(results, null, 1) + '\n');
  console.log(JSON.stringify(results, null, 1));
  console.log('\nSaved in docs/results.json. These counts become public when you push. Read them first.');
}
