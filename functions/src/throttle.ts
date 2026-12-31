import { AppError } from './core/errors';

/**
 * A first line against floods, kept in memory so it costs nothing. Each server instance counts by itself,
 * so the true ceiling is this times the number of instances. The exact limits are in core/limits.ts.
 */
const WINDOW_MS = 60_000;
const MAX_KEYS = 20_000;
export const PER_MINUTE = { person: 120, stranger: 40, reportProblem: 6 } as const;

export const makeThrottle = () => {
  let start = 0;
  let counts = new Map<string, number>();
  return (key: string, max: number, now: number): void => {
    if (now - start >= WINDOW_MS || now < start || counts.size >= MAX_KEYS) {
      start = now;
      counts = new Map();
    }
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    if (n > max) throw new AppError('slowDown');
  };
};
