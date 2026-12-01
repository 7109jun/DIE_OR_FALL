// node test/ending.js : 50웨이브의 엔딩, 무한 모드와 끝내기, 저장
const { chromium } = require('playwright'); const path = require('path');
const serve = () => new Promise(done => {
  const s = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(require('fs').readFileSync(path.resolve(__dirname, '../index.html'))); });
  s.listen(0, () => done(s));
});
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [], results = {};
  const check = (name, ok) => { results[name] = ok ? 'ok' : 'FAIL'; if (process.env.V) console.log(name, results[name]); };
  const server = await serve(), url = `http://localhost:${server.address().port}/`;
  const p = await b.newPage({ viewport: { width: 940, height: 760 } });
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('intro-seen', '1'); localStorage.setItem('tutorial-done', '1'); localStorage.setItem('auto-end', 'off'); });
  const open = () => p.goto(url, { waitUntil: 'domcontentloaded' });
  const view = () => p.evaluate(() => ({ phase: S.phase, floor: S.floor, endless: !!S.endless, intro: Intro.active(), page: document.getElementById('introPage').textContent,
    text: document.getElementById('introTyped').textContent + document.getElementById('introRest').textContent, button: document.getElementById('introNext').textContent,
    over: !document.getElementById('over').hidden, title: document.querySelector('#dialog h2')?.textContent || '', saved: !!localStorage.getItem('die-or-fall-run'), track: SFX.status().track || null }));
  const waitIntro = () => p.waitForFunction(() => Intro.active(), null, { timeout: 8000 }).then(() => true, () => false);
  // 50웨이브에서 체력 1인 그림자왕을 옆에 두고 칸을 눌러 쓰러뜨린다
  const lastBlow = async () => {
    await p.evaluate(() => { newGame(); S.floor = 50; newFloor(); const k = S.enemies[0]; k.hp = 1; S.player = 24; S.path = [snapshot()]; S.pillars = []; k.pos = 25; render(); renderOverlay(); });
    await p.locator('.cell').nth(25).click();
  };

  await open();
  await p.click('[data-job]');
  await lastBlow();
  check('쓰러뜨리면 엔딩 단계', (await view()).phase === 'ending');
  check('엔딩 장면이 뜸', await waitIntro());
  let v = await view();
  check('첫 장면', v.page === '1 / 5' && v.text === '그렇게 용사와 그림자 종족의 전쟁으로');
  const playingAt = sec => p.waitForFunction(s => SFX.position() !== null && Math.abs(SFX.status().offset - s) < .01, sec, { timeout: 15000 }).then(() => true, () => false);
  check('엔딩곡은 처음부터', await playingAt(0) && (await view()).track === 'ending');
  const texts = [v.text];
  for (let i = 0; i < 4; i++) { await p.click('#introNext'); if ((await view()).page === `${i + 1} / 5`) await p.click('#introNext'); texts.push((await view()).text); }
  check('엔딩 글', texts.join('|') === '그렇게 용사와 그림자 종족의 전쟁으로|용사가 승리해 그림자 종족은 봉인되었다.|그리고 그 용사의 정체는 밝혀지지 않았지만|전설로 남았다.|끝');
  v = await view();
  check('마지막 장면', v.page === '5 / 5' && v.button === '선택하기 (Space)');
  await p.waitForFunction(() => document.getElementById('introTyped').textContent === '끝');
  await p.click('#introNext');
  v = await view();
  check('선택 화면', !v.intro && v.over && v.phase === 'ending' && v.title === '그림자 종족을 봉인했습니다' && v.saved);
  check('고를 때는 본곡', await p.waitForFunction(() => SFX.status().track === 'main', null, { timeout: 15000 }).then(() => true, () => false));
  await p.click('[data-endless]');
  check('뜨자마자 누른 것은 무시', (await view()).phase === 'ending');
  await p.keyboard.press('Space'); await p.keyboard.press('Enter');
  check('단축키는 선택하지 않음', (await view()).phase === 'ending');

  // 선택 화면에서 새로고침: 이어하기를 누르면 엔딩부터
  await open();
  v = await view();
  check('이어하기 안내', v.over && await p.evaluate(() => document.querySelector('#dialog').textContent.includes('50웨이브 돌파, 엔딩')));
  await p.click('[data-resume]');
  check('이어하면 엔딩', await waitIntro() && (await view()).page === '1 / 5');
  check('이어한 엔딩에도 곡', await playingAt(0));
  // 가만히 두면 곡의 4마디마다 넘어간다
  check('곡에 맞춰 넘어감', await p.waitForFunction(() => document.getElementById('introPage').textContent === '2 / 5', null, { timeout: 13000 }).then(() => true, () => false)
    && await p.evaluate(() => SFX.position() >= 9.6 && SFX.position() < 10.2));
  await p.keyboard.press('Escape');
  v = await view();
  check('건너뛰면 선택 화면', !v.intro && v.title === '그림자 종족을 봉인했습니다');
  await p.click('[data-replay]');
  check('다시 보기', (await view()).intro);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  await p.screenshot({ path: 'test/ending-choice.png' });
  await p.click('[data-endless]');
  v = await view();
  check('무한 모드는 보상', v.phase === 'reward' && v.endless && v.title === '50웨이브 돌파');
  await p.click('[data-skip]'); await p.click('[data-next]');
  v = await view();
  check('51웨이브', v.floor === 51 && v.phase === 'play' && await p.evaluate(() => document.getElementById('hud').textContent.includes('51 무한')));
  await open();
  await p.click('[data-resume]');
  check('무한 모드도 저장됨', (await view()).endless && (await view()).floor === 51 && !(await view()).intro);

  // 끝내기
  await lastBlow(); await waitIntro(); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  await p.click('[data-finish]');
  v = await view();
  check('끝내기', v.phase === 'done' && v.title === '끝' && !v.saved);
  await p.screenshot({ path: 'test/ending-done.png' });
  await p.click('[data-replay]');
  check('끝난 뒤 다시 보기', (await view()).intro);
  for (let i = 0; i < 12 && (await view()).intro; i++) await p.click('#introNext');
  check('닫으면 끝 화면', (await view()).title === '끝');
  await p.click('[data-again]');
  check('새 게임', (await view()).title === '직업 선택');
  await open();
  check('끝낸 판은 이어하지 않음', (await view()).title === '직업 선택');
  check('인트로 기록과 별개', await p.evaluate(() => { localStorage.removeItem('intro-seen'); Intro.ending(() => {}); Intro.skip(); return localStorage.getItem('intro-seen') === null; }));

  // 그림: 모든 장면이 두 색이고 서로 다름. 화면에 넘치지 않음
  await p.evaluate(() => Intro.ending(() => {}));
  const art = await p.evaluate(() => {
    const out = [];
    for (let i = 0; i < Intro.endingCount; i++) for (const t of [0, 24, 60]) {
      Intro.show(i, t);
      const data = document.getElementById('introArt').getContext('2d').getImageData(0, 0, 128, 80).data, colors = new Set();
      let hash = 0;
      for (let k = 0; k < data.length; k += 4) { colors.add(`${data[k]},${data[k + 1]},${data[k + 2]}`); hash = (hash * 31 + data[k]) >>> 0; }
      out.push({ n: colors.size, hash });
    }
    return out;
  });
  check('두 가지 색만', art.every(a => a.n === 2));
  check('장면과 시간마다 다른 그림', new Set(art.map(a => a.hash)).size === art.length);
  for (const [name, size] of [['pc', { width: 940, height: 760 }], ['phone', { width: 390, height: 740 }], ['wide', { width: 740, height: 360 }]]) {
    await p.setViewportSize(size);
    for (let i = 0; i < 5; i++) { await p.evaluate(k => Intro.show(k, 40), i); await p.screenshot({ path: `test/ending-${name}-${i + 1}.png` }); }
    check(`${name} 화면에 넘침 없음`, await p.evaluate(() => { const el = document.getElementById('intro'), r = document.getElementById('introNext').getBoundingClientRect();
      return el.scrollWidth <= el.clientWidth && r.bottom <= innerHeight && r.right <= innerWidth; }));
  }
  console.log({ errors, results });
  await b.close(); server.close();
})();
