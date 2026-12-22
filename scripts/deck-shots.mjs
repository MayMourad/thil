// Captures the real prototype screenshots used in the presentation deck (no editing of results).
// node scripts/deck-shots.mjs <outDir> [baseUrl]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = process.argv[2] ?? 'deck-shots';
const base = process.argv[3] ?? 'http://localhost:5179';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
const wait = (ms) => page.waitForTimeout(ms);
const setTime = async (min) => {
  await page.evaluate((m) => {
    const el = document.querySelector('input.scrub[aria-label="Local time of day"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, String(m));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, min);
};
const hideUi = (on) => page.evaluate((v) => {
  let st = document.getElementById('__deck');
  if (!st) { st = document.createElement('style'); st.id = '__deck'; document.head.appendChild(st); }
  st.textContent = v ? '.hud,.rail,.dock,.toolbar,.legend,.toast,.compass,.seg,.tabs,.stage-loading{visibility:hidden!important}' : '';
}, on);

await page.goto(`${base}/studio`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('canvas');
await wait(2500);

// studio overview (slide 4)
await page.getByTestId('view-perspective').click();
await setTime(9 * 60 + 50);
await wait(2500);
await page.screenshot({ path: `${out}/studio.png` });

// cover: clean render at low morning sun, south-west view
await page.getByTestId('view-west').click();
await setTime(7 * 60 + 40);
await wait(2500);
await hideUi(true);
await wait(600);
await page.locator('canvas').first().screenshot({ path: `${out}/cover.png` });
await hideUi(false);

// analyse: shade map in plan
await page.getByTestId('mode-analysis').click();
await page.getByTestId('view-top').click();
await wait(3000);
await page.screenshot({ path: `${out}/analyse-full.png` });
await page.screenshot({ path: `${out}/analyse.png`, clip: { x: 230, y: 175, width: 830, height: 467 } });

// design: canopy placed, selected, detail view
await page.getByTestId('mode-architectural').click();
await page.getByTestId('add-canopy').click();
await wait(500);
await page.getByTestId('view-detail').click();
await setTime(13 * 60 + 30);
await wait(2500);
await page.screenshot({ path: `${out}/design-full.png` });
await page.screenshot({ path: `${out}/design.png`, clip: { x: 300, y: 230, width: 900, height: 506 } });

// optimise
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('canvas');
await wait(1500);
await page.getByTestId('tab-optimise').click();
await page.getByTestId('run-opt').click();
await page.getByTestId('opt-result').waitFor({ timeout: 90000 });
await page.getByTestId('opt-result').scrollIntoViewIfNeeded();
await page.getByTestId('view-west').click();
await setTime(13 * 60 + 30);
await wait(3000);
await page.screenshot({ path: `${out}/optimise-full.png` });
await page.screenshot({ path: `${out}/optimise.png`, clip: { x: 640, y: 150, width: 960, height: 540 } });
await page.getByTestId('apply-opt').click();
await wait(800);
await page.getByRole('button', { name: 'Save for comparison' }).click();

// compare (same camera, same sun)
await page.goto(`${base}/results`);
const cmp = page.getByTestId('compare-3d');
await cmp.scrollIntoViewIfNeeded();
await wait(5500);
await cmp.locator('canvas').first().screenshot({ path: `${out}/compare.png` });
await cmp.screenshot({ path: `${out}/compare-full.png` });

if (errs.length) console.log('ERRORS:\n' + errs.slice(0, 8).join('\n'));
await browser.close();
console.log('done');
