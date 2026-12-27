import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Call, Kind } from '../src/types.ts';
import { bareNumbers, facts } from '../src/facts.ts';
import { alike, plain, words } from '../src/text.ts';
import { MEDICINES, PLACES, random, TRIPS } from './lines.ts';

/**
 * Builds made-up calls from the recorded lines. What the customer really said is known for every call, so every decision can be marked right or wrong.
 * Real: the voice is spoken, and a real speech recogniser misheard it. Planted: how the agent reacts, and the mistakes in the notes.
 */
type Heard = { say: string; about: Kind | 'talk'; means: string | null; set: 'tune' | 'test'; topic: string; heard: string };
/** One thing the customer said on a call: the true word, and whether the AI wrote it down right. */
export type Said = { kind: Kind; label: string; heard: string; right: boolean };
export type Truth = { said: Said[]; /** Things in the notes that the customer never said. */ wrongNotes: string[]; /** Things the customer said that the notes left out. */ leftOut: string[] };

const HEARD = join(import.meta.dirname, 'heard.json');
const PRICES = ['₹1 crore', '₹1.2 crore', '₹1.5 crore', '₹2 crore', '₹2.5 crore', '₹3 crore', '₹3.5 crore', '₹4 crore', '₹60 lakh', '₹75 lakh', '₹80 lakh', '₹90 lakh'];
const SIZES = ['1 BHK', '2 BHK', '3 BHK', '4 BHK'];
const ASK: Record<string, string[]> = {
  homes: ['Which area are you looking at?', 'Which side are you looking for a home?', 'Where are you looking?'], trips: ['Where would you like to go?', 'Which place do you have in mind?'], medicines: ['Which medicine do you need?', 'What would you like to order?'],
  size: ['Which size are you looking for?', 'How many bedrooms do you need?'], money: ['And what is your budget?', 'What budget do you have in mind?'],
};
const HELLO: Record<string, string[]> = {
  homes: ['Hello, I am calling from Sample Homes about your enquiry. Is this a good time?'], trips: ['Hello, I am calling from Sample Trips about your holiday. Is this a good time?'], medicines: ['Hello, this is Sample Pharmacy, calling about your order. Is this a good time?'],
};
const NOTE: Record<string, string[]> = {
  place: ['Wants a home in X.', 'Looking for a home in X.', 'The customer asked about X.'], trips: ['Wants to visit X.', 'Asked about a trip to X.', 'The customer has X in mind.'], medicines: ['Needs X.', 'Wants to order X again.', 'Asked if X is in stock.'],
  size: ['Needs a X.', 'Home size X.'], money: ['Budget X.', 'Can pay up to X.'],
};

/** How the recogniser spelled a name it misheard, like "Kajuraho". */
function misspelled(label: string, heard: string): string {
  const w = words(heard);
  const pieces = w.flatMap((_, i) => [1, 2, 3].filter(n => i + n <= w.length).map(n => w.slice(i, i + n).join(' ')));
  const best = pieces.reduce((a, b) => (alike(b, label) > alike(a, label) ? b : a), '');
  return alike(best, label) >= 0.6 ? best.replace(/(^|\s)\p{Ll}/gu, c => c.toUpperCase()) : label;
}

