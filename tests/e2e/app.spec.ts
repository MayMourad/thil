import { test, expect, type Page } from '@playwright/test';

const errors: string[] = [];
function watch(page: Page) {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
}
async function fresh(page: Page) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('thil-test-init')) {
      localStorage.clear();
      sessionStorage.setItem('thil-test-init', '1');
    }
  });
}
const usi = async (page: Page) => parseFloat((await page.getByTestId('usi').innerText()).trim());

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  watch(page);
  await fresh(page);
});
test.afterEach(() => {
  const real = errors.filter((e) => !/GPU stall|WebGL|swiftshader|GL Driver/i.test(e));
  expect(real, real.join('\n')).toEqual([]);
});

test.describe('navigation & routes', () => {
  for (const [path, text] of [
    ['/', 'The Architecture'],
    ['/studio', 'Design Studio'],
    ['/results', 'comparison'],
    ['/report', 'assessment'],
    ['/method', 'How THIL calculates'],
  ] as const) {
    test(`direct route ${path} renders`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('body')).toContainText(new RegExp(text, 'i'));
      await expect(page.locator(path === '/report' ? '[data-testid=report]' : '.notice')).toContainText(/hypothetical/i);
    });
  }
  test('unknown route shows 404 with way home', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(page.locator('body')).toContainText(/not found|404/i);
  });
  test('primary nav links work', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Method' }).first().click();
    await expect(page).toHaveURL(/\/method$/);
    await page.getByRole('link', { name: 'Studio' }).first().click();
    await expect(page).toHaveURL(/\/studio$/);
    await page.getByRole('link', { name: 'Compare' }).first().click();
    await expect(page).toHaveURL(/\/results$/);
  });
});

test.describe('landing', () => {
  test('hero CTAs and live engine outcome', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('The Architecture');
    await expect(page.locator('.hero')).toContainText('Every shadow has a purpose.');
    await expect(page.locator('.hero canvas, .scene canvas').first()).toBeVisible();
    await expect(page.locator('.insight')).toContainText(/Useful Shade Index is only \d/);
    await expect(page.locator('.region img')).toBeVisible();
    await expect(page.locator('.region')).toContainText(/CC BY-SA 4\.0/);
    await page.locator('.hero').getByRole('link', { name: /Enter the Studio/ }).click();
    await expect(page).toHaveURL(/\/studio$/);
  });
  test('scroll narrative reaches outcome stage with live optimisation', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.story')).toBeAttached();
    await page.evaluate(() => {
      const el = document.querySelector('.story') as HTMLElement;
      window.scrollTo(0, (el.offsetHeight - innerHeight) * 0.8);
    });
    await expect(page.locator('.caption')).toContainText(/Compare before you build/);
    await expect(page.locator('.caption')).toContainText(/USI after/, { timeout: 40_000 });
  });
});

