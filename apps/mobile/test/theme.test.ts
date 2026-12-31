import { describe, expect, it } from 'vitest';
import { palettes } from '../src/ui/theme';

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe.each(['dark', 'light'] as const)('%s palette', (mode) => {
  const c = palettes[mode];
  it.each([
    ['text on bg', c.text, c.bg],
    ['text on raised', c.text, c.raised],
    ['soft on bg', c.soft, c.bg],
    ['soft on raised', c.soft, c.raised],
    ['lamp text on bg', c.lampText, c.bg],
    ['danger text on bg', c.dangerText, c.bg],
    ['danger text on raised', c.dangerText, c.raised],
    ['button label', c.onLamp, c.lamp],
    ['soft label on lamp', c.onLampSoft, c.lamp],
    ['danger button label', c.onDanger, c.danger],
  ])('%s is at least 4.5:1', (_name, a, b) => expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5));
  it.each([
    ['control outline', c.edge, c.bg],
    ['hang up icon', c.onTomato, c.tomato],
    ['hang up circle', c.tomato, c.bg],
    ['friend ring', c.friend, c.bg],
  ])('%s is at least 3:1', (_name, a, b) => expect(contrast(a, b)).toBeGreaterThanOrEqual(3));
});
