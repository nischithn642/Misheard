/** Used by the public page. There is no server: calls and answers are kept in this browser only. */
import { callsIn } from './check/bring.js';
import { withResults } from './check/clean.js';

export const inBrowser = true;
export const trouble = 'This browser may be blocking storage for this page.';

const CALLS = 'call-check-calls';
const ANSWERS = 'call-check-answers';
const kept = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } };
let mine = kept(CALLS, []);
let reviews = kept(ANSWERS, {});

const get = async name => { const res = await fetch(name); if (!res.ok) throw new Error(`${name} is missing`); return res.text(); };

export async function load() {
  const calls = mine.length ? mine : callsIn(await get('./samples.json')).calls;
  const real = await get('./results.json').then(JSON.parse).catch(() => null);
  return { madeUp: !mine.length, calls: withResults(calls), reviews: { ...reviews }, real: real?.campaigns.length ? real : null };
}

export async function save(flag, verdict) {
  const next = { ...reviews };
  if (verdict) next[flag] = verdict;
  else delete next[flag];
  localStorage.setItem(ANSWERS, JSON.stringify(next));
  reviews = next;
}

function add(calls, skipped) {
  if (!calls.length) throw new Error('Nothing says who is speaking. Start each line of the call with "Agent:" or "Customer:".');
  const next = [...new Map([...mine, ...calls].map(c => [c.id, c])).values()];
  try { localStorage.setItem(CALLS, JSON.stringify(next)); } catch { throw new Error('These calls do not fit in the storage this browser allows. Add fewer at a time.'); }
  mine = next;
  return { ids: calls.map(c => c.id), skipped };
}

export const addFile = text => { const { calls, skipped } = callsIn(text); return add(calls, skipped); };

export function clear() {
  localStorage.removeItem(CALLS);
  localStorage.removeItem(ANSWERS);
  mine = [];
  reviews = {};
}
