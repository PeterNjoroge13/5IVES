/** Draws every app icon from the logo. Run with Node 24. Set CHROME_PATH if Playwright has no browser of its own. */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { brand } from '../../../packages/shared/src/brand.ts';
import { MARK } from '../src/ui/mark.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), '../assets/images');
mkdirSync(out, { recursive: true });
const { night, paper, lamp } = brand.colors;

/** `scale` leaves safe space around it. */
const mark = ({ flag, bowl, scale = 1, width = MARK.width }) =>
  `<g transform="translate(50 50) scale(${scale}) translate(-51 -50)" fill="none" stroke-width="${width}" stroke-linejoin="round">
    <path d="${MARK.bowl}" stroke="${bowl}"/><path d="${MARK.flag}" stroke="${flag}"/></g>`;
const files = [
  { name: 'icon', size: 1024, bg: night, art: mark({ flag: paper, bowl: lamp, scale: 0.92 }) },
  // Android can crop to the middle 66 percent.
  { name: 'adaptive-icon', size: 1024, art: mark({ flag: paper, bowl: lamp, scale: 0.68 }) },
  // Must read on both paper and night.
  { name: 'splash-icon', size: 1024, art: mark({ flag: '#6E9585', bowl: lamp, scale: 1.1 }) },
  { name: 'favicon', size: 64, bg: night, corner: 22, art: mark({ flag: paper, bowl: lamp, width: 12, scale: 1.05 }) },
  { name: 'callkit-icon', size: 120, art: mark({ flag: '#fff', bowl: '#fff', scale: 1.15 }) },
  { name: 'notification-icon', size: 96, art: mark({ flag: '#fff', bowl: '#fff', width: 12, scale: 1.15 }) },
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
