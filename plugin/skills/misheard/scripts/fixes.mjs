
import { chance } from './score.mjs';
import { callStatus, flagStatus, soundPair, verdictOf,              } from './tally.mjs';




/** Everything someone should do after the calls were checked. */












const A                       = { place: 'a place', money: 'a budget', size: 'a home size', name: 'a name' };
const KINDS         = ['place', 'name', 'money', 'size'];
const list = (things          , word = 'and') => (things.length < 2 ? things.join('') : `${things.slice(0, -1).join(', ')} ${word} ${things.at(-1)}`);
const isPick = (f      ) => f.type === 'different' || f.type === 'sounds-like';

export const when = (at        ) => (at ? new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

/** What to do about the things found on one call, in one or more short sentences. */
export function todo(flags        , reviews         )         {
  const said           = [], never           = [], other           = [], change           = [], add           = [], remove           = [], open           = [];
  for (const f of flags) {
    const [status, verdict] = [flagStatus(f, reviews), verdictOf(f, reviews)];
    if (status === 'unsure') open.push(isPick(f) ? `${f.heard} or ${f.after}` : (f.after ?? f.heard) );
    else if (status === 'notes') {
      if (isPick(f)) change.push(`${f.after} to ${f.heard}`);
      else if (f.type === 'left-out') add.push(f.heard );
      else remove.push(f.after );
    } else if (status === 'missed') {
      if (verdict === 'neither') other.push(list([f.heard, f.after].filter(x => x !== null), 'or'));
      else (f.type === 'left-out' ? never : said).push((f.after ?? f.heard) );
    }
  }
  return [
    said.length && `Most likely said ${list(said)}.`,
    never.length && `Most likely never said ${list(never, 'or')}.`,
    other.length && `Did not say ${list(other, 'or')}.`,
    change.length && `Change ${list(change)} in the notes.`,
    add.length && `Add ${list(add)} to the notes.`,
    remove.length && `Remove ${list(remove)} from the notes.`,
    open.length && `Not sure about ${list(open)}.`,
  ].filter(Boolean).join(' ');
}

export function fixes(calls           , reviews         , sure                           = chance)        {
  const pairs = new Map                                                                                   ();
  const heardWrong = new Set      (), lost = new Set      ();
  let invented = false, mixedUp = false, leftOut = false;
  for (const { result } of calls) {
    const here = new Set        ();
    for (const f of result.flags) {
      const status = flagStatus(f, reviews);
      if (status === 'missed' || status === 'understood') heardWrong.add(f.kind);
      if (status === 'missed' && ['silent', 'missing', 'agent-only'].includes(f.type)) lost.add(f.kind);
      if (status === 'notes') {
        if (isPick(f)) mixedUp = true;
        else if (f.type === 'left-out') leftOut = true;
        else invented = true;
      }
      const pair = soundPair(f, reviews);
      if (!pair || here.has(pair)) continue;
      here.add(pair);
      const seen = pairs.get(pair) ?? { heard: f.heard , right: f.after , calls: 0, sure: 0, kind: f.kind };
      seen.calls++;
      seen.sure = Math.max(seen.sure, reviews[f.id] ? 100 : sure(f.decision.basis));
      pairs.set(pair, seen);
    }
  }
  const words = [...pairs.values()].sort((a, b) => b.calls - a.calls);
  const kinds = (from           ) => list(KINDS.filter(k => from.has(k)).map(k => A[k]), 'or');
  const items = (status        ) => calls.filter(c => callStatus(c, reviews) === status)
    .map(c => ({ id: c.id, url: c.url, when: when(c.at), todo: todo(c.result.flags, reviews) }));
  return {
    words: words.map(({ kind, ...w }) => w),
    teach: [...new Set(words.filter(w => w.kind !== 'money').map(w => w.right))],
    agent: [
      heardWrong.size && `When the customer says ${kinds(heardWrong)}, say it back and wait for a yes before you go on.`,
      lost.size && `If you asked for ${kinds(lost)} and the answer does not have one, ask once more before the next question.`,
      words.length && 'Some words are often heard wrong. If you hear the first one, ask if the customer means the second one:',
    ].filter(x => typeof x === 'string'),
    notes: [
      invented && 'Write only what the customer said on this call. Do not add details that nobody said.',
      mixedUp && 'If the AI agent said a detail back and the customer agreed, write that detail.',
      leftOut && 'Write every place, budget and home size the customer said.',
    ].filter(x => typeof x === 'string'),
    customers: items('missed'),
    correct: items('notes'),
    listen: items('unsure'),
  };
}

/** The lines someone pastes into the agent's instructions. */
export const agentLines = (f       )           => [...f.agent.map(line => `- ${line}`), ...f.words.map(w => `  - "${w.heard}": ${w.right}`)];

/** Call text must not be able to break the table, or be read as code or a web page. */
const safe = (text        ) => text.replace(/[\r\n`]+/g, ' ').replace(/\|/g, '\\|').replace(/</g, '&lt;');
const link = (url        ) => new URL(url).href.replace(/[()|]/g, c => `%${c.charCodeAt(0).toString(16)}`);

/** The file people take away. Plain Markdown, so a person can read it and an AI tool can follow it. */
export function fixFile(f       , { calls, madeUp, today, trust }                                                                     )         {
  const table = (head          , rows            ) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---|').join('')}`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n');
  const block = (lines          ) => ['```text', ...lines.map(l => l.replace(/[\r\n`]+/g, ' ')), '```'].join('\n');
  const items = (rows        , head = 'What was found') => table(['Call', 'When', head], rows.map(i => [i.url ? `[${safe(i.id)}](${link(i.url)})` : safe(i.id), i.when, safe(i.todo)]));
  const parts                             = [];
  if (f.words.length) parts.push(['Teach the AI agent these words',
    'For whoever sets up the AI agent. Many tools have a setting for this, called "keywords", "key terms" or "custom vocabulary".',
    table(['It heard', 'It should be', 'Calls', 'Sure, out of 100'], f.words.map(w => [safe(w.heard), safe(w.right), String(w.calls), String(w.sure)])) + (f.teach.length ? `\n\nWords to paste into that setting:\n\n${block(f.teach)}` : '')]);
  if (f.agent.length) parts.push(["Add these lines to the AI agent's instructions", 'For whoever sets up the AI agent.', block(agentLines(f))]);
  if (f.notes.length) parts.push(['Add these lines to the step that writes the notes', 'For whoever sets up the AI agent.', block(f.notes.map(l => `- ${l}`))]);
  if (f.customers.length) parts.push(['Check with these customers', 'For the sales team. The AI agent missed what they said, so it may have answered the wrong thing.', items(f.customers)]);
  if (f.correct.length) parts.push(['Correct these notes', 'For the sales team. Do this before anyone calls the customer back.', items(f.correct, 'What to do')]);
  if (f.listen.length) parts.push(['Listen to these calls', 'The text does not show who was wrong. Only the recording can.', items(f.listen)]);
  return [
    '# Fixes for your AI phone agent',
    `Made with Misheard on ${today}, from ${calls} ${madeUp ? 'made-up ' : ''}${calls === 1 ? 'call' : 'calls'}.`,
    parts.length ? 'Misheard compared what the AI agent heard with the notes written after each call. It did not listen to the recordings, so these are likely, not certain. Try each change on a few calls first.' : null,
    madeUp ? null : '**This file has details from customer calls.** Share it only with people who are allowed to see them.',
    ...(trust?.length ? ['## How far to trust this', trust.join('\n\n')] : []),
    ...parts.flatMap(([title, who, body], i) => [`## ${i + 1}. ${title}`, who, body]),
    parts.length ? null : 'No mistakes were found, so there is nothing to fix.',
  ].filter(x => x !== null).join('\n\n') + '\n';
}
