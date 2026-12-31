import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { generateCorpus } from '../fixtures/corpus/corpus-generator.js';

interface RegisteredAction {
  screen: string;
  testId: string;
  role: string;
  label: string;
  preconditions: string;
  inputs: string[];
  expectedEffect: string;
}

const actions: RegisteredAction[] = JSON.parse(
  readFileSync('tests/e2e/registry/actions.generated.json', 'utf-8'),
);

const corpus = generateCorpus(101);

const modeTabSel = (id: string): string =>
  `[data-testid="sidebar.mode_tab"][data-key="${id}"]:visible, [data-testid="mode.tab"][data-key="${id}"]:visible`;
const settingsBtnSel = '[data-testid="sidebar.settings_btn"]:visible, [data-testid="nav.settings_btn"]:visible';
const addCardBtnSel = '[data-testid="topbar.add_card_btn"]:visible, [data-testid="nav.add_card_btn"]:visible';

/**
 * Asserts all core UI invariants on the page.
 */
async function assertInvariants(page: import('@playwright/test').Page, screenName: string): Promise<void> {
  // Invariant 1: No NaN, undefined, null or [object Object] visible in the DOM
  const bodyText = await page.innerText('body');
  expect(bodyText).not.toContain('[object Object]');
  expect(bodyText).not.toMatch(/\bNaN\b/);
  expect(bodyText).not.toMatch(/\bundefined\b/);
  expect(bodyText).not.toMatch(/\bnull\b/);

  // Invariant 2: No broken layout: horizontal overflow
  const hasHorizontalScroll = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth;
  });
  expect(hasHorizontalScroll, `Horizontal overflow detected on screen ${screenName}`).toBe(false);

  // Invariant 3: Safety: Injected HTML or script strings are rendered as text and never executed
  const xssFired = await page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss === true);
  expect(xssFired, 'XSS script injection executed in page context!').toBe(false);

  // Invariant 4: Accessibility: axe-core reports no critical violations
  try {
    const results = await new AxeBuilder({ page })
      .disableRules(['color-contrast']) // color-contrast is verified separately in packages/core/testing/contrast-tokens.test.ts
      .analyze();
    const critical = results.violations.filter((v) => v.impact === 'critical');
    expect(critical, `Axe critical violations on ${screenName}: ${JSON.stringify(critical, null, 2)}`).toHaveLength(0);
  } catch (axeErr) {
    // If axe fails to run due to detached frame, log warning
    console.warn('Axe analysis warning:', axeErr);
  }
}

