import * as store from './store.js';
import { callsFrom, withResults } from './check/clean.js';
import { facts, PLACE_COUNT } from './check/facts.js';
import { agentLines, fixes, fixFile, todo, when } from './check/fixes.js';
import { MEASURED } from './check/measured.js';
import { explain, score } from './check/score.js';
import { callStatus, flagStatus, hindi, tally, verdictOf } from './check/tally.js';

const $ = id => document.getElementById(id);

/** Builds an element. Text always goes in as text, so call content can never run as code. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== false && v !== undefined) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

let state = { madeUp: true, calls: [], reviews: {}, real: null };
/** What the list shows: one kind of result or "all", and one campaign or null for all of them. */
let shown = 'all';
let campaign = null;
/** The calls that are open in the list, by ID. */
const open = new Set();
/** Said once above the list, after calls were added. */
let notice = null;

const ORDER = ['missed', 'notes', 'unsure', 'understood', 'match'];
const LABEL = { missed: 'AI missed it', notes: 'Notes wrong', unsure: 'Not sure', understood: 'Heard wrong, still understood', match: 'No mistake found' };

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const length = s => (s === null ? '' : s < 60 ? plural(s, 'second') : `${Math.floor(s / 60)} min ${s % 60} sec`);

/** Two different things were written down. Otherwise only one of the two texts has it. */
const isPick = f => f.type === 'different' || f.type === 'sounds-like';
const heard = f => f.heard && (f.type === 'sounds-like' || /^[\d.]+$/.test(f.heard) ? `“${f.heard}”` : f.heard);
const value = f => f.after ?? heard(f);

/** The wrong words crossed out, and the right ones beside them. */
function correction(f, reviews) {
  const verdict = verdictOf(f, reviews);
  if (verdict === 'unsure') return el('span', {}, isPick(f) ? `${heard(f)} or ${f.after}?` : `${value(f)}?`);
  const [wrong, right] = verdict === 'summary' ? [heard(f), f.after] : verdict === 'live' ? [f.after, heard(f)] : [[heard(f), f.after].filter(Boolean).join(' and '), null];
  return el('span', {}, wrong && el('del', {}, wrong), wrong && right ? ' ' : null, right && el('ins', {}, right));
}

function outcome(f, reviews) {
  const verdict = verdictOf(f, reviews);
  const sure = Boolean(reviews[f.id]);
  const said = sure ? 'said' : 'most likely said';
  const never = sure ? 'never said' : 'most likely never said';
  if (verdict === 'unsure') return isPick(f) ? `The customer said ${heard(f)} or ${f.after}. The text cannot show which.` : `The customer may have said ${value(f)}. The text cannot show it.`;
  if (verdict === 'neither') return 'The customer said something else. The AI agent and the notes are both wrong.';
  if (verdict === 'live') {
    if (isPick(f)) return `The customer ${said} ${heard(f)}. The notes are wrong.`;
    return f.type === 'left-out' ? `The customer ${said} ${f.heard}. The notes left it out.` : `The customer ${never} ${f.after}. The notes are wrong.`;
  }
  if (f.type === 'left-out') return `The customer ${never} ${f.heard}. The AI agent misheard.`;
  if (flagStatus(f, reviews) === 'understood') return `The customer ${said} ${f.after}. The AI agent wrote it down wrong, but still understood.`;
  return `The customer ${said} ${f.after}. The AI agent ${isPick(f) ? 'misheard' : 'missed it'}.`;
}

/** The one thing to do about a finding. */
function fixFor(f, reviews) {
  const status = flagStatus(f, reviews);
  if (status === 'unsure') return 'listen to the recording.';
  if (status === 'notes') return `${todo([f], reviews).replace(/^./, c => c.toLowerCase())}`;
  const teach = f.type === 'sounds-like' && verdictOf(f, reviews) === 'summary' && f.kind !== 'money' ? `teach the AI agent the word ${f.after}` : null;
  if (status === 'understood') return teach ? `${teach}.` : 'none needed.';
  return `${teach ? `${teach}, and check` : 'check'} with this customer.`;
}

