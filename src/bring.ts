import type { Call } from './types.ts';
import { callsFrom, type Row } from './clean.ts';

/** Other words people use for the same column. */
const COLUMNS: Record<keyof Row, string[]> = {
  id: ['id', 'call_id', 'call id'],
  customer: ['customer', 'customer_id', 'customer id'],
  name: ['name', 'customer name'],
  campaign: ['campaign', 'campaign_name', 'campaign name'],
  date: ['date', 'time', 'at', 'started'],
  seconds: ['seconds', 'duration', 'duration_sec'],
  link: ['link', 'url', 'recording'],
  transcript: ['transcript', 'heard'],
  notes: ['notes', 'summary'],
};
export const COLUMN_NAMES = Object.keys(COLUMNS) as (keyof Row)[];
/** Which column of the file holds what, when it has other names. "a.b" is the "b" inside of "a". */
export type Columns = Partial<Record<keyof Row, string>>;

const inside = (record: Record<string, unknown>, path: string): unknown =>
  path in record ? record[path] : path.split('.').reduce<unknown>((at, key) => (at && typeof at === 'object' ? (at as Record<string, unknown>)[key] : undefined), record);

/** A cell as text. Some tools save a transcript as a list of turns. */
function asText(value: unknown): string | undefined {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (!Array.isArray(value)) return undefined;
  const first = (turn: Record<string, unknown>, keys: string[]) => keys.map(k => turn[k]).find(v => typeof v === 'string');
  const turns = value.filter(t => t && typeof t === 'object').map(t => [first(t, ['role', 'speaker', 'who']), first(t, ['text', 'content', 'message'])]);
  return turns.filter(([who, text]) => who && text).map(([who, text]) => `${who}: ${String(text).replace(/\s+/g, ' ')}`).join('\n') || undefined;
}

/** Reads CSV, with quotes around cells that hold commas or line breaks. */
export function table(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => { rows.at(-1)!.push(cell); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ',') endCell();
    else if (c === '\n') { endCell(); rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  endCell();
  return rows.filter(r => r.some(x => x.trim()));
}

function rowsIn(text: string, columns: Columns): Row[] {
  text = text.replace(/^\ufeff/, '').trim();
  let records: Record<string, unknown>[];
  if (/^[[{]/.test(text)) {
    let json: unknown;
    try { json = JSON.parse(text); } catch {
      // One call on each line is also common.
      try { json = text.split('\n').filter(l => l.trim()).map(l => JSON.parse(l) as unknown); } catch { throw new Error('This JSON file is broken, so it cannot be read.'); }
    }
    const list = Array.isArray(json) ? json : (json as { calls?: unknown }).calls;
    if (!Array.isArray(list)) throw new Error('This JSON file needs a list of calls.');
    records = list.filter(r => r && typeof r === 'object');
  } else {
    const [head = [], ...rows] = table(text);
    records = rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  }
  const rows = records.map(record => {
    const named = new Map(Object.entries(record).map(([k, v]) => [k.trim().toLowerCase(), v]));
    const row: Row = {};
    for (const [key, names] of Object.entries(COLUMNS) as [keyof Row, string[]][]) {
      const value = columns[key] ? asText(inside(record, columns[key])) : names.map(n => asText(named.get(n))).find(v => v !== undefined);
      if (value !== undefined) row[key] = value;
    }
    return row;
  });
  if (!rows.some(r => 'transcript' in r)) {
    const has = [...new Set(records.flatMap(r => Object.keys(r)))].slice(0, 40).join(', ');
    throw new Error(`No "transcript" column was found. Each call needs a transcript and its notes. This file has: ${has || 'nothing'}.`);
  }
  return rows;
}

/** Reads a CSV or JSON file of calls. A call is skipped when nothing says who is speaking. */
export function callsIn(text: string, columns: Columns = {}): { calls: Call[]; skipped: number } {
  const rows = rowsIn(text, columns);
  const calls = callsFrom(rows);
  return { calls, skipped: rows.length - calls.length };
}
