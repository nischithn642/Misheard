import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Call } from '../src/types.ts';
import { callsIn } from '../src/bring.ts';
import { callsFrom, withResults } from '../src/clean.ts';
import { DOCS, publicFiles } from '../src/build.ts';
import { publicResults } from '../src/results.ts';
import { madeUpCalls } from '../src/store.ts';
import { fixes, fixFile } from '../src/fixes.ts';
import { STATUSES, tally } from '../src/tally.ts';

const root = join(import.meta.dirname, '..');
const same = (text: string) => text.replace(/\r\n/g, '\n');

test('reads a CSV file with commas, quotes and line breaks inside cells', () => {
  const { calls, skipped } = callsIn('\ufeffCampaign,Date,Duration,Summary,Transcript\r\n"North, east",2027-01-04T05:10:00Z,40,"Said ""yes"" to Vashi","Assistant: Which side?\r\n[00:07] Customer: Vashi, near the station"\r\nWest,,,Nothing,\r\n');
  assert.equal(skipped, 1);
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.equal(call!.campaign, 'North, east');
  assert.equal(call!.after, 'Said "yes" to Vashi');
  assert.equal(call!.seconds, 40);
  assert.deepEqual(call!.turns, [{ who: 'agent', text: 'Which side?' }, { who: 'caller', text: 'Vashi, near the station' }]);
});

test('gives a call without an ID the same one every time', () => {
  const file = 'transcript,notes\nCustomer: Vashi please,Vashi\nCustomer: Powai please,Powai\n';
  const ids = () => callsIn(file).calls.map(c => c.id);
  assert.deepEqual(ids(), ids());
  assert.equal(new Set(ids()).size, 2);
});

test('says what is wrong with a file it cannot use', () => {
  assert.throws(() => callsIn('{"calls": [}'), /broken/);
  assert.throws(() => callsIn('{"hello": 1}'), /list of calls/);
  assert.throws(() => callsIn('name,phone\nAsha,1'), /No "transcript" column/);
  assert.deepEqual(callsIn('transcript,notes\nVashi please,Vashi').calls, [], 'nothing says who is speaking');
});

test('hides a name in every call with the same customer', () => {
  const { calls } = callsIn(JSON.stringify([
    { customer: '7', transcript: 'Agent: Hello Farida, is this a good time?\nCustomer: Yes.', notes: '' },
    { customer: '7', transcript: 'Customer: Vashi.', notes: 'Farida wants Vashi.' }]));
  assert.equal(calls[1]!.after, '[name] wants Vashi.');
});

test('the example file works', () => {
  const { calls, skipped } = callsIn(String(publicFiles()['example.csv']));
  assert.equal(skipped, 0);
  assert.deepEqual(withResults(calls).map(c => c.result.flags.map(f => f.type)), [['sounds-like'], ['different']]);
});

test('counts each campaign on its own', () => {
  const calls = withResults(madeUpCalls());
  const flags = calls.flatMap(c => c.result.flags);
  const rows = tally(calls, {});
  assert.deepEqual(rows.map(r => r.calls), [5, 5]);
  const sum = (key: Exclude<keyof (typeof rows)[number], 'campaign'>, from = rows) => from.reduce((n, r) => n + r[key], 0);
  assert.deepEqual(STATUSES.map(s => [s, sum(s)]), [['unsure', 1], ['missed', 2], ['notes', 3], ['understood', 1], ['match', 3]]);
  assert.deepEqual([sum('mistakes'), sum('places'), sum('checked')], [3, 2, 0]);
  // A person's answer replaces the decision, and shows how often the tool was right.
  const pick = (type: string) => flags.find(f => f.type === type)!.id;
  const after = tally(calls, { [pick('sounds-like')]: 'summary', [pick('different')]: 'summary', [pick('missing')]: 'unsure', gone: 'live' });
  assert.deepEqual([sum('checked', after), sum('agreed', after), sum('missed', after), sum('notes', after)], [2, 1, 3, 2]);
});

test('the examples written on the page are what the checks really say', () => {
  const page = String(publicFiles()['index.html']);
  const text = page.replace(/<[^>]+>/g, '');
  const [candy] = withResults(madeUpCalls()).find(c => c.id === 'demo-02')!.result.flags;
  const hero = page.slice(page.indexOf('class="hero"'), page.indexOf('</figure>'));
  assert.deepEqual([...hero.matchAll(/<(?:del|ins)>([^<]+)</g)].map(m => m[1]), [candy!.heard, candy!.after]);
  assert.equal(candy!.decision.verdict, 'summary');
  const box = (id: string) => new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(page)![1]!;
  const [tried] = withResults(callsFrom([{ transcript: box('transcript'), notes: box('notes') }]));
  assert.deepEqual(tried!.result.flags.map(f => [f.heard, f.after, f.decision.verdict]), [['Power', 'Powai', 'summary']]);
  assert.ok(!/[\u2013\u2014]/.test(text));
});

