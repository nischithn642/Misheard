import { test } from 'node:test';
import assert from 'node:assert/strict';
import { facts } from '../src/facts.ts';
import { checkCall, parseTranscript } from '../src/check.ts';
import { callsFrom, hide } from '../src/clean.ts';
import { madeUpCalls } from '../src/store.ts';

const labels = (t: string) => facts(t).map(f => f.label).sort();

test('reads money in English, Hindi and both at once', () => {
  const cases: [string, string[]][] = [
    ['budget is 1.85 CR', ['₹1.85 crore']],
    ['one point eight five crore', ['₹1.85 crore']],
    ['एक point आठ पाँच crore से', ['₹1.85 crore']],
    ['दो करोड़ तक', ['₹2 crore']],
    ['डेढ़ करोड़', ['₹1.5 crore']],
    ['dhai crore', ['₹2.5 crore']],
    ['साढ़े तीन करोड़', ['₹3.5 crore']],
    ['paune do crore', ['₹1.75 crore']],
    ['सवा दो करोड़', ['₹2.25 crore']],
    ['3-4 crore', ['₹3 crore', '₹4 crore']],
    ['अस्सी से नब्बे लाख', ['₹80 lakh', '₹90 lakh']],
    ['eighty five lakhs', ['₹85 lakh']],
    ['1 crore 20 lakh', ['₹1.2 crore']],
    ['100 lakh', ['₹1 crore']],
  ];
  for (const [text, want] of cases) assert.deepEqual(labels(text), want, text);
});

test('reads home sizes and places', () => {
  assert.deepEqual(labels('2BHK, 3 B.H.K'), ['2 BHK', '3 BHK']);
  assert.deepEqual(labels('टू बीएचके या थ्री बी एच के'), ['2 BHK', '3 BHK']);
  assert.deepEqual(labels('do ya teen BHK'), ['2 BHK', '3 BHK']);
  assert.deepEqual(labels('अंधेरी में, ya Mira Road'), ['Andheri', 'Mira Road']);
  assert.deepEqual(labels('२ बीएचके ठाणे'), ['2 BHK', 'Thane']);
});

test('does not find facts in ordinary talk', () => {
  for (const t of ['Do you have a minute?', 'I will call to confirm at 5', 'तीन दिन बाद फोन करो', 'the bandrange', 'एक मिनट', 'bhej do', 'no budget given'])
    assert.deepEqual(labels(t), [], t);
});

test('joins a transcript line that wrapped', () => {
  assert.deepEqual(parseTranscript('AGENT: Hello\nUSER: one\ntwo\n'), [{ who: 'agent', text: 'Hello' }, { who: 'caller', text: 'one two' }]);
});

const samples = madeUpCalls();
const flagsOf = (id: string) => checkCall(samples.find(c => c.id === id)!).flags.map(f => [f.type, f.after, f.heard]);

test('finds what is wrong in each made-up call, and nothing else', () => {
  assert.equal(samples.length, 10, 'the missed call has no transcript, so it is left out');
  assert.deepEqual(flagsOf('demo-01'), []);
  assert.deepEqual(flagsOf('demo-02'), [['sounds-like', 'Kandivali', 'Candy Valley']]);
  assert.deepEqual(flagsOf('demo-03'), [['different', '₹2.5 crore', '₹2 crore']]);
  assert.deepEqual(flagsOf('demo-04'), [['sounds-like', '2 BHK', 'टू बी एक के']]);
  assert.deepEqual(flagsOf('demo-05').map(f => f[0]), ['silent', 'silent', 'silent']);
  assert.deepEqual(flagsOf('demo-06'), [], 'the customer said yes to what the agent offered');
  assert.deepEqual(flagsOf('demo-07'), [['sounds-like', 'Baner', 'बैनर']]);
  assert.deepEqual(flagsOf('demo-08'), [['left-out', null, '3 BHK'], ['left-out', null, '₹3.5 crore']]);
  assert.deepEqual(flagsOf('demo-09'), []);
  assert.deepEqual(flagsOf('demo-10'), [['missing', 'Dombivli', null], ['missing', '₹65 lakh', null]]);
});

