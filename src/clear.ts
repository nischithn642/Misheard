import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { CALLS, DATA } from './store.ts';

const mine = [CALLS, join(DATA, 'reviews.json'), join(DATA, 'reviews-made-up.json')].filter(existsSync);
for (const path of mine) rmSync(path);
console.log(mine.length ? `Deleted ${mine.length} files: the imported calls and the review notes.` : 'Nothing to delete.');
