import { expect, it } from 'vitest';
import { pickStarter, STARTERS } from '../src';

it('has plenty, all different, all short enough for the call screen', () => {
  expect(STARTERS.length).toBeGreaterThanOrEqual(120);
  expect(new Set(STARTERS).size).toBe(STARTERS.length);
  for (const s of STARTERS) {
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s).toMatch(/[?.]$/);
    expect(s).not.toMatch(/[—–]/);
  }
});
it('never repeats for the person asking until they have seen them all', () => {
  const seen: number[] = [];
  let now: number | null = null;
  for (let n = 0; n < STARTERS.length; n++) {
    const { pick, startAgain } = pickStarter({ asker: seen, friend: [], now }, Math.random);
    expect(seen).not.toContain(pick);
    expect(startAgain).toBe(false);
    seen.push(pick);
    now = pick;
  }
  const again = pickStarter({ asker: seen, friend: [], now }, Math.random);
  expect(again.startAgain).toBe(true);
  expect(again.pick).not.toBe(now);
});
it('prefers one that is new to both, then one that is new to whoever asked', () => {
  for (const r of [0, 0.5, 0.999]) {
    expect(pickStarter({ asker: [0, 1], friend: [2], now: null, total: 4 }, () => r).pick).toBe(3);
    expect(pickStarter({ asker: [0, 1], friend: [2, 3], now: 2, total: 4 }, () => r).pick).toBe(3);
  }
});
