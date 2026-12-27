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

export type Kind = 'place' | 'money' | 'size';
export type Fact = { kind: Kind; key: string; label: string };

/** Ordered by how much it matters. */
export type FlagType = 'silent' | 'different' | 'sounds-like' | 'missing' | 'agent-only' | 'left-out';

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
};

export type Result = {
  flags: Flag[];
  /** How often the agent asked the caller to say it again. */
  askedAgain: number;
  /** Set when even very fast talking could not fit the words into the call. */
  tooShort: { needs: number; had: number } | null;
};
