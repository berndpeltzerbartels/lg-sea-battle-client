import { test, expect } from '@playwright/test';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Render the built game without starting an application or contacting a server.
const gameDist = fileURLToPath(new URL('../../dist/', import.meta.url));
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function openFoamGame(page) {
  await page.route('**/*', async route => {
    const relative = new URL(route.request().url()).pathname.replace(/^\/sea-battle\//, '/');
    if (relative.startsWith('/game/') || relative.includes('/crew/'))
      return route.fulfill({ json: { ships: [], torpedoes: [], players: [], events: [], islands: [] } });
    const file = path.join(gameDist, relative === '/app' || relative === '/' ? 'index.html' : relative);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.abort();
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
      '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' }[path.extname(file)];
    await route.fulfill({ body: fs.readFileSync(file), contentType: type ?? 'application/octet-stream' });
  });
  await page.goto('http://capture.invalid/sea-battle/app?vehicle=torpedo-boat&sandbox=side-view&scenarioTest=1&viewMode=orbit&viewDistance=55&viewHeight=28&viewYaw=155');
  await page.waitForFunction(() => window.seaBattleScenarioTest);
}

test('depth-charge rim remains after the fountain and the fixed pool clears completely', async ({ page }, testInfo) => {
  await openFoamGame(page);
  const state = (action, dt = 0) => page.evaluate(({ action, dt }) =>
    seaBattleScenarioTest.depthChargeFoamForTest(action, dt), { action, dt });
  await state('explode');
  expect((await state('state', 3)).active).toBe(1);
  await expect.poll(() => page.evaluate(() => seaBattleScenarioTest.depthChargeEffects().effects),
    { timeout: 15000 }).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('foam-after-fountain.png') });
  expect((await state('state', 40)).active).toBe(1);
  await state('reset');
  await page.evaluate(() => {
    for (let i = 0; i < 70; i++) seaBattleScenarioTest.depthChargeFoamForTest('add');
  });
  expect(await state('state', .5)).toEqual({ active: 48, capacity: 48, vertices: 4032 });
  expect((await state('state', 61)).active).toBe(0);
});

test('successive depth charges keep a vertical column when the effect budget is full', async ({ page }) => {
  await openFoamGame(page);
  const result = await page.evaluate(() => seaBattleScenarioTest.depthChargeColumnsForTest(16));
  expect(result.columns).toHaveLength(16);
  expect(result.columns.slice(0, 4).every(n => n === 9)).toBe(true);
  expect(result.columns.every(n => n >= 3)).toBe(true);
  expect(result.columns.at(-1)).toBe(3);
  expect(result.effects).toBeLessThanOrEqual(220);
});
