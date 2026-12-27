/** Puts the parts that trust/listen.py wrote back in order. Usage: node trust/join.ts trust/heard.json part0.json part1.json ... */
import { readFileSync, writeFileSync } from 'node:fs';

const [out, ...files] = process.argv.slice(2);
const parts = files.map(f => JSON.parse(readFileSync(f, 'utf8')) as object[]);
const all = Array.from({ length: parts.reduce((n, p) => n + p.length, 0) }, (_, i) => parts[i % parts.length]![Math.floor(i / parts.length)]);
writeFileSync(out!, `[\n${all.map(x => JSON.stringify(x)).join(',\n')}\n]\n`);
console.log(`Joined ${all.length} lines.`);
