import { readFileSync } from 'node:fs';
import { addCalls } from './store.ts';
import { callsIn } from './bring.ts';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: npm run import -- <calls.csv or calls.json> [more files]');
  process.exit(1);
}
const read = files.map(f => callsIn(readFileSync(f, 'utf8')));
const calls = read.flatMap(r => r.calls);
const skipped = read.reduce((n, r) => n + r.skipped, 0);
if (!calls.length) {
  console.error('No calls were found. Each transcript line needs to start with "Agent:" or "Customer:". Nothing was saved.');
  process.exit(1);
}
const total = addCalls(calls);
console.log(`Added ${calls.length} calls. ${total} in total, in data/calls.json.`);
if (skipped) console.log(`Skipped ${skipped}: no transcript, or nothing says who is speaking.`);
console.log('Names, phone numbers and emails were taken out, but some can slip through. Delete the file you imported from when you are done with it.');