test('notices a summary too long for the call, and repeated "say that again"', () => {
  const short = checkCall(samples.find(c => c.id === 'demo-05')!);
  assert.equal(short.tooShort?.had, 12);
  assert.ok(short.tooShort!.needs > 12);
  assert.equal(checkCall(samples.find(c => c.id === 'demo-02')!).askedAgain, 1);
  assert.equal(samples.filter(c => checkCall(c).tooShort).length, 1);
});

test('a call with no summary raises nothing', () => {
  const call = { ...samples[0]!, after: '' };
  assert.deepEqual(checkCall(call), { flags: [], askedAgain: 0, tooShort: null });
});

test('decides who was wrong in each made-up call', () => {
  const decided = (id: string) => [...new Set(checkCall(samples.find(c => c.id === id)!).flags.map(f => f.decision.verdict + (f.decision.understood ? ', understood' : '')))];
  assert.deepEqual(decided('demo-02'), ['summary']);
  assert.deepEqual(decided('demo-03'), ['live']);
  assert.deepEqual(decided('demo-04'), ['summary']);
  assert.deepEqual(decided('demo-05'), ['live']);
  assert.deepEqual(decided('demo-07'), ['summary, understood']);
  assert.deepEqual(decided('demo-08'), ['live']);
  assert.deepEqual(decided('demo-10'), ['unsure']);
});

/** A short made-up call, one string per line, starting with the agent. */
const decisions = (after: string, ...lines: string[]) =>
  checkCall({ ...samples[0]!, seconds: null, after, turns: lines.map((text, i) => ({ who: i % 2 ? 'caller' as const : 'agent' as const, text })) }).flags.map(f => [f.type, f.decision.verdict, f.decision.understood]);

test('does not decide without proof', () => {
  assert.deepEqual(decisions('Budget 3 crore.', 'What is your budget?', 'दो करोड़।', 'Thank you.'), [['different', 'unsure', false]], 'nobody said it back');
  assert.deepEqual(decisions('Budget 3 crore.', 'What is your budget?', 'दो करोड़।', 'Two crore?', 'No, not that.'), [['different', 'unsure', false]], 'the customer said no');
  assert.deepEqual(decisions('Budget 3 crore.', 'What is your budget?', 'दो करोड़।', 'Three crore?', 'Yes.'), [['different', 'unsure', false]], 'good proof, but it never came up in the trust test');
  assert.deepEqual(decisions('Wants Kandivali.', 'Which area?', 'Chandivali side.', 'Okay.'), [['sounds-like', 'unsure', false]], 'both are real places');
  assert.deepEqual(decisions('Wants Kandivali.', 'Which area?', 'Chandivali side.', 'Kandivali, sure.'), [['sounds-like', 'summary', true]], 'the agent understood');
  assert.deepEqual(decisions('Wants Wakad.', 'We have homes in Wakad, Aundh, Baner, Kothrud and Hadapsar. Which area?', 'जी मैडम, ठीक है, बोलिए।', 'Okay.'), [['agent-only', 'unsure', false]], 'a polite reply is not a lost answer, and a list is not an offer');
  assert.deepEqual(decisions('Wants Wakad.', 'Which area are you looking at?', 'Blue kettle near me.', 'Okay.'), [['missing', 'unsure', false]], 'the answer sounds nothing like it');
  assert.deepEqual(decisions('Wants Andheri.', 'Which area are you looking at?', 'On the other hand.', 'Okay.'), [['missing', 'unsure', false]], 'a lost answer was right in too few tests');
  const [lost] = checkCall({ ...samples[0]!, seconds: null, after: 'Wants Andheri.', turns: [{ who: 'agent', text: 'Which area?' }, { who: 'caller', text: 'On the other hand.' }] }).flags;
  assert.equal(lost!.decision.lean, 'summary', 'but it says what is most likely');
});

