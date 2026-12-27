import * as store from './store.js';
import { tally } from './check/tally.js';

const $ = id => document.getElementById(id);

/** Builds an element. Text always goes in as text, so call content can never run as code. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined));
  return node;
}

let state = { madeUp: true, calls: [], reviews: {}, real: null };
/** The call on screen, or null when Results or the page for adding calls is open. */
let open = null;
/** The campaign picked in the list, or null for all of them. */
let campaign = null;
/** Said once at the top of the next call, after calls were added. */
let notice = null;

const inView = () => state.calls.filter(c => campaign === null || c.campaign === campaign);

const ORDER = ['silent', 'different', 'sounds-like', 'missing', 'agent-only', 'left-out'];
const left = call => call.result.flags.filter(f => !state.reviews[f.id]);
const when = at => (at ? new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const length = s => (s === null ? null : s < 60 ? plural(s, 'second') : `${Math.floor(s / 60)} min ${s % 60} sec`);
const meta = call => [when(call.at), length(call.seconds)].filter(Boolean).join(', ');

/** Two different things were written down, so the reviewer picks one. Otherwise it is a yes or no. */
const isPick = f => f.type === 'different' || f.type === 'sounds-like';
const heardAs = f => (f.type === 'sounds-like' ? `“${f.heard}”` : f.heard);
const value = f => f.after ?? f.heard;

const short = f => (isPick(f) ? `${heardAs(f)} or ${f.after}?` : `Did they say ${value(f)}?`);

const QUESTION = { place: 'Which place did the customer say?', money: 'What budget did the customer say?', size: 'What home size did the customer say?' };
const WHY = {
  silent: v => `The notes say ${v}, but the customer said almost nothing on the call.`,
  missing: v => `The notes say ${v}, but the AI agent never heard it on the call.`,
  'agent-only': v => `The notes say ${v}, but on the call only the AI agent said it.`,
  'left-out': v => `The AI agent heard ${v} on the call, but the notes leave it out.`,
};

/** The four answers. "live" means what was heard on the call is right, "summary" means the notes are right. */
function answers(f) {
  const rest = [['neither', 'Something else'], ['unsure', "Can't tell"]];
  if (isPick(f)) return [['live', heardAs(f), 'Heard on the call'], ['summary', f.after, 'In the notes'], ...rest];
  const [yes, no] = f.type === 'left-out' ? ['live', 'summary'] : ['summary', 'live'];
  return [[yes, 'Yes', 'They said it'], [no, 'No', 'They never said it'], ...rest];
}

function outcome(f, verdict) {
  if (verdict === 'unsure') return `You could not tell if it was ${isPick(f) ? `${heardAs(f)} or ${f.after}` : value(f)}.`;
  if (verdict === 'neither') return 'The customer said something else. Both are wrong.';
  if (verdict === 'live') {
    if (isPick(f)) return `The customer said ${heardAs(f)}. The notes are wrong.`;
    return f.type === 'left-out' ? `The customer said ${f.heard}. The notes missed it.` : `The customer never said ${f.after}. The notes are wrong.`;
  }
  if (isPick(f)) return `The customer said ${f.after}. The AI agent misheard.`;
  return f.type === 'left-out' ? `The customer never said ${f.heard}. The AI agent misheard.` : `The customer said ${f.after}. The AI agent missed it.`;
}

function drawTop() {
  const todo = inView().filter(c => c.result.flags.length);
  const done = todo.filter(c => !left(c).length).length;
  $('progress').hidden = !todo.length;
  $('bar').max = todo.length || 1;
  $('bar').value = done;
  $('count').textContent = `${done} of ${plural(todo.length, 'call')} checked`;
  $('source').textContent = state.madeUp ? 'Made-up calls, for trying it out' : store.inBrowser ? 'Your calls. They stay in this browser.' : 'Real calls. Keep them on this computer.';
}

/** Shows which campaign the calls are from, and lets you pick one when there are more. */
function drawCampaigns() {
  const names = tally(state.calls, {});
  if (!names.some(t => t.campaign === campaign)) campaign = null;
  const label = t => `${t.campaign} (${t.calls})`;
  $('campaigns').replaceChildren(...(names.length > 1
    ? [el('label', { for: 'campaign' }, 'Campaign'),
      el('select', { id: 'campaign', onchange: e => pickCampaign(e.target.value === '' ? null : names[e.target.value].campaign) },
        el('option', { value: '' }, `All campaigns (${state.calls.length})`),
        names.map((t, i) => el('option', { value: String(i), selected: t.campaign === campaign }, label(t))))]
    : names.map(t => el('p', {}, el('span', { class: 'meta' }, 'Campaign'), label(t)))));
}

function pickCampaign(name) {
  campaign = name;
  drawTop();
  if (open === null) return drawList();
  const calls = inView();
  open = (calls.find(c => left(c).length) ?? calls[0]).id;
  drawList();
  drawCall();
}

function drawList() {
  const calls = inView();
  const todo = calls.filter(c => left(c).length);
  const done = calls.filter(c => c.result.flags.length && !left(c).length);
  const fine = calls.filter(c => !c.result.flags.length);
  const row = call => {
    const { flags } = call.result;
    const first = left(call)[0] ?? flags[0];
    const n = left(call).length;
    return el('li', {}, el('button', { type: 'button', 'data-id': call.id, 'aria-current': call.id === open ? 'true' : null, onclick: () => show(call.id) },
      el('span', { class: 'title' }, first ? short(first) : call.after ? 'Everything matches' : 'No notes to compare'),
      el('span', { class: 'meta' }, [when(call.at) || call.campaign, n > 1 ? `${n} questions` : ''].filter(Boolean).join(', '))));
  };
  const group = (name, calls, expanded) => (calls.length
    ? el('details', { open: expanded || calls.some(c => c.id === open) }, el('summary', {}, `${name} (${calls.length})`), el('ol', {}, calls.map(row))) : null);
  const kept = $('calls').scrollTop;
  $('list').replaceChildren(...[
    group('To check', todo, true), group('Checked', done, false), group('No problem found', fine, false),
  ].filter(Boolean));
  $('calls').scrollTop = kept;
}

/** The heard words, marked inside the line they came from. */
function marked(text, heard) {
  // "₹22 lakh" is how this page writes it. In the line itself, look for the number.
  if (!text.toLowerCase().includes(heard.toLowerCase())) heard = /[\d.]+/.exec(heard)?.[0] ?? '';
  const at = heard ? text.toLowerCase().indexOf(heard.toLowerCase()) : -1;
  return at < 0 ? [text] : [text.slice(0, at), el('mark', {}, text.slice(at, at + heard.length)), text.slice(at + heard.length)];
}

const bubble = (who, content) => el('li', { class: who }, el('span', { class: 'who' }, who === 'agent' ? 'AI agent' : 'Customer'), el('span', { class: 'said' }, content));

/** The moment on the call: what the agent asked, and the reply it heard. */
function moment(call, f) {
  if (f.line === null) return null;
  const asked = call.turns.slice(0, f.line).findLast(t => t.who === 'agent');
  const parts = asked?.text.split(/(?<=[?।.!])\s+/u) ?? [];
  const question = parts.findLast(p => p.includes('?')) ?? parts.at(-1);
  return el('ol', { class: 'chat' }, question ? bubble('agent', question) : null, bubble('caller', marked(call.turns[f.line].text, f.heard)));
}

function drawQuestion(call, f) {
  const verdict = state.reviews[f.id];
  if (verdict) {
    return el('li', { class: 'answered', 'data-flag': f.id }, el('p', {}, outcome(f, verdict)),
      el('button', { type: 'button', class: 'plain', onclick: () => answer(call, f, null) }, 'Change answer'));
  }
  return el('li', { class: 'question', 'data-flag': f.id },
    el('h3', {}, isPick(f) ? QUESTION[f.kind] : `Did the customer say ${value(f)}?`),
    isPick(f) ? null : el('p', { class: 'why' }, WHY[f.type](value(f))),
    moment(call, f),
    el('div', { class: 'answers' }, answers(f).map(([v, label, note]) =>
      el('button', { type: 'button', class: note ? 'main' : '', onclick: () => answer(call, f, v) }, el('span', { class: 'label' }, label), note ? el('span', { class: 'note' }, note) : null))));
}

const COUNTS = [['Calls', 'calls'], ['With a question', 'toCheck'], ['Questions', 'questions'], ['Answered', 'answered'], ['AI agent wrong', 'agentWrong'], ['Notes wrong', 'notesWrong'], ["Can't tell", 'cantTell']];

/** One row for each campaign. The roles keep it a table for screen readers when a phone shows it stacked. */
function countsTable(rows) {
  const row = (name, t) => el('tr', { role: 'row' }, el('th', { scope: 'row', role: 'rowheader' }, name),
    COUNTS.map(([label, key]) => el('td', { role: 'cell', 'data-label': label }, String(t[key]))));
  const total = Object.fromEntries(COUNTS.map(([, key]) => [key, rows.reduce((n, t) => n + t[key], 0)]));
  return el('table', { role: 'table' },
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' }, ['Campaign', ...COUNTS.map(c => c[0])].map(c => el('th', { scope: 'col', role: 'columnheader' }, c)))),
    el('tbody', { role: 'rowgroup' }, rows.map(t => row(t.campaign, t)), rows.length > 1 ? row('All campaigns', total) : null));
}

function drawResults() {
  const { real } = state;
  const sum = key => real.campaigns.reduce((n, t) => n + t[key], 0);
  $('call').replaceChildren(...[
    el('h2', { tabindex: '-1' }, 'Results'),
    el('p', { class: 'lead' }, 'A question means the call and the notes did not match. Only listening shows which one was wrong. If both were, it counts under both.'),
    real ? el('section', {}, el('h3', {}, 'Real calls'),
      el('p', { class: 'lead' }, `Counts from ${sum('calls')} real phone calls about buying homes. The recordings, the text and the names are not on this website. The customer used Hindi or Marathi in ${real.someHindi} of them. In ${real.mostlyHindi}, it was more than half of what they said.`),
      countsTable(real.campaigns),
      el('p', { class: 'lead' }, `${sum('answered')} of ${sum('questions')} questions answered so far, up to ${new Date(real.updated).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.${sum('answered') < 30 ? ' That is too few to say how often anyone is wrong.' : ''}`),
      el('p', { class: 'lead' }, 'These calls were picked because the customer spoke Hindi or Marathi, and the checks were adjusted using them. They do not show how often calls go wrong in general.')) : null,
    el('section', {}, el('h3', {}, state.madeUp ? 'The made-up calls' : 'Your calls'), countsTable(tally(state.calls, state.reviews))),
  ].filter(Boolean));
}

function drawAdd() {
  const problem = el('p', { class: 'error', role: 'alert' });
  const adding = async work => {
    problem.textContent = '';
    try {
      const { ids, skipped } = await work();
      notice = `Added ${plural(ids.length, 'call')}.${skipped ? ` Skipped ${skipped}: no transcript, or nothing says who is speaking.` : ''}`;
      campaign = null;
      await refresh(ids);
    } catch (e) { problem.textContent = e.message; }
  };
  const field = (name, label, hint, input) => el('div', { class: 'field' }, el('label', { for: name }, label), hint ? el('p', { class: 'note', id: `${name}-hint` }, hint) : null, input);
  const box = (tag, name, props = {}) => el(tag, { id: name, name, ...props });
  const file = box('input', 'file', { type: 'file', accept: '.csv,.json', 'aria-describedby': 'file-hint', onchange: e => { const [f] = e.target.files; if (f) adding(async () => store.addFile(await f.text())); e.target.value = ''; } });
  const mine = state.madeUp ? 0 : state.calls.length;
  const remove = el('div', { class: 'remove' });
  const ask = sure => remove.replaceChildren(...(sure
    ? [el('p', {}, `Delete ${plural(mine, 'call')} and your answers? They cannot be brought back.`),
      el('button', { type: 'button', class: 'plain', onclick: () => { store.clear(); campaign = null; refresh(); } }, 'Delete them'),
      el('button', { type: 'button', class: 'plain', onclick: () => { ask(false); remove.querySelector('button').focus(); } }, 'Keep them')]
    : [el('button', { type: 'button', class: 'plain', onclick: () => { ask(true); remove.querySelector('button').focus(); } }, 'Delete my calls from this browser')]));
  if (mine) ask(false);
  $('call').replaceChildren(...[
    el('h2', { tabindex: '-1' }, 'Check your own calls'),
    el('p', { class: 'lead' }, 'Your calls stay in this browser. This page has no server to send them to, and it is blocked from contacting any other website. Only add calls you are allowed to use.'),
    el('p', { class: 'lead' }, `It checks budgets in lakh and crore, home sizes in BHK, and ${store.places} places around Mumbai and Pune, said in English, Hindi or Marathi.`),
    problem,
    el('section', {}, el('h3', {}, 'Many calls'),
      field('file', 'CSV or JSON file', 'It needs a "transcript" and a "notes" column. "campaign", "date", "seconds" and "link" are optional. Start each transcript line with "Agent:" or "Customer:".', file),
      el('p', {}, el('a', { href: './example.csv', download: 'call-check-example.csv' }, 'Download an example file'))),
    el('form', { onsubmit: e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); adding(async () => store.addOne(f)); } }, el('h3', {}, 'One call'),
      field('transcript', 'What the AI heard on the call', 'Start each line with "Agent:" or "Customer:".', box('textarea', 'transcript', { rows: '7', required: true, 'aria-describedby': 'transcript-hint' })),
      field('notes', 'The notes written after the call', null, box('textarea', 'notes', { rows: '3', required: true })),
      field('campaign-name', 'Campaign (optional)', null, box('input', 'campaign-name', { name: 'campaign', type: 'text', autocomplete: 'off' })),
      field('link', 'Link to the recording (optional)', null, box('input', 'link', { type: 'url', placeholder: 'https://', autocomplete: 'off' })),
      el('button', { type: 'submit', class: 'go' }, 'Check this call')),
    mine ? remove : null,
  ].filter(Boolean));
}