/** The heard words, marked inside the line they came from. */
function marked(text, words) {
  // "₹22 lakh" is how this page writes it. In the line itself, look for the number.
  if (!text.toLowerCase().includes(words.toLowerCase())) words = /[\d.]+/.exec(words)?.[0] ?? '';
  const at = words ? text.toLowerCase().indexOf(words.toLowerCase()) : -1;
  return at < 0 ? [text] : [text.slice(0, at), el('mark', {}, text.slice(at, at + words.length)), text.slice(at + words.length)];
}
const bubble = (who, content) => el('li', { class: who }, el('span', { class: 'who' }, who === 'agent' ? 'AI agent' : 'Customer'), el('span', { class: 'said' }, content));

/** What a person can answer. "live" means what was heard on the call is right, "summary" means the notes are right. */
function choices(f) {
  const rest = [['neither', 'Something else'], ['unsure', "Can't tell"]];
  if (isPick(f)) return [['live', heard(f)], ['summary', f.after], ...rest];
  const [yes, no] = f.type === 'left-out' ? ['live', 'summary'] : ['summary', 'live'];
  return [[yes, `Yes, ${value(f)}`], [no, 'No, never'], ...rest];
}

/** One finding: the correction, what it means, and why. With "fix", a person can put it right. "alone" means the row above already shows the correction. */
function finding(f, reviews, fix, alone) {
  const answered = reviews[f.id];
  const item = el('li', { class: 'finding', 'data-flag': f.id },
    alone ? null : el('p', { class: 'fix' }, correction(f, reviews)),
    el('p', {}, outcome(f, reviews)),
    el('p', { class: 'why' }, answered ? 'You decided this.' : f.decision.why),
    el('p', {}, el('strong', {}, 'Fix: '), fixFor(f, reviews)));
  if (fix) {
    const act = el('div', { class: 'act' });
    const plain = (text, onclick) => el('button', { type: 'button', class: 'plain', onclick }, text);
    const ask = () => {
      act.replaceChildren(el('p', {}, isPick(f) ? 'What did the customer say?' : `Did the customer say ${value(f)}?`),
        el('div', { class: 'choices' }, choices(f).map(([v, text]) => el('button', { type: 'button', onclick: () => fix(f, v) }, text))));
      act.querySelector('button').focus();
    };
    act.replaceChildren(plain(f.decision.verdict === 'unsure' && !answered ? 'I know the answer' : 'Change this answer', ask), answered ? plain('Undo my answer', () => fix(f, null)) : '');
    item.append(act);
  }
  return item;
}

/* ---------- My results ---------- */

const time = s => { const m = Math.floor(s / 60); return m < 60 ? plural(m, 'minute') : `${plural(Math.floor(m / 60), 'hour')} ${plural(m % 60, 'minute')}`; };
/** Each result, and what to do about it. */
const MEANS = {
  missed: ['The AI missed it', 'Check with the customer'],
  understood: ['Misheard, but still understood', 'Teach it the word'],
  notes: ['The notes were wrong', 'Correct them'],
  unsure: ['Not sure who was wrong', 'Listen to the call'],
  match: ['No mistake found', 'Nothing to do'],
};

