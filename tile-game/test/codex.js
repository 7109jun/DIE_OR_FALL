// node test/codex.js : 도감의 기록, 잠긴 항목, 열고 닫기, 저장
const { chromium } = require('playwright'); const path = require('path');
const serve = () => new Promise(done => {
  const s = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(require('fs').readFileSync(path.resolve(__dirname, '../index.html'))); });
  s.listen(0, () => done(s));
});
(async () => {
  const b = await chromium.launch();
  const errors = [], results = {};
  const check = (name, ok) => { results[name] = ok ? 'ok' : 'FAIL'; };
  const server = await serve(), url = `http://localhost:${server.address().port}/`;
  const p = await b.newPage({ viewport: { width: 940, height: 760 } });
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('intro-seen', '1'); localStorage.setItem('auto-end', 'off'); });
  const open = () => p.goto(url, { waitUntil: 'domcontentloaded' });
  const found = () => p.evaluate(() => Codex.found().sort());
  const view = () => p.evaluate(() => ({ on: Codex.active(), count: document.getElementById('codexCount').textContent,
    tab: document.querySelector('#codexTabs [aria-selected="true"]')?.textContent, all: document.querySelectorAll('#codexList li').length,
    locked: document.querySelectorAll('#codexList li.locked').length }));

  // 튜토리얼과 직업 선택 전에는 기록하지 않음
  await open();
  check('튜토리얼은 기록 안 함', await p.evaluate(() => Tutorial.active() && Codex.found().length === 0));
  await p.click('#coachSkip');
  check('직업 선택 전에는 기록 안 함', (await found()).length === 0);
  await p.click('[data-codex]');
  let v = await view();
  check('직업 선택에서 열기', v.on && v.count.startsWith('0/') && v.all > 0 && v.locked === v.all);
  check('잠긴 항목은 이름을 숨김', await p.evaluate(() => [...document.querySelectorAll('#codexList li')].every(li => li.querySelector('strong').textContent === '???' && !li.querySelector('small'))));
  await p.keyboard.press('Escape');
  check('Esc로 닫기', !(await view()).on && await p.evaluate(() => !document.getElementById('over').hidden));

  await p.click('[data-job="adventurer"]');
  let list = await found();
  const now = await p.evaluate(() => S.enemies.map(e => `enemy:${e.type}`));
  check('만난 적, 검, 구역 기록', now.every(k => list.includes(k)) && list.includes('weapon:dagger') && list.includes('zone:basic'));
  check('못 만난 것은 없음', !list.includes('enemy:shadow') && !list.includes('weapon:longsword') && list.every(k => !k.startsWith('item:')));

  // 얻은 장비, 보급품, 타일, 새 적
  await p.evaluate(() => { S.items = ['vamp', 'burger']; S.supplies = ['bomb']; S.sidearms = ['pistol']; S.weapons.bow = 1; S.floor = 12; render(); });
  list = await found();
  check('장비와 보급품', ['item:vamp', 'item:burger', 'supply:bomb', 'side:pistol', 'weapon:bow', 'weapon:ubow'].every(k => list.includes(k)) && !list.includes('weapon:gun'));
  await p.evaluate(() => { newGame('gambler'); S.floor = 12; newFloor(); render(); });
  list = await found();
  check('도박사의 눈, 팩토리와 타일', ['item:eye', 'zone:factory', 'tile:belt', 'tile:barrel', 'enemy:engineer'].every(k => list.includes(k)));
  // 어둠 속의 적은 보이기 전까지 기록하지 않음
  await p.evaluate(() => { newGame(); S.floor = 42; newFloor(); S.enemies = []; addEnemy('bomber', 0); S.player = 48; S.path = [snapshot()]; render(); });
  check('어둠 속은 기록 안 함', !(await found()).includes('enemy:bomber'));
  await p.evaluate(() => { S.player = 1; render(); });
  check('보이면 기록', (await found()).includes('enemy:bomber'));

  // 화면
  const before = await found();
  await p.keyboard.press('KeyI');
  v = await view();
  check('I로 열기', v.on && v.count.startsWith(`${before.length}/`));
  const turn = await p.evaluate(() => JSON.stringify([S.turn, S.rolled, S.player]));
  await p.keyboard.press('Space'); await p.keyboard.press('KeyB'); await p.keyboard.press('ArrowRight');
  check('열린 동안 게임 입력은 막힘', await p.evaluate(() => JSON.stringify([S.turn, S.rolled, S.player])) === turn);
  await p.keyboard.press('KeyI');
  check('I로 닫기', !(await view()).on);
  await p.click('#dex');
  const tabs = await p.evaluate(() => Codex.tabs);
  let all = 0, known = 0;
  for (let k = 0; k < tabs.length; k++) {
    await p.click(`[data-tab="${k}"]`);
    v = await view(); all += v.all; known += v.all - v.locked;
    check(`${tabs[k]} 탭`, v.tab.startsWith(tabs[k]) && v.tab.endsWith(`${v.all - v.locked}/${v.all}`));
  }
  check('합계', all === await p.evaluate(() => Codex.total) && known === before.length);
  await p.click('#codexClose');
  check('단추로 닫기', !(await view()).on);

  // 새로고침과 새 판에도 남음
  await open();
  check('새로고침 뒤에도 남음', JSON.stringify(await found()) === JSON.stringify(before));
  await p.click('[data-restart]'); await p.click('[data-job="giant"]');
  check('새 판에도 남음', await p.evaluate(keys => keys.every(k => Codex.found().includes(k)), before));
  // 망가진 저장이 있어도 열림
  await p.evaluate(() => { localStorage.setItem('die-or-fall-codex', '{oops'); });
  await open();
  check('망가진 기록', await p.evaluate(() => Array.isArray(Codex.found())));

  // 쓰러진 화면에서도 열림
  await p.click('[data-job]');
  await p.evaluate(() => { damagePlayer(999, '검사', true); render(); renderOverlay(); });
  await p.click('[data-codex]');
  check('쓰러진 화면에서 열기', (await view()).on);
  await p.keyboard.press('Escape');

  // 모든 항목을 채운 모습: 그림이 빠진 항목과 화면 넘침이 없는지
  await p.evaluate(() => {
    const keys = [...Object.keys(TYPES).map(k => `enemy:${k}`), ...Object.values(WEAPONS).flatMap(w => w.tiers.map(t => `weapon:${t.icon}`)), ...Object.keys(SIDEARMS).map(k => `side:${k}`),
      ...Object.keys(ITEMS).map(k => `item:${k}`), ...Object.keys(SUPPLIES).map(k => `supply:${k}`), ...Object.keys(TILES).map(k => `tile:${k}`), ...ZONES.map(z => `zone:${z.id}`)];
    localStorage.setItem('die-or-fall-codex', JSON.stringify(keys));
  });
  await open();
  await p.keyboard.press('KeyI');
  check('전부 기록', await p.evaluate(() => document.getElementById('codexCount').textContent === `${Codex.total}/${Codex.total}`));
  for (const [name, size] of [['pc', { width: 940, height: 760 }], ['phone', { width: 390, height: 740 }]]) {
    await p.setViewportSize(size);
    let fine = true;
    for (let k = 0; k < tabs.length; k++) {
      await p.click(`[data-tab="${k}"]`);
      fine = fine && await p.evaluate(() => { const el = document.getElementById('codex');
        return el.scrollWidth <= el.clientWidth && [...document.querySelectorAll('#codexList li')].every(li => { const a = li.firstElementChild; return a.getBoundingClientRect().width > 40 && (a.tagName !== 'svg' || a.innerHTML.length > 0) && !li.textContent.includes('undefined'); }); });
      await p.screenshot({ path: `test/codex-${name}-${k + 1}.png` });
    }
    check(`${name} 화면`, fine);
  }
  await p.evaluate(() => localStorage.removeItem('die-or-fall-codex'));
  await open(); await p.keyboard.press('KeyI');
  await p.screenshot({ path: 'test/codex-locked.png' });
  await p.click('[data-tab="6"]');
  await p.screenshot({ path: 'test/codex-locked-land.png' });
  console.log({ errors, results });
  await b.close(); server.close();
})();
