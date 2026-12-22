import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

const SHOTS = 'evidence/screenshots';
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

  // 1 — landing hero + narrative stages
  await page.goto('/');
  await settle(page, 5000);
  await page.screenshot({ path: `${SHOTS}/01-landing-hero.png` });
  const scrollTo = async (f: number) => {
    await page.evaluate((f) => {
      const el = document.querySelector('.story') as HTMLElement;
      window.scrollTo(0, (el.offsetHeight - innerHeight) * f);
    }, f);
    await settle(page, 3500);
  };
  await scrollTo(0.36);
  await page.screenshot({ path: `${SHOTS}/01b-landing-observation.png` });
  await scrollTo(0.66);
  await page.screenshot({ path: `${SHOTS}/01c-landing-intelligence.png` });
  await scrollTo(0.8);
  await expect(page.locator('.caption')).toContainText(/USI after/, { timeout: 60_000 });
  await settle(page, 2000);
  await page.screenshot({ path: `${SHOTS}/01d-landing-outcome.png` });
  await page.evaluate(() => window.scrollTo(0, (document.querySelector('.story') as HTMLElement).offsetHeight + 10));
  await settle(page, 1500);
  await page.screenshot({ path: `${SHOTS}/01e-landing-insight.png` });
  await page.locator('.region').scrollIntoViewIfNeeded();
  await settle(page, 1200);
  await page.screenshot({ path: `${SHOTS}/01f-landing-regional-context.png` });

  // 2 — studio, baseline
  await page.goto('/studio');
  await expect.poll(() => usi(page), { timeout: 30_000 }).toBeGreaterThan(0);
  await setTime(page, 7 * 60 + 20);
  await settle(page, 3000);
  await page.screenshot({ path: `${SHOTS}/02-studio-baseline.png` });
  await save(page, 'Download scenario JSON', 'baseline-scenario.json');
  await save(page, 'Download results CSV', 'baseline-results.csv');

  // 3 — solar mode
  await page.getByTestId('mode-solar').click();
  await setTime(page, 10 * 60);
  await page.getByTestId('view-east').click();
  await settle(page, 3500);
  await page.screenshot({ path: `${SHOTS}/03-solar-mode.png` });

  // 4 — activity-weighted analysis
  await page.getByTestId('mode-analysis').click();
  await page.getByTestId('view-top').click();
  await page.getByTestId('tab-activity').click();
  await settle(page, 3500);
  await page.screenshot({ path: `${SHOTS}/04-activity-weighted-analysis.png` });
  await page.getByTestId('mode-activity').click();
  await setTime(page, 7 * 60 + 30);
  await settle(page, 2500);
  await page.screenshot({ path: `${SHOTS}/04b-activity-zones.png` });

  // 5 — optimisation
  await page.getByTestId('mode-analysis').click();
  await page.getByTestId('tab-optimise').click();
  await page.getByTestId('run-opt').click();
  await expect(page.getByTestId('opt-result')).toBeVisible({ timeout: 90_000 });
  await page.getByTestId('apply-opt').click();
  await expect.poll(() => usi(page), { timeout: 30_000 }).toBeGreaterThan(20);
  await page.getByTestId('view-perspective').click();
  await setTime(page, 7 * 60 + 25);
  await settle(page, 4000);
  await page.screenshot({ path: `${SHOTS}/05-optimisation-applied.png` });
  await page.getByTestId('mode-architectural').click();
  await settle(page, 3000);
  await page.screenshot({ path: `${SHOTS}/05b-proposal-architectural.png` });
  await save(page, 'Download scenario JSON', 'proposal-scenario.json');
  await save(page, 'Download results CSV', 'proposal-results.csv');
  await save(page, 'Export scene PNG', 'proposal-scene.png');
  await page.getByRole('button', { name: 'Save for comparison' }).click();

  // 6 — comparison
  await page.goto('/results');
  await expect(page.getByTestId('metric-strip')).toBeVisible({ timeout: 60_000 });
  await settle(page, 6000);
  await page.screenshot({ path: `${SHOTS}/06-before-after-comparison.png` });
  await page.screenshot({ path: `${SHOTS}/06b-comparison-full.png`, fullPage: true });

  // 7 — assessment
  await page.goto('/report');
  await expect(page.getByTestId('report')).toBeVisible();
  await settle(page, 4000);
  await page.screenshot({ path: `${SHOTS}/07-assessment-report.png` });
  await page.screenshot({ path: `${SHOTS}/07b-assessment-full.png`, fullPage: true });
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: `${EXPORTS}/thil-preliminary-assessment.pdf`, format: 'A4', printBackground: true });
  await page.emulateMedia({ media: 'screen' });

  // 8 — methodology
  await page.goto('/method');
  await settle(page, 1500);
  await page.screenshot({ path: `${SHOTS}/08-methodology.png` });
  await page.locator('#valid').scrollIntoViewIfNeeded();
  await settle(page, 800);
  await page.screenshot({ path: `${SHOTS}/08b-live-validation.png` });

  // 9 — responsive
  for (const vp of [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'laptop', width: 1280, height: 800 },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const p = await ctx.newPage();
    for (const [path, id] of [['/', 'landing'], ['/studio', 'studio'], ['/results', 'results']] as const) {
      await p.goto(path);
      await settle(p, 4500);
      await p.screenshot({ path: `${SHOTS}/09-${vp.name}-${id}.png` });
    }
    await ctx.close();
  }

  // 10 — WebGL fallback
  await page.goto('/studio?nowebgl');
  await settle(page, 2500);
  await page.screenshot({ path: `${SHOTS}/10-webgl-fallback.png` });
});
