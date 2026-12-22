import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

const SHOTS = 'evidence/screenshots';
for (const f of fs.existsSync(SHOTS) ? fs.readdirSync(SHOTS) : []) if (f.endsWith('.png')) fs.rmSync(`${SHOTS}/${f}`);
const EXPORTS = 'evidence/exports';
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(EXPORTS, { recursive: true });

const usi = async (page: Page) => parseFloat((await page.getByTestId('usi').innerText()).trim());
const settle = (page: Page, ms = 2500) => page.waitForTimeout(ms);
async function setTime(page: Page, minutes: number) {
  await page.locator('.timeline input[type=range]').first().fill(String(minutes));
}
async function save(page: Page, buttonName: string, file: string) {
  // headless Chromium occasionally cancels back-to-back blob downloads; retry a few times
  for (let attempt = 1; ; attempt++) {
    try {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: buttonName }).first().click()]);
      await dl.saveAs(`${EXPORTS}/${file}`);
      return;
    } catch (e) {
      if (attempt >= 3) throw e;
      await page.waitForTimeout(1500);
    }
  }
}

test('capture evidence', async ({ page, browser }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  const panel = async (open: boolean) => {
    const on = (await page.locator('.studio.wb').getAttribute('data-right')) === '1';
    if (on !== open) await page.getByRole('button', { name: 'Panel', exact: true }).click();
  };

  // 01 — cinematic landing hero (+ story stages as extras)
  await page.goto('/');
  await settle(page, 6000);
  await page.screenshot({ path: `${SHOTS}/01-landing-hero.png` });
  const scrollTo = async (f: number) => {
    await page.evaluate((f) => {
      const el = document.querySelector('.story') as HTMLElement;
      window.scrollTo(0, (el.offsetHeight - innerHeight) * f);
    }, f);
    await settle(page, 3500);
  };
  await scrollTo(0.36);
  await page.screenshot({ path: `${SHOTS}/x01b-landing-observation.png` });
  await scrollTo(0.8);
  await expect(page.locator('.caption')).toContainText(/USI after/, { timeout: 60_000 });
  await settle(page, 2000);
  await page.screenshot({ path: `${SHOTS}/x01c-landing-outcome.png` });

  // 02 — detailed architectural courtyard (viewport only)
  await page.goto('/studio');
  await expect.poll(() => usi(page), { timeout: 30_000 }).toBeGreaterThan(0);
  await setTime(page, 8 * 60 + 40);
  await panel(false);
  await page.getByTestId('view-west').click();
  await settle(page, 4500);
  await page.screenshot({ path: `${SHOTS}/02-architectural-courtyard.png` });

  // 03 — isometric architectural studio (full workbench)
  await panel(true);
  await page.getByTestId('view-perspective').click();
  await setTime(page, 7 * 60 + 20);
  await settle(page, 4000);
  await page.screenshot({ path: `${SHOTS}/03-isometric-studio.png` });
  await page.getByRole('button', { name: 'Site', exact: true }).click();
  await save(page, 'Download scenario JSON', 'baseline-scenario.json');
  await save(page, 'Download results CSV', 'baseline-results.csv');
  await page.getByRole('button', { name: 'Site', exact: true }).click();

  // 04 — pedestrian perspective
  await panel(false);
  await page.getByTestId('view-eye').click();
  await setTime(page, 9 * 60 + 50);
  await settle(page, 4500);
  await page.screenshot({ path: `${SHOTS}/04-pedestrian-perspective.png` });

  // 05 — direct manipulation: place a canopy, nudge it, show gizmo + dimensions; exploded assembly as extra
  await panel(true);
  await page.getByTestId('view-perspective').click();
  await page.getByTestId('add-canopy').click();
  await page.locator('.stage canvas').first().hover();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('r');
  await page.getByTestId('view-detail').click();
  await setTime(page, 7 * 60 + 30);
  await settle(page, 4500);
  await page.screenshot({ path: `${SHOTS}/05-direct-manipulation.png` });
  await page.getByTestId('explode').click();
  await settle(page, 3500);
  await page.screenshot({ path: `${SHOTS}/x05b-exploded-assembly.png` });
  await page.getByTestId('explode').click();
  await page.getByTestId('undo').click();
  for (let i = 0; i < 60 && (await page.getByTestId('undo').isEnabled()); i++) await page.getByTestId('undo').click();
  await page.keyboard.press('Escape');

  // 06 — interactive solar path
  await page.getByTestId('mode-solar').click();
  await page.getByTestId('view-west').click();
  await setTime(page, 8 * 60 + 20);
  await settle(page, 4500);
  await page.screenshot({ path: `${SHOTS}/06-solar-path.png` });

  // 07 — geometric shade analysis (period)
  await page.getByTestId('mode-analysis').click();
  await page.getByTestId('view-top').click();
  await settle(page, 4000);
  await page.screenshot({ path: `${SHOTS}/07-shade-analysis.png` });

  // 08 — priority activity zones
  await page.getByTestId('mode-activity').click();
  await page.getByTestId('tab-activity').click();
  await page.getByTestId('view-perspective').click();
  await setTime(page, 7 * 60 + 30);
  await settle(page, 4000);
  await page.screenshot({ path: `${SHOTS}/08-activity-zones.png` });

  // 09 — optimisation, 10 — candidate gallery
  await page.getByTestId('mode-analysis').click();
  await page.getByTestId('tab-optimise').click();
  await page.getByTestId('run-opt').click();
  await expect(page.getByTestId('opt-result')).toBeVisible({ timeout: 90_000 });
  await page.getByTestId('apply-opt').click();
  await expect.poll(() => usi(page), { timeout: 30_000 }).toBeGreaterThan(20);
  await setTime(page, 7 * 60 + 25);
  await settle(page, 4500);
  await page.screenshot({ path: `${SHOTS}/09-optimisation.png` });
  await page.locator('.gallery').scrollIntoViewIfNeeded();
  await settle(page, 1200);
  await page.screenshot({ path: `${SHOTS}/10-candidate-comparison.png` });
  await page.getByTestId('mode-architectural').click();
  await settle(page, 3000);
  await page.screenshot({ path: `${SHOTS}/x09b-proposal-architectural.png` });
  await page.getByRole('button', { name: 'Site', exact: true }).click();
  await save(page, 'Download scenario JSON', 'proposal-scenario.json');
  await save(page, 'Download results CSV', 'proposal-results.csv');
  await page.waitForTimeout(2000);
  // headless blob downloads of large canvases are sometimes cancelled; the PNG export is also covered by the e2e suite
  await save(page, 'Export scene PNG', 'proposal-scene.png').catch((e) => console.warn('scene PNG export not saved:', String(e)));
  await page.getByRole('button', { name: 'Site', exact: true }).click();
  await page.getByRole('button', { name: 'Save for comparison' }).click();

  // 11 — baseline vs proposal
  await page.goto('/results');
  await expect(page.getByTestId('metric-strip')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid=compare-3d]') as HTMLElement;
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 76);
  });
  await settle(page, 6000);
  await page.screenshot({ path: `${SHOTS}/11-baseline-vs-proposal.png` });
  await page.screenshot({ path: `${SHOTS}/x11b-comparison-full.png`, fullPage: true });

  // 12 — final calculated assessment
  await page.goto('/report');
  await expect(page.getByTestId('report')).toBeVisible();
  await settle(page, 4000);
  await page.screenshot({ path: `${SHOTS}/12-assessment.png` });
  await page.screenshot({ path: `${SHOTS}/x12b-assessment-full.png`, fullPage: true });
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: `${EXPORTS}/thil-preliminary-assessment.pdf`, format: 'A4', printBackground: true });
  await page.emulateMedia({ media: 'screen' });

  // extras — methodology, responsive, fallback
  await page.goto('/method');
  await settle(page, 1500);
  await page.screenshot({ path: `${SHOTS}/x13-methodology.png` });
  for (const vp of [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'laptop', width: 1280, height: 800 },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const p = await ctx.newPage();
    for (const [path, id] of [['/', 'landing'], ['/studio', 'studio'], ['/results', 'results']] as const) {
      await p.goto(path);
      await settle(p, 4500);
      await p.screenshot({ path: `${SHOTS}/x14-${vp.name}-${id}.png` });
    }
    await ctx.close();
  }
  await page.goto('/studio?nowebgl');
  await settle(page, 2500);
  await page.screenshot({ path: `${SHOTS}/x15-webgl-fallback.png` });
});
