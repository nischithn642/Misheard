import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';
import { VERSION } from './mcp.ts';
import { zip } from './zip.ts';

const ROOT = join(import.meta.dirname, '..');
export const DOCS = join(ROOT, 'docs');
/** The font the page uses. Its licence has to travel with it. */
export const FONTS = ['anek.woff2', 'anek-rupee.woff2', 'OFL.txt'];
const read = (...path: string[]) => readFileSync(join(ROOT, ...path), 'utf8').replace(/\r\n/g, '\n');

/** The checks as plain JavaScript, so the page runs exactly the same ones as this program. */
export const SHARED = ['bring', 'check', 'clean', 'decide', 'facts', 'fixes', 'measured', 'names', 'score', 'tally', 'text', 'trust'];
/** What the installed tool has on top of that. */
const TOOL = [...SHARED, 'mcp', 'misheard', 'questions', 'run', 'tool'];
export const asJs = (name: string) =>
  stripTypeScriptTypes(read('src', `${name}.ts`)).replace(/from '\.\/(\w+)\.ts'/g, "from './$1.js'").replace(/[ \t]+$/gm, '');

/** The tool as plain JavaScript, because Node does not run TypeScript from everywhere. ".mjs" files work without any other file next to them. */
export const SCRIPTS = 'plugin/skills/misheard/scripts';
export const toolFiles = (): Record<string, string> =>
  Object.fromEntries(TOOL.map(name => [`${name}.mjs`, asJs(name).replace(/from '\.\/(\w+)\.js'/g, "from './$1.mjs'")]));

/** The file that Claude Desktop installs with a double click. */
export function desktopFile(): Buffer {
  const manifest = {
    manifest_version: '0.3', name: 'misheard', display_name: 'Misheard', version: VERSION,
    description: 'Finds the words an AI phone agent misheard, and writes one file with the fixes.',
    author: { name: 'nischithn642' }, repository: { type: 'git', url: 'https://github.com/nischithn642/call-check' }, icon: 'icon.png',
    server: { type: 'node', entry_point: 'server/misheard.mjs', mcp_config: { command: 'node', args: ['${__dirname}/server/misheard.mjs', 'mcp'], env: {} } },
    tools: [{ name: 'check_calls', description: 'Checks calls for misheard words' }, { name: 'explain_call', description: 'Explains one call' }],
  };
  return zip({
    'manifest.json': `${JSON.stringify(manifest, null, 2)}\n`,
    'icon.png': readFileSync(join(ROOT, 'web', 'logo.png')),
    ...Object.fromEntries(Object.entries(toolFiles()).map(([name, text]) => [`server/${name}`, text])),
  });
}

/** Every file of the public page. It is built from this list, so nothing else can end up in it. */
export function publicFiles(): Record<string, string | Buffer> {
  return {
    '.nojekyll': '',
    'index.html': read('web', 'index.html'),
    'app.js': read('web', 'app.js'),
    'style.css': read('web', 'style.css'),
    'logo.svg': read('web', 'logo.svg'),
    'launch.mp4': readFileSync(join(ROOT, 'video', 'misheard-launch.mp4')),
    'misheard.mcpb': desktopFile(),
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
  const tool = toolFiles();
  mkdirSync(join(ROOT, SCRIPTS), { recursive: true });
  for (const [name, text] of Object.entries(tool)) writeFileSync(join(ROOT, SCRIPTS, name), text);
  console.log(`Built ${Object.keys(files).length} files in docs/, and ${Object.keys(tool).length} in ${SCRIPTS}/.`);
}
