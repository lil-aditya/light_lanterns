// Drives a real walk through the preview: node tools/preview/play.mjs <outDir> <query> <WxH> [stopAt]
import { chromium } from 'playwright-core';

const [outDir, query, size, stopArg] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
await page.goto(`http://localhost:5199/game.html?${query}`, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(600);

const dbg = await page.evaluate(() => fetch('/api/debug-solution').then((r) => r.json()));
const box = await page.locator('svg.tg-board').boundingBox();
const scale = box.width / (dbg.w * 100 + 28);
const at = (cell) => ({
  x: box.x + (14 + (cell % dbg.w) * 100 + 50) * scale,
  y: box.y + (14 + Math.floor(cell / dbg.w) * 100 + 50) * scale,
});
const shot = (name) => page.screenshot({ path: `${outDir}/${name}.png` });

await shot('play-0-start');
const sol = dbg.solution;
const stopAt = Number(stopArg ?? Math.floor(sol.length / 2));
const p0 = at(sol[0]);
await page.mouse.move(p0.x, p0.y);
await page.mouse.down();
for (const cell of sol.slice(1, stopAt)) {
  const p = at(cell);
  await page.mouse.move(p.x, p.y, { steps: 4 });
}
await page.mouse.up();
await page.waitForTimeout(700);
await shot('play-1-mid');

// try an illegal tap: a blocked tile adjacent to the trail end if any
const last = sol[stopAt - 1];
const neighbours = [last - dbg.w, last + 1, last + dbg.w, last - 1];
const blocked = neighbours.find((c) => c >= 0 && c < dbg.grid.length && '#T~'.includes(dbg.grid[c]));
if (blocked !== undefined) {
  const b = at(blocked);
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(150);
  await shot('play-2-bump');
}

const resume = at(sol[stopAt - 1]);
await page.mouse.move(resume.x, resume.y);
await page.mouse.down();
for (const cell of sol.slice(stopAt)) {
  const p = at(cell);
  await page.mouse.move(p.x, p.y, { steps: 4 });
}
await page.mouse.up();
await page.waitForTimeout(700);
await shot('play-3-arrive');

await page.getByRole('button', { name: 'Finish walk' }).click();
await page.waitForTimeout(1600);
await shot('play-4-results');
const full = await page.evaluate(() => document.querySelector('.overflow-y-auto')?.scrollHeight ?? 0);
console.log('results scroll height', full);
await page.evaluate(() => document.querySelector('.overflow-y-auto')?.scrollTo(0, 99999));
await page.waitForTimeout(300);
await shot('play-5-results-bottom');
await browser.close();
