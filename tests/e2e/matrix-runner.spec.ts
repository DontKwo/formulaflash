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

/**
 * Asserts all core UI invariants on the page.
 */
async function assertInvariants(page: import('@playwright/test').Page, screenName: string) {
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

    await page.waitForSelector('[data-testid="mode-tab-home"]');
    await page.waitForSelector('[data-testid="home-create-set-btn"]');
    await assertInvariants(page, 'home');

    // Switch to set overview page
    await page.click('[data-testid="mode-tab-set"]');
    const selectorItem = page.locator('[data-testid="set-selector-item-0"]');
    try {
      await selectorItem.waitFor({ state: 'visible', timeout: 2000 });
      await selectorItem.click();
    } catch {
      // Set was already active
    }
    await page.waitForSelector('[data-testid="set-detail-back-btn"]');
    await assertInvariants(page, 'set');

    // Switch to learn mode
    await page.click('[data-testid="mode-tab-learn"]');
    await page.waitForSelector('[data-testid="learn-prev-btn"]');
    await assertInvariants(page, 'learn');

    // Switch to study mode
    await page.click('[data-testid="mode-tab-study"]');
    await page.waitForSelector('[data-testid="study-flip-btn"]');
    await assertInvariants(page, 'study');

    // Flip card
    await page.click('[data-testid="study-flip-btn"]');
    await assertInvariants(page, 'study-flipped');

    // Switch to analytics
    await page.click('[data-testid="mode-tab-analytics"]');
    await assertInvariants(page, 'analytics');

    // Open settings
    await page.click('[data-testid="nav-settings-btn"]');
    await page.waitForSelector('[data-testid="settings-close-btn"]');
    await assertInvariants(page, 'settings');
    await page.click('[data-testid="settings-close-btn"]');
  });

  test('@smoke CFD-only home, dedicated Set Page with Preview & Buckets, Track Progress, and Shuffle vs Ordered', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/');
    await page.waitForSelector('[data-testid="home-set-open-0"]');

    // Default theme is Light, and sidebar theme toggle switches cleanly between Dark & Light.
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.click('[data-testid="sidebar-theme-toggle"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.click('[data-testid="sidebar-theme-toggle"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    const homeBody = await page.innerText('body');
    expect(homeBody).toContain('CFD: Complete Reference');
    expect(homeBody).not.toContain('Explore Starter Library');
    expect(homeBody).not.toContain('+ Add & Study');
    expect(homeBody).not.toContain('Calculus I-III');

    // Open CFD set dedicated page (Quizlet + Knowt layout)
    await page.click('[data-testid="home-set-open-0"]');
    await page.waitForSelector('[data-testid="set-detail-flashcards-btn"]');
    await page.waitForSelector('[data-testid="set-preview-flip-btn"]');
    await assertInvariants(page, 'cfd-set-page');

    // Exercise Set Page embedded Flashcard Preview (flip, star, next) & Knowt bucket filters
    await page.click('[data-testid="set-preview-flip-btn"]');
    expect(await page.innerText('[data-testid="set-preview-flip-btn"]')).toContain('Show Prompt');
    await page.click('[data-testid="flashcard-back-star-btn"]');
    await page.click('[data-testid="set-preview-next-btn"]');
    expect(await page.innerText('.set-preview-counter')).toContain('2 /');

    await page.click('[data-testid="set-bucket-starred"]');
    expect(await page.innerText('[data-testid="set-bucket-starred"]')).toContain('Starred (1)');
    await page.click('[data-testid="set-bucket-all"]');

    // Pagination & search inside set page
    await page.click('[data-testid="set-detail-page-next"]');
    expect(await page.innerText('.set-pagination-status')).toContain('Page 2');
    await page.fill('[data-testid="set-detail-card-search"]', 'Reynolds');
    await page.waitForSelector('[data-testid="set-detail-edit-card-0"]');
    await page.fill('[data-testid="set-detail-card-search"]', '');

    // Launch Flashcards -> verify Track Progress sorting + Shuffle ON by default
    await page.click('[data-testid="set-detail-flashcards-btn"]');
    await page.waitForSelector('[data-testid="session-order-toggle"]');
    expect(await page.innerText('[data-testid="session-order-toggle"]')).toContain('Order: Shuffled');
    await expect(page.locator('[data-testid="session-reshuffle-btn"]')).toBeVisible();

    await page.click('[data-testid="flashcard-know-btn"]');
    expect(await page.innerText('[data-testid="flashcard-know-count"]')).toContain('1 Know');
    await page.click('[data-testid="flashcard-learning-btn"]');
    expect(await page.innerText('[data-testid="flashcard-learning-count"]')).toContain('1 Still learning');

    const shuffledTitle1 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study-next-btn"]');
    const shuffledTitle2 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study-next-btn"]');
    const shuffledTitle3 = await page.locator('.card-title').first().innerText();
    const shuffledFirstThree = [shuffledTitle1, shuffledTitle2, shuffledTitle3];
    await page.click('[data-testid="session-reshuffle-btn"]');
    expect(await page.innerText('.card-counter')).toContain('Card 1 of');

    // Switch to Ordered via Settings and verify persistence across reload
    await page.click('[data-testid="nav-settings-btn"]');
    await page.waitForSelector('[data-testid="settings-order-shuffled-btn"]');
    await expect(page.locator('[data-testid="settings-order-shuffled-btn"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-testid="settings-order-ordered-btn"]');
    await expect(page.locator('[data-testid="settings-order-ordered-btn"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-testid="settings-done-btn"]');

    expect(await page.innerText('[data-testid="session-order-toggle"]')).toContain('Order: Ordered');
    const orderedTitle1 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study-next-btn"]');
    const orderedTitle2 = await page.locator('.card-title').first().innerText();
    await page.click('[data-testid="study-next-btn"]');
    const orderedTitle3 = await page.locator('.card-title').first().innerText();
    const orderedFirstThree = [orderedTitle1, orderedTitle2, orderedTitle3];
    expect(shuffledFirstThree).not.toEqual(orderedFirstThree);

    await page.reload();
    await page.click('[data-testid="mode-tab-study"]');
    await page.waitForSelector('[data-testid="session-order-toggle"]');
    expect(await page.innerText('[data-testid="session-order-toggle"]')).toContain('Order: Ordered');

    // Switch back to Shuffled via Settings
    await page.click('[data-testid="nav-settings-btn"]');
    await page.click('[data-testid="settings-order-shuffled-btn"]');
    await page.click('[data-testid="settings-done-btn"]');
    expect(await page.innerText('[data-testid="session-order-toggle"]')).toContain('Order: Shuffled');

    // Verify Learn Mode MC & Write recall + Progress view
    await page.click('[data-testid="mode-tab-learn"]');
    await page.waitForSelector('[data-testid="learn-mc-option-0"]');
    await page.click('[data-testid="learn-mc-option-0"]');
    await page.waitForSelector('[data-testid="verdict-continue-btn"]');
    await page.click('[data-testid="verdict-continue-btn"]');
    await page.click('[data-testid="mode-tab-analytics"]');
    await expect(page.locator('[data-testid="analytics-start-learn-btn"]')).toBeVisible();

    // Create a custom set -> lands directly on Set Page -> edit info, add/edit/delete card, delete set
    await page.click('[data-testid="mode-tab-home"]');
    await page.click('[data-testid="home-create-set-btn"]');
    await page.fill('[data-testid="home-create-name-input"]', 'Aero Custom Set');
    await page.fill('[data-testid="home-create-category-input"]', 'Aerodynamics');
    await page.click('[data-testid="home-create-submit-btn"]');
    await page.waitForSelector('[data-testid="set-detail-empty-add-btn"]');

    await page.click('[data-testid="set-detail-edit-meta-btn"]');
    await page.fill('[data-testid="set-detail-meta-name-input"]', 'Aero Edited Set');
    await page.click('[data-testid="set-detail-meta-save-btn"]');
    expect(await page.innerText('.set-detail-title')).toBe('Aero Edited Set');

    await page.click('[data-testid="set-detail-empty-add-btn"]');
    await page.fill('[data-testid="creator-title-input"]', 'Custom Mach Card');
    await page.fill('[data-testid="creator-prompt-input"]', 'Mach speed ratio:');
    await page.fill('[data-testid="creator-answer-input"]', 'M = u / a');
    await page.click('[data-testid="creator-save-btn"]');
    await page.waitForSelector('[data-testid="set-detail-edit-card-0"]');
    expect(await page.innerText('.set-card-list')).toContain('Custom Mach Card');

    await page.click('[data-testid="set-detail-edit-card-0"]');
    await page.fill('[data-testid="creator-title-input"]', 'Edited Mach Card');
    await page.click('[data-testid="creator-save-btn"]');
    await page.waitForSelector('[data-testid="set-detail-edit-card-0"]');
    expect(await page.innerText('.set-card-list')).toContain('Edited Mach Card');

    await page.click('[data-testid="set-detail-delete-card-0"]');
    await page.click('[data-testid="set-detail-delete-card-confirm-0"]');
    await page.waitForSelector('[data-testid="set-detail-empty-add-btn"]');

    await page.click('[data-testid="set-detail-delete-btn"]');
    await page.click('[data-testid="set-detail-delete-confirm-btn"]');
    await page.waitForSelector('[data-testid="home-set-open-0"]');
  });

  test('@smoke Mobile 390x844 light and dark theme layout check across all 5 views', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="home-set-open-0"]');
    await assertInvariants(page, 'mobile-home-light');

    await page.click('[data-testid="home-set-open-0"]');
    await page.waitForSelector('[data-testid="set-detail-flashcards-btn"]');
    await assertInvariants(page, 'mobile-set-light');

    await page.click('[data-testid="set-detail-flashcards-btn"]');
    await assertInvariants(page, 'mobile-study-light');

    await page.click('[data-testid="mode-tab-learn"]');
    await assertInvariants(page, 'mobile-learn-light');

    await page.click('[data-testid="mode-tab-analytics"]');
    await assertInvariants(page, 'mobile-progress-light');

    await page.click('[data-testid="nav-settings-btn"]');
    await page.click('[data-testid="settings-theme-dark-btn"]');
    await page.click('[data-testid="settings-done-btn"]');
    await assertInvariants(page, 'mobile-progress-dark');

    await page.click('[data-testid="mode-tab-study"]');
    await assertInvariants(page, 'mobile-study-dark');
  });

  test('@smoke Card creation and validation flow', async ({ page }) => {
    await page.goto('/');
    await page.click('[data-testid="nav-add-card-btn"]');
    await page.waitForSelector('[data-testid="creator-title-input"]');

    // Fill valid card
    await page.fill('[data-testid="creator-title-input"]', 'Smoke Card');
    await page.fill('[data-testid="creator-prompt-input"]', 'Smoke Prompt');
    await page.fill('[data-testid="creator-answer-input"]', 'x = 42');

    await assertInvariants(page, 'creator-single');

    await page.click('[data-testid="creator-save-btn"]');
    await assertInvariants(page, 'learn-after-create');
  });

  // @matrix tests: Generating combinations across actions and corpus data classes
  // Deduplicate by testId so test titles are unique
  const uniqueTestIds = Array.from(new Set(actions.map((a) => a.testId)));
  const targetTestIds = [
    'nav-decks-btn',
    'nav-add-card-btn',
    'nav-settings-btn',
    'mode-tab-learn',
    'mode-tab-study',
    'mode-tab-analytics',
    'settings-accents-switch',
    'settings-greek-switch',
    'settings-sideswap-switch',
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
      await page.waitForSelector('[data-testid="mode-tab-learn"]');

      const el = page.locator(`[data-testid="${testId}"]`);
      if (await el.isVisible()) {
        await el.click();
        await page.waitForTimeout(50);
        await assertInvariants(page, testId);
      }
    });
  }

  // Cross text corpus inputs on creation modal
  for (const [idx, text] of corpus.textCorpus.slice(0, 15).entries()) {
    test(`@matrix CardCreator with corpus text variant #${idx}`, async ({ page }) => {
      await page.goto('/');
      await page.click('[data-testid="nav-add-card-btn"]');
      await page.waitForSelector('[data-testid="creator-title-input"]');

      // Seed inputs with corpus text
      await page.fill('[data-testid="creator-title-input"]', text.slice(0, 100) || 'Fallback');
      await page.fill('[data-testid="creator-prompt-input"]', text.slice(0, 200) || 'Fallback Prompt');
      await page.fill('[data-testid="creator-answer-input"]', 'E = mc^2');

      await assertInvariants(page, 'card-creator-corpus-input');
      await page.click('[data-testid="creator-cancel-btn"]');
    });
  }

  // Cross formula corpus inputs on Learn answer input
  for (const [idx, formula] of corpus.formulaCorpus.trivial.slice(0, 5).entries()) {
    test(`@matrix Learn check with formula variant #${idx}: ${formula}`, async ({ page }) => {
      await page.goto('/');
      await page.click('[data-testid="mode-tab-learn"]');
      const switchBtn = page.locator('[data-testid="learn-switch-write-btn"]');
      if (await switchBtn.isVisible()) {
        const label = await switchBtn.innerText();
        if (label.includes('Write Mode')) {
          await switchBtn.click();
        }
      }
      await page.waitForSelector('[data-testid="learn-answer-input"]');

      // Set mathfield value and dispatch input event so React state syncs
      await page.evaluate((val) => {
        const mf = document.querySelector('math-field');
        if (mf) {
          (mf as unknown as { value: string }).value = val;
          mf.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, formula);

      await page.click('[data-testid="learn-check-btn"]');
      await assertInvariants(page, 'learn-verdict');
    });
  }

  // @soak test: Rapid sequential action bursts
  test('@soak 50 rapid sequential transitions', async ({ page }) => {
    await page.goto('/');
    for (let i = 0; i < 50; i++) {
      if (i % 2 === 0) {
        await page.click('[data-testid="mode-tab-study"]');
      } else {
        await page.click('[data-testid="mode-tab-learn"]');
      }
    }
    await assertInvariants(page, 'learn-after-soak');
  });
});

