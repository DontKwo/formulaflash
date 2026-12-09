import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const EVIDENCE_DIR = join('test-results', 'evidence');
const WIDTHS = [360, 390, 600, 768, 820, 1024, 1440, 1920] as const;
const THEMES = ['light', 'dark'] as const;

const settingsBtnSel = '[data-testid="sidebar.settings_btn"]:visible, [data-testid="nav.settings_btn"]:visible';
const addCardBtnSel = '[data-testid="topbar.add_card_btn"]:visible, [data-testid="nav.add_card_btn"]:visible';
const modeTabSel = (id: string): string =>
  `[data-testid="sidebar.mode_tab"][data-key="${id}"]:visible, [data-testid="mode.tab"][data-key="${id}"]:visible`;

async function inspectScreen(
  page: Page,
  screenSlug: string,
  width: number,
  theme: 'light' | 'dark',
  checkTouchTargets: boolean,
  failures: string[]
): Promise<void> {
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(EVIDENCE_DIR, `${screenSlug}_${width}_${theme}.png`), fullPage: false });

  const overflow = await page.evaluate((): number => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) {
    const offenders = await page.evaluate((): string[] =>
      Array.from(document.querySelectorAll<HTMLElement>('body *'))
        .filter((el): boolean => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
        .slice(0, 6)
        .map((el): string => `${el.tagName.toLowerCase()}.${String(el.className).replace(/\s+/g, '.')}`)
    );
    failures.push(`${screenSlug}@${width}/${theme}: overflow +${overflow}px [${offenders.join(', ')}]`);
  }

  const nestedCount = await page.locator('[role="button"] button, button button, a button').count();
  if (nestedCount > 0) {
    failures.push(`${screenSlug}@${width}/${theme}: nested interactive count=${nestedCount}`);
  }

  if (checkTouchTargets) {
    const smallTargets = await page.evaluate((): string[] => {
      const sel = 'button, a[href], [role="button"], input:not([type="hidden"]), select';
      const bad: string[] = [];
      for (const node of document.querySelectorAll<HTMLElement>(sel)) {
        if (node.matches('.prose a')) continue;
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden' || node.offsetParent === null) continue;
        let target: HTMLElement = node;
        if (node instanceof HTMLInputElement && (node.type === 'checkbox' || node.type === 'radio')) {
          const label = node.closest('label');
          if (label) target = label;
        }
        const rect = target.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        if (rect.width < 44 || rect.height < 44) {
          const idPart = target.id ? `#${target.id}` : '';
          const cls = typeof target.className === 'string' && target.className.trim()
            ? `.${target.className.trim().split(/\s+/).join('.')}`
            : '';
          bad.push(`${target.tagName.toLowerCase()}${idPart}${cls} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
        }
      }
      return bad;
    });
    if (smallTargets.length > 0) {
      failures.push(`${screenSlug}@${width}/${theme}: ${smallTargets.length} small touch targets (${smallTargets.slice(0, 6).join(', ')})`);
    }
  }
}

test.describe('UI Evidence Matrix', () => {
  for (const width of WIDTHS) {
    for (const theme of THEMES) {
      test(`@smoke evidence ${width}px ${theme}`, async ({ browser }) => {
        test.setTimeout(90000);
        mkdirSync(EVIDENCE_DIR, { recursive: true });
        const checkTouch = width === 360 || width === 390;
        const context = await browser.newContext({
          viewport: { width, height: 800 },
          ...(checkTouch ? { hasTouch: true, isMobile: true } : {}),
        });
        const page = await context.newPage();
        await page.addInitScript((chosenTheme: 'light' | 'dark') => {
          localStorage.setItem(
            'formulaflash_settings',
            JSON.stringify({ theme: chosenTheme, accentsMatter: true, greekVariantsEqual: true, allowSideSwap: true })
          );
        }, theme);

        const failures: string[] = [];
        try {
          await page.goto('/');
          await page.waitForSelector('[data-testid="home.set_open"][data-key="0"]');
          await inspectScreen(page, '01_home', width, theme, checkTouch, failures);

          await page.click('[data-testid="home.set_open"][data-key="0"]');
          await page.waitForSelector('[data-testid="set.detail_flashcards_btn"]');
          await inspectScreen(page, '02_set', width, theme, checkTouch, failures);

          await page.click('[data-testid="set.detail_flashcards_btn"]');
          await page.waitForSelector('[data-testid="study.flip_btn"]');
          await inspectScreen(page, '03_flashcards', width, theme, checkTouch, failures);

          await page.click(modeTabSel('set'));
          await page.waitForSelector('[data-testid="set.detail_learn_btn"]');
          await page.click('[data-testid="set.detail_learn_btn"]');
          await page.waitForSelector('[data-testid="learn.prev_btn"]');
          await inspectScreen(page, '04_learn_mc', width, theme, checkTouch, failures);

          await page.click(modeTabSel('set'));
          await page.waitForSelector('[data-testid="set.detail_write_btn"]');
          await page.click('[data-testid="set.detail_write_btn"]');
          await page.waitForSelector('math-field');
          await inspectScreen(page, '05_learn_write', width, theme, checkTouch, failures);

          await page.click(settingsBtnSel);
          await page.waitForSelector('[data-testid="settings.done_btn"]');
          await inspectScreen(page, '06_settings', width, theme, checkTouch, failures);
        } finally {
          await context.close();
        }

        expect(failures).toEqual([]);
      });
    }
  }
});

test.describe('Phase 4 UI & Interaction Guarantees', () => {
  test('@smoke sticky write mode, typing check (F26), focus rings, and 360px header/menu', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');
    await page.click('[data-testid="home.set_open"][data-key="0"]');
    await page.waitForSelector('[data-testid="set.detail_write_btn"]');
    await page.click('[data-testid="set.detail_write_btn"]');
    await page.waitForSelector('math-field');

    // Task 4.3: compact 360x800 write stage keeps field <= 400px top and Check button visible
    const geometry = await page.evaluate(() => {
      const mf = document.querySelector('math-field')?.getBoundingClientRect();
      const chk = document.querySelector('[data-testid="learn.check_btn"]')?.getBoundingClientRect();
      return { mfTop: mf?.top ?? 9999, chkBottom: chk?.bottom ?? 9999 };
    });
    expect(geometry.mfTop).toBeLessThanOrEqual(400);
    expect(geometry.chkBottom).toBeLessThanOrEqual(800);

    // More menu keyboard interaction: Enter opens, ArrowDown moves focus, Escape closes + restores focus
    const moreBtn = page.locator('[data-testid="study.more_btn"]');
    await moreBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[role="menu"]')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    const focusedRole = await page.evaluate(() => document.activeElement?.getAttribute('role'));
    expect(focusedRole).toBe('menuitem');
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="menu"]')).toBeHidden();
    const backToMore = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    expect(backToMore).toBe('study.more_btn');

    // Task 4.6 (F26): typing into math-field retains characters
    await page.click('math-field');
    await page.waitForTimeout(300);
    await page.keyboard.type('F=ma', { delay: 40 });
    const typedValue = await page.evaluate(() => (document.querySelector('math-field') as { value?: string } | null)?.value ?? '');
    expect(typedValue).toContain('F');

    // Task 4.2: write mode stays sticky across 3 consecutive cards
    for (let i = 0; i < 3; i++) {
      await expect(page.locator('math-field')).toBeVisible();
      expect(await page.locator('[data-testid="learn.mc_option"]').count()).toBe(0);
      await page.click('[data-testid="learn.reveal_btn"]');
      await page.click('[data-testid="verdict.continue_btn"]');
    }

    // Focus visibility audit across 25 Tab steps on Learn write stage
    for (let step = 0; step < 25; step++) {
      await page.keyboard.press('Tab');
      const focusInfo = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return { ok: true };
        const cs = window.getComputedStyle(el);
        return {
          tag: el.tagName,
          ok: cs.boxShadow !== 'none' || (cs.outlineStyle !== 'none' && cs.outlineWidth !== '0px'),
        };
      });
      expect(focusInfo.ok, `Missing focus indicator on Tab step ${step}: ${JSON.stringify(focusInfo)}`).toBe(true);
    }
  });

  test('@smoke override wrong verdict, pending self-grade (R/W), and set/card undo', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/');
    await page.click('[data-testid="home.create_set_btn"]');
    await page.fill('[data-testid="home.create_name_input"]', 'Undo Test Deck');
    await page.fill('[data-testid="home.create_category_input"]', 'Math');
    await page.click('[data-testid="home.create_submit_btn"]');

    // Add an algebraic card and a PDE card
    await page.click(addCardBtnSel);
    await page.fill('[data-testid="creator.title_input"]', 'Newton Law');
    await page.fill('[data-testid="creator.prompt_input"]', 'Force equation');
    await page.fill('[data-testid="creator.answer_input"]', 'F = m a');
    await page.click('[data-testid="creator.save_btn"]');

    await page.click(addCardBtnSel);
    await page.fill('[data-testid="creator.title_input"]', 'Advection PDE');
    await page.fill('[data-testid="creator.prompt_input"]', '1D transport');
    await page.fill('[data-testid="creator.answer_input"]', String.raw`\frac{\partial u}{\partial t} = 0`);
    await page.click('[data-testid="creator.save_btn"]');

    // Set page undo card delete at index 0
    await page.click(modeTabSel('set'));
    await page.waitForSelector('[data-testid="set.detail_delete_card"][data-key="0"]');
    const firstCardBefore = await page.locator('.set-card-row').first().innerText();
    await page.click('[data-testid="set.detail_delete_card"][data-key="0"]');
    await page.click('[data-testid="set.detail_delete_card_confirm"][data-key="0"]');
    await page.waitForSelector('[data-testid="toast.undo_btn"]');
    await page.click('[data-testid="toast.undo_btn"]');
    await expect(page.locator('.set-card-row').first()).toContainText('Newton Law');
    expect(firstCardBefore).toContain('Newton Law');

    // Flashcards compact flip button on Set Page & main Flip button keyboard accessibility
    await page.click('[data-testid="flashcard.flip_btn"]');
    await expect(page.locator('[data-testid="flashcard.flip_btn"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-testid="set.detail_flashcards_btn"]');
    const studyFlipBtn = page.locator('[data-testid="study.flip_btn"]');
    await studyFlipBtn.focus();
    await expect(studyFlipBtn).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(studyFlipBtn).toHaveAttribute('aria-pressed', 'true');

    // Write mode: wrong verdict -> override ("I was right") -> Marked correct by you + score 1/1
    await page.click(modeTabSel('set'));
    await page.click('[data-testid="set.detail_write_btn"]');
    const orderToggle = page.locator('[data-testid="session.order_toggle"]');
    if ((await orderToggle.innerText()).includes('Shuffled')) {
      await orderToggle.click();
    }
    await page.click('math-field');
    await page.waitForTimeout(200);
    await page.keyboard.type('x = 9', { delay: 30 });
    await page.click('[data-testid="learn.check_btn"]');
    await page.waitForSelector('[data-testid="verdict.override_btn"]');
    await page.click('[data-testid="verdict.override_btn"]');
    await expect(page.locator('.verdict-header')).toContainText('Marked correct by you');
    await expect(page.locator('.study-meta-row')).toContainText('Score: 1 / 1');
    await page.click('[data-testid="verdict.continue_btn"]');

    // Next card is PDE -> indeterminate pending state -> W marks wrong and reveals Continue
    await page.click('math-field');
    await page.waitForTimeout(200);
    await page.keyboard.type('x', { delay: 30 });
    await page.click('[data-testid="learn.check_btn"]');
    await expect(page.locator('.verdict-header')).toContainText('Could not check this one automatically');
    expect(await page.locator('[data-testid="verdict.continue_btn"]').count()).toBe(0);
    await page.keyboard.press('w');
    await expect(page.locator('.verdict-header')).toContainText('Marked wrong by you');
    await expect(page.locator('[data-testid="verdict.continue_btn"]')).toBeVisible();
    await page.click('[data-testid="verdict.continue_btn"]');

    // Back to Newton Law, re-check with explicit indeterminate self-grade right click on PDE card
    await page.click('[data-testid="learn.next_btn"]');
    await page.click('math-field');
    await page.waitForTimeout(200);
    await page.keyboard.type('x', { delay: 30 });
    await page.click('[data-testid="learn.check_btn"]');
    await page.waitForSelector('[data-testid="verdict.self_right_btn"]');
    await page.click('[data-testid="verdict.self_right_btn"]');
    await expect(page.locator('.verdict-header')).toContainText('Marked correct by you');

    // Home set delete + undo restores deleted set
    await page.click(modeTabSel('set'));
    await page.click('[data-testid="set.detail_delete_btn"]');
    await page.click('[data-testid="set.detail_delete_confirm_btn"]');
    await page.waitForSelector('[data-testid="toast.undo_btn"]');
    await page.click('[data-testid="toast.undo_btn"]');
    await expect(page.locator('body')).toContainText('Undo Test Deck');
  });

  test('@smoke offline reload works after opening lazy Export Studio online', async ({ browser }) => {
    test.setTimeout(60000);
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto('/');
      await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return;
        await navigator.serviceWorker.ready;
      });
      await page.reload();
      await page.waitForSelector('[data-testid="home.set_open"][data-key="0"]');
      await page.click('[data-testid="home.set_export"][data-key="0"]');
      await page.waitForSelector('[data-testid="export.studio_close_btn"]');
      await page.click('[data-testid="export.studio_close_btn"]');

      await context.setOffline(true);
      await page.reload();
      await page.waitForSelector('[data-testid="home.set_export"][data-key="0"]');
      await page.click('[data-testid="home.set_export"][data-key="0"]');
      await expect(page.locator('[data-testid="export.studio_modal"]')).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('@smoke add optional starter deck dialog opens, adds deck, traps Escape, restores focus', async ({ page }) => {
    await page.goto('/');
    const opener = page.locator('[data-testid="home.add_starter_btn"]');
    await opener.click();
    await expect(page.locator('[role="dialog"][aria-label="Add a starter deck"]')).toBeVisible();
    const firstAdd = page.locator('[data-testid="home.starter_add_btn"][data-key="0"]');
    await firstAdd.click();
    await expect(firstAdd).toBeDisabled();
    await expect(firstAdd).toHaveText('Added');
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"][aria-label="Add a starter deck"]')).toHaveCount(0);
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    expect(focused).toBe('home.add_starter_btn');
  });
});

const DEMO_TSV = [
  "Newton's second law\tF = m a",
  'Kinetic energy\tE_k = \\frac{1}{2} m v^2',
  'Ideal gas law\tP V = n R T',
  "Ohm's law\tV = I R",
  'Heat to warm a mass\tQ = m c \\left(T_2 - T_1\\right)',
].join('\n');

test.describe('promo shots', () => {
  test('@promo capture Section 15.1 screenshots and 20s demo clip', async ({ browser }) => {
    test.setTimeout(120000);
    mkdirSync(EVIDENCE_DIR, { recursive: true });

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto('/');
      await page.click('[data-testid="home.import_deck_btn"]');
      await page.fill('[data-testid="import.set_name_input"]', 'Physics basics');
      await page.fill('[data-testid="import.set_category_input"]', 'Physics');
      await page.fill('[data-testid="import.raw_textarea"]', DEMO_TSV);
      await expect(page.locator('[data-testid="import.preview_summary"]')).toContainText('5');
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(EVIDENCE_DIR, 'promo_06_import.png') });
      await page.click('[data-testid="import.submit_btn"]');
      await page.click(modeTabSel('home'));

      const physicsCard = page.locator('.home-set-card', { hasText: 'Physics basics' });
      const cfdCard = page.locator('.home-set-card', { hasText: 'CFD: Complete Reference' });

      // promo_07_pdf: Export Studio preview of Physics basics
      await physicsCard.locator('[data-testid="home.set_export"]').click();
      await page.waitForSelector('[data-testid="export.preview_page"]');
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(EVIDENCE_DIR, 'promo_07_pdf.png') });
      await page.click('[data-testid="export.studio_close_btn"]');

      // promo_04_home_dark: Home with 3 sets in dark mode
      await page.click('[data-testid="sidebar.theme_toggle"]');
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(EVIDENCE_DIR, 'promo_04_home_dark.png') });

      // promo_03_selfgrade: Built-in CFD card with \partial, typed x, pending self-grade in dark mode
      await cfdCard.locator('[data-testid="home.set_open"]').click();
      await page.click('[data-testid="set.detail_write_btn"]');
      const orderBtnCfd = page.locator('[data-testid="session.order_toggle"]');
      if ((await orderBtnCfd.innerText()).includes('Shuffled')) {
        await orderBtnCfd.click();
      }
      for (let i = 0; i < 16; i++) {
        await page.waitForSelector('math-field');
        await page.waitForTimeout(200);
        await page.evaluate(() => {
          const mf = document.querySelector('math-field') as { value?: string; dispatchEvent: (e: Event) => boolean } | null;
          if (mf) {
            mf.value = 'x';
            mf.dispatchEvent(new Event('input', { bubbles: true }));
          }
        });
        await page.click('[data-testid="learn.check_btn"]');
        const isPending = (await page.locator('[data-testid="verdict.self_right_btn"]').count()) > 0;
        const hasPartial = await page.evaluate(() =>
          Array.from(document.querySelectorAll('annotation')).some((el) => (el.textContent ?? '').includes('\\partial'))
        );
        if (isPending && hasPartial) {
          await page.waitForTimeout(250);
          await page.screenshot({ path: join(EVIDENCE_DIR, 'promo_03_selfgrade.png') });
          break;
        }
        if (isPending) {
          await page.click('[data-testid="verdict.self_wrong_btn"]');
        }
        await page.click('[data-testid="verdict.continue_btn"]');
      }

      // Switch back to light mode and open Physics basics in Write Recall (ordered)
      await page.click('[data-testid="sidebar.theme_toggle"]');
      await page.click(modeTabSel('home'));
      await page.locator('.home-set-card', { hasText: 'Physics basics' }).locator('[data-testid="home.set_open"]').click();
      await page.click('[data-testid="set.detail_write_btn"]');
      const orderBtn = page.locator('[data-testid="session.order_toggle"]');
      if ((await orderBtn.innerText()).includes('Shuffled')) {
        await orderBtn.click();
      }

      // hero.png: Card 0 "Newton's second law", typed a = \frac{F}{m}, verdict Correct
      await page.evaluate(() => {
        const mf = document.querySelector('math-field') as { value?: string; dispatchEvent: (e: Event) => boolean } | null;
        if (mf) {
          mf.value = 'a=\\frac{F}{m}';
          mf.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      await page.waitForTimeout(200);
      await page.click('[data-testid="learn.check_btn"]');
      await expect(page.locator('.verdict-header')).toContainText('Correct');
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(EVIDENCE_DIR, 'hero.png') });

      // Advance to card 4 ("Heat to warm a mass") -> promo_02_product.png
      await page.click('[data-testid="verdict.continue_btn"]');
      for (let i = 0; i < 3; i++) {
        await page.click('[data-testid="learn.next_btn"]');
      }
      await page.evaluate(() => {
        const mf = document.querySelector('math-field') as { value?: string; dispatchEvent: (e: Event) => boolean } | null;
        if (mf) {
          mf.value = 'Q=mcT_2-mcT_1';
          mf.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      await page.waitForTimeout(200);
      await page.click('[data-testid="learn.check_btn"]');
      await expect(page.locator('.verdict-header')).toContainText('Correct');
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(EVIDENCE_DIR, 'promo_02_product.png') });
    } finally {
      await context.close();
    }

    // promo_05_phone.png: 412x915, light, touch, Write Recall, answer field and toolbar visible
    const phoneCtx = await browser.newContext({
      viewport: { width: 412, height: 915 },
      hasTouch: true,
      isMobile: true,
    });
    const phonePage = await phoneCtx.newPage();
    try {
      await phonePage.goto('/');
      await phonePage.click('[data-testid="home.import_deck_btn"]');
      await phonePage.fill('[data-testid="import.set_name_input"]', 'Physics basics');
      await phonePage.fill('[data-testid="import.raw_textarea"]', DEMO_TSV);
      await phonePage.click('[data-testid="import.submit_btn"]');
      await phonePage.reload();
      await phonePage.locator('.home-set-card', { hasText: 'Physics basics' }).locator('[data-testid="home.set_open"]').click();
      await phonePage.click('[data-testid="set.detail_write_btn"]');
      await phonePage.waitForSelector('math-field');
      await phonePage.waitForTimeout(350);
      await phonePage.evaluate(() => {
        const mf = document.querySelector('math-field') as { blur?: () => void } | null;
        mf?.blur?.();
        const vk = (window as unknown as { mathVirtualKeyboard?: { hide?: () => void } }).mathVirtualKeyboard;
        vk?.hide?.();
      });
      await phonePage.waitForTimeout(250);
      await phonePage.screenshot({ path: join(EVIDENCE_DIR, 'promo_05_phone.png') });
    } finally {
      await phoneCtx.close();
    }

    // 20-second 1280x720 demo clip -> test-results/evidence/demo.webm
    const videoCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: join(EVIDENCE_DIR, 'video_tmp'), size: { width: 1280, height: 720 } },
    });
    const vPage = await videoCtx.newPage();
    const video = vPage.video();
    try {
      await vPage.goto('/');
      await vPage.click('[data-testid="home.import_deck_btn"]');
      await vPage.fill('[data-testid="import.set_name_input"]', 'Physics basics');
      await vPage.fill('[data-testid="import.raw_textarea"]', DEMO_TSV);
      await vPage.click('[data-testid="import.submit_btn"]');
      await vPage.reload();
      // 0-3s: Home -> Open Physics basics -> Write Recall
      await vPage.waitForTimeout(800);
      await vPage.locator('.home-set-card', { hasText: 'Physics basics' }).locator('[data-testid="home.set_open"]').click();
      await vPage.waitForTimeout(700);
      await vPage.click('[data-testid="set.detail_write_btn"]');
      const vOrder = vPage.locator('[data-testid="session.order_toggle"]');
      if ((await vOrder.innerText()).includes('Shuffled')) {
        await vOrder.click();
      }
      await vPage.waitForTimeout(700);

      // Card 0: Newton's second law -> a=F/m (3-8s)
      await vPage.evaluate(() => (document.querySelector('math-field') as { focus?: () => void } | null)?.focus?.());
      await vPage.waitForTimeout(300);
      await vPage.keyboard.type('a=F/m', { delay: 80 });
      await vPage.waitForTimeout(600);
      await vPage.click('[data-testid="learn.check_btn"]');
      await expect(vPage.locator('.verdict-header')).toContainText('Correct');
      await vPage.waitForTimeout(1600);
      await vPage.click('[data-testid="verdict.continue_btn"]');

      // Card 1: Kinetic energy -> E_k = 0.5mv^2 (exit subscript with ArrowRight before '=') (8-13s)
      await vPage.waitForTimeout(450);
      await vPage.evaluate(() => (document.querySelector('math-field') as { focus?: () => void } | null)?.focus?.());
      await vPage.waitForTimeout(250);
      await vPage.keyboard.type('E_k', { delay: 80 });
      await vPage.keyboard.press('ArrowRight');
      await vPage.keyboard.type('=0.5mv^2', { delay: 80 });
      await vPage.waitForTimeout(600);
      await vPage.click('[data-testid="learn.check_btn"]');
      await expect(vPage.locator('.verdict-header')).toContainText('Correct');
      await vPage.waitForTimeout(1600);
      await vPage.click('[data-testid="verdict.continue_btn"]');

      // Card 2: Ideal gas law -> wrong answer PV=nR (13-17s)
      await vPage.waitForTimeout(450);
      await vPage.evaluate(() => (document.querySelector('math-field') as { focus?: () => void } | null)?.focus?.());
      await vPage.waitForTimeout(250);
      await vPage.keyboard.type('PV=nR', { delay: 80 });
      await vPage.waitForTimeout(500);
      await vPage.click('[data-testid="learn.check_btn"]');
      await expect(vPage.locator('.verdict-header')).toContainText('Not quite');
      await vPage.waitForTimeout(1800);

      // 17-20s: Click Continue and pause on next prompt
      await vPage.click('[data-testid="verdict.continue_btn"]');
      await vPage.waitForTimeout(2000);
    } finally {
      await videoCtx.close();
    }
    if (video) {
      const videoPath = await video.path();
      copyFileSync(videoPath, join(EVIDENCE_DIR, 'demo.webm'));
    }
  });
});
