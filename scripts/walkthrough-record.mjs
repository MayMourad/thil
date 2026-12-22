// Records the THIL walkthrough from the live prototype, frame by frame.
// The page's clock (Date, performance, timers, requestAnimationFrame) is paused and advanced exactly
// 1/30 s per captured frame, so motion is smooth at 30 fps whatever the laptop's render speed.
// Rendering is real (GPU WebGL); results are the app's own. Web-Worker work (shade analysis,
// optimiser) runs on real time; the optimiser panel shows its own measured search time.
// node scripts/walkthrough-record.mjs <rawDir> [baseUrl]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
const raw = path.resolve(process.argv[2] ?? '../video/raw');
const base = process.argv[3] ?? 'https://thil-dhafra.vercel.app';
const fdir = path.join(raw, 'frames');
fs.rmSync(raw, { recursive: true, force: true }); fs.mkdirSync(fdir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force-color-profile=srgb'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => {
  const mk = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div'); c.id = '__cur';
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 28 28"><path d="M3 2 L3 22 L8.5 17 L12.5 26 L16 24.5 L12 15.8 L19.5 15.8 Z" fill="#242B29" stroke="#FCFAF5" stroke-width="1.7" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(-200px,-200px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.3))' });
    const r = document.createElement('div'); r.id = '__ring';
    Object.assign(r.style, { position: 'fixed', left: '-100px', top: '-100px', width: '40px', height: '40px', marginLeft: '-20px', marginTop: '-20px', borderRadius: '50%', border: '2.5px solid #C28B43', zIndex: '2147483646', pointerEvents: 'none', opacity: '0' });
    document.documentElement.append(r, c);
    const pos = (e) => { c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; };
    addEventListener('mousemove', pos, true); addEventListener('pointermove', pos, true);
    addEventListener('mousedown', () => { // ring pulse driven by rAF so it follows the stepped clock
      const t0 = performance.now();
      const f = () => { const k = Math.min(1, (performance.now() - t0) / 450); r.style.opacity = String(1 - k); r.style.transform = `scale(${0.45 + 0.8 * k})`; if (k < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mk); else mk();
});
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.clock.install();
const cdp = await ctx.newCDPSession(page);
// ---- frame stepping
const FPS = 30, DT = 1000 / FPS; let k = 0; const frames = []; const markers = [];
const T = () => k / FPS;
async function frame() {
  await page.clock.runFor(DT);
  const f = String(k).padStart(5, '0') + '.jpg';
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true });
  fs.writeFileSync(path.join(fdir, f), Buffer.from(data, 'base64'));
  frames.push({ f, t: T() }); k++;
}
const hold = async (ms) => { for (let i = 0; i < Math.round(ms / DT); i++) await frame(); };
const settle = async (ms) => { await page.clock.runFor(ms); await page.waitForTimeout(ms); };
const mark = (type, extra = {}) => { markers.push({ t: T(), type, ...extra }); fs.writeFileSync(path.join(raw, 'markers.json'), JSON.stringify(markers, null, 1)); fs.writeFileSync(path.join(raw, 'frames.json'), JSON.stringify(frames)); };
const cap = (id, pos) => mark('cap', { id, pos });
const log = (...a) => console.log(T().toFixed(1).padStart(6), ...a);
let mx = 1500, my = 620;
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
async function moveTo(x, y, ms = 600) {
  const n = Math.max(1, Math.round(ms / DT)); const x0 = mx, y0 = my;
  for (let i = 1; i <= n; i++) { const e = ease(i / n); await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e); await frame(); }
  mx = x; my = y;
}
async function press() { await page.mouse.down(); await frame(); await frame(); await page.mouse.up(); await hold(200); }
async function clickAt(x, y, ms) { await moveTo(x, y, ms); await hold(130); await press(); }
async function box(loc) { await loc.waitFor({ state: 'visible', timeout: 20000 }); return loc.boundingBox(); }
async function clickEl(loc, ms = 650) { const b = await box(loc); await clickAt(b.x + b.width / 2, b.y + b.height / 2, ms); }
async function drag(x1, y1, x2, y2, ms = 1500) { await moveTo(x1, y1, 500); await hold(150); await page.mouse.down(); await hold(130); await moveTo(x2, y2, ms); await hold(130); await page.mouse.up(); await hold(100); }
async function scrollTo(to, ms, sel) {
  const y0 = await page.evaluate((s) => (s ? document.querySelector(s).scrollTop : scrollY), sel ?? null);
  const n = Math.round(ms / DT);
  for (let i = 1; i <= n; i++) { const e = i / n < 0.5 ? 2 * (i / n) ** 2 : 1 - Math.pow(-2 * (i / n) + 2, 2) / 2; await page.evaluate(([s, y]) => (s ? (document.querySelector(s).scrollTop = y) : scrollTo(0, y)), [sel ?? null, y0 + (to - y0) * e]); await frame(); }
}
async function until(fn, maxMs = 60000) { const n = Math.round(maxMs / DT); for (let i = 0; i < n; i++) { if (await fn()) return true; await frame(); } return false; }
const usi = async () => (await page.getByTestId('usi').innerText()).replace(/\s+/g, ' ');

