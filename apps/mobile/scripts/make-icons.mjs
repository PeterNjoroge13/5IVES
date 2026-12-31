/** Draws every app icon from one shape. Run with Node 24. Set CHROME_PATH if Playwright has no browser of its own. */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { brand } from '../../../packages/shared/src/brand.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), '../assets/images');
mkdirSync(out, { recursive: true });
const { night, paper, lamp } = brand.colors;

/** Two linked rings. Drawn in a 100 x 100 box; `scale` leaves safe space around them. */
const mark = ({ me, friend, width = 8, scale = 1 }) => {
  const r = 21;
  const ring = (x, y, color, w) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
  // They cross twice. Each passes over once, and the one underneath stops just short.
  const under = (id, over, at) => `<clipPath id="c${id}"><circle cx="${at[0]}" cy="${at[1]}" r="14"/></clipPath>
    <mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><rect width="100" height="100" fill="#fff"/><g clip-path="url(#c${id})">${ring(over[0], over[1], '#000', width + 4)}</g></mask>`;
  return `<defs>${under('a', [39.6, 58], [40, 37])}${under('b', [60.4, 42], [60, 63])}</defs>
  <g transform="translate(50 50) scale(${scale}) translate(-50 -50)">
    <g mask="url(#a)">${ring(60.4, 42, friend, width)}</g><g mask="url(#b)">${ring(39.6, 58, me, width)}</g>
  </g>`;
};
const files = [
  { name: 'icon', size: 1024, bg: night, art: mark({ me: lamp, friend: paper, scale: 1.08 }) },
  // Android can crop to the middle 66 percent.
  { name: 'adaptive-icon', size: 1024, art: mark({ me: lamp, friend: paper, scale: 0.74 }) },
  // Must read on both paper and night.
  { name: 'splash-icon', size: 1024, art: mark({ me: lamp, friend: '#6E9585', scale: 1.2 }) },
  { name: 'favicon', size: 64, bg: night, corner: 22, art: mark({ me: lamp, friend: paper, width: 9.5, scale: 1.2 }) },
  { name: 'callkit-icon', size: 120, art: mark({ me: '#fff', friend: '#fff', width: 8.5, scale: 1.2 }) },
  { name: 'notification-icon', size: 96, art: mark({ me: '#fff', friend: '#fff', width: 9, scale: 1.2 }) },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage();
for (const f of files) {
  await page.setViewportSize({ width: f.size, height: f.size });
  await page.setContent(
    `<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${f.size}" height="${f.size}" viewBox="0 0 100 100">${
      f.bg ? `<rect width="100" height="100" rx="${f.corner ?? 0}" fill="${f.bg}"/>` : ''
    }${f.art}</svg>`,
  );
  await page.screenshot({ path: join(out, `${f.name}.png`), omitBackground: true });
  console.log(`${f.name}.png ${f.size}`);
}
await browser.close();
