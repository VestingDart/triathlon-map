// ---------------------------------------------------------------------------
//  Renders the PWA icons from the logo SVG with the pre-installed Chromium.
//    node scripts/make-icons.mjs
// ---------------------------------------------------------------------------
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';

// Playwright is resolved via require() so a globally installed copy works too
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });

const page = (size, pad, bg, round) => `<!doctype html><html><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:${bg};border-radius:${round}">
  <div style="width:${size - pad * 2}px;height:${size - pad * 2}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
</div></body></html>`;

const jobs = [
  { file: 'icon-192.png', size: 192, pad: 8, bg: 'transparent', round: '0' },
  { file: 'icon-512.png', size: 512, pad: 20, bg: 'transparent', round: '0' },
  { file: 'icon-maskable-512.png', size: 512, pad: 92, bg: '#04070d', round: '0' },
  { file: 'apple-touch-icon.png', size: 180, pad: 22, bg: '#04070d', round: '0' },
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 1 });
for (const j of jobs) {
  const p = await ctx.newPage();
  await p.setViewportSize({ width: j.size, height: j.size });
  await p.setContent(page(j.size, j.pad, j.bg, j.round));
  await p.screenshot({ path: new URL(j.file, out).pathname, omitBackground: j.bg === 'transparent' });
  await p.close();
  console.log('wrote', j.file);
}
await browser.close();