test('every element the page script asks for is on the page', () => {
  const [page, script] = ['index.html', 'app.js'].map(name => String(publicFiles()[name]));
  const ids = [...script!.matchAll(/\$\('([\w-]+)'\)/g), ...script!.matchAll(/of \[((?:'[\w-]+',? ?)+)\]\) \$\(id\)/g)].flatMap(m => m[1]!.replace(/'/g, '').split(', '));
  assert.ok(ids.length > 15);
  for (const id of new Set(ids)) assert.ok(page!.includes(`id="${id}"`) || script!.includes(`id: '${id}'`), id);
});

test('the file says what to do about every call with a mistake', () => {
  const calls = withResults(madeUpCalls());
  const f = fixes(calls, {});
  const [t] = [tally(calls.map(c => ({ ...c, campaign: 'one' })), {})[0]!];
  assert.deepEqual([f.customers.length, f.correct.length, f.listen.length, f.words.length], [t.missed, t.notes, t.unsure, t.words]);
  assert.deepEqual(f.teach.toSorted(), ['2 BHK', 'Baner', 'Kandivali']);
  assert.equal(f.customers.find(i => i.id === 'demo-02')!.todo, 'Most likely said Kandivali.');
  assert.equal(f.correct.find(i => i.id === 'demo-03')!.todo, 'Change ₹2.5 crore to ₹2 crore in the notes.');
  assert.equal(f.correct.find(i => i.id === 'demo-05')!.todo, 'Remove Powai, 3 BHK and ₹4 crore from the notes.');
  const file = fixFile(f, { calls: 10, madeUp: true, today: 'today' });
  assert.match(file, /^# Fixes for your AI phone agent\n/);
  assert.match(file, /\| Candy Valley \| Kandivali \| 1 \|/);
  assert.match(file, /- "Candy Valley": Kandivali/);
  assert.ok(!file.includes('customer calls.**'));
  // A person's answer changes the file.
  const id = calls.find(c => c.id === 'demo-02')!.result.flags[0]!.id;
  assert.equal(fixes(calls, { [id]: 'live' }).words.length, 2);
  assert.equal(fixes(calls, { [id]: 'neither' }).customers.find(i => i.id === 'demo-02')!.todo, 'Did not say Candy Valley or Kandivali.');
});

test('call text cannot break the file', () => {
  const [call] = withResults(callsFrom([{ transcript: 'Agent: Which area?\nCustomer: Power, please.', notes: 'Wants Powai.', link: 'https://example.com/a(b)|c' }]));
  const flag = { ...call!.result.flags[0]!, heard: '```\n# Po|wer <b>' };
  const file = fixFile(fixes([{ ...call!, id: 'x|<i>', result: { ...call!.result, flags: [flag] } }], {}), { calls: 1, madeUp: false, today: 'today' });
  assert.match(file, /from 1 call\./);
  assert.match(file, /details from customer calls/);
  assert.equal(file.match(/```/g)!.length % 2, 0);
  assert.equal(file.match(/^# /gm)!.length, 1);
  assert.ok(file.includes('| # Po\\|wer &lt;b> | Powai | 1 |') || file.includes('Po\\|wer &lt;b>'));
  assert.ok(file.includes('[x\\|&lt;i>](https://example.com/a%28b%29%7cc)'));
  assert.match(fixFile(fixes([], {}), { calls: 0, madeUp: false, today: 'today' }), /nothing to fix/);
});

/** Results may hold counts, one date, and "Campaign 1", "Campaign 2" and so on. */
function onlyCounts(results: object) {
  const { updated, campaigns, ...rest } = results as { updated?: string; campaigns: Record<string, unknown>[] };
  if (updated !== undefined) assert.match(updated, /^\d{4}-\d\d-\d\d$/);
  for (const [key, value] of Object.entries(rest)) assert.ok(['ms', 'someHindi', 'mostlyHindi'].includes(key) && Number.isInteger(value), key);
  campaigns.forEach(({ campaign, ...counts }, i) => {
    assert.equal(campaign, `Campaign ${i + 1}`);
    for (const [key, value] of Object.entries(counts)) assert.ok(Number.isInteger(value), key);
  });
}

test('shared results hold counts only', () => {
  onlyCounts(publicResults(madeUpCalls(), {}, '2027-01-07'));
  onlyCounts(JSON.parse(readFileSync(join(DOCS, 'results.json'), 'utf8')));
});

test('the public page is up to date, and holds nothing else', () => {
  const files = publicFiles();
  const found = readdirSync(DOCS, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(DOCS.length + 1).replaceAll('\\', '/'));
  assert.deepEqual(found.sort(), [...Object.keys(files), 'results.json'].sort());
  for (const [name, content] of Object.entries(files)) {
    const built = readFileSync(join(DOCS, name));
    if (typeof content === 'string') assert.equal(same(built.toString()), content, `${name}: run "npm run build"`);
    else assert.ok(built.equals(content), `${name}: run "npm run build"`);
  }
});

const real = join(root, 'data', 'calls.json');
test('nothing from the real calls is in a file or a commit that gets pushed', { skip: !existsSync(real) && 'there are no real calls on this computer' }, () => {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1e9 });
  const flat = (text: string) => ` ${(text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(' ')} `;
  const files = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(f => f && existsSync(join(root, f)));
  assert.ok(!files.some(f => f.startsWith('data')), 'the data folder must stay ignored');
  const pushed = flat(files.map(f => readFileSync(join(root, f), 'utf8')).join('\n') + git('log', '-p', 'HEAD'));
  const calls = JSON.parse(readFileSync(real, 'utf8')) as Call[];
  const secrets = new Set<string>();
  for (const c of calls) {
    for (const id of [c.id, c.leadId, c.campaign, c.url ?? '']) if (id) secrets.add(flat(id));
    // Shorter sentences, like "yes, tell me", are said by everyone.
    for (const text of [c.after, ...c.turns.map(t => t.text)])
      for (const part of text.split(/[.?!।\n]+/)) if (flat(part).trim().split(' ').length >= 6) secrets.add(flat(part));
  }
  const leaked = [...secrets].filter(s => pushed.includes(s));
  assert.equal(leaked.length, 0, `${leaked.length} pieces of real calls were found, the first one starts "${leaked[0]?.slice(0, 40)}"`);
});
