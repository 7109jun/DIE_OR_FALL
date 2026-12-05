// node test/save.js : 자동 저장과 이어하기 화면
const { chromium } = require('playwright'); const path = require('path');
// file:// 주소는 헤드리스 크로미움에서 저장소가 가끔 비어 돌아오므로 로컬 서버로 연다
const serve = () => new Promise(done => {
  const s = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(require('fs').readFileSync(path.resolve(__dirname, '../index.html'))); });
  s.listen(0, () => done(s));
});
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 940, height: 860 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('intro-seen', '1')); // 인트로는 test/intro.js에서 본다
  const server = await serve(), url = `http://localhost:${server.address().port}/`;
  const open = async () => { await p.goto(url, { waitUntil: 'domcontentloaded' }); };
  const results = {};
  const check = (name, ok) => { results[name] = ok ? 'ok' : 'FAIL'; };
  const asked = () => p.evaluate(() => !document.getElementById('over').hidden && document.getElementById('dialog').dataset.phase === 'resume');
  const run = () => p.evaluate(() => JSON.parse(localStorage.getItem('die-or-fall-run')));
  const state = () => p.evaluate(() => JSON.stringify({ ...S, notice: '' }));
  const coach = () => p.evaluate(() => !document.getElementById('coach').hidden);

  await open();
  check('처음에는 튜토리얼, 묻지 않음', await coach() && !(await asked()));
  check('튜토리얼 판은 저장 안 함', !(await run())?.tutorial);
  await p.click('#coachSkip');
  await p.reload({ waitUntil: 'domcontentloaded' });
  const phase = () => p.evaluate(() => document.getElementById('over').hidden ? '' : document.getElementById('dialog').dataset.phase);
  check('시작만 한 판은 묻지 않음', !(await asked()));
  check('새 판은 직업 선택부터', await phase() === 'job');
  await p.keyboard.press('Space'); await p.waitForTimeout(2000);
  check('고르기 전에는 입력 없음', await p.evaluate(() => !S.rolled && S.turn === 1));
  await p.click('[data-job="giant"]');
  check('거인 선택', await phase() === '' && await p.evaluate(() => S.job === 'giant' && S.hp === 20 && !S.fresh));

  await p.evaluate(() => { act(() => { S.floor = 12; newFloor(); S.zix = 321; S.hp = 7; S.items = ['bloodsword']; toggleEquip('bloodsword'); S.weapons.spear = 1; S.weapon = 'spear'; }); });
  await p.keyboard.press('Space');
  const before = await state();
  await p.reload({ waitUntil: 'domcontentloaded' });
  check('진행한 판은 물어봄', await asked());
  check('직업도 저장', (await run()).job === 'giant');
  await p.screenshot({ path: 'test/resume.png' });
  await p.keyboard.press('Enter'); await p.keyboard.press('KeyB'); await p.waitForTimeout(3500);
  check('묻는 동안 입력과 자동 종료 없음', await asked() && await p.evaluate(() => S.turn === 1));
  await p.click('[data-resume]');
  check('이어하기', !(await asked()) && await p.evaluate(() => document.getElementById('over').hidden));
  check('상태가 그대로', await state() === before);
  await p.locator('.cell:has(.step)').first().click();
  await p.keyboard.press('KeyZ');
  await p.keyboard.press('Enter');
  check('이어한 뒤 진행', await p.evaluate(() => S.turn === 2 && S.zix === 321));

  // 정비 화면에서 닫기
  await p.evaluate(() => { act(() => { S.kills = 8; S.hasKey = true; checkClear(); }); act(() => skipReward()); });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.click('[data-resume]');
  check('정비 화면에서 이어하기', await p.evaluate(() => S.phase === 'camp' && !!document.querySelector('[data-next]')));
  await p.click('[data-next]');
  check('다음 웨이브', await p.evaluate(() => S.floor === 13));

  // 튜토리얼 중에 닫아도 하던 판이 남는다
  await p.click('#learn'); await p.click('[data-tut="basic"]');
  await p.reload({ waitUntil: 'domcontentloaded' });
  check('튜토리얼 중에도 저장 유지', await asked() && (await run()).floor === 13);
  await p.click('#learn', { force: true }).catch(() => {}); await p.click('[data-tut="basic"]').catch(() => {});

  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.click('[data-restart]');
  check('새 게임', await p.evaluate(() => S.floor === 1 && S.zix === 0) && (await run()).floor === 1);
  await p.reload({ waitUntil: 'domcontentloaded' });
  check('새 게임 뒤에는 묻지 않음', !(await asked()));
  await p.click('[data-job="gambler"]');

  await p.evaluate(() => { act(() => { S.floor = 4; newFloor(); damagePlayer(999, 'x'); }); });
  check('쓰러지면 저장 삭제', (await run()) === null);
  await p.reload({ waitUntil: 'domcontentloaded' });
  check('쓰러진 뒤에는 묻지 않음', !(await asked()));
  await p.click('[data-job="adventurer"]');
  await p.evaluate(() => act(() => damagePlayer(999, 'x')));
  await p.click('[data-again]');
  check('다시 하면 직업 선택', await phase() === 'job' && await p.evaluate(() => S.hp === S.maxHp && S.floor === 1));

  for (const bad of ['{', JSON.stringify({ v: 7, floor: 9, phase: 'play' }), JSON.stringify({ v: 10, floor: 9, phase: 'play' })]) {
    await p.evaluate(t => { localStorage.setItem('die-or-fall-run', t); window.addEventListener('pagehide', () => localStorage.setItem('die-or-fall-run', t)); }, bad);
    await p.reload({ waitUntil: 'domcontentloaded' });
    check('깨진 저장은 새 게임 ' + bad.slice(0, 12), !(await asked()) && await p.evaluate(() => S.floor === 1 && playing()));
  }
  await p.setViewportSize({ width: 390, height: 800 });
  await p.click('[data-job="giant"]');
  await p.evaluate(() => { act(() => { S.floor = 3; newFloor(); }); });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.screenshot({ path: 'test/resume-phone.png' });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log({ errors, overflow, results });
  if (errors.length || overflow > 0 || Object.values(results).includes('FAIL')) process.exitCode = 1;
  await b.close();
  server.close();
})();