/** Opens Results or the page for adding calls. */
function view(draw) {
  open = null;
  notice = null;
  menu(false);
  drawTop();
  drawList();
  draw();
  mark(draw);
  scrollTo(0, 0);
  $('call').querySelector('h2').focus({ preventScroll: true });
}
function mark(draw) {
  for (const [id, d] of [['to-results', drawResults], ['to-add', drawAdd]]) draw === d ? $(id).setAttribute('aria-current', 'page') : $(id).removeAttribute('aria-current');
}
$('to-results').addEventListener('click', () => view(drawResults));
$('to-add').addEventListener('click', () => view(drawAdd));

function intro() {
  if (Object.keys(state.reviews).length) return null;
  return el('div', { class: 'intro' },
    el('p', {}, 'The AI writes down each call twice: once while it talks to the customer, and again in its notes afterwards. These are calls where the two do not match.'),
    state.madeUp
      ? el('p', {}, 'These calls are made up and have no recording. Pick any answer to see how it works', ...(store.inBrowser ? [', or ', el('button', { type: 'button', class: 'plain', onclick: () => view(drawAdd) }, 'check your own calls'), '.'] : ['.']))
      : el('p', {}, 'Listen to the recording, then pick what the customer really said.'));
}

function drawCall() {
  const call = state.calls.find(c => c.id === open);
  if (!call) return $('call').replaceChildren(el('p', {}, 'No calls yet. Import some first: the README says how.'));
  const { flags, askedAgain, tooShort } = call.result;
  const todo = left(call).length;
  const next = nextCall();
  const lines = new Set(flags.map(f => f.line));
  $('call').replaceChildren(...[
    notice ? el('p', { class: 'notice', role: 'status' }, notice) : null,
    intro(),
    el('div', { class: 'top' },
      el('div', {}, el('h2', { tabindex: '-1' }, !flags.length ? (call.after ? 'Everything matches' : 'No notes to compare') : todo ? plural(todo, 'question') + ' about this call' : 'This call is done'), el('p', { class: 'meta' }, meta(call))),
      !flags.length || todo
        ? call.url ? el('a', { class: 'go', href: call.url, target: '_blank', rel: 'noopener noreferrer' }, 'Listen to the recording') : null
        : next ? el('button', { type: 'button', class: 'go', onclick: () => show(next.id) }, 'Next call') : null),
    flags.length && !todo && !next ? el('p', {}, campaign === null ? 'That was the last one. Every call is checked.' : 'That was the last one in this campaign.') : null,
    todo && !call.url && !state.madeUp ? el('p', {}, 'There is no link to this recording. Find it where you keep your calls, listen, then answer.') : null,
    flags.length ? null : el('p', {}, call.after ? 'The places, budgets and home sizes are the same in both. You do not need to do anything.' : 'Nothing was written after this call.'),
    tooShort ? el('p', { class: 'warn' }, `The notes may be made up. Saying all of this takes about ${plural(tooShort.needs, 'second')} even when talking very fast, and the call lasted ${tooShort.had}.`) : null,
    flags.length ? el('ol', { class: 'questions' }, flags.map(f => drawQuestion(call, f))) : null,
    el('section', {}, el('h3', {}, 'Notes written after the call'), el('p', { class: 'notes' }, call.after || 'None.')),
    el('section', {}, el('h3', {}, 'The whole call, as the AI agent heard it'),
      askedAgain ? el('p', { class: 'why' }, `The AI agent asked the customer to repeat ${askedAgain === 1 ? 'once' : `${askedAgain} times`}.`) : null,
      el('ol', { class: 'chat' }, call.turns.map((t, i) => { const b = bubble(t.who, t.text); if (lines.has(i)) b.classList.add('here'); return b; }))),
    el('p', { class: 'meta id' }, `Campaign: ${call.campaign}. Call ID: ${call.id}`),
  ].filter(Boolean));
}

