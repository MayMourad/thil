// Renders the walkthrough's caption, title and end-card overlays with the app's own fonts.
// node scripts/walkthrough-overlays.mjs <videoDir>
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const dir = path.resolve(process.argv[2] ?? '../video');
const out = path.join(dir, 'overlays'); fs.mkdirSync(out, { recursive: true });
const caps = JSON.parse(fs.readFileSync(path.join(dir, 'captions.json'), 'utf8'));
const f = (p) => 'data:font/woff2;base64,' + fs.readFileSync(path.resolve('node_modules', p)).toString('base64');
const css = `
@font-face{font-family:IS;src:url(${f('@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2')})}
@font-face{font-family:IS;font-style:italic;src:url(${f('@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2')})}
@font-face{font-family:NA;font-weight:500;src:url(${f('@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-500-normal.woff2')})}
@font-face{font-family:MR;font-weight:200 800;src:url(${f('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')})}
@font-face{font-family:PM;font-weight:500;src:url(${f('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')})}
*{box-sizing:border-box}html,body{margin:0;background:transparent}
.cap{display:inline-block;max-width:1060px;padding:18px 30px 20px;background:rgba(36,43,41,.93);border-radius:4px;box-shadow:6px 6px 0 rgba(205,188,162,.55)}
.cap .k{font-family:PM;font-weight:500;font-size:14px;letter-spacing:.2em;text-transform:uppercase;color:#C28B43;margin-bottom:8px}
.cap .t{font-family:MR;font-weight:500;font-size:27px;line-height:1.35;color:#FCFAF5}
.cap .t b{font-weight:700;color:#E0B06E}
.cap .ar,.ar{font-family:NA;font-weight:500}
.card{width:1920px;height:1080px;background:#F3EFE6;position:relative;overflow:hidden;font-family:MR;color:#242B29}
.card.dark{background:#242B29;color:#FCFAF5}
.wm{display:flex;align-items:center;gap:30px;font-family:IS;font-size:150px;line-height:1}
.wm .bar{width:4px;height:118px;background:currentColor;opacity:.5}
.wm .ar{font-size:132px;color:#C28B43;transform:translateY(-6px)}
.kick{font-family:PM;font-size:17px;letter-spacing:.22em;text-transform:uppercase;color:#9A6A2C}
.dark .kick{color:#D9A867}
.h{font-family:IS;font-size:84px;line-height:1.05}
.h i{color:#C28B43}
.small{font-size:21px;line-height:1.5;color:#5d5a52}
.dark .small{color:#CDBCA2}
.sun{position:absolute;border-radius:50%}
`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const meta = {};
for (const [id, c] of Object.entries(caps)) {
  const t = c.t.replace('ظل', '<span class="ar">ظل</span>');
  await p.setContent(`<style>${css}</style><div class="cap"><div class="k">${c.k}</div><div class="t">${t}</div></div>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(80);
  const bb = await p.locator('.cap').boundingBox();
  await p.locator('.cap').screenshot({ path: path.join(out, `${id}.png`), omitBackground: true });
  meta[id] = { w: Math.round(bb.width), h: Math.round(bb.height) };
}
const team = 'May Ahmed Mourad &nbsp;·&nbsp; Shamsa Faris Khalaf Al Mazrouei &nbsp;·&nbsp; Fatima Mohamed Rashed Al Mazrouei';
const title = `<div class="card">
  <div class="sun" style="width:820px;height:820px;right:-190px;top:-260px;background:radial-gradient(circle,#E9C48C 0%,rgba(233,196,140,.35) 40%,rgba(243,239,230,0) 70%)"></div>
  <div style="position:absolute;right:0;bottom:0;width:900px;height:430px;background:#CDBCA2;clip-path:polygon(35% 0,100% 0,100% 100%,0 100%);opacity:.55"></div>
  <div style="position:absolute;left:150px;top:150px">
    <div class="kick">Tatweer Hackathon 2026 &nbsp;|&nbsp; Al Dhafra Students Track &nbsp;·&nbsp; Environment</div>
    <div class="wm" style="margin-top:56px"><span>THIL</span><span class="bar"></span><span class="ar" lang="ar" dir="rtl">ظل</span></div>
    <div class="h" style="margin-top:34px">The Architecture <i>of Shade</i></div>
    <div class="small" style="margin-top:30px;font-size:26px;color:#242B29">Prototype walkthrough &nbsp;·&nbsp; real screen recording of the live app, under 3 minutes</div>
    <div class="small" style="margin-top:110px">${team}<br>ADNOC Schools, Madinat Zayed</div>
  </div></div>`;
const end = `<div class="card dark">
  <div class="sun" style="width:760px;height:760px;right:-160px;bottom:-330px;background:radial-gradient(circle,rgba(217,168,103,.55) 0%,rgba(217,168,103,.12) 45%,rgba(36,43,41,0) 70%)"></div>
  <div style="position:absolute;left:150px;top:140px;right:150px">
    <div class="wm" style="font-size:96px;gap:22px"><span>THIL</span><span class="bar" style="height:76px"></span><span class="ar" style="font-size:84px;color:#D9A867" lang="ar" dir="rtl">ظل</span></div>
    <div class="h" style="margin-top:70px;font-size:76px">THIL is not a tool for visualizing the sun.<br><i style="color:#D9A867">It is a tool for designing better shade.</i></div>
    <div style="margin-top:80px;font-family:PM;font-size:34px;color:#FCFAF5">thil-dhafra.vercel.app</div>
    <div class="small" style="margin-top:50px">${team} &nbsp;·&nbsp; ADNOC Schools, Madinat Zayed<br>Results shown are simulations of a representative, hypothetical courtyard. USI is a proposed THIL metric, not a validated thermal-comfort index.</div>
  </div></div>`;
for (const [name, html] of [['title', title], ['end', end]]) {
  await p.setContent(`<style>${css}</style>${html}`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
  await p.screenshot({ path: path.join(out, `${name}.png`) });
}
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 1));
await b.close(); console.log('overlays', Object.keys(meta).length);