function drawResults() {
  const real = state.real ?? (state.madeUp || store.inBrowser ? null : {
    campaigns: tally(state.calls, state.reviews), mostlyHindi: state.calls.filter(c => hindi(c) > 0.5).length,
  });
  for (const id of ['results', 'to-results']) $(id).hidden = !real;
  if (!real) return;
  const sum = key => real.campaigns.reduce((n, t) => n + t[key], 0);
  const groups = Object.keys(MEANS);
  const [calls, checked, agreed] = ['calls', 'checked', 'agreed'].map(sum);
  const marks = el('ul', { class: 'groups' }, groups.filter(sum).map(s => el('li', { 'data-s': s },
    el('div', { 'aria-hidden': 'true' }, Array.from({ length: sum(s) }, () => el('i', { class: s }))),
    el('p', {}, el('strong', {}, String(sum(s))), MEANS[s][0]), el('small', {}, MEANS[s][1]))));
  // Five marks high for about a hundred calls, and higher for more, so that the whole picture fits.
  marks.style.setProperty('--high', Math.max(5, Math.ceil(calls / 22)));
  $('results').replaceChildren(
    el('h2', {}, 'In ', el('ins', {}, String(sum('missed') + sum('understood'))), ` of ${calls} real calls, the AI most likely misheard`),
    marks,
    el('div', { class: 'clock' },
      el('p', {}, el('b', {}, 'Listening to all of them:'), ` more than ${time(sum('seconds'))}`), el('div', { class: 'bar' }),
      el('p', {}, el('b', {}, 'Misheard:'), ` ${real.ms ? (real.ms < 1000 ? 'less than a second' : `about ${plural(Math.round(real.ms / 1000), 'second')}`) : 'a few seconds'}`), el('div', { class: 'bar short' })),
    el('p', { class: 'note' }, `The tool made these decisions from text. I have checked ${checked || 'none'} of them myself. The fixes have not been tried on a real AI agent yet.`),
    el('details', { class: 'more' }, el('summary', {}, 'More about these numbers'),
      el('p', {}, `The file with the fixes lists ${sum('words')} misheard words. Place names were the hardest: ${sum('places')} of the ${sum('mistakes')} things the AI got wrong.`),
      checked ? el('p', {}, `I agreed with ${agreed < checked ? `${agreed} of the ${checked}` : checked === 1 ? 'the one' : `all ${checked}`} I checked.${checked < 30 ? ' That is too few to say how often the tool is right.' : ''}`) : null,
      el('p', {}, `I picked these calls because the customer spoke Hindi or Marathi, mostly so in ${real.mostlyHindi}, and I tuned the rules on them. They do not show how often AI agents mishear in general.`),
      el('p', {}, 'The calls are private and are not on this website. The example calls are made up.'),
      real.campaigns.length > 1 ? campaignTable(real.campaigns, groups) : null));
}

/** One dot for each thing in the test, so the parts that went wrong can be seen. */
function field({ n, right }, high) {
  const wide = Math.ceil(n / high);
  const dots = (from, to) => Array.from({ length: to - from }, (_, i) => `M${Math.floor((from + i) / high) * 10 + 5} ${((from + i) % high) * 10 + 5}h0`).join('');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${wide * 10} ${high * 10}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, d] of [['right', dots(0, right)], ['wrong', dots(right, n)]]) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', name);
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function drawTrust() {
  const of = ({ n, right }) => el('b', {}, `${right} of ${n}`);
  $('fields').replaceChildren(
    el('figure', { class: 'decided' }, field(MEASURED.decided, 18), el('figcaption', {}, 'When it decides, it is almost always right: ', of(MEASURED.decided))),
    el('figure', { class: 'found' }, field(MEASURED.found, 18), el('figcaption', {}, 'But it finds only about two in three misheard words: ', of(MEASURED.found))));
  $('tested').textContent = `From a test on ${MEASURED.calls.toLocaleString('en-IN')} made-up calls, in English, with computer voices. Hindi and Marathi were not tested.`;
}

/** One row for each campaign. The roles keep it a table for screen readers when a phone shows it stacked. */
function campaignTable(rows, groups) {
  const columns = [['Calls', 'calls'], ...groups.map(s => [LABEL[s], s])];
  return el('table', { role: 'table', class: 'numbers' },
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' }, ['Campaign', ...columns.map(c => c[0])].map(c => el('th', { scope: 'col', role: 'columnheader' }, c)))),
    el('tbody', { role: 'rowgroup' }, rows.map(t => el('tr', { role: 'row' }, el('th', { scope: 'row', role: 'rowheader' }, t.campaign),
      columns.map(([label, key]) => el('td', { role: 'cell', 'data-label': label }, String(t[key])))))));
}

