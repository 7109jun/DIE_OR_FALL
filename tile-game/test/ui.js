// node test/ui.js : 실제 클릭 흐름과 화면 캡처
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 940, height: 860 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('tutorial-done', '1'); localStorage.setItem('intro-seen', '1'); });
  await p.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'domcontentloaded' });
  await p.screenshot({ path: 'test/job.png' });
  await p.keyboard.press('Space'); // 직업을 고르기 전에는 입력이 먹지 않는다
  if (await p.evaluate(() => S.rolled)) errors.push('직업 선택 전에 주사위가 굴려짐');
  await p.click('[data-job="adventurer"]');
  await p.keyboard.press('Space');
  await p.locator('.cell:has(.step)').first().click();
  await p.keyboard.press('KeyZ');
  await p.evaluate(() => {
    S.floor = 6; newFloor(); S.items = ['hook','witch','hourglass','shield','burger','chain']; S.items.forEach(i => setEquip(i, true));
    S.hp = 6; S.zix = 520; S.weapons.boomerang = 0; S.weapon = 'boomerang'; S.supplies = ['bomb','molotov','repair']; S.enemies = [];
    [['golem',10],['chaser',31],['archer',24],['ghost',2],['heavy',43]].forEach(([t,i]) => { spawn(t); S.enemies.at(-1).pos = i; });
    S.tiles[2] = 0; S.tiles[16] = 0; S.tiles[22] = 1; S.key = 20; S.drops = [{ pos: 36, id: 'bolt' }]; S.warn = [22,5,34]; S.path = [snapshot()]; render();
  });
  await p.locator('.cell').nth(24).click();
  await p.click('[data-supply="0"]'); await p.locator('.cell').nth(8).click();
  await p.click('#roll');
  await p.click('[data-supply="0"]').catch(() => {});
  await p.evaluate(() => { S.supplied = false; render(); });
  await p.click('[data-supply="0"]'); await p.locator('.cell').nth(39).click();
  await p.screenshot({ path: 'test/desk.png' });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: 'test/phone.png', fullPage: true });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await p.setViewportSize({ width: 940, height: 900 });
  await p.evaluate(() => { S.kills = 8; S.hasKey = true; checkClear(); render(); renderOverlay(); });
  await p.screenshot({ path: 'test/reward.png' });
  await p.locator('[data-reward]').first().click();
  if (await p.locator('[data-discard]').count()) await p.locator('[data-discard]').first().click();
  await p.screenshot({ path: 'test/camp.png', fullPage: true });
  await p.click('[data-buy="spear"]'); await p.click('[data-weapon="spear"]');
  await p.setViewportSize({ width: 390, height: 844 });
  const campOverflow = await p.evaluate(() => { const o = document.getElementById('over'); return o.scrollWidth - o.clientWidth; });
  await p.click('[data-next]');
  console.log({ errors, overflow, campOverflow, state: await p.evaluate(() => [S.floor, S.phase, S.weapon, S.zix]) });
  await b.close();
})();