test('names, numbers and emails do not get past the import', () => {
  const kept = JSON.stringify(samples);
  for (const n of ['Farhan', 'फरहान', 'सुनीता', 'इमरान', 'यूसुफ', 'Yusuf', 'नौ आठ शून्य']) assert.ok(!kept.includes(n), n);
  assert.match(kept, /Mister \[name\]/);
  assert.equal(hide('call 98000 12345 or a.b@c.co.in', []), 'call [number] or [email]');
  assert.equal(hide('nine eight zero zero zero one two', []), '[number]');
  assert.equal(hide('budget 80 lakh, 2 BHK, do teen din', ['Asha']), 'budget 80 lakh, 2 BHK, do teen din');
});

const made = (transcript: string, after: string) =>
  checkCall({ id: 'x', leadId: 'x', campaign: '', url: null, at: '', seconds: null, turns: parseTranscript(transcript), after });
const short = (r: ReturnType<typeof made>) => r.flags.map(f => [f.type, f.after, f.heard]);

test('a plain number counts as money when the agent asked about the budget', () => {
  assert.deepEqual(short(made('AGENT: And what is your budget?\nUSER: Say 1.4.', 'Budget is 1.4 crore.')), []);
  assert.deepEqual(short(made('AGENT: And what is your budget?\nUSER: Say 1.4.', 'Budget is 1.9 crore.')), [['different', '₹1.9 crore', '1.4']]);
  assert.deepEqual(short(made('AGENT: How many people will visit?\nUSER: Around 3 people from our family.', 'Budget is 3 crore.')), [['missing', '₹3 crore', null]]);
  assert.deepEqual(labels('three and a half crore'), ['₹3.5 crore']);
});

test('ignores sentences that quote the agent, and keeps the caller\'s own', () => {
  const call = 'AGENT: Three BHK homes in Powai start from five crore onwards. Are you looking to buy a home?\nUSER: Tell me more about the place please.';
  assert.deepEqual(short(made(call, '3 BHK homes in Powai start from 5 crore onwards.')), [], 'agent');
  assert.deepEqual(short(made(call, 'I am looking to buy a home in Vashi.')), [['missing', 'Vashi', null]], 'caller');
});

test('knows other names and spellings of a place', () => {
  assert.deepEqual(labels('New Bombay, नवी मुंबई'), ['Navi Mumbai']);
  assert.deepEqual(labels('कांदीवली'), ['Kandivali']);
  assert.deepEqual(labels('वाशीत, ठाण्यात, कुर्ल्याला, पवईच्या जवळ'), ['Powai', 'Thane', 'Vashi']);
  assert.deepEqual(labels('मी मुलुंडमध्येच आहे'), ['Mulund']);
  assert.deepEqual(labels('Vile Parle, पार्ले'), ['Vile Parle']);
});

test('reads Marathi amounts, and an amount split by a full stop', () => {
  assert.deepEqual(labels('दोन ते अडीच कोटी'), ['₹2 crore', '₹2.5 crore']);
  assert.deepEqual(short(made('AGENT: तुमचं बजेट किती आहे?\nUSER: दोन ते अडीच.', 'दोन ते अडीच कोटी.')), []);
  assert.deepEqual(labels('1. 4 crore'), ['₹1.4 crore']);
  assert.deepEqual(labels('1. 3 BHK'), ['3 BHK']);
  assert.deepEqual(labels("I don't know, crore"), []);
});

test('an area inside another area is not a mismatch', () => {
  assert.deepEqual(short(made('AGENT: Which side?\nUSER: Somewhere in Navi Mumbai please.', 'Nerul.')), [['missing', 'Nerul', null]]);
  assert.deepEqual(short(made('AGENT: Which side?\nUSER: Somewhere in Powai please.', 'Nerul.')), [['different', 'Nerul', 'Powai']]);
});

test('hears the budget after "say that again", and does not match on the word crore alone', () => {
  const call = 'AGENT: And what is your budget?\nUSER: Umm.\nAGENT: Sorry, could you say that again?\nUSER: 1.7 maybe.\nAGENT: In lakhs or crores?\nUSER: करोड़.';
  assert.deepEqual(short(made(call, '1.7 crore.')), []);
  assert.deepEqual(short(made('AGENT: Lakhs or crores?\nUSER: Crore I think, yes crore.', '4 crore.')), [['missing', '₹4 crore', null]]);
});