/* ---------- The file with the fixes ---------- */

const FEW = 4;
/** The first few rows, and how many more are in the file. */
const few = (rows, draw) => el('ul', {}, rows.slice(0, FEW).map(r => el('li', {}, draw(r))), rows.length > FEW ? el('li', { class: 'note' }, `and ${rows.length - FEW} more in the file`) : null);

const fileText = () => fixFile(fixes(state.calls, state.reviews), {
  calls: state.calls.length, madeUp: state.madeUp, trust: explain(score(state.calls, state.reviews)), today: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
});

function drawFixes() {
  const f = fixes(state.calls, state.reviews);
  const words = f.words.length ? [el('h3', {}, 'Teach the AI these words'), few(f.words, w => [el('del', {}, w.heard), ' ', el('ins', {}, w.right)])] : null;
  const jobs = [['missed', f.customers, 'customer to check with', 'customers to check with'], ['notes', f.correct, 'note to correct', 'notes to correct'], ['unsure', f.listen, 'call to listen to', 'calls to listen to']]
    .filter(([, rows]) => rows.length).map(([status, rows, one, many]) => el('details', { class: 'job' },
      el('summary', {}, el('i', { class: status, 'aria-hidden': 'true' }), el('strong', {}, String(rows.length)), rows.length === 1 ? one : many),
      few(rows, i => [el('b', {}, i.when || i.id), ' ', i.todo])));
  const lines = [[f.agent, "For the AI agent's instructions", agentLines(f).slice(0, f.agent.length + FEW)], [f.notes, 'For the step that writes the notes', f.notes.map(l => `- ${l}`)]].filter(([rows]) => rows.length);
  $('file-text').replaceChildren(...[
    words && el('div', {}, words), jobs.length ? el('div', {}, jobs) : null,
    lines.length ? el('details', { class: 'more' }, el('summary', {}, 'Lines to paste, so it happens less'), lines.flatMap(([, title, text]) => [el('h4', {}, title), el('pre', {}, text.join('\n'))])) : null,
    words || jobs.length || lines.length ? null : el('p', {}, 'No mistakes were found, so there is nothing to fix.'),
  ].filter(Boolean));
  $('fixes-title').textContent = state.madeUp ? 'You get one file with the fixes' : 'Your file with the fixes';
  $('fixes-from').replaceChildren(...(state.madeUp
    ? ['Made from ten made-up calls. ', store.inBrowser ? el('a', { href: '#many' }, 'Get one for your own calls') : 'Import your own calls to get yours.']
    : [`Made from your ${plural(state.calls.length, 'call')}. It has details from customer calls, so share it only with people who are allowed to see them.`]));
}