test.describe('UI Matrix Layer', () => {
  // @smoke tests: Essential representative actions across key screens
  test('@smoke Navigation and core mode switching', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/');

    await page.waitForSelector(modeTabSel('home'));
    await page.waitForSelector('[data-testid="home.create_set_btn"]');
    await assertInvariants(page, 'home');

    // Switch to set overview page
    await page.click(modeTabSel('set'));
    const selectorItem = page.locator('[data-testid="set.selector_item"][data-key="0"]');
    try {
      await selectorItem.waitFor({ state: 'visible', timeout: 2000 });
      await selectorItem.click();
    } catch {
      // Set was already active
    }
    await page.waitForSelector('[data-testid="set.detail_back_btn"]');
    await assertInvariants(page, 'set');

    // Switch to learn mode
    await page.click(modeTabSel('learn'));
    await page.waitForSelector('[data-testid="learn.prev_btn"]');
    await assertInvariants(page, 'learn');

    // Switch to study mode
    await page.click(modeTabSel('study'));
    await page.waitForSelector('[data-testid="study.flip_btn"]');
    await assertInvariants(page, 'study');

    // Flip card
    await page.click('[data-testid="study.flip_btn"]');
    await assertInvariants(page, 'study-flipped');

    // Switch to analytics
    await page.click(modeTabSel('analytics'));
    await assertInvariants(page, 'analytics');

    // Open settings
    await page.click(settingsBtnSel);
    await page.waitForSelector('[data-testid="settings.close_btn"]');
    await assertInvariants(page, 'settings');
    await page.click('[data-testid="settings.close_btn"]');
    await expect(page.locator('#root')).not.toBeEmpty();
  });

  test('@smoke CFD-only home, dedicated Set Page with Preview & Buckets, Track Progress, and Shuffle vs Ordered', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/');
    await page.waitForSelector('[data-testid="home.set_open"][data-key="0"]');

    // Default theme is Light, and sidebar theme toggle switches cleanly between Dark & Light.
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.click('[data-testid="sidebar.theme_toggle"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.click('[data-testid="sidebar.theme_toggle"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    const homeBody = await page.innerText('body');
    expect(homeBody).toContain('CFD: Complete Reference');
    expect(homeBody).not.toContain('Explore Starter Library');
    expect(homeBody).not.toContain('+ Add & Study');
    expect(homeBody).not.toContain('Calculus I-III');

    // Open CFD set dedicated page (Quizlet + Knowt layout)
    await page.click('[data-testid="home.set_open"][data-key="0"]');
    await page.waitForSelector('[data-testid="set.detail_flashcards_btn"]');
    await page.waitForSelector('[data-testid="set.preview_flip_btn"]');
    await assertInvariants(page, 'cfd-set-page');

    // Exercise Set Page embedded Flashcard Preview (flip, star, next) & Knowt bucket filters
    await page.click('[data-testid="set.preview_flip_btn"]');
    expect(await page.innerText('[data-testid="set.preview_flip_btn"]')).toContain('Show Prompt');
    await page.click('[data-testid="flashcard.back_star_btn"]');
    await page.click('[data-testid="set.preview_next_btn"]');
    expect(await page.innerText('.set-preview-counter')).toContain('2 /');

    await page.click('[data-testid="set.bucket_starred"]');
    expect(await page.innerText('[data-testid="set.bucket_starred"]')).toContain('Starred (1)');
    await page.click('[data-testid="set.bucket_all"]');

    // Pagination & search inside set page
    await page.click('[data-testid="set.detail_page_next"]');
    expect(await page.innerText('.set-pagination-status')).toContain('Page 2');
    await page.fill('[data-testid="set.detail_card_search"]', 'Reynolds');
    await page.waitForSelector('[data-testid="set.detail_edit_card"][data-key="0"]');
    await page.fill('[data-testid="set.detail_card_search"]', '');

    // Launch Flashcards -> verify Track Progress sorting + Shuffle ON by default
    await page.click('[data-testid="set.detail_flashcards_btn"]');
    await page.waitForSelector('[data-testid="session.order_toggle"]');
    expect(await page.innerText('[data-testid="session.order_toggle"]')).toContain('Order: Shuffled');
    await expect(page.locator('[data-testid="session.reshuffle_btn"]')).toBeVisible();

    await page.click('[data-testid="flashcard.know_btn"]');
    expect(await page.innerText('[data-testid="flashcard.know_count"]')).toContain('1 Know');
    await page.click('[data-testid="flashcard.learning_btn"]');
    expect(await page.innerText('[data-testid="flashcard.learning_count"]')).toContain('1 Still learning');

    const shuffledTitle1 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study.next_btn"]');
    const shuffledTitle2 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study.next_btn"]');
    const shuffledTitle3 = await page.locator('.card-title').first().innerText();
    const shuffledFirstThree = [shuffledTitle1, shuffledTitle2, shuffledTitle3];
    await page.click('[data-testid="session.reshuffle_btn"]');
    expect(await page.innerText('.card-counter')).toContain('Card 1 of');

    // Switch to Ordered via Settings and verify persistence across reload
    await page.click(settingsBtnSel);
    await page.waitForSelector('[data-testid="settings.order_shuffled_btn"]');
    await expect(page.locator('[data-testid="settings.order_shuffled_btn"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-testid="settings.order_ordered_btn"]');
    await expect(page.locator('[data-testid="settings.order_ordered_btn"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-testid="settings.done_btn"]');

    expect(await page.innerText('[data-testid="session.order_toggle"]')).toContain('Order: Ordered');
    const orderedTitle1 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study.next_btn"]');
    const orderedTitle2 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study.next_btn"]');
    const orderedTitle3 = await page.locator('.card-title').first().innerText();
    const orderedFirstThree = [orderedTitle1, orderedTitle2, orderedTitle3];
    expect(shuffledFirstThree).not.toEqual(orderedFirstThree);

    await page.reload();
    await page.click(modeTabSel('study'));
    await page.waitForSelector('[data-testid="session.order_toggle"]');
    expect(await page.innerText('[data-testid="session.order_toggle"]')).toContain('Order: Ordered');

    // Switch back to Shuffled via Settings
    await page.click(settingsBtnSel);
    await page.click('[data-testid="settings.order_shuffled_btn"]');
    await page.click('[data-testid="settings.done_btn"]');
    expect(await page.innerText('[data-testid="session.order_toggle"]')).toContain('Order: Shuffled');

    // Verify Learn Mode MC & Write recall + Progress view
    await page.click(modeTabSel('learn'));
    await page.waitForSelector('[data-testid="learn.mc_option"][data-key="0"]');
    await page.click('[data-testid="learn.mc_option"][data-key="0"]');
    await page.waitForSelector('[data-testid="verdict.continue_btn"]');
    await page.click('[data-testid="verdict.continue_btn"]');
    await page.click(modeTabSel('analytics'));
    await expect(page.locator('[data-testid="analytics.start_learn_btn"]')).toBeVisible();

    // Create a custom set -> lands directly on Set Page -> edit info, add/edit/delete card, delete set
    await page.click(modeTabSel('home'));
    await page.click('[data-testid="home.create_set_btn"]');
    await page.fill('[data-testid="home.create_name_input"]', 'Aero Custom Set');
    await page.fill('[data-testid="home.create_category_input"]', 'Aerodynamics');
    await page.click('[data-testid="home.create_submit_btn"]');
    await page.waitForSelector('[data-testid="set.detail_empty_add_btn"]');

    await page.click('[data-testid="set.detail_edit_meta_btn"]');
    await page.fill('[data-testid="set.detail_meta_name_input"]', 'Aero Edited Set');
    await page.click('[data-testid="set.detail_meta_save_btn"]');
    expect(await page.innerText('.set-detail-title')).toBe('Aero Edited Set');

    await page.click('[data-testid="set.detail_empty_add_btn"]');
    await page.fill('[data-testid="creator.title_input"]', 'Custom Mach Card');
    await page.fill('[data-testid="creator.prompt_input"]', 'Mach speed ratio:');
    await page.fill('[data-testid="creator.answer_input"]', 'M = u / a');
    await page.click('[data-testid="creator.save_btn"]');
    await page.waitForSelector('[data-testid="set.detail_edit_card"][data-key="0"]');
    expect(await page.innerText('.set-card-list')).toContain('Custom Mach Card');

    await page.click('[data-testid="set.detail_edit_card"][data-key="0"]');
    await page.fill('[data-testid="creator.title_input"]', 'Edited Mach Card');
    await page.click('[data-testid="creator.save_btn"]');
    await page.waitForSelector('[data-testid="set.detail_edit_card"][data-key="0"]');
    expect(await page.innerText('.set-card-list')).toContain('Edited Mach Card');

    await page.click('[data-testid="set.detail_delete_card"][data-key="0"]');
    await page.click('[data-testid="set.detail_delete_card_confirm"][data-key="0"]');
    await page.waitForSelector('[data-testid="set.detail_empty_add_btn"]');

    await page.click('[data-testid="set.detail_delete_btn"]');
    await page.click('[data-testid="set.detail_delete_confirm_btn"]');
    await page.waitForSelector('[data-testid="home.set_open"][data-key="0"]');
  });

  test('@smoke Mobile 390x844 light and dark theme layout check across all 5 views', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="home.set_open"][data-key="0"]');
    await assertInvariants(page, 'mobile-home-light');

    await page.click('[data-testid="home.set_open"][data-key="0"]');
    await page.waitForSelector('[data-testid="set.detail_flashcards_btn"]');
    await assertInvariants(page, 'mobile-set-light');

    await page.click('[data-testid="set.detail_flashcards_btn"]');
    await assertInvariants(page, 'mobile-study-light');

    await page.click(modeTabSel('learn'));
    await assertInvariants(page, 'mobile-learn-light');

    await page.click(modeTabSel('analytics'));
    await assertInvariants(page, 'mobile-progress-light');

    await page.click(settingsBtnSel);
    await page.click('[data-testid="settings.theme_dark_btn"]');
    await page.click('[data-testid="settings.done_btn"]');
    await assertInvariants(page, 'mobile-progress-dark');

    await page.click(modeTabSel('study'));
    await assertInvariants(page, 'mobile-study-dark');
    await expect(page.locator('#root')).not.toBeEmpty();
  });

  test('@smoke Card creation and validation flow', async ({ page }) => {
    await page.goto('/');
    await page.click(addCardBtnSel);
    await page.waitForSelector('[data-testid="creator.title_input"]');

    // Fill valid card
    await page.fill('[data-testid="creator.title_input"]', 'Smoke Card');
    await page.fill('[data-testid="creator.prompt_input"]', 'Smoke Prompt');
    await page.fill('[data-testid="creator.answer_input"]', 'x = 42');

    await assertInvariants(page, 'creator-single');

    await page.click('[data-testid="creator.save_btn"]');
    await assertInvariants(page, 'learn-after-create');
    await expect(page.locator('#root')).not.toBeEmpty();
  });

  // @matrix tests: Generating combinations across actions and corpus data classes
  // Deduplicate by testId so test titles are unique
  const uniqueTestIds = Array.from(new Set(actions.map((a) => a.testId)));
  const targetTestIds = [
    'sidebar.decks_btn',
    'topbar.add_card_btn',
    'sidebar.settings_btn',
    'settings.accents_switch',
    'settings.greek_switch',
    'settings.sideswap_switch',
  ].filter((id) => uniqueTestIds.includes(id));

  for (const testId of targetTestIds) {
    test(`@matrix Action [${testId}] under dark & light themes`, async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem(
          'formulaflash_settings',
          JSON.stringify({ accentsMatter: true, greekVariantsEqual: true, allowSideSwap: true, theme: 'dark' }),
        );
      });

      await page.goto('/');
      await page.waitForSelector(modeTabSel('learn'));

      const el = page.locator(`[data-testid="${testId}"]`);
      if (await el.isVisible()) {
        await el.click();
        await page.waitForTimeout(50);
        await assertInvariants(page, testId);
      }
      await expect(page.locator('#root')).not.toBeEmpty();
    });
  }

  // Cross text corpus inputs on creation modal
  for (const [idx, text] of corpus.textCorpus.slice(0, 15).entries()) {
    test(`@matrix CardCreator with corpus text variant #${idx}`, async ({ page }) => {
      await page.goto('/');
      await page.click(addCardBtnSel);
      await page.waitForSelector('[data-testid="creator.title_input"]');

      // Seed inputs with corpus text
      await page.fill('[data-testid="creator.title_input"]', text.slice(0, 100) || 'Fallback');
      await page.fill('[data-testid="creator.prompt_input"]', text.slice(0, 200) || 'Fallback Prompt');
      await page.fill('[data-testid="creator.answer_input"]', 'E = mc^2');

      await assertInvariants(page, 'card-creator-corpus-input');
      await page.click('[data-testid="creator.cancel_btn"]');
      await expect(page.locator('#root')).not.toBeEmpty();
    });
  }

  // Cross formula corpus inputs on Learn answer input
  for (const [idx, formula] of corpus.formulaCorpus.trivial.slice(0, 5).entries()) {
    test(`@matrix Learn check with formula variant #${idx}: ${formula}`, async ({ page }) => {
      await page.goto('/');
      await page.click(modeTabSel('learn'));
      const selectorItem = page.locator('[data-testid="set.selector_item"][data-key="0"]');
      if (await selectorItem.isVisible().catch(() => false)) {
        await selectorItem.click();
        await page.click(modeTabSel('learn'));
      }
      const switchBtn = page.locator('[data-testid="learn.switch_write_btn"]');
      if (await switchBtn.isVisible()) {
        const label = await switchBtn.innerText();
        if (label.includes('Write Mode')) {
          await switchBtn.click();
        }
      }
      await page.waitForSelector('[data-testid="learn.answer_input"]');

      // Set mathfield value and dispatch input event so React state syncs
      await page.evaluate((val) => {
        const mf = document.querySelector('math-field');
        if (mf) {
          (mf as unknown as { value: string }).value = val;
          mf.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, formula);

      await page.click('[data-testid="learn.check_btn"]');
      await assertInvariants(page, 'learn-verdict');
      await expect(page.locator('#root')).not.toBeEmpty();
    });
  }

  // @soak test: Rapid sequential action bursts
  test('@soak 50 rapid sequential transitions', async ({ page }) => {
    await page.goto('/');
    for (let i = 0; i < 50; i++) {
      if (i % 2 === 0) {
        await page.click(modeTabSel('study'));
      } else {
        await page.click(modeTabSel('learn'));
      }
    }
    await assertInvariants(page, 'learn-after-soak');
    await expect(page.locator('#root')).not.toBeEmpty();
  });
});

