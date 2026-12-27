import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
export const DOCS = join(ROOT, 'docs');
/** The font the page uses. Its licence has to travel with it. */
export const FONTS = ['anek.woff2', 'anek-rupee.woff2', 'OFL.txt'];
const read = (...path: string[]) => readFileSync(join(ROOT, ...path), 'utf8').replace(/\r\n/g, '\n');

/** The checks as plain JavaScript, so the page runs exactly the same ones as this program. */
export const SHARED = ['bring', 'check', 'clean', 'decide', 'facts', 'fixes', 'tally', 'text'];
export const asJs = (name: string) =>
  stripTypeScriptTypes(read('src', `${name}.ts`)).replace(/from '\.\/(\w+)\.ts'/g, "from './$1.js'").replace(/[ \t]+$/gm, '');

/** Every file of the public page. It is built from this list, so nothing else can end up in it. */
export function publicFiles(): Record<string, string | Buffer> {
  return {
    '.nojekyll': '',
    'index.html': read('web', 'index.html'),
    'app.js': read('web', 'app.js'),
    'style.css': read('web', 'style.css'),
    'logo.svg': read('web', 'logo.svg'),
    'launch.mp4': readFileSync(join(ROOT, 'video', 'misheard-launch.mp4')),
    'store.js': read('web', 'store-browser.js'),
    'samples.json': read('samples', 'calls.json'),
    'example.csv': read('samples', 'example.csv'),
    ...Object.fromEntries(FONTS.map(name => [`fonts/${name}`, readFileSync(join(ROOT, 'web', 'fonts', name))])),
    ...Object.fromEntries(SHARED.map(name => [`check/${name}.js`, asJs(name)])),
  };
}

if (import.meta.main) {
  const files = publicFiles();
  // Filled in by "npm run results", and only when someone asks for it.
  if (!existsSync(join(DOCS, 'results.json'))) files['results.json'] = '{ "campaigns": [] }\n';
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(DOCS, name)), { recursive: true });
    writeFileSync(join(DOCS, name), text);
  }
  console.log(`Built ${Object.keys(files).length} files in docs/.`);
}
