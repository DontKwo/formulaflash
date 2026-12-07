import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const PREVIEW_URL = 'http://localhost:4173'; // noqa: 26

async function main() {
  console.log('Starting preview server...');
  const server = spawn('pnpm', ['--filter', 'app', 'run', 'preview', '--port', '4173'], {
    stdio: 'inherit',
    detached: true,
  });

  // Wait for server to become responsive
  let ready = false;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(PREVIEW_URL);
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  if (!ready) {
    if (server.pid) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch (killErr) {
        console.warn('Server already stopped:', killErr.message);
      }
    }
    throw new Error('Server failed to start on port 4173');
  }

  console.log('Server ready. Launching headless browser...');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(PREVIEW_URL);

  const collectedActions = [];

  async function registerVisibleInteractiveElements(screenName, precondition) {
    const elements = await page.$$eval('[data-testid], button, input, select, textarea, [role="tab"], [role="option"], [role="button"]', (nodes) => { // noqa: 92
      return nodes.map((el) => {
        const testId = el.getAttribute('data-testid') || '';
        const role = el.getAttribute('role') || el.tagName.toLowerCase();
        const label = el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.getAttribute('placeholder') || '';
        const tagName = el.tagName.toLowerCase();
        return { testId, role, label: label.trim().slice(0, 50), tagName };
      });
    });

    for (const el of elements) {
      if (!el.testId) continue;
      if (!collectedActions.find(a => a.testId === el.testId && a.screen === screenName)) {
        collectedActions.push({
          screen: screenName,
          testId: el.testId,
          role: el.role,
          label: el.label,
          preconditions: precondition,
          inputs: el.tagName === 'input' || el.tagName === 'textarea' || el.tagName === 'select' ? ['text', 'formula'] : [],
          expectedEffect: `Interacts with ${el.testId} on screen ${screenName}`
        });
      }
    }
  }

  // 1. Initial screen (Learn mode)
  await page.waitForSelector('[data-testid="sidebar.mode_tab"][data-key="learn"]');
  await page.click('[data-testid="sidebar.mode_tab"][data-key="learn"]');
  await registerVisibleInteractiveElements('learn', 'Main learn mode with sample deck');

  // Trigger reveal so verdict.continue_btn appears
  await page.click('[data-testid="learn.reveal_btn"]');
  await page.waitForSelector('[data-testid="verdict.continue_btn"]');
  await registerVisibleInteractiveElements('learn-verdict', 'Answer checked or revealed');
  await page.click('[data-testid="verdict.continue_btn"]');

  // 2. Study mode (Cards)
  await page.click('[data-testid="sidebar.mode_tab"][data-key="study"]');
  await page.waitForSelector('[data-testid="study.flip_btn"]');
  await registerVisibleInteractiveElements('study', 'Study flashcards mode');

  // 3. Analytics mode
  await page.click('[data-testid="sidebar.mode_tab"][data-key="analytics"]');
  await registerVisibleInteractiveElements('analytics', 'Analytics stats mode');

  // 4. Open Settings Modal
  await page.click('[data-testid="sidebar.settings_btn"]');
  await page.waitForSelector('[data-testid="settings.close_btn"]');
  await registerVisibleInteractiveElements('settings-modal', 'Settings dialog open');
  // click Reset... in Settings to reveal confirm
  await page.click('[data-testid="settings.reset_init_btn"]');
  await registerVisibleInteractiveElements('settings-modal', 'Settings reset confirmation state');
  await page.click('[data-testid="settings.reset_cancel_btn"]');
  await page.click('[data-testid="settings.done_btn"]');

  // 5. Open Deck Selector Modal
  await page.click('[data-testid="sidebar.decks_btn"]');
  await page.waitForSelector('[data-testid="set.selector_new_btn"]');
  await registerVisibleInteractiveElements('set-selector-modal', 'Deck selector modal open');
  // switch to new deck creation
  await page.click('[data-testid="set.selector_new_btn"]');
  await registerVisibleInteractiveElements('set-selector-modal', 'Deck creation form open');
  await page.click('[data-testid="set.create_back_btn"]');
  await page.click('[data-testid="set.selector_close_btn"]');

  // 6. Open Card Creator Modal
  await page.click('[data-testid="topbar.add_card_btn"]');
  await page.waitForSelector('[data-testid="creator.title_input"]');
  await registerVisibleInteractiveElements('card-creator-modal', 'Single card creator mode');
  // switch to Bulk tab
  await page.click('[data-testid="creator.tab_bulk_btn"]');
  await registerVisibleInteractiveElements('card-creator-modal', 'Bulk paste creator mode');
  await page.click('[data-testid="creator.close_btn"]');

  await browser.close();

  if (server.pid) {
    try {
      process.kill(-server.pid, 'SIGKILL');
    } catch (killErr) {
      console.warn('Server already stopped:', killErr.message);
    }
  }

  mkdirSync('tests/e2e/registry', { recursive: true });
  writeFileSync('tests/e2e/registry/actions.generated.json', JSON.stringify(collectedActions, null, 2));
  console.log(`Discovered & generated ${collectedActions.length} dynamic actions!`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