// ===== prepare a clean scenario, then open the landing page
await page.goto(base + '/studio'); await page.evaluate(() => localStorage.clear());
await page.goto(base + '/'); await page.waitForSelector('canvas');
await settle(2500); await page.mouse.move(mx, my); await settle(400);
await page.clock.pauseAt(Date.now() + 8000); await page.waitForTimeout(500);
mark('start');
// ===== 01 Concept
log('landing'); cap('c1a', 'right');
await moveTo(1280, 660, 1500); await hold(3500);
cap('c1b', 'right');
await scrollTo(1300, 3000); await hold(1500);
await scrollTo(2700, 3000); await hold(1400);
await scrollTo(0, 1500);
await clickEl(page.getByRole('link', { name: /Enter the Studio/ }).first(), 900);
// ===== 02 Environment
await until(async () => (await page.getByTestId('usi').count()) > 0 && (await page.locator('.stage canvas').count()) > 0, 20000);
await hold(1200);
log('studio'); cap('c2a', 'canvas');
await moveTo(760, 520, 700); await hold(1200);
await drag(720, 520, 850, 510, 2400); await hold(1000);
cap('c2b', 'canvas');
for (const v of ['top', 'east', 'eye', 'west']) { await clickEl(page.getByTestId('view-' + v), 550); await hold(v === 'eye' ? 2200 : 1700); }
// ===== 03 Solar
log('solar'); await clickEl(page.getByTestId('mode-solar'), 650); cap('c3a', 'canvas'); await hold(1000);
const sb = await box(page.locator('input.scrub[aria-label="Local time of day"]'));
const tx = (h) => sb.x + sb.width * (h - 5) / 14; const ty = sb.y + sb.height / 2;
await drag(tx(7.5), ty, tx(14.5), ty, 5500); await hold(600);
cap('c3b', 'canvas');
await clickEl(page.getByRole('button', { name: 'Winter solstice', exact: true }).last(), 700); await hold(2200);
await clickEl(page.getByRole('button', { name: 'Hot term day', exact: true }).last(), 700); await hold(900);
await clickEl(page.getByRole('button', { name: /Outdoor PE/ }).first(), 700); await hold(900);
// ===== 04 Direct manipulation
log('manipulate'); await clickEl(page.getByTestId('mode-architectural'), 650);
cap('c4a', 'canvas');
await clickEl(page.getByTestId('add-canopy'), 800); await hold(700);
await clickEl(page.getByTestId('view-detail'), 700); await hold(2000);
log('usi placed', await usi());
await drag(930, 470, 800, 520, 2000); await hold(800);
await drag(910, 643, 950, 735, 1700); await hold(900);
cap('c4b', 'canvas');
await moveTo(900, 640, 500);
await page.keyboard.press('r'); await hold(800); await page.keyboard.press('r'); await hold(1100);
log('usi edited', await usi());
await moveTo(1640, 215, 800); await hold(1300);
await clickEl(page.getByRole('button', { name: 'Delete', exact: true }).first(), 900); await hold(1000);
log('usi deleted', await usi());
// ===== 05 Activity-weighted analysis
log('analysis'); await clickEl(page.getByTestId('view-top'), 650);
await clickEl(page.getByTestId('mode-activity'), 650); cap('c5a', 'canvas'); await hold(2200);
await clickEl(page.getByTestId('tab-activity'), 800); await hold(2400);
await clickEl(page.getByTestId('mode-analysis'), 650); cap('c5b', 'canvas'); await hold(1200);
await moveTo(1620, 225, 800); await hold(1000); await moveTo(1700, 365, 700); await hold(2200);
// ===== 06 Optimisation
log('optimise'); await clickEl(page.getByTestId('view-west'), 650);
await clickEl(page.getByTestId('mode-architectural'), 600);
await clickEl(page.getByTestId('tab-optimise'), 700); await hold(800);
cap('c6a', 'canvas');
const t0 = Date.now(); await clickEl(page.getByTestId('run-opt'), 800);
await until(async () => (await page.getByTestId('opt-result').count()) > 0, 120000);
log('optimiser real time', ((Date.now() - t0) / 1000).toFixed(1), 's');
await hold(500);
const res = page.getByTestId('opt-result');
const rail = await res.evaluate((el) => { let p = el.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && getComputedStyle(p).overflowY !== 'visible')) p = p.parentElement; if (!p) return null; p.setAttribute('data-rec-scroll', '1'); return p.scrollTop + el.getBoundingClientRect().top - p.getBoundingClientRect().top - 12; });
if (rail != null) await scrollTo(rail, 1300, '[data-rec-scroll]');
cap('c6b', 'canvas'); log('result', (await res.innerText()).slice(0, 150).replace(/\s+/g, ' '));
const rb = await res.boundingBox(); await moveTo(rb.x + 140, rb.y + 70, 800); await hold(2400);
await clickEl(page.getByTestId('apply-opt'), 800); await hold(2400);
log('usi applied', await usi());
await clickEl(page.getByRole('button', { name: 'Save for comparison' }), 800); await hold(700);
// ===== 07 Compare
log('compare'); await clickEl(page.getByRole('link', { name: 'Compare', exact: true }).first(), 900);
const cmp = page.getByTestId('compare-3d');
await until(async () => (await cmp.count()) > 0, 20000);
cap('c7a', 'bottom'); await hold(4000);
const s2 = await box(cmp.getByRole('slider', { name: 'Before and after divider' }));
const cx = s2.x + s2.width / 2, cy = s2.y + s2.height / 2;
await drag(cx, cy, cx - 240, cy, 1500); await hold(300); await drag(cx - 240, cy, cx + 220, cy, 2000); await hold(600);
cap('c7b', 'bottom'); await scrollTo(700, 2000); await hold(2800);
cap('c7c', 'bottom'); await hold(3600);
// ===== 08 Assessment and export
log('report');
const opn = page.getByRole('link', { name: /Open preliminary assessment/ }).first();
const oy = await opn.evaluate((el) => el.getBoundingClientRect().top + scrollY - innerHeight * 0.55);
await scrollTo(oy, 1600); await hold(300);
await clickEl(opn, 900);
await until(async () => /report/.test(page.url()), 10000); await hold(900);
cap('c8a', 'bottom'); await hold(1200);
await scrollTo(1000, 2800); await hold(900);
cap('c8b', 'bottom'); await scrollTo(1900, 2600); await hold(700);
await scrollTo(0, 1500);
for (const n of ['JSON', 'CSV', 'Print / save as PDF']) {
  try { const b = await page.locator('a,button').filter({ hasText: n }).first().boundingBox(); if (b) { await moveTo(b.x + b.width / 2, b.y + b.height / 2, 600); await hold(500); } } catch (e) { log('hover skipped', n); }
}
await hold(1200);
mark('capoff'); await hold(300); mark('end'); log('end');
fs.writeFileSync(path.join(raw, 'frames.json'), JSON.stringify(frames));
fs.writeFileSync(path.join(raw, 'markers.json'), JSON.stringify(markers, null, 1));
console.log('frames', frames.length, 'video seconds', T().toFixed(1));
if (errs.length) console.log('PAGE ERRORS', errs.slice(0, 5));
await browser.close();
