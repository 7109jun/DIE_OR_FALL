// node test/intro.js : 처음 방문의 시작 화면과 인트로, 곡에 맞춘 진행, 넘기기와 건너뛰기, 다시 보기, 두 가지 색
const { chromium } = require('playwright'); const path = require('path');
// file:// 주소는 헤드리스 크로미움에서 저장소가 가끔 비어 돌아오므로 로컬 서버로 연다
const serve = () => new Promise(done => {
  const s = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(require('fs').readFileSync(path.resolve(__dirname, '../index.html'))); });
  s.listen(0, () => done(s));
});
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const visitor = async () => { const page = await b.newPage({ viewport: { width: 940, height: 760 } }); page.on('pageerror', e => errors.push(e.message)); return page; };
  let p = await visitor();
  const server = await serve(), url = `http://localhost:${server.address().port}/`;
  const results = {};
  const check = (name, ok) => { results[name] = ok ? 'ok' : 'FAIL'; };
  const open = () => p.goto(url, { waitUntil: 'domcontentloaded' });
  const view = () => p.evaluate(() => ({ on: Intro.active(), page: document.getElementById('introPage').textContent,
    typed: document.getElementById('introTyped').textContent, rest: document.getElementById('introRest').textContent,
    button: document.getElementById('introNext').textContent, coach: !document.getElementById('coach').hidden, track: SFX.status().track || null, offset: SFX.status().offset, at: SFX.position() }));
  const playingStory = () => p.waitForFunction(() => SFX.position() !== null, null, { timeout: 15000 }).then(() => true, () => false);
  const onPage = (text, timeout) => p.waitForFunction(t => document.getElementById('introPage').textContent === t, text, { timeout }).then(() => true, () => false);

  await open();
  let v = await view();
  check('처음 방문에 시작 화면', v.on && v.page === '무너지는 던전' && v.typed === 'Die or Fall' && v.button === '시작 (Space)' && !v.coach);
  await p.waitForTimeout(5500);
  check('누르기 전에는 시작 화면에 머묾', (await view()).page === '무너지는 던전' && (await view()).track === null);
  await p.screenshot({ path: 'test/intro-gate.png' });
  await p.click('#introNext');
  check('누르면 인트로곡이 처음부터', await playingStory() && (await view()).offset === 0 && (await view()).track === 'story');
  await p.waitForTimeout(500);
  const typing = await view();
  check('글자가 차례로 나옴', typing.typed.length > 0 && typing.rest.length > 0);
  await p.keyboard.press('KeyE'); await p.keyboard.press('KeyB');
  check('게임 입력은 막힘', await p.evaluate(() => !S.rolled && localStorage.getItem('auto-end') === null && document.getElementById('over').hidden === false));
  await p.keyboard.press('ArrowRight');
  v = await view();
  check('누르면 글을 마저 보여 줌', v.page === '1 / 6' && v.rest === '' && v.typed === '옛날 옛적, 그림자 종족과 인간이 살고 있었다.');
  await p.keyboard.press('ArrowRight');
  check('다음 장면', (await view()).page === '2 / 6');
  await playingStory();
  v = await view();
  check('넘기면 곡도 그 장면으로', Math.abs(v.offset - 9.6) < .01);
  await p.waitForTimeout(7000);
  check('장면은 곡을 기다림', (await view()).page === '2 / 6');
  const moved = await onPage('3 / 6', 5000);
  v = await view();
  check('4마디마다 넘어감', moved && v.at >= 19.2 && v.at < 19.8 && Math.abs(v.offset - 9.6) < .01);
  // 끄고 켜도 곡과 어긋나지 않음
  await p.keyboard.press('KeyK'); await p.waitForTimeout(300); await p.keyboard.press('KeyK');
  check('음악을 끄고 켜도 이어짐', (await view()).page === '3 / 6' && (await view()).at > 19.2);
  for (let i = 0; i < 12 && (await view()).page !== '6 / 6'; i++) await p.click('#introNext');
  await playingStory();
  v = await view();
  check('마지막 장면', v.page === '6 / 6' && v.button === '시작 (Space)' && Math.abs(v.offset - 48) < .01);
  if (v.rest !== '') await p.click('#intro canvas');
  await p.waitForTimeout(11000);
  check('마지막 장면은 머묾', (await view()).on);
  await p.focus('#introNext'); await p.keyboard.press('Space');
  await p.waitForTimeout(300);
  v = await view();
  check('끝나면 튜토리얼', !v.on && v.coach);
  check('본곡 시작', await p.waitForFunction(() => SFX.status().track === 'main', null, { timeout: 15000 }).then(() => true, () => false));

  await open();
  check('다시 열면 인트로 없음', !(await view()).on);
  await p.click('#coachSkip');
  await p.click('[data-job]');
  await p.waitForFunction(() => SFX.status().track === 'main', null, { timeout: 15000 });
  await p.click('#story');
  v = await view();
  check('단추로 다시 보기', v.on && v.page === '1 / 6');
  check('다시 보면 시작 화면 없이 곡부터', await playingStory() && (await view()).offset === 0);
  await p.waitForTimeout(3500);
  check('그동안 게임은 그대로', await p.evaluate(() => S.turn === 1 && !S.rolled));
  await p.keyboard.press('Escape');
  check('Esc로 건너뛰고 노래 이어짐', !(await view()).on && await p.waitForFunction(() => SFX.status().track === 'main', null, { timeout: 15000 }).then(() => true, () => false));
  await p.keyboard.press('Space');
  check('닫은 뒤 게임 입력', await p.evaluate(() => S.rolled));

  // 처음 방문에서 바로 건너뛰기
  await p.close(); p = await visitor(); await open();
  await p.click('#introSkip');
  v = await view();
  check('건너뛰기', !v.on && v.coach && await p.evaluate(() => localStorage.getItem('intro-seen') === '1'));

  // 음악을 끈 사람: 글이 나온 뒤 저절로 넘어가고, 도중에 켜면 그 장면의 자리부터
  await p.evaluate(() => { SFX.set({ music: false }); });
  await open(); await p.click('[data-job]').catch(() => {});
  await p.evaluate(() => Intro.start(() => {}, '닫기'));
  const began = Date.now();
  check('음악을 끄면 빨리 넘어감', await onPage('2 / 6', 8000) && Date.now() - began < 7000);
  await p.mouse.click(5, 300); // 글을 마저 보이거나 다음 장면으로
  const page = Number((await view()).page[0]);
  await p.keyboard.press('KeyK');
  await playingStory();
  v = await view();
  check('도중에 켜면 그 장면부터', v.offset >= (page - 1) * 9.6 - .01 && v.offset < page * 9.6);
  await p.keyboard.press('Escape');
  check('닫으면 본곡', await p.waitForFunction(() => SFX.status().track === 'main', null, { timeout: 15000 }).then(() => true, () => false));

  // 그림: 모든 장면이 두 색이고 서로 다름
  await p.click('#story');
  const art = await p.evaluate(() => {
    const out = [];
    for (let i = 0; i < Intro.count; i++) for (const t of [0, 20, 60]) {
      Intro.show(i, t);
      const data = document.getElementById('introArt').getContext('2d').getImageData(0, 0, 128, 80).data, colors = {};
      let hash = 0;
      for (let k = 0; k < data.length; k += 4) { const c = `${data[k]},${data[k + 1]},${data[k + 2]}`; colors[c] = (colors[c] || 0) + 1; hash = (hash * 31 + data[k]) >>> 0; }
      out.push({ n: Object.keys(colors).length, hash });
    }
    return out;
  });
  check('두 가지 색만', art.every(a => a.n === 2));
  check('장면과 시간마다 다른 그림', new Set(art.map(a => a.hash)).size === art.length);
  for (const [name, size] of [['pc', { width: 940, height: 760 }], ['phone', { width: 390, height: 740 }], ['wide', { width: 740, height: 360 }]]) {
    await p.setViewportSize(size);
    for (let i = 0; i < 6; i++) {
      await p.evaluate(k => Intro.show(k, [30, 30, 60, 38, 22, 58][k]), i);
      await p.screenshot({ path: `test/intro-${name}-${i + 1}.png` });
    }
    check(`${name} 화면에 넘침 없음`, await p.evaluate(() => { const el = document.getElementById('intro'), r = document.getElementById('introNext').getBoundingClientRect();
      return el.scrollWidth <= el.clientWidth && r.bottom <= innerHeight && r.right <= innerWidth; }));
  }

  // 움직임 줄이기: 글이 바로 보이고 그림이 멈춰 있음
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.keyboard.press('Escape'); await p.click('#story');
  const a = await p.evaluate(() => document.getElementById('introArt').toDataURL());
  await p.waitForTimeout(600);
  check('움직임 줄이기', (await view()).rest === '' && a === await p.evaluate(() => document.getElementById('introArt').toDataURL()));
  console.log({ errors, results });
  await b.close(); server.close();
})();
