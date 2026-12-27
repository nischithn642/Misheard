import type { Call, Result } from './types.ts';
import { checkCall, parseTranscript } from './check.ts';
import { facts, NUMBER } from './facts.ts';
import { learn } from './names.ts';
import { plain, whole } from './text.ts';

/** One call as it comes in from a file. Only the transcript is needed. */
export type Row = {
  id?: string;
  /** The same for every call with one person. */
  customer?: string;
  /** Used to hide the name. It is not kept. */
  name?: string;
  campaign?: string;
  date?: string;
  seconds?: string;
  /** Where to listen to the call. */
  link?: string;
  transcript?: string;
  notes?: string;
};

const SPEAKER = /^[ \t]*(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?[ \t]*)?(?:(agent|ai agent|voice agent|ai|assistant|bot)|(user|customer|client|lead|human))[ \t]*:[ \t]*/gimu;

/** Different phone tools name the two speakers differently. From here on they are AGENT and USER. */
const speakers = (transcript: string) => transcript.replace(/\r\n?/g, '\n').replace(SPEAKER, (_, agent) => (agent ? 'AGENT: ' : 'USER: '));

/** The same text always gives the same ID, so adding a file twice does not add its calls twice. */
function idFor(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677);
  }
  return ((a ^ (b >>> 16)) >>> 0).toString(36) + ((b ^ (a >>> 13)) >>> 0).toString(36);
}

