// node test/auto.js : 자동 턴 종료가 맞는 때에만 동작하는지 확인
const { chromium } = require('playwright'); const path = require('path');
// file:// 주소는 헤드리스 크로미움에서 저장소가 가끔 비어 돌아오므로 로컬 서버로 연다
const serve = () => new Promise(done => {
  const s = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(require('fs').readFileSync(path.resolve(__dirname, '../index.html'))); });
  s.listen(0, () => done(s));
});
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 940, height: 860 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('tutorial-done', '1'); localStorage.setItem('intro-seen', '1'); });
  const server = await serve(), url = `http://localhost:${server.address().port}/`;
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  // 마지막 한 걸음만 남긴 상황을 만든다
  const setup = (opt = {}) => p.evaluate(o => { act(newGame); act(() => {
    S.enemies = []; S.player = 24; S.warn = []; S.key = 0; S.drops = [];
    spawn('chaser'); S.enemies[0].pos = o.near ? 26 : 48; S.supplies = o.supply ? ['bomb'] : [];
    S.rolled = true; S.dice = [1, 1]; S.steps = o.steps ?? 1; S.bonus = !!o.bonus; S.attacked = false; S.path = [snapshot()];
  }); }, opt);
  const turn = () => p.evaluate(() => S.turn);
  const counting = () => p.evaluate(() => document.getElementById('end').classList.contains('counting'));
  const results = {};
  const check = async (name, opt, after, expectAt) => {
    await setup(opt);
    if (after) await after();
    const seen = [];
    for (const [t, i] of [900, 2300, 4200].map((t, i, a) => [t - (a[i - 1] || 0), i])) { await p.waitForTimeout(t); seen.push(await turn() > 1); }
    results[name] = seen.join() === expectAt.join() ? 'ok' : `FAIL ${seen}`;
  };
  const walk = () => p.keyboard.press('ArrowLeft');
  await check('마지막 걸음 뒤 바로 넘김', {}, walk, [false, true, true]);
  await check('걸음이 남으면 대기', { steps: 2 }, walk, [false, false, false]);
  await check('공격할 적이 있으면 대기', { near: true, steps: 0 }, null, [false, false, false]);
  await check('한 번 더가 남으면 대기', { bonus: true }, walk, [false, false, false]);
  await check('보급품이 있으면 늦게 넘김', { supply: true }, walk, [false, false, true]);
  await check('Esc로 멈춤', {}, async () => { await walk(); await p.keyboard.press('Escape'); }, [false, false, false]);
  await check('멈춤 버튼', {}, async () => { await walk(); await p.click('#autohold'); }, [false, false, false]);
  await check('취소하면 멈춤', {}, async () => { await walk(); await p.keyboard.press('KeyZ'); }, [false, false, false]);
  await check('보급품을 겨누면 대기', { supply: true }, async () => { await walk(); await p.keyboard.press('Digit1'); }, [false, false, false]);
  await check('겨누기를 취소하면 다시 셈', { supply: true }, async () => { await walk(); await p.keyboard.press('Digit1'); await p.keyboard.press('Escape'); }, [false, false, true]);
  await setup(); await walk(); results['대기 표시'] = await counting() ? 'ok' : 'FAIL';
  await p.waitForTimeout(500); await p.screenshot({ path: 'test/auto.png' });
  await p.waitForTimeout(1500); results['넘긴 뒤 표시 제거'] = !(await counting()) && await turn() === 2 ? 'ok' : 'FAIL';
  await p.keyboard.press('KeyE');
  await check('끄면 대기', {}, walk, [false, false, false]);
  await p.reload({ waitUntil: 'domcontentloaded' });
  results['설정 저장'] = (await p.textContent('#auto')).includes('꺼짐') ? 'ok' : 'FAIL';
  await p.click('[data-resume]'); // 진행한 판이 있으면 이어하기를 묻는다
  await p.click('#auto'); await check('다시 켜면 동작', {}, walk, [false, true, true]);
  await p.setViewportSize({ width: 390, height: 844 });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log({ errors, overflow, results });
  await b.close();
  server.close();
})();
