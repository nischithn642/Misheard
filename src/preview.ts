import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { DOCS, publicFiles } from './build.ts';

/** Shows the public page on this computer, the way GitHub Pages would serve it. */
const PORT = Number(process.env.PORT ?? 5202);
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const NAMES = new Set([...Object.keys(publicFiles()), 'results.json']);

createServer((req, res) => {
  const name = (req.url ?? '/').split('?')[0]!.replace(/^\/misheard\//, '') || 'index.html';
  if (req.url === '/') return void res.writeHead(302, { location: '/misheard/' }).end();
  if (!NAMES.has(name) || !existsSync(join(DOCS, name))) return void res.writeHead(404).end('Not found');
  res.writeHead(200, { 'content-type': `${TYPES[extname(name)] ?? 'text/plain'}; charset=utf-8`, 'cache-control': 'no-store' }).end(readFileSync(join(DOCS, name)));
}).listen(PORT, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${PORT}/misheard/`));
