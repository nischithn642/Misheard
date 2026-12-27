import type { Call, Result } from './types.ts';

export type Tally = {
  campaign: string;
  calls: number;
  /** Calls with at least one question. */
  toCheck: number;
  questions: number;
  answered: number;
  agentWrong: number;
  notesWrong: number;
  cantTell: number;
};

/** Counts for each campaign, in the order the campaigns started. */
export function tally(calls: (Call & { result: Result })[], reviews: Record<string, string>): Tally[] {
  const all = new Map<string, Tally>();
  for (const call of [...calls].sort((a, b) => a.at.localeCompare(b.at))) {
    const t = all.get(call.campaign) ?? { campaign: call.campaign, calls: 0, toCheck: 0, questions: 0, answered: 0, agentWrong: 0, notesWrong: 0, cantTell: 0 };
    all.set(call.campaign, t);
    const answers = call.result.flags.map(f => reviews[f.id]).filter(Boolean);
    const count = (...which: string[]) => answers.filter(a => which.includes(a!)).length;
    t.calls++;
    if (call.result.flags.length) t.toCheck++;
    t.questions += call.result.flags.length;
    t.answered += answers.length;
    // "neither" means both were wrong, so it counts against both.
    t.agentWrong += count('summary', 'neither');
    t.notesWrong += count('live', 'neither');
    t.cantTell += count('unsure');
  }
  return [...all.values()];
}
