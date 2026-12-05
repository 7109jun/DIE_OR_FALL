// node test/jobtut.js : 직업별 튜토리얼과 연습 모드를 실제 클릭으로 끝까지 해 본다
const { chromium } = require('playwright'); const path = require('path');
const PLAN = {
  giant: [['#roll', 30], ['', 17]],
  gambler: [[30], ['#eye', '[data-die="0"]', '[data-die="1"]']],
  assassin: [[17], ['#end']],
  shifter: [['#end'], ['#hand']],
  necro: [['#soulheal'], ['[data-supply="0"]', 24]],
  wizard: [['#mbarrier'], ['#mwhip', 24]],
  alchemist: [[30, 23], ['#abrew1'], ['#aab4', 24]],
  messiah: [['#mmiracle'], ['#mjudgment', 24]],
  robot: [['#rcall'], ['#rbeam', 24]],
  spiderman: [['#wshot', 3], ['#wnet', 17]],
  summoner: [['#sumsoldier'], ['#end']],
  scientist: [['#clone'], ['#turret', 'spot']],
  creditor: [[17], ['#cshield'], ['#sbuya'], ['#ssella']]
};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 940, height: 900 } });
  const errors = [], fails = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('tutorial-done', '1'); localStorage.setItem('intro-seen', '1'); });
  await p.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'domcontentloaded' });
  await p.click('[data-tutopen]'); await p.click('[data-tutclose]');
  await p.click('[data-job="adventurer"]');
  const act = async x => {
    if (typeof x === 'number') await p.locator('.cell').nth(x).click();
    else if (x === 'spot') await p.locator('.cell').nth(await p.evaluate(() => turretSpots()[0])).click();
    else if (x) await p.click(x);
    await p.waitForTimeout(450);
  };
  for (const [id, steps] of Object.entries(PLAN)) {
    await p.click('#learn');
    await p.click(`[data-tut="job:${id}"]`);
    for (let k = 0; k < steps.length; k++) {
      if (k === 0 && id === 'giant') { await act('#roll'); await act(30); }
      else if (id === 'giant' && k === 1) { await act(17); }
      else for (const x of steps[k]) await act(x);
      const ok = await p.evaluate(() => !document.getElementById('coachNext').hidden);
      if (!ok) { fails.push(`${id} ${k + 1}단계 통과 못 함: ${await p.evaluate(() => document.getElementById('coachText').textContent)}`); break; }
      await p.click('#coachNext'); await p.waitForTimeout(100);
    }
    const state = await p.evaluate(() => [Tutorial.active(), document.getElementById('coachTitle').textContent]);
    if (state[0]) { await p.click(await p.evaluate(() => document.getElementById('coachNext').hidden) ? '#coachSkip' : '#coachNext'); await p.waitForTimeout(100); }
    const job = await p.evaluate(() => [Tutorial.active(), S.job]);
    if (job[0] || job[1] !== id) fails.push(`${id} 끝낸 뒤 상태 ${job}`);
  }
  // 연습 모드
  await p.click('#learn'); await p.click('[data-tut="practice"]');
  await p.selectOption('#labJob', 'wizard'); await p.selectOption('#labWeapon', 'rifle'); await p.selectOption('#labTier', '1');
  await p.selectOption('#labEnemy', 'archer'); await p.click('#labSpawn'); await p.click('#labSpawn');
  await p.selectOption('#labGive', 'item:vital'); await p.click('#labGet');
  await p.selectOption('#labGive', 'supply:smoke'); await p.click('#labGet');
  const r = await p.evaluate(() => [S.job, S.weapon, S.weapons.rifle, S.enemies.length, S.items.includes('vital'), S.supplies.includes('smoke'), S.practice]);
  if (r.join() !== 'wizard,rifle,1,2,true,true,true') fails.push('연습 설정 ' + r);
  await p.evaluate(() => { S.hp = 0; S.phase = 'dead'; Tutorial.check([], 0); });
  await p.waitForTimeout(1800);
  const again = await p.evaluate(() => [S.phase, S.hp === S.maxHp, Tutorial.practicing()]);
  if (again.join() !== 'play,true,true') fails.push('연습 중 사망 뒤 ' + again);
  await p.click('#coachSkip'); await p.waitForTimeout(100);
  const out = await p.evaluate(() => [Tutorial.active(), document.getElementById('lab').hidden]);
  if (out.join() !== 'false,true') fails.push('연습 끝내기 ' + out);
  await p.screenshot({ path: 'test/jobtut.png' });
  console.log(fails.length ? fails.join('\n') : 'all ok', 'errors:', errors);
  await b.close();
})();