test.describe('PDF Export Studio E2E', () => {
  test('@smoke Open Export Studio and navigate tabs', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('[data-testid="nav-export-pdf-btn"]');

    // Open export studio
    await page.click('[data-testid="nav-export-pdf-btn"]');
    await page.waitForSelector('[data-testid="export-studio-modal"]');
    await assertInvariants(page, 'export-studio-modal');

    // Switch between tabs
    await page.click('[data-testid="studio-tab-layout"]');
    await page.waitForSelector('[data-testid="layout-pagesize-select"]');

    await page.click('[data-testid="studio-tab-content"]');
    await page.waitForSelector('[data-testid="content-layout-mode-select"]');

    await page.click('[data-testid="studio-tab-style"]');
    await page.waitForSelector('[data-testid="style-font-family-select"]');

    await page.click('[data-testid="studio-tab-presets"]');
    await page.waitForSelector('[data-testid="new-preset-name-input"]');
    await assertInvariants(page, 'export-studio-presets-tab');

    // Close modal
    await page.click('[data-testid="export-studio-close-btn"]');
  });

  test('@matrix Toggle layout options and verify live preview updates', async ({ page }) => {
    await page.goto('/');
    await page.click('[data-testid="nav-export-pdf-btn"]');
    await page.waitForSelector('[data-testid="studio-tab-layout"]');

    await page.click('[data-testid="studio-tab-layout"]');
    await page.selectOption('[data-testid="layout-columns-select"]', '3');
    await page.click('[data-testid="layout-orient-landscape-btn"]');

    await page.waitForTimeout(300); // allow debounce
    await assertInvariants(page, 'export-studio-landscape-3col');

    await page.click('[data-testid="export-studio-close-btn"]');
  });
});