test.describe('studio', () => {
  test('3D canvas, modes, views and analysis', async ({ page }) => {
    await page.goto('/studio');
    await expect(page.locator('.stage canvas')).toBeVisible();
    await expect.poll(() => usi(page)).toBeGreaterThan(0);
    const base = await usi(page);
    expect(base).toBeGreaterThan(5);
    expect(base).toBeLessThan(10);
    for (const m of ['solar', 'analysis', 'activity', 'architectural']) {
      await page.getByTestId(`mode-${m}`).click();
      await expect(page.getByTestId(`mode-${m}`)).toHaveAttribute('aria-pressed', 'true');
    }
    for (const v of ['top', 'east', 'perspective']) {
      await page.getByTestId(`view-${v}`).click();
      await expect(page.getByTestId(`view-${v}`)).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('add, edit and remove a structure updates USI', async ({ page }) => {
    await page.goto('/studio');
    await expect.poll(() => usi(page)).toBeGreaterThan(0);
    const before = await usi(page);
    await page.getByTestId('add-canopy').click();
    await expect(page.locator('.sitem.on')).toBeVisible();
    // a new canopy is placed at (0, 3), over the morning assembly area
    await expect(page.locator('.rail.right')).toContainText(/Inspector · /);
    await expect.poll(() => usi(page)).not.toBe(before);
    await page.getByRole('button', { name: 'Remove structure' }).click();
    await expect.poll(() => usi(page)).toBe(before);
  });

  test('optimise within budget, apply, and save comparison', async ({ page }) => {
    await page.goto('/studio');
    await expect.poll(() => usi(page)).toBeGreaterThan(0);
    const base = await usi(page);
    await page.getByTestId('tab-optimise').click();
    await page.getByTestId('run-opt').click();
    const res = page.getByTestId('opt-result');
    await expect(res).toBeVisible({ timeout: 60_000 });
    await expect(res).toContainText(/Candidates generated/);
    await expect(res).toContainText(/Rejected/);
    await page.getByTestId('apply-opt').click();
    await expect.poll(() => usi(page), { timeout: 20_000 }).toBeGreaterThan(base + 10);
    await page.getByRole('button', { name: 'Save for comparison' }).click();
    await page.goto('/results');
    await expect(page.getByTestId('metric-strip')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('body')).toContainText(/Baseline/);
    await expect(page.getByTestId('compare-3d')).toBeVisible();
    await expect(page.getByTestId('compare-3d')).toContainText(/Proposal · USI 50\.6/);
    const slider = page.getByTestId('compare-3d').getByRole('slider', { name: 'Before and after divider' });
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', /\d+/);
  });

  test('direct manipulation: keyboard nudge, rotate, refuse, undo and redo', async ({ page }) => {
    await page.goto('/studio');
    await expect.poll(() => usi(page)).toBeGreaterThan(0);
    await page.getByTestId('add-canopy').click();
    const x = page.locator('.rail.right input[type=range]').first();
    const x0 = parseFloat(await x.inputValue());
    await page.locator('.stage canvas').first().hover();
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(async () => parseFloat(await x.inputValue())).toBe(x0 + 1);
    await page.keyboard.press('r');
    const rot = page.locator('.rail.right input[type=range]').nth(5);
    await expect.poll(async () => parseFloat(await rot.inputValue())).toBe(15);
    // pushing far east must stop at the courtyard edge (placement refused, toast shown)
    for (let i = 0; i < 30; i++) await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('.toast')).toContainText(/Placement refused/);
    expect(parseFloat(await x.inputValue())).toBeLessThan(20);
    // undo granularity depends on timing (edits within 0.9 s coalesce), so undo until history is empty
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('redo')).toBeEnabled();
    for (let i = 0; i < 60 && (await page.getByTestId('undo').isEnabled()); i++) await page.keyboard.press('Control+z');
    await expect.poll(() => page.locator('.sitem').count()).toBe(1);
    await page.keyboard.press('Control+Shift+z');
    await expect.poll(() => page.locator('.sitem').count()).toBe(2);
  });

  test('sun path toggle, timeline moments and panel collapse', async ({ page }) => {
    await page.goto('/studio');
    await expect(page.getByTestId('sunpath')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /Lunch break/ }).click();
    await expect(page.locator('.readout b')).toHaveText('11:55');
    await page.getByRole('button', { name: 'Site', exact: true }).click();
    await expect(page.locator('.rail.left')).toBeVisible();
    await page.keyboard.press(']');
    await expect(page.locator('.rail.right')).toBeHidden();
    await page.keyboard.press(']');
    await expect(page.locator('.rail.right')).toBeVisible();
  });

  test('exports: JSON, CSV and PNG files are generated correctly', async ({ page }) => {
    test.setTimeout(180_000); // PNG capture is slow under software WebGL in CI
    // Headless Chromium under SwiftShader load intermittently cancels blob downloads (a plain blob download
    // outside the 3D page succeeds), so the files are captured where the app hands them to the browser and
    // their contents are checked directly. This is stricter than checking that a download event fired.
    await page.addInitScript(() => {
      (window as unknown as { __files: unknown[] }).__files = [];
      const orig = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (this.download && this.href.startsWith('blob:')) {
          const name = this.download;
          fetch(this.href).then(async (r) => {
            const blob = await r.blob();
            const text = blob.type.startsWith('image/') ? '' : await blob.text();
            (window as unknown as { __files: unknown[] }).__files.push({ name, type: blob.type, size: blob.size, text });
          });
          return;
        }
        return orig.call(this);
      };
    });
    await page.goto('/studio');
    await expect.poll(() => usi(page)).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Site', exact: true }).click();
    type F = { name: string; type: string; size: number; text: string };
    const files = () => page.evaluate(() => (window as unknown as { __files: F[] }).__files);
    for (const name of ['Download scenario JSON', 'Download results CSV', 'Export scene PNG']) await page.getByRole('button', { name }).click();
    await expect.poll(async () => (await files()).length, { timeout: 120_000 }).toBe(3);
    const [json, csv, png] = await files();
    expect(json.name).toMatch(/\.json$/);
    const parsed = JSON.parse(json.text);
    expect(parsed.scenario?.structures?.length ?? parsed.structures?.length).toBeGreaterThan(0);
    expect(csv.name).toMatch(/\.csv$/);
    expect(csv.text.split('\n').length).toBeGreaterThan(5);
    expect(png.name).toMatch(/\.png$/);
    expect(png.type).toBe('image/png');
    expect(png.size).toBeGreaterThan(20_000);
  });

  test('import rejects invalid JSON with a message', async ({ page }) => {
    await page.goto('/studio');
    await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
    await expect(page.locator('body')).toContainText(/not a THIL scenario|import|invalid/i);
  });

  test('WebGL fallback shows plan view and keeps analysis', async ({ page }) => {
    await page.goto('/studio?nowebgl');
    await expect(page.locator('.fallback')).toBeVisible();
    await expect.poll(() => usi(page)).toBeGreaterThan(0);
  });
});

