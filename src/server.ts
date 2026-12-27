import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCalls, loadReviews, saveReview, VERDICTS } from './store.ts';
import type { Verdict } from './types.ts';
import { withResults } from './clean.ts';
import { asJs, FONTS, SHARED } from './build.ts';

const PORT = Number(process.env.PORT ?? 5201);
const WEB = join(import.meta.dirname, '..', 'web');
const FILES: Record<string, [file: string, type: string]> = {
  '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'],
  '/logo.svg': ['logo.svg', 'image/svg+xml'],
  '/store.js': ['store-server.js', 'text/javascript'],
  ...Object.fromEntries(FONTS.map(name => [`/fonts/${name}`, [`fonts/${name}`, name.endsWith('.txt') ? 'text/plain' : 'font/woff2']])),
};

const HEADERS = {
  // The page may only talk to this program, so call text cannot be sent anywhere else.
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
};

function send(res: ServerResponse, status: number, body: string | Buffer, type = 'application/json') {
  res.writeHead(status, { ...HEADERS, 'content-type': `${type}; charset=utf-8` }).end(body);
}

async function body(req: IncomingMessage): Promise<string> {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 10_000) throw new Error('too long');
  }
  return text;
}

export const server = createServer(async (req, res) => {
  try {
    // Other websites open in the same browser must not be able to read or change anything here.
    const { port } = server.address() as { port: number };
    const mine = [`127.0.0.1:${port}`, `localhost:${port}`];
    if (!mine.includes(req.headers.host ?? '')) return send(res, 403, '{"error":"wrong address"}');
    const path = (req.url ?? '/').split('?')[0]!;

    if (req.method === 'GET') {
      const file = FILES[path];
      if (file) return send(res, 200, readFileSync(join(WEB, file[0])), file[1]);
      const shared = SHARED.find(name => path === `/check/${name}.js`);
      if (shared) return send(res, 200, asJs(shared), 'text/javascript');
      if (path === '/api/calls') {
        const { madeUp, calls } = loadCalls();
        return send(res, 200, JSON.stringify({ madeUp, calls: withResults(calls), reviews: loadReviews(madeUp) }));
      }
    }
    if (req.method === 'POST' && path === '/api/review') {
      if (!mine.some(m => req.headers.origin === `http://${m}`)) return send(res, 403, '{"error":"wrong origin"}');
      const { flag, verdict } = JSON.parse(await body(req)) as { flag: string; verdict: Verdict | null };
      const { madeUp, calls } = loadCalls();
      const known = withResults(calls).some(c => c.result.flags.some(f => f.id === flag));
      if (!known || !(verdict === null || VERDICTS.includes(verdict))) return send(res, 400, '{"error":"unknown flag or answer"}');
      saveReview(madeUp, flag, verdict);
      return send(res, 200, '{"ok":true}');
    }
    send(res, 404, '{"error":"not found"}');
  } catch (e) {
    send(res, 500, JSON.stringify({ error: e instanceof Error ? e.message : 'failed' }));
  }
});

if (import.meta.main) {
  // 127.0.0.1 means this computer only. Nobody else on the network can open it.
  // The checks run before it opens, so the first page load does not have to wait for them.
  withResults(loadCalls().calls);
  server.listen(PORT, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${PORT}`));
}