test('takes out a full name after a greeting, a thanked name, and one the caller gives in Hindi or Marathi', () => {
  const [call] = callsFrom([{ id: 'f', transcript:
    'AGENT: Hello फरहान कुरैशी, we spoke earlier.\nUSER: मी गणेश.\nAGENT: धन्यवाद गणेश जी। आप कहाँ देख रहे हैं?\nUSER: मैं सुरेश बोल रहा हूँ।\nUSER: मैं अभी बोल रहा हूँ।\nAGENT: Hello, this is a call about homes, not loans.' }]);
  const kept = JSON.stringify(call);
  for (const n of ['फरहान', 'कुरैशी', 'गणेश', 'सुरेश']) assert.ok(!kept.includes(n), n);
  for (const n of ['धन्यवाद', 'अभी बोल', 'this is a call']) assert.ok(kept.includes(n), n);
});

test('a line that ends in "Miss" does not swallow the next speaker', () => {
  const [call] = callsFrom([{ id: 'm', transcript: 'AGENT: Thank you Miss\nUSER: Vashi please.' }]);
  assert.deepEqual(call!.turns, [{ who: 'agent', text: 'Thank you Miss' }, { who: 'caller', text: 'Vashi please.' }]);
});

test('knows everyday words that a place is often heard as', () => {
  assert.deepEqual(short(made('AGENT: Which side?\nUSER: खाने, खाने में चाहिए।', 'Thane.')), [['sounds-like', 'Thane', 'खाने']]);
  assert.deepEqual(short(made('AGENT: Which side?\nUSER: नहीं, मुंबई। स्टेशन के पास।', 'Navi Mumbai.')), [['sounds-like', 'Navi Mumbai', 'नहीं मुंबई']]);
});

test('a place the caller turned down, or that the notes mention anywhere, is not left out', () => {
  const ask = 'AGENT: We have homes in Powai and Vashi, which one suits you?\n';
  assert.deepEqual(short(made(ask + 'USER: पवई में नहीं चाहिए।\nUSER: Kurla is better for me.', 'Kurla.')), []);
  assert.deepEqual(short(made(ask + 'USER: Powai?\nUSER: Kurla is better for me.', 'Homes in Powai and Vashi. Kurla.')), []);
  assert.deepEqual(short(made(ask + 'USER: Powai?\nUSER: Kurla is better for me.', 'Kurla.')), [['left-out', null, 'Powai']]);
});

test('takes out a name with "जी" joined to it, and keeps the word for English', () => {
  const [call] = callsFrom([{ id: 'j', transcript:
    'AGENT: नमस्कार प्रकाशजी, अंग्रेजी में बात करें?\nAGENT: प्रकाशजींशी बोलता येईल का?\nUSER: हो, प्रकाशच बोलतोय.' }]);
  const kept = JSON.stringify(call);
  assert.ok(!kept.includes('प्रकाश'));
  assert.ok(kept.includes('अंग्रेजी'));
});

test('takes out names said during the call, and leaves places alone', () => {
  const [call] = callsFrom([{ id: 'n', notes: 'Farida wants Vashi.', transcript:
    'AGENT: Hello फरीदा, is this a good time?\nUSER: This is Mr. Anwar Lobo speaking for her.\nUSER: My name is Farida Lobo.\nUSER: This is regarding what? I am in Vashi.\nAGENT: Hello, just checking.' }]);
  const kept = JSON.stringify(call);
  for (const n of ['फरीदा', 'Anwar', 'Lobo', 'Farida']) assert.ok(!kept.includes(n), n);
  for (const n of ['regarding', 'Vashi', 'just checking']) assert.ok(kept.includes(n), n);
});

test('keeps only a safe link to the recording', () => {
  const link = (url: string) => callsFrom([{ link: url, transcript: 'USER: hi' }])[0]!.url;
  assert.equal(link('https://example.com/1'), 'https://example.com/1');
  assert.equal(link('javascript:alert(1)'), null);
});
