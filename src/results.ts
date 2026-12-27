import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Call } from './types.ts';
import { withResults } from './clean.ts';
import { CALLS, loadCalls, loadReviews } from './store.ts';
import { tally } from './tally.ts';
import { words } from './text.ts';
import { DOCS } from './build.ts';

/** How much of what the customer said is written in the Hindi and Marathi script, from 0 to 1. */
function hindi(call: Call): number {
  const said = words(call.turns.filter(t => t.who === 'caller').map(t => t.text).join(' '));
  return said.length > 3 ? said.filter(w => /[\u0900-\u097f]/.test(w)).length / said.length : 0;
}

/** Counts only. Campaigns are numbered, because their names can name a client. */
export function publicResults(calls: Call[], reviews: Record<string, string>, today: string) {
  return {
    updated: today,
    someHindi: calls.filter(c => hindi(c) > 0).length,
    mostlyHindi: calls.filter(c => hindi(c) > 0.5).length,
    campaigns: tally(withResults(calls), reviews).map((t, i) => ({ ...t, campaign: `Campaign ${i + 1}` })),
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
