import { test, expect } from '@playwright/test';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Render the built game without starting an application or contacting a server.
const gameDist = fileURLToPath(new URL('../../dist/', import.meta.url));
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function openBombGame(page) {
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

for (const targetShipId of ['torpedo-boat', 'submarine']) {
  test(`confirmed bomb hit on ${targetShipId} renders larger visible effects after a predicted splash`, async ({ page }, testInfo) => {
    await openBombGame(page);
    const render = (impacts = [], predictedIds = []) => page.evaluate(
      ({ impacts, predictedIds }) => window.seaBattleScenarioTest.bombImpactEffectsForTest(impacts, predictedIds),
      { impacts, predictedIds });
    const base = { x: -12, z: 8, heading: 0, t: 1 };
    const misses = await render([{ ...base, id: 'miss', reason: 'sea-hit' }]);
    const walls = effects => effects.filter(effect => effect.name.startsWith('torpedo_hit_wall_'));
    expect(walls(misses)).toHaveLength(0);
    expect(misses.filter(effect => effect.name.startsWith('bomb_water_'))).toHaveLength(3);
    expect(misses.some(effect => /sky_flash|hit_core/.test(effect.name))).toBe(false);
    await page.waitForTimeout(120);
    await page.screenshot({ path: testInfo.outputPath('bomb-water-splash.png') });
    const previousNames = new Set(misses.map(effect => effect.name));
    const hit = { ...base, id: 'confirmed', reason: 'ship-hit', targetShipId, t: 2 };
    const all = await render([hit], [hit.id]);
    const strong = all.filter(effect => !previousNames.has(effect.name));
    expect(walls(strong)).toHaveLength(5);
    walls(strong).forEach((wall, index) => {
      expect(wall.width).toBeGreaterThan(2);
      expect(wall.height).toBeGreaterThan(3);
      expect(wall.enabled).toBe(true);
    });
    const strongNames = new Set(strong.map(effect => effect.name));
    await page.waitForTimeout(150);
    const animated = (await render([hit])).filter(effect => strongNames.has(effect.name));
    expect(walls(animated)).toHaveLength(5);
    expect(walls(animated).every(effect => effect.age > 0 && effect.visibility > 0)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('confirmed-bomb-hit.png') });
    // Repeated snapshots must not restart the explosion; a new hit must still produce one.
    await expect.poll(async () => (await render([hit])).filter(effect => strongNames.has(effect.name)).length,
      { timeout: 6000 }).toBe(0);
    const second = await render([{ ...hit, id: 'second-hit', t: 3 }]);
    expect(walls(second)).toHaveLength(5);
    expect(walls(second)[0].height).toBeCloseTo(walls(strong)[0].height, 4);
  });
}

test('a full salvo of water misses stays cheap and cleans up', async ({ page }) => {
  await openBombGame(page);
  const count = await page.evaluate(() => {
    const impacts = Array.from({ length: 10 }, (_, i) => ({ id: `salvo-${i}`, reason: 'sea-hit', x: -12 + i * 2, z: 8, t: 1 }));
    return seaBattleScenarioTest.bombImpactEffectsForTest(impacts).length;
  });
  expect(count).toBe(30);
  await expect.poll(() => page.evaluate(() => seaBattleScenarioTest.bombImpactEffectsForTest().length), { timeout: 5000 }).toBe(0);
});
