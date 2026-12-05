// node test/tutorial.js : 처음 방문부터 튜토리얼을 끝까지 눌러 보고, 건너뛰기와 게임 복원을 확인
const { chromium } = require('playwright'); const path = require('path'), assert = require('assert');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 940, height: 900 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('intro-seen', '1')); // 인트로는 test/intro.js에서 본다
  const url = 'file://' + path.resolve(__dirname, '../index.html');
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  const cell = i => p.locator('#board .cell').nth(i);
  const title = () => p.textContent('#coachTitle');
  const passed = async n => { assert(await p.isVisible('#coachNext'), `${n}단계 통과 실패: ${await p.textContent('#coachText')}`); };
  const next = () => p.click('#coachNext');
  const marked = async () => assert(await p.locator('.coach-on').count() > 0, '강조 표시 없음 ' + await title());
  const shot = name => p.screenshot({ path: `test/${name}.png`, fullPage: true });

  assert((await title()).startsWith('튜토리얼 1/9'), '첫 방문에 자동 시작');
  await marked(); await shot('tut1');
  await p.click('#roll'); await passed(1); await next();
  await marked(); for (const k of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowLeft']) await p.keyboard.press(k); await passed(2); await next();
  await marked(); await cell(17).click(); await passed(3); await next();
  await marked(); await shot('tut4'); await p.waitForTimeout(3500); assert.equal(await p.evaluate(() => S.turn), 1, '자동 종료가 꺼져야 함');
  await p.click('#end'); await passed(4); await next();
  // 5단계: 일부러 떨어졌다가 다시
  await p.click('#end'); assert((await p.textContent('#coachText')).includes('다시'), '실패 안내');
  await p.waitForTimeout(3500); assert.equal(await p.evaluate(() => [S.phase, S.player, S.turn].join()), 'play,31,1', '같은 단계 다시');
  assert(await p.isHidden('#over'));
  await p.keyboard.press('ArrowUp'); await p.click('#end'); await passed(5); await next();
  await marked(); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
  await p.click('[data-supply="0"]'); await marked(); await shot('tut6'); await cell(16).click(); await passed(6); await next();
  await marked(); await shot('tut7'); await p.keyboard.press('ArrowUp'); await p.click('#end'); await passed(7); await next();
  await marked(); await p.click('#swap'); await marked(); await shot('tut8gear');
  await p.click('[data-equip="pole"]'); await marked(); await p.click('[data-close]'); await marked();
  await p.keyboard.press('ArrowRight'); await passed(8); await next();
  assert.equal(await p.textContent('#coachNext'), '게임 시작'); await shot('tut9'); await next();
  assert(await p.isHidden('#coach'));
  assert.equal(await p.getAttribute('#dialog', 'data-phase'), 'job', '튜토리얼 뒤에는 직업 선택');
  await p.click('[data-job="adventurer"]');
  assert.equal(await p.evaluate(() => [!!S.tutorial, S.floor, S.turn, S.enemies.length, localStorage.getItem('tutorial-done')].join()), 'false,1,1,3,1');
  await p.reload({ waitUntil: 'domcontentloaded' });
  assert(await p.isHidden('#coach'), '두 번째 방문에는 자동 시작 안 함');
  await p.click('[data-job="adventurer"]');

  // 하던 게임 보관과 복원
  await p.evaluate(() => act(() => { S.floor = 7; S.zix = 123; S.hp = 4; }));
  const before = await p.evaluate(() => JSON.stringify(S));
  await p.click('#learn'); await p.click('[data-tut="basic"]'); await p.click('#roll'); await p.click('#coachNext'); await p.click('#coachRetry');
  assert((await title()).startsWith('튜토리얼 2/9'));
  await p.click('#learn'); await p.click('[data-tut="basic"]'); assert((await title()).startsWith('튜토리얼 1/9'));
  await p.click('#coachSkip');
  assert.equal(await p.evaluate(() => JSON.stringify(S)), before, '건너뛰면 하던 게임 복원');
  // 정비 화면에서 새로고침 저장 값은 하던 게임이어야 함
  await p.click('#learn'); await p.click('[data-tut="basic"]');
  assert.equal(await p.evaluate(() => Tutorial.saved().floor), 7);
  // 8단계에서 장비 창을 연 채 건너뛰기
  await p.click('#coachSkip');
  assert(await p.isHidden('#over'));

  // 휴대폰 폭
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#learn'); await p.click('[data-tut="basic"]'); await shot('tutphone');
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.equal(overflow, 0);
  assert.deepEqual(errors, []);
  console.log('tutorial ok');
  await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
