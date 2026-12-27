
import { words } from './text.mjs';

/** What happened on a call. A call counts once, under the first of these that fits: anything unsettled means it still needs a listen. */
export const STATUSES = ['unsure', 'missed', 'notes', 'understood', 'match']         ;





/** A person's answer comes first. Without one, the tool's own decision counts. */
export const verdictOf = (f      , reviews         ) => (reviews[f.id] ?? f.decision.verdict)           ;

/** Set when the agent wrote down something that sounds like the right word. */
export const soundPair = (f      , reviews         ) => (f.type === 'sounds-like' && verdictOf(f, reviews) === 'summary' ? `${f.heard} = ${f.after}` : null);

export function flagStatus(f      , reviews         )         {
  const verdict = verdictOf(f, reviews);
  if (verdict === 'live') return 'notes';
  if (verdict === 'unsure') return 'unsure';
  return verdict === 'summary' && f.decision.understood ? 'understood' : 'missed';
}

export function callStatus(call         , reviews         )         {
  const found = call.result.flags.map(f => flagStatus(f, reviews));
  return STATUSES.find(s => found.includes(s)) ?? 'match';
}

















/** Counts for each campaign, in the order the campaigns started. */
export function tally(calls           , reviews         )          {
  const all = new Map               ();
  const pairs = new Set        ();
  for (const call of [...calls].sort((a, b) => a.at.localeCompare(b.at))) {
    const t = all.get(call.campaign) ??
      { campaign: call.campaign, calls: 0, missed: 0, notes: 0, unsure: 0, understood: 0, match: 0, mistakes: 0, places: 0, words: 0, seconds: 0, timed: 0, checked: 0, agreed: 0 };
    all.set(call.campaign, t);
    const { flags } = call.result;
    const answered = flags.filter(f => reviews[f.id] && reviews[f.id] !== 'unsure');
    t.calls++;
    t[callStatus(call, reviews)]++;
    const wrong = flags.filter(f => ['missed', 'understood'].includes(flagStatus(f, reviews)));
    t.mistakes += wrong.length;
    t.places += wrong.filter(f => f.kind === 'place').length;
    for (const f of flags) {
      const pair = soundPair(f, reviews) && JSON.stringify([call.campaign, soundPair(f, reviews)]);
      if (pair && !pairs.has(pair)) { pairs.add(pair); t.words++; }
    }
    if (call.seconds !== null) { t.seconds += call.seconds; t.timed++; }
    t.checked += answered.length;
    t.agreed += answered.filter(f => reviews[f.id] === f.decision.verdict).length;
  }
  return [...all.values()];
}

/** How much of what the customer said is written in the Hindi and Marathi script, from 0 to 1. */
export function hindi(call      )         {
  const said = words(call.turns.filter(t => t.who === 'caller').map(t => t.text).join(' '));
  return said.length > 3 ? said.filter(w => /[\u0900-\u097f]/.test(w)).length / said.length : 0;
}
