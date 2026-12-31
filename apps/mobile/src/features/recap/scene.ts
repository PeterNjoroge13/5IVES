import { brand, type RecapDoc } from '@app/shared';
import { firstName, monthName } from '../../lib/format';
import { fonts } from '../../ui/theme';

/**
 * The recap picture as plain shapes, so the screen and the shared image can't drift apart.
 * Each friend is a ring, sized by how long you talked and linked to the next one.
 */
export type Shape =
  | { kind: 'ring'; x: number; y: number; r: number; width: number; color: string }
  /** The logo, in its own 100 x 100 box scaled to `size`. */
  | { kind: 'mark'; x: number; y: number; size: number; flag: string; bowl: string }
  | { kind: 'text'; x: number; y: number; size: number; font: string; color: string; text: string; middle?: boolean };

export const CARD = { width: 1080, height: 1350 } as const;
const MARGIN = 88;
const { night, paper, lamp } = brand.colors;
const SOFT = '#A9BDB2';
const RING_COLORS = [lamp, paper, '#7FA392', '#C9D3B4', '#5F8576', SOFT];

export const recapScene = (recap: RecapDoc, showNames: boolean): Shape[] => {
  const people = recap.people.slice(0, RING_COLORS.length);
  const minutes = Math.max(1, Math.round(recap.totalSeconds / 60));
  const shapes: Shape[] = [
    { kind: 'text', x: MARGIN, y: 168, size: 92, font: fonts.display, color: paper, text: monthName(recap.month) },
  ];

  // Area shows time talked. Rings overlap a little, and the chain fills the width.
  const raw = people.map((p) => Math.max(0.42, Math.sqrt(p.seconds / Math.max(1, people[0]?.seconds ?? 1))));
  const overlap = 0.82;
  const span = raw.reduce((sum, r, i) => sum + r * 2 * (i === 0 ? 1 : overlap), 0);
  const unit = Math.min(210, (CARD.width - MARGIN * 2) / Math.max(1, span));
  let edge = MARGIN;
  people.forEach((p, i) => {
    const r = (raw[i] as number) * unit;
    if (i > 0) edge -= r * 2 * (1 - overlap);
    const x = edge + r;
    const y = 480 + (i % 2 ? -1 : 1) * unit * 0.16;
    edge += r * 2;
    shapes.push({ kind: 'ring', x, y, r: r - 9, width: 17, color: RING_COLORS[i] as string });
    if (!showNames) return;
    const name = firstName(p.displayName);
    const size = Math.min(44, (r * 1.45) / (name.length * 0.56));
    // Too small to read inside: leave it to the list on the page.
    if (size >= 20) shapes.push({ kind: 'text', x, y: y + size * 0.34, size, font: fonts.strong, color: paper, text: name, middle: true });
  });

  const calls = `${recap.totalCalls} ${recap.totalCalls === 1 ? 'call' : 'calls'} with ${recap.people.length} ${recap.people.length === 1 ? 'friend' : 'friends'}`;
  shapes.push(
    { kind: 'text', x: MARGIN - 8, y: 962, size: 250, font: fonts.display, color: lamp, text: String(minutes) },
    { kind: 'text', x: MARGIN, y: 1036, size: 52, font: fonts.displaySoft, color: paper, text: `${minutes === 1 ? 'minute' : 'minutes'} of catching up` },
    { kind: 'text', x: MARGIN, y: 1108, size: 40, font: fonts.body, color: SOFT, text: calls },
  );
  const gap = recap.longestGap;
  if (gap && gap.days >= 14)
    shapes.push({ kind: 'text', x: MARGIN, y: 1164, size: 40, font: fonts.body, color: SOFT, text: showNames ? `First talk with ${firstName(gap.displayName)} in ${gap.days} days` : `First talk with one friend in ${gap.days} days` });
  shapes.push(
    { kind: 'mark', x: MARGIN - 24, y: 1214, size: 88, flag: paper, bowl: lamp },
    { kind: 'text', x: MARGIN + 60, y: 1274, size: 38, font: fonts.displaySoft, color: paper, text: brand.name },
  );
  return shapes;
};
export const CARD_COLOR = night;
