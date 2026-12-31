/**
 * The logo: a 5 made by two people. The flag is one of them, the bowl is the other, and the bowl is the
 * same ring that counts down a call. Drawn as strokes in a 100 x 100 box. The icon script uses it too.
 */
const X = 50;
const Y = 62;
const R = 22;
const at = (degrees: number): string => {
  const a = (degrees * Math.PI) / 180;
  return `${(X + R * Math.cos(a)).toFixed(2)} ${(Y + R * Math.sin(a)).toFixed(2)}`;
};
export const MARK = {
  flag: 'M69 18H38.5L35 45',
  bowl: `M${at(-122)}A${R} ${R} 0 1 1 ${at(148)}`,
  width: 11,
} as const;