document.addEventListener('click', async e => {
  const button = e.target.closest('[data-get]');
  if (!button) return;
  const say = button.textContent;
  if (button.dataset.get === 'file') {
    const url = URL.createObjectURL(new Blob([fileText()], { type: 'text/markdown' }));
    el('a', { href: url, download: 'misheard-fixes.md' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  try { await navigator.clipboard.writeText(fileText()); button.textContent = 'Copied'; } catch { button.textContent = 'Could not copy'; }
  setTimeout(() => { button.textContent = say; }, 2000);
});

/* ---------- Try it ---------- */

function drawAnswer() {
  const [transcript, notes] = [$('transcript').value, $('notes').value];
  const say = text => $('answer').replaceChildren(el('p', {}, text));
  if (!transcript.trim()) return say('Type what the AI heard on the call.');
  if (!notes.trim()) return say('Type the notes too, so there is something to compare.');
  const [call] = withResults(callsFrom([{ transcript, notes }]));
  if (!call) return say('Start each line of the call with “Agent:” or “Customer:”, so it can tell who is speaking.');
  const { flags } = call.result;
  if (flags.length) return $('answer').replaceChildren(el('ol', {}, flags.map(f => finding(f, {}))));
  const same = facts(call.after).map(f => f.label);
  say(same.length ? `No mistake found. The call and the notes both say ${new Intl.ListFormat('en').format(same)}.` : 'It found nothing to compare. The notes have no place, budget or home size that it knows.');
}

/* ---------- The calls ---------- */

const inCampaign = () => state.calls.filter(c => campaign === null || c.campaign === campaign);

function body(call) {
  const { flags, askedAgain } = call.result;
  const lines = new Set(flags.map(f => f.line));
  return el('div', { class: 'body' },
    flags.length ? el('ol', {}, flags.map(f => finding(f, state.reviews, (g, v) => answer(call, g, v), flags.length === 1)))
      : el('p', {}, call.after ? 'The places, budgets and home sizes are the same on the call and in the notes.' : 'Nothing was written after this call.'),
    el('div', { class: 'both' },
      el('div', {}, el('h4', {}, 'Heard while talking'),
        el('ol', { class: 'chat' }, call.turns.map((t, i) => bubble(t.who, lines.has(i) ? marked(t.text, flags.find(f => f.line === i).heard) : t.text))),
        askedAgain ? el('p', { class: 'note' }, `The AI agent asked the customer to repeat ${askedAgain === 1 ? 'once' : `${askedAgain} times`}.`) : null),
      el('div', {}, el('h4', {}, 'Written afterwards'), el('p', { class: 'notes' }, call.after || 'Nothing.'),
        el('p', { class: 'note' }, [length(call.seconds), call.campaign, state.madeUp ? '' : `Call ID ${call.id}`].filter(Boolean).join(', ')))));
}

function row(call) {
  const { flags } = call.result;
  const status = callStatus(call, state.reviews);
  const title = flags.length ? flags.slice(0, 3).flatMap((f, i) => [i ? ', ' : null, correction(f, state.reviews)]) : [call.after || 'No notes to compare'];
  const node = el('details', { class: 'call', 'data-id': call.id, open: open.has(call.id) },
    el('summary', {}, el('i', { class: status, 'aria-hidden': 'true' }), el('span', { class: flags.length ? 'title' : 'title quiet' }, title, flags.length > 3 ? ` and ${flags.length - 3} more` : null),
      el('span', { class: 'status' }, LABEL[status]), el('span', { class: 'when' }, when(call.at))),
    open.has(call.id) ? body(call) : null);
  node.addEventListener('toggle', () => {
    if (!node.open) return void open.delete(call.id);
    open.add(call.id);
    if (!node.querySelector('.body')) node.append(body(call));
  });
  return node;
}

function drawCalls() {
  const calls = inCampaign();
  const groups = Map.groupBy(calls, c => callStatus(c, state.reviews));
  if (shown !== 'all' && !groups.has(shown)) shown = 'all';
  const names = tally(state.calls, {});
  const tab = (key, text, n) => el('button', { type: 'button', 'data-tab': key, 'aria-pressed': String(shown === key), onclick: () => { shown = key; drawCalls(); $('calls').querySelector(`[data-tab="${key}"]`).focus(); } }, `${text} `, el('b', {}, String(n)));
  const mine = store.inBrowser && !state.madeUp;
  const title = state.madeUp ? 'Example calls' : store.inBrowser ? 'Your calls' : 'Real calls';
  $('to-calls').textContent = title;
  $('calls').replaceChildren(...[
    el('h2', { tabindex: '-1' }, title),
    notice ? el('p', { class: 'notice', role: 'status' }, notice) : null,
    el('p', {}, state.madeUp ? 'These are made up. Open one to see why.'
      : store.inBrowser ? 'They stay in this browser. Open one to see why. You do not have to check them, but you can correct any answer.'
        : 'Keep these on this computer. Open one to see why. You do not have to check them, but you can correct any answer.'),
    state.madeUp ? null : el('p', { class: 'actions' }, el('button', { type: 'button', class: 'go', 'data-get': 'file' }, 'Download the fixes'), el('a', { class: 'second', href: '#fixes' }, 'See what is in it')),
    names.length > 1 && !state.madeUp ? el('div', { class: 'campaign' }, el('label', { for: 'campaign' }, 'Campaign'),
      el('select', { id: 'campaign', onchange: e => { campaign = e.target.value === '' ? null : names[e.target.value].campaign; drawCalls(); $('campaign').focus(); } },
        el('option', { value: '' }, `All campaigns (${state.calls.length})`),
        names.map((t, i) => el('option', { value: String(i), selected: t.campaign === campaign }, `${t.campaign} (${t.calls})`))))
      : names[0] && !state.madeUp ? el('p', { class: 'note' }, `Campaign: ${names[0].campaign}`) : null,
    el('div', { class: 'tabs', role: 'group', 'aria-label': 'Show' }, tab('all', 'All', calls.length), ORDER.filter(s => groups.has(s)).map(s => tab(s, LABEL[s], groups.get(s).length))),
    el('div', { class: 'list' }, ORDER.filter(s => shown === 'all' || shown === s).flatMap(s => groups.get(s) ?? []).map(row)),
    mine ? remover() : null,
  ].filter(Boolean));
}

function remover() {
  const box = el('div', { class: 'remove' });
  const plain = (text, onclick) => el('button', { type: 'button', class: 'plain', onclick }, text);
  const ask = sure => box.replaceChildren(...(sure
    ? [el('p', {}, `Delete ${plural(state.calls.length, 'call')} and your answers? They cannot be brought back.`),
      plain('Delete them', async () => { store.clear(); await refresh(); $('calls').querySelector('h2').focus(); }),
      plain('Keep them', () => { ask(false); box.querySelector('button').focus(); })]
    : [plain('Delete my calls from this browser', () => { ask(true); box.querySelector('button').focus(); })]));
  ask(false);
  return box;
}

async function answer(call, f, verdict) {
  const box = () => $('calls').querySelector(`[data-flag="${CSS.escape(f.id)}"]`);
  try { await store.save(f.id, verdict); } catch {
    box()?.querySelector('.error')?.remove();
    box()?.append(el('p', { class: 'error', role: 'alert' }, `Your answer was not saved. ${store.trouble}`));
    return;
  }
  if (verdict) state.reviews[f.id] = verdict;
  else delete state.reviews[f.id];
  // Keep the call on screen, even when its result just changed.
  if (shown !== 'all') shown = callStatus(call, state.reviews);
  drawResults();
  drawFixes();
  drawCalls();
  box()?.querySelector('button')?.focus();
}

/** Loads the calls again and draws everything that depends on them. */
async function refresh() {
  state = await store.load();
  state.calls.sort((a, b) => b.at.localeCompare(a.at));
  shown = 'all';
  campaign = null;
  open.clear();
  drawResults();
  drawFixes();
  drawCalls();
  notice = null;
}

$('covers').textContent = `It knows ${PLACE_COUNT} places around Mumbai and Pune, budgets and home sizes, in English, Hindi and Marathi. Nothing you type is saved or sent.`;
for (const id of ['transcript', 'notes']) $(id).addEventListener('input', drawAnswer);
$('many').hidden = !store.inBrowser;
$('file').addEventListener('change', async e => {
  const [file] = e.target.files;
  if (!file) return;
  $('file-error').textContent = '';
  try {
    const { ids, skipped } = store.addFile(await file.text());
    notice = `Read ${plural(ids.length, 'call')}.${skipped ? ` Skipped ${skipped}: no transcript, or nothing says who is speaking.` : ''}`;
    await refresh();
    $('calls').querySelector('h2').focus();
  } catch (problem) { $('file-error').textContent = problem.message; }
  e.target.value = '';
});

drawTrust();
drawAnswer();
try { await refresh(); } catch (e) {
  $('calls').replaceChildren(el('p', { class: 'error', role: 'alert' }, `The calls could not be loaded. Reload this page. ${store.trouble} (${e.message})`));
}