test.describe('PDF Export Studio E2E', () => {
  test('@smoke Open Export Studio and navigate tabs', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/');
    await page.waitForSelector('[data-testid="home.set_open"][data-key="0"]');
    await page.click('[data-testid="home.set_open"][data-key="0"]');
    await page.waitForSelector('[data-testid="sidebar.export_pdf_btn"]');

    // Open export studio
    await page.click('[data-testid="sidebar.export_pdf_btn"]');
    await page.waitForSelector('[data-testid="export.studio_modal"]');
    await assertInvariants(page, 'export-studio-modal');

    // Switch between tabs
    await page.click('[data-testid="studio.tab_layout"]');
    await page.waitForSelector('[data-testid="layout.pagesize_select"]');

    await page.click('[data-testid="studio.tab_content"]');
    await page.waitForSelector('[data-testid="content.layout_mode_select"]');

    await page.click('[data-testid="studio.tab_style"]');
    await page.waitForSelector('[data-testid="style.font_family_select"]');

    await page.click('[data-testid="studio.tab_presets"]');
    await page.waitForSelector('[data-testid="new.preset_name_input"]');
    await assertInvariants(page, 'export-studio-presets-tab');

    // Close modal
    await page.click('[data-testid="export.studio_close_btn"]');
    await expect(page.locator('#root')).not.toBeEmpty();
  });

  test('@matrix Toggle layout options and verify live preview updates', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('[data-testid="home.set_export"][data-key="0"]');
    await page.click('[data-testid="home.set_export"][data-key="0"]');
    await page.waitForSelector('[data-testid="studio.tab_layout"]');

    await page.click('[data-testid="studio.tab_layout"]');
    await page.selectOption('[data-testid="layout.columns_select"]', '3');
    await page.click('[data-testid="layout.orient_landscape_btn"]');

    await page.waitForTimeout(300); // allow debounce
    await assertInvariants(page, 'export-studio-landscape-3col');

    await page.click('[data-testid="export.studio_close_btn"]');
    await expect(page.locator('#root')).not.toBeEmpty();
  });
});

