// Dev helper: GPU screenshot of a route. node scripts/peek.mjs <path> <out.png> [w] [h] [jsBeforeShot] [waitMs]
import { chromium } from '@playwright/test';
const [, , route = '/', out = 'peek.png', w = '1440', h = '900', js = '', wait = '3500'] = process.argv;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto('http://localhost:5179' + route);
await page.waitForTimeout(+wait);
if (js) { await page.evaluate(js); await page.waitForTimeout(1800); }
await page.screenshot({ path: out });
if (errs.length) console.log('ERRORS:\n' + errs.slice(0, 8).join('\n'));
await browser.close();