export function testCalls(set: 'tune' | 'test', count = 1000, seed = set === 'tune' ? 11 : 29): { calls: Call[]; truth: Truth[] } {
  const lines = (JSON.parse(readFileSync(HEARD, 'utf8')) as Heard[]).filter(l => l.set === set);
  const next = random(seed);
  const pick = <T>(from: T[]) => from[Math.floor(next() * from.length)]!;
  const chance = (p: number) => next() < p;
  const calls: Call[] = [], truth: Truth[] = [];

  const topics = { homes: PLACES, trips: TRIPS, medicines: MEDICINES };
  /** Written the way a person would type it in the notes. */
  const written = (label: string) => label.replace('₹', '');
  const readBy = (text: string, names: string[]) => names.find(n => plain(text).includes(plain(n))) ?? facts(text)[0]?.label ?? null;

  const recordings = (label: string) => lines.filter(l => l.means === label);

  for (let i = 0; i < count; i++) {
    const topic = pick(['homes', 'homes', 'trips', 'medicines']) as keyof typeof topics;
    const mine = topics[topic].filter((_, n) => (n % 2 ? 'test' : 'tune') === set);
    // In each group of calls a few names come up a lot, and the rest now and then.
    const group = i % 4;
    const wanted = mine[(group * 5 + Math.floor(mine.length * next() ** 3)) % mine.length]!;
    const parts = topic === 'homes' ? ['place', ...['size', 'money'].filter(() => chance(0.75))] : ['name'];
    const turns: Call['turns'] = [{ who: 'agent', text: pick(HELLO[topic]!) }, { who: 'caller', text: pick(lines.filter(l => l.about === 'talk')).heard }];
    const said: Said[] = [];
    if (topic === 'homes' && chance(0.06)) {
      // The line drops after a few seconds, and the notes are from another call.
      const extra = [wanted, pick(SIZES), pick(PRICES)];
      calls.push({ id: `${set}-${i}`, leadId: '', campaign: `${topic} ${group + 1}`, url: null, at: '', seconds: 6 + Math.floor(next() * 4), turns: turns.slice(0, chance(0.5) ? 1 : 2).concat({ who: 'caller', text: 'Hello?' }), after: `${pick(NOTE.place!).replace('X', wanted)} ${pick(NOTE.size!).replace('X', extra[1]!)} ${pick(NOTE.money!).replace('X', written(extra[2]!))}` });
      truth.push({ said, wrongNotes: extra, leftOut: [] });
      continue;
    }
    const agent = (text: string) => turns.push({ who: 'agent', text });

    for (const part of parts) {
      const recorded = lines.filter(l => l.about === part && (part === 'size' || part === 'money' || l.means === wanted));
      // The voices are American and the names are Indian, so nine in ten names were misheard. On a real line most come through, so most are picked from the ones that did.
      const good = chance(0.6);
      const some = recorded.filter(l => (readBy(l.heard, mine) === l.means) === good);
      const line = pick(some.length ? some : recorded);
      const label = line.means!;
      // "90 locks", as an answer about the budget, still gives the right number.
      const amount = part === 'money' && bareNumbers(line.heard).some(n => [`₹${n} lakh`, `₹${n} crore`].includes(label));
      const understood = amount ? label : readBy(line.heard, mine);
      agent(pick(ASK[part === 'place' || part === 'name' ? topic : part]!));
      turns.push({ who: 'caller', text: line.heard });
      said.push({ kind: line.about as Kind, label, heard: line.heard, right: understood === label });
      // How the agent goes on: it only knows what it heard, but a good one can sometimes guess the right name.
      // Some agents listen to the sound itself, so they can answer right even when the text is wrong.
      if (understood && understood !== label && chance(0.3)) {
        agent(`Okay, ${label}.`);
        turns.push({ who: 'caller', text: 'Yes.' });
      } else if (understood) {
        if (chance(0.45)) {
          agent(`Okay, ${understood}.`);
          if (understood !== label && chance(0.6)) turns.push({ who: 'caller', text: `No, not ${understood}.` });
          else turns.push({ who: 'caller', text: pick(['Yes.', 'Yes, right.', 'Okay.']) });
        }
      } else if (chance(0.2)) agent(`Okay, ${label}. Got it.`);
      else if (chance(0.35)) {
        agent("Sorry, I didn't catch that. Could you say that again?");
        const again = pick(lines.filter(l => l.means === label)).heard;
        turns.push({ who: 'caller', text: again });
        if (readBy(again, mine) === label) said.at(-1)!.right = true;
      }
      if (chance(0.12)) { agent('Okay. What else is important to you?'); turns.push({ who: 'caller', text: pick(recorded).heard }); }
      if (chance(0.3)) { agent('Anything else I should know?'); turns.push({ who: 'caller', text: pick(lines.filter(l => l.about === 'talk')).heard }); }
    }
    agent('Thank you. Someone will call you back.');

    // The notes are written from the recording, so they are usually right. One in five details is not.
    const wrongNotes: string[] = [], leftOut: string[] = [], notes: string[] = [];
    const others = (kind: Kind) => (kind === 'size' ? SIZES : kind === 'money' ? PRICES : mine);
    const put = (kind: Kind, label: string) => notes.push(pick(NOTE[kind === 'name' ? topic : kind]!).replace('X', written(label)));
    for (const s of said) {
      const mistake = next();
      if (mistake < 0.07) {
        // Half of the wrong names sound like the right one, because that is how names get mixed up.
        const rest = others(s.kind).filter(o => o !== s.label);
        const wrong = chance(0.5) ? rest.reduce((a, b) => (alike(b, s.label) > alike(a, s.label) ? b : a)) : pick(rest);
        put(s.kind, wrong);
        wrongNotes.push(wrong);
      } else if (mistake < 0.13) leftOut.push(s.label);
      else if (mistake < 0.2 && (s.kind === 'place' || s.kind === 'name')) {
        // The step that writes the notes can misspell a name too, the same way a recogniser does.
        const wrong = misspelled(s.label, pick(recordings(s.label)).heard);
        put(s.kind, wrong);
        if (plain(wrong) !== plain(s.label)) wrongNotes.push(wrong);
      }
      else put(s.kind, s.label);
    }
    if (topic === 'homes' && chance(0.06)) {
      const kind = pick(['size', 'money', 'place'] as const);
      if (!said.some(s => s.kind === kind)) { const extra = pick(others(kind)); put(kind, extra); wrongNotes.push(extra); }
    }
    if (chance(0.3)) notes.push(pick(['Asked for a call back in the evening.', 'Was busy, but polite.', 'Wants the details on WhatsApp.', 'Will talk to the family first.']));

    const spoken = turns.map(t => t.text).join(' ').split(/\s+/).length;
    calls.push({ id: `${set}-${i}`, leadId: '', campaign: `${topic} ${group + 1}`, url: null, at: '', seconds: Math.round(spoken / 2.2) + 8, turns, after: notes.join(' ') });
    truth.push({ said, wrongNotes, leftOut });
  }
  return { calls, truth };
}
