
import { callsFrom,          } from './clean.js';

/** Other words people use for the same column. */
const COLUMNS                              = {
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

/** Reads CSV, with quotes around cells that hold commas or line breaks. */
export function table(text        )             {
  const rows             = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => { rows.at(-1) .push(cell); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ;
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

function rowsIn(text        )        {
  text = text.replace(/^\ufeff/, '').trim();
  let records                           ;
  if (/^[[{]/.test(text)) {
    let json         ;
    try { json = JSON.parse(text); } catch { throw new Error('This JSON file is broken, so it cannot be read.'); }
    const list = Array.isArray(json) ? json : (json                       ).calls;
    if (!Array.isArray(list)) throw new Error('This JSON file needs a list of calls.');
    records = list.filter(r => r && typeof r === 'object');
  } else {
    const [head = [], ...rows] = table(text);
    records = rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  }
  const rows = records.map(record => {
    const named = new Map(Object.entries(record).map(([k, v]) => [k.trim().toLowerCase(), v]));
    const row      = {};
    for (const [key, names] of Object.entries(COLUMNS)                           ) {
      const value = names.map(n => named.get(n)).find(v => typeof v === 'string' || typeof v === 'number');
      if (value !== undefined) row[key] = String(value);
    }
    return row;
  });
  if (!rows.some(r => 'transcript' in r)) throw new Error('No "transcript" column was found. Each call needs a transcript and its notes.');
  return rows;
}

/** Reads a CSV or JSON file of calls. A call is skipped when nothing says who is speaking. */
export function callsIn(text        )                                     {
  const rows = rowsIn(text);
  const calls = callsFrom(rows);
  return { calls, skipped: rows.length - calls.length };
}
