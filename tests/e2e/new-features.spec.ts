import { expect, test } from '@playwright/test';

test.describe('Consolidated Features Verification', () => {
  test('verifies due today badge, decimal comma setting, third-party notices, and share link actions', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('[data-testid="home.set_open"][data-key="0"]');
    const pills = await page.locator('.home-stat-pill').first().innerText();
    expect(pills).toContain('due today');

    await page.click('[data-testid="sidebar.settings_btn"]:visible, [data-testid="nav.settings_btn"]:visible');
    await page.waitForSelector('[data-testid="settings.done_btn"]');
    await page.locator('label[for="settings.decimal_comma_switch"]').click();
    await expect(page.locator('[data-testid="settings.decimal_comma_switch"]')).toBeChecked();
    await page.locator('summary', { hasText: 'Third-Party Notices' }).click();
    const notices = await page.locator('pre[aria-label="Third-Party Notices"]').innerText();
    expect(notices).toContain('KaTeX');
    await page.click('[data-testid="settings.done_btn"]');

    await page.click('[data-testid="home.set_export"][data-key="0"]');
    await page.waitForSelector('[data-testid="export.share_link_btn"]');
    await page.click('[data-testid="export.share_link_btn"]');
    await page.click('[data-testid="export.download_flashset_btn"]');
    await page.click('[data-testid="export.studio_cancel_btn"]');

    await page.click('[data-testid="home.import_deck_btn"]');
    await page.setInputFiles('[data-testid="import.file_input"]', {
      name: 'mini.tsv',
      mimeType: 'text/tab-separated-values',
      buffer: Buffer.from('Ideal Gas\tPV = nRT\n', 'utf-8'),
    });
    await expect(page.locator('[data-testid="import.submit_btn"]')).toBeEnabled();
    await page.click('[data-testid="import.modal_close_btn"]');
  });
});
