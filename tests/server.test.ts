import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'call-check-'));
process.env.CALL_CHECK_DATA = dir;
const { server } = await import('../src/server.ts');
const root = join(import.meta.dirname, '..');
const run = (file: string, ...args: string[]) => execFileSync(process.execPath, [join(root, 'src', file), ...args], { env: { ...process.env, CALL_CHECK_DATA: dir }, encoding: 'utf8' });
let base = '';

before(async () => {
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

const review = (body: unknown, origin = base) =>
  fetch(`${base}/api/review`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const load = async () => (await fetch(`${base}/api/calls`)).json() as Promise<{ madeUp: boolean; calls: { id: string; result: { flags: { id: string }[] } }[]; reviews: Record<string, string> }>;

test('shows made-up calls until real ones are imported', async () => {
  const data = await load();
  assert.equal(data.madeUp, true);
  assert.equal(data.calls.length, 10);
  assert.match((await fetch(base)).headers.get('content-security-policy')!, /connect-src 'self'/);
});

test('saves an answer, changes it and takes it back', async () => {
  const flag = (await load()).calls.flatMap(c => c.result.flags)[0]!.id;
  assert.equal((await review({ flag, verdict: 'summary' })).status, 200);
  assert.equal((await load()).reviews[flag], 'summary');
  assert.equal((await review({ flag, verdict: null })).status, 200);
  assert.deepEqual((await load()).reviews, {});
  assert.equal((await review({ flag, verdict: 'maybe' })).status, 400);
  assert.equal((await review({ flag: 'nope', verdict: 'live' })).status, 400);
});

test('other websites cannot read or change anything', async () => {
  const flag = (await load()).calls.flatMap(c => c.result.flags)[0]!.id;
  assert.equal((await review({ flag, verdict: 'live' }, 'https://example.com')).status, 403);
  const status = await new Promise(ok => request(`${base}/api/calls`, { headers: { host: 'example.com' } }, r => { r.resume(); ok(r.statusCode); }).end());
  assert.equal(status, 403);
});

test('imports, then clears', async () => {
  const sample = join(root, 'samples', 'calls.json');
  assert.match(run('import.ts', sample), /Added 10 calls\. 10 in total/);
  assert.match(run('import.ts', sample), /10 in total/, 'the same calls are not added twice');
  assert.ok(!/Yusuf|यूसुफ/.test(readFileSync(join(dir, 'calls.json'), 'utf8')));
  assert.equal((await load()).madeUp, false);
  assert.match(run('clear.ts'), /Deleted/);
  assert.equal(existsSync(join(dir, 'calls.json')), false);
  assert.equal((await load()).madeUp, true);
});