// Spaces only, not line breaks: a line can end in "Miss", and the next one starts with "USER".
const TITLE = /(?:Mister|Missus|Miss|Mrs|Mr|Ms)\.?[ \t]+([\p{L}\p{M}]+(?:[ \t]+\p{Lu}[\p{L}\p{M}]+)?)/gu;
const GREETED = /^\s*AGENT:\s*(?:hello|hi|नमस्ते|हेलो)[\s,]+([\p{L}\p{M}]+)\s*,/iu;
/** "Hello Asha Rao, ...": a full name, with no comma after the greeting. */
const GREETED_FULL = /^\s*AGENT:\s*(?:hello|hi|नमस्ते|नमस्कार|हेलो)\s+([\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+){1,2})\s*,/iu;
const THANKED = /(?:धन्यवाद|शुक्रिया|नमस्ते|नमस्कार|हेलो|thank you|thanks)[\s,]+([\p{L}\p{M}]+)\s+(?:जी|ji)(?![\p{L}\p{M}])/giu;
const SAYS_NAME = /(?:मैं|मी)\s+([\p{L}\p{M}]+)\s+(?:बोल रहा|बोल रही|बोलतोय|बोलतेय)|(?:माझं|माझे)\s+(?:नाव|नांव)\s+([\p{L}\p{M}]+)/gu;
const WITH_JI = /^\s*AGENT:\s*(?:hello|hi|नमस्ते|हेलो)?[\s,]*([\p{L}\p{M}]+)\s+(?:जी|ji)(?![\p{L}\p{M}])/iu;
/** The polite "जी" is often joined to a name, sometimes with a Marathi ending after it. */
const JOINED_JI = /(?<![\p{L}\p{M}])([\p{L}\p{M}]{2,}[^\s\u094d])जी(?:ं[\p{L}\p{M}]*)?(?![\p{L}\p{M}])/gu;
const JOINED = '(?:जी[\\p{L}\\p{M}]*|च|ने|ला|शी|चा|ची|चे)?';
const SELF = /(?:[Mm]y name is|[Mm]era naam|मेरा नाम)\s+([\p{L}\p{M}]+(?:\s+\p{Lu}[\p{L}\p{M}]+)?)|(?:[Tt]his is|I am|I'm)\s+(\p{Lu}[\p{L}\p{M}]+(?:\s+\p{Lu}[\p{L}\p{M}]+)?)/gu;
const NOT_NAMES = new Set(['हां', 'हाँ', 'जी', 'ओके', 'ok', 'okay', 'haan', 'नहीं', 'the', 'a', 'about', 'not', 'fine', 'yes', 'no', 'sorry', 'mister', 'miss', 'missus', 'mr', 'mrs', 'ms', 'sir', 'madam', 'अंग्रे', 'इंग्र', 'अभी', 'भी', 'ही', 'तो', 'हिंदी', 'मराठी', 'क्या', 'से'].map(plain));

const DIGIT_WORD = [...NUMBER].filter(([, v]) => Number.isInteger(v) && v < 10).map(([w]) => w).concat('double', 'triple', 'डबल', 'ट्रिपल');
const SPOKEN_NUMBER = whole(`(?:(?:${DIGIT_WORD.join('|')}|\\d)[\\s,.-]+){5,}(?:${DIGIT_WORD.join('|')}|\\d+)`, 'giu');
const LONG_NUMBER = /\+?[\d०-९][\d०-९\s-]{5,}[\d०-९]/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function namesIn(name: string, transcript: string): string[] {
  const names = new Set<string>();
  for (const part of name.split(/\s+/)) if (part.length > 1) names.add(part);
  const add = (found: string) => { for (const part of found.split(/\s+/)) names.add(part); };
  for (const m of transcript.matchAll(TITLE)) add(m[1]!);
  for (const row of transcript.split('\n')) {
    const greeted = GREETED.exec(row) ?? WITH_JI.exec(row);
    if (greeted) add(greeted[1]!);
    const full = GREETED_FULL.exec(row);
    if (full) add(full[1]!);
    if (/^\s*AGENT:/.test(row)) for (const m of row.matchAll(THANKED)) add(m[1]!);
    if (row.startsWith('USER:')) for (const m of row.matchAll(SAYS_NAME)) add((m[1] ?? m[2])!);
    if (/^\s*AGENT:/.test(row)) for (const m of row.matchAll(JOINED_JI)) add(m[1]!);
    if (row.startsWith('USER:')) for (const m of row.matchAll(SELF)) add((m[1] ?? m[2])!);
  }
  // A place can follow "I'm" or "this is", and hiding it would hide what this tool looks for.
  return [...names].filter(n => !NOT_NAMES.has(plain(n)) && !facts(n).length);
}

/** Takes out names, phone numbers and email addresses. It can miss some: see the README. */
export function hide(text: string, names: string[]): string {
  let out = text.replace(EMAIL, '[email]').replace(LONG_NUMBER, '[number]').replace(SPOKEN_NUMBER, '[number]');
  for (const name of names) out = out.replace(whole(escape(name) + JOINED, 'giu'), '[name]');
  return out;
}

export function callsFrom(rows: Row[]): Call[] {
  const spoken = rows.map(row => ({ ...row, transcript: speakers(row.transcript ?? '') })).filter(row => parseTranscript(row.transcript).length);
  // A name heard in one call is hidden in all of this person's calls.
  const names = new Map<string | object, string[]>();
  const person = (row: Row) => row.customer || row;
  for (const row of spoken) names.set(person(row), [...(names.get(person(row)) ?? []), ...namesIn(row.name ?? '', row.transcript)]);
  return spoken.map(row => {
    const hidden = [...new Set(names.get(person(row)))];
    const at = new Date(row.date ?? '');
    return {
      id: row.id || idFor([row.campaign, row.date, row.transcript].join('\n')),
      leadId: row.customer ?? '',
      campaign: row.campaign?.trim() || 'No campaign',
      url: /^https:\/\//.test(row.link ?? '') ? row.link! : null,
      at: Number.isNaN(at.getTime()) ? '' : at.toISOString(),
      seconds: Number(row.seconds) > 0 ? Number(row.seconds) : null,
      turns: parseTranscript(hide(row.transcript, hidden)),
      after: hide(row.notes ?? '', hidden),
    };
  });
}

/** The same call, next to the same other calls, always gives the same result, so each one is worked out once. */
let known = new Map<string, Result>();
let knownFor = '';

/** Checks the calls together: names and habits that one call cannot show are learned from all of them. */
export function withResults(calls: Call[], own: string[] = [], line?: number) {
  const context = { ...learn(calls, own), ...(line !== undefined && { line }) };
  const around = JSON.stringify(context);
  if (around !== knownFor) { known = new Map(); knownFor = around; }
  return calls.map(call => {
    const key = JSON.stringify(call);
    const result = known.get(key) ?? checkCall(call, context);
    known.set(key, result);
    return { ...call, result };
  });
}
