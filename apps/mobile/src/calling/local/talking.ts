/** How loud the pretend friend is right now, from 0 to 1. */
let level = 0;
const listeners = new Set<(level: number) => void>();

export const setTalkingLevel = (next: number): void => {
  if (next === level) return;
  level = next;
  for (const fn of listeners) fn(level);
};
export const onTalkingLevel = (fn: (level: number) => void): (() => void) => {
  listeners.add(fn);
  fn(level);
  return () => listeners.delete(fn);
};
