export interface CallTiming {
  ringMs: number;
  connectMs: number;
  callMs: number;
  promptMs: number;
  extendedMaxMs: number;
  extendedWarnMs: number;
  /** How long someone may drop off before the call ends. */
  dropGraceMs: number;
  minCountedMs: number;
}

const S = 1000;
const M = 60 * S;

export const REAL_TIMING: CallTiming = {
  ringMs: 30 * S,
  connectMs: 20 * S,
  callMs: 5 * M,
  promptMs: 30 * S,
  extendedMaxMs: 60 * M,
  extendedWarnMs: 1 * M,
  dropGraceMs: 15 * S,
  minCountedMs: 60 * S,
};

/** Emulator only: a whole call in about 15 seconds. */
export const FAST_TIMING: CallTiming = {
  ringMs: 12 * S,
  connectMs: 10 * S,
  callMs: 15 * S,
  promptMs: 8 * S,
  extendedMaxMs: 60 * S,
  extendedWarnMs: 15 * S,
  dropGraceMs: 5 * S,
  minCountedMs: 5 * S,
};

export const LIMITS = {
  planHorizonMs: 24 * 60 * M,
  minLeadMs: 10 * M,
  /** A ring lands at least this long before the shared time ends, so the call fits inside it. */
  tailMs: 6 * M,
  minOverlapMs: 10 * M,
  /** A due ring later than this is dropped. */
  maxLateMs: 5 * M,
  /** Keeps a late-night ring and an after-midnight ring apart, even though they are different dates. */
  minGapBetweenRingsMs: 6 * 60 * M,
  inviteTtlMs: 14 * 24 * 60 * M,
  inviteMaxUses: 10,
  photoMaxChars: 80_000,
  noteMaxChars: 200,
  tints: 5,
} as const;
