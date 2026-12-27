export type Turn = { who: 'agent' | 'caller'; text: string };

/** One phone call, after names and phone numbers are removed. */
export type Call = {
  id: string;
  leadId: string;
  campaign: string;
  /** The page with the recording, if there is one. */
  url: string | null;
  at: string;
  seconds: number | null;
  /** What the agent heard while the call was running. */
  turns: Turn[];
  /** What the later AI step wrote about the caller, from the recording. */
  after: string;
};

/** A "name" is learned from the calls: a product, a project, a town. The others are built in. */
export type Kind = 'place' | 'money' | 'size' | 'name';
export type Fact = { kind: Kind; key: string; label: string };

/** Ordered by how much it matters. */
export type FlagType = 'silent' | 'different' | 'sounds-like' | 'missing' | 'agent-only' | 'left-out';

/** Who was right: "live" is what the agent heard, "summary" is the notes, "neither" is something else. */
export type Verdict = 'live' | 'summary' | 'neither' | 'unsure';

/**
 * What a decision rests on. The trust test measures how often each kind of proof is right.
 * echo: the agent answered with the right word. corrected: it said the right thing back, and that was fine.
 * sounds-close, sounds-near: the two sound the same, or nearly. sounds-number: the same, for an amount or a size.
 * seen-once: they sound the same, but only these notes have that name, so it could be misspelled.
 * usual: on the other calls, customers say one and not the other. unclear-heard: only sounds alike, and there are no notes.
 * kept: the agent said back what it heard, and nobody objected. twice: the customer said it more than once.
 * too-short: the notes do not fit into the call. lost: the answer that was heard is not an answer. person: someone told us.
 */
export type Basis = 'echo' | 'corrected' | 'sounds-close' | 'sounds-near' | 'sounds-number' | 'seen-once' | 'usual' | 'unclear-heard' | 'kept' | 'twice' | 'too-short' | 'lost' | 'person' | 'none';

export type Decision = {
  verdict: Verdict;
  basis: Basis;
  /** The agent carried on with the right thing, whatever was written down. */
  understood: boolean;
  why: string;
  /** When it is not decided: what it most likely is. */
  lean?: Verdict;
};

export type Flag = {
  id: string;
  type: FlagType;
  kind: Kind;
  /** What the summary says, or null when the summary left it out. */
  after: string | null;
  /** What the live transcript has instead, or null when nothing is close. */
  heard: string | null;
  /** Which line of the transcript that came from. */
  line: number | null;
  /** How much the two sound alike, from 0 to 1, when that is what gave it away. */
  score?: number;
  /** What this tool decided on its own. A person's answer replaces it. */
  decision: Decision;
};

export type Result = {
  flags: Flag[];
  /** How often the agent asked the caller to say it again. */
  askedAgain: number;
  /** Set when even very fast talking could not fit the words into the call. */
  tooShort: { needs: number; had: number } | null;
};
