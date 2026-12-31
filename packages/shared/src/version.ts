const parts = (v: string): number[] => v.split(/[.+-]/).slice(0, 3).map((n) => Number.parseInt(n, 10) || 0);

/** Is `mine` older than `needed`? Something unreadable never locks anyone out. */
export const isOlder = (mine: string | null | undefined, needed: string | null | undefined): boolean => {
  if (!mine || !needed || !/^\d/.test(mine) || !/^\d/.test(needed)) return false;
  const [a, b] = [parts(mine), parts(needed)];
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
};
