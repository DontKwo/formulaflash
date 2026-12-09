import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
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
