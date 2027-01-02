import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const inboxSource = readFileSync(new URL('../../src/crewInbox.js', import.meta.url), 'utf8');

// Uses an isolated test server and two independent browser registrations.
// The 3-D game is replaced so this tests the real MEAK admission dialog directly.
test('captain accepts from the cannon and the applicant boards the free bridge', async ({ browser, baseURL }) => {
  const captain = await browser.newContext();
  const applicant = await browser.newContext();
  try {
    const p = await captain.newPage();
    const q = await applicant.newPage();
    for (const page of [p, q]) {
      await page.route('**/app*', route => route.fulfill({
        body: '<html><body>Test game</body></html>', contentType: 'text/html'
      }));
    }
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    await p.goto(`${baseURL}/start.html`);
    await p.locator('#nickname').fill('Test Captain');
    await p.locator('#alias').fill(`C${suffix}`);
    await p.locator('#team').selectOption('light');
    await p.getByRole('button', { name: 'Einsteigen', exact: true }).click();
    await p.waitForURL('**/app');
    const account = await p.evaluate(() => JSON.parse(localStorage.getItem('accountId')).value);
    const session = await (await p.request.get(`${baseURL}/game/session/account/${account}`)).json();
    const playerId = session.playerId;
    const view = await (await p.request.get(`${baseURL}/game/crew/${playerId}`)).json();
    const switched = await p.request.post(`${baseURL}/game/crew/station`, {
      data: { playerId, shipId: view.shipId, revision: view.revision, station: 'cannon' }
    });
    expect(switched.ok()).toBe(true);
    await p.addScriptTag({ content: inboxSource.replace('export function', 'function') });
    await p.evaluate(() => mountCrewInbox('/crew-inbox.html'));
    const inbox = p.frameLocator('iframe[title="Besatzungsanfragen"]');
    await q.goto(`${baseURL}/start.html?mode=crew`);
    await q.locator('#crewNickname').fill('Test Sailor');
    await q.locator('#crewAlias').fill(`G${suffix}`);
    await q.getByRole('button', { name: 'Schiff auswählen' }).click();
    await q.waitForURL('**/crew.html');
    await q.locator('#shipId').selectOption(view.shipId);
    await q.getByRole('button', { name: 'Anfragen', exact: true }).click();
    await expect(inbox.getByRole('button', { name: 'Annehmen', exact: true })).toBeVisible();
    await inbox.getByRole('button', { name: 'Annehmen', exact: true }).click();
    await q.waitForURL('**/app?vehicle=torpedo-boat');
    const after = await (await p.request.get(`${baseURL}/game/crew/${playerId}`)).json();
    expect(after.station).toBe('cannon');
    expect(after.members).toHaveLength(2);
    expect(after.members.find(m => m.name === 'Test Sailor').station).toBe('bridge');
  } finally {
    await captain.close();
    await applicant.close();
  }
});