test.describe('report & method', () => {
  test('report contains required sections', async ({ page }) => {
    await page.goto('/report');
    const r = page.getByTestId('report');
    await expect(r).toBeVisible();
    for (const t of [/location/i, /analysis period/i, /Useful Shade Index/i, /coverage/i, /cost/i, /resolution|grid/i, /limitations/i, /references|sources/i, /priorit/i]) {
      await expect(r).toContainText(t);
    }
    await expect(page.getByTestId('print')).toBeVisible();
  });
  test('methodology live validation all pass', async ({ page }) => {
    await page.goto('/method');
    const rows = page.getByTestId('validation').locator('tbody tr');
    await expect(rows).toHaveCount(8);
    await expect(page.getByTestId('validation').locator('td.bad')).toHaveCount(0);
  });
});

test.describe('guided demo', () => {
  test('starts, advances, pauses, replays and exits', async ({ page }) => {
    test.setTimeout(180_000); // runs a full optimisation; software WebGL in CI is slow
    await page.goto('/');
    await page.locator('.hero').getByRole('button', { name: /Guided Demo/i }).click();
    const demo = page.getByTestId('demo');
    await expect(demo).toBeVisible();
    await expect(page).toHaveURL(/\/studio$/);
    await page.getByTestId('demo-pause').click();
    await expect(page.getByTestId('demo-pause')).toHaveText('Resume');
    await page.getByTestId('demo-pause').click();
    for (let k = 0; k < 4; k++) await page.getByTestId('demo-next').click();
    await expect(demo).toContainText('Search within a budget');
    await expect(page.getByTestId('opt-result')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('demo-next')).toBeEnabled({ timeout: 60_000 });
    await page.getByTestId('demo-next').click();
    await page.getByTestId('demo-next').click();
    await expect(demo).toContainText('Shape it by hand');
    await page.getByTestId('demo-next').click();
    await expect(page).toHaveURL(/\/results$/);
    await page.getByTestId('demo-next').click();
    await expect(page).toHaveURL(/\/report$/);
    await page.getByTestId('demo-next').click();
    await expect(page.getByTestId('demo-replay')).toBeVisible();
    await page.getByTestId('demo-replay').click();
    await expect(demo).toContainText('A representative courtyard');
    await page.keyboard.press('Escape');
    await expect(demo).toHaveCount(0);
  });
});

test.describe('accessibility & motion', () => {
  test('reduced motion: landing renders without scroll-jacking', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const behaviour = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    expect(behaviour).not.toBe('smooth');
    await ctx.close();
  });
  for (const vp of [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'laptop', width: 1280, height: 800 },
  ]) {
    test(`no horizontal overflow on ${vp.name}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      for (const path of ['/', '/studio', '/results', '/report', '/method']) {
        await page.goto(path);
        await page.waitForTimeout(600);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over, `${path} overflows by ${over}px`).toBeLessThanOrEqual(1);
      }
      await ctx.close();
    });
  }
});

test('Arabic option: the switch turns the interface right-to-left and back, with live results unchanged', async ({ page }) => {
  await page.goto('/studio');
  await expect(page.getByTestId('usi')).not.toHaveText('—', { timeout: 20000 });
  const before = await usi(page);
  await page.getByTestId('lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('link', { name: 'الاستوديو' })).toBeVisible();
  await expect(page.getByText('مؤشر الظل المفيد').first()).toBeVisible();
  expect(await usi(page)).toBe(before);
  // the choice persists across pages and reloads
  await page.goto('/method');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('كيف يحسب ظل، وما الذي لا يحسبه.');
  await page.getByTestId('lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How THIL calculates — and what it does not.');
});