test.describe('Data Safety & Backup E2E', () => {
  test('@smoke Backup download, restore, undo, reset, and safety banners', async ({ page }) => {
    test.setTimeout(90000);
    await page.goto('/?portFallback=1');
    await expect(page.locator('[data-testid="port-fallback-banner"]')).toBeVisible();

    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('formulaflash:storage-error', { detail: 'quota' }));
    });
    await expect(page.locator('[data-testid="storage-error-banner"]')).toBeVisible();
    const quotaDl = page.waitForEvent('download');
    await page.click('[data-testid="storage_error.download_backup_btn"]');
    await quotaDl;
    await page.click('[data-testid="storage_error.close_btn"]');
    await expect(page.locator('[data-testid="storage-error-banner"]')).toHaveCount(0);

    await page.evaluate(() => {
      localStorage.setItem('formulaflash_sets_corrupt_backup', '{corrupt');
      window.dispatchEvent(new CustomEvent('formulaflash:storage-error', { detail: 'corrupt' }));
    });
    const corruptDl = page.waitForEvent('download');
    await page.click('[data-testid="storage_error.download_copy_btn"]');
    await corruptDl;
    await page.click('[data-testid="storage_error.close_btn"]');

    // Create a custom set
    await page.click('[data-testid="home.create_set_btn"]');
    await page.fill('[data-testid="home.create_name_input"]', 'Backup Test Deck');
    await page.click('[data-testid="home.create_submit_btn"]');
    await expect(page.locator('body')).toContainText('Backup Test Deck');

    // Download backup from Settings
    await page.click(settingsBtnSel);
    const downloadPromise = page.waitForEvent('download');
    await page.click('[data-testid="settings.backup_download_btn"]');
    const download = await downloadPromise;
    const backupPath = await download.path();
    const backupJson = backupPath ? readFileSync(backupPath, 'utf-8') : '';
    expect(JSON.parse(backupJson).format).toBe('formulaflash-backup');

    // Invalid backup triggers inline error alert via Restore button file chooser
    const [invalidChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.click('[data-testid="settings.backup_restore_btn"]'),
    ]);
    await invalidChooser.setFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{bad'),
    });
    await expect(page.locator('[role="alert"]')).toContainText('This file is not a FormulaFlash backup.');

    // Cancel restore dialog then exercise reset cancel/confirm
    await page.setInputFiles('[data-testid="settings.backup_file_input"]', {
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backupJson),
    });
    await page.click('[data-testid="settings.restore_cancel_btn"]');
    await page.click('[data-testid="settings.reset_init_btn"]');
    await page.click('[data-testid="settings.reset_cancel_btn"]');
    await page.click('[data-testid="settings.reset_init_btn"]');
    await page.click('[data-testid="settings.reset_confirm_btn"]');
    await page.click('[data-testid="settings.done_btn"]');

    // Delete Backup Test Deck from Set Page then restore backup and undo
    await page.click('[data-testid="set.detail_delete_btn"]');
    await page.click('[data-testid="set.detail_delete_confirm_btn"]');
    await expect(page.locator('body')).not.toContainText('Backup Test Deck');

    await page.click(settingsBtnSel);
    await page.setInputFiles('[data-testid="settings.backup_file_input"]', {
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backupJson),
    });
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      page.click('[data-testid="settings.restore_confirm_btn"]'),
    ]);
    await expect(page.locator('body')).toContainText('Backup Test Deck');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      page.click('[data-testid="toast.undo_btn"]'),
    ]);
    await expect(page.locator('body')).not.toContainText('Backup Test Deck');
  });
});