/** The next call down the list that still has a question, starting again from the top if needed. */
function nextCall() {
  const calls = inView();
  const at = calls.findIndex(c => c.id === open);
  return [...calls.slice(at + 1), ...calls.slice(0, Math.max(at, 0))].find(c => left(c).length);
}

function show(id, first) {
  if (open !== id && open !== null) notice = null;
  open = id;
  mark(null);
  menu(false);
  drawList();
  drawCall();
  if (first) return;
  scrollTo(0, 0);
  $('call').querySelector('h2')?.focus({ preventScroll: true });
  $('calls').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

async function answer(call, f, verdict) {
  const box = () => $('call').querySelector(`[data-flag="${CSS.escape(f.id)}"]`);
  try { await store.save(f.id, verdict); } catch {
    box()?.querySelector('.error')?.remove();
    box()?.append(el('p', { class: 'error', role: 'alert' }, `Your answer was not saved. ${store.trouble}`));
    return;
  }
  if (verdict) state.reviews[f.id] = verdict;
  else delete state.reviews[f.id];
  if (open !== call.id) return;
  drawTop();
  drawList();
  drawCall();
  // Keep the keyboard where the work is: the next open question, or the Next call button.
  (verdict ? $('call').querySelector('.question button') ?? $('call').querySelector('.go') : box()?.querySelector('button'))?.focus();
}

/** On a phone the list of calls opens over the page. */
function menu(on) {
  document.body.classList.toggle('listing', on);
  $('all').setAttribute('aria-expanded', String(on));
  $('all').textContent = on ? 'Close list' : 'All calls';
}
$('all').addEventListener('click', () => menu(!document.body.classList.contains('listing')));

/** Loads the calls again, then opens the first of these IDs that has a question, or else the first call that does. */
async function refresh(ids = []) {
  state = await store.load();
  // The most serious question first, then the newest call.
  const rank = c => (c.result.flags.length ? ORDER.indexOf(c.result.flags[0].type) : ORDER.length);
  state.calls.sort((a, b) => rank(a) - rank(b) || b.at.localeCompare(a.at));
  drawTop();
  drawCampaigns();
  const added = state.calls.filter(c => ids.includes(c.id));
  const first = added.find(c => left(c).length) ?? added[0] ?? state.calls.find(c => left(c).length) ?? state.calls[0];
  open = null;
  show(first?.id ?? null, !document.activeElement || document.activeElement === document.body);
}

try {
  $('to-add').hidden = !store.inBrowser;
  await refresh();
} catch (e) {
  $('call').replaceChildren(el('p', { class: 'error', role: 'alert' }, `The calls could not be loaded. Reload this page. ${store.trouble} (${e.message})`));
}
