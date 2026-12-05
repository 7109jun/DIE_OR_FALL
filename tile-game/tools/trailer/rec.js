const { stage, chromium, scene, cap, DIR } = require('./lib.js');
const only = process.argv[2];
const PLAY = () => { localStorage.setItem('intro-seen', '1'); localStorage.setItem('tutorial-done', '1'); localStorage.setItem('auto-end', 'off'); localStorage.setItem('sfx', 'off'); };
const NEW = job => p => p.evaluate(j => { newGame(j); render(); renderOverlay(); }, job);
const cellClick = (p, i) => p.locator('.cell').nth(i).click({ timeout: 3000 }).catch(() => {});
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const run = (name, init, fn) => (!only || only === name) ? scene(b, name, init, fn) : null;

  // A. 인트로 컷신
  await run('A', () => { localStorage.setItem('tutorial-done', '1'); }, async p => {
    p.mark();
    await wait(p, 2200);                       // 제목 화면
    await p.keyboard.press('Space');
    for (let k = 0; k < 6; k++) {
      await p.waitForFunction(() => document.getElementById('introRest').textContent === '' || !Intro.active(), null, { timeout: 15000 }).catch(() => {});
      if (!(await p.evaluate(() => Intro.active()))) break;
      await wait(p, 1500);
      await p.keyboard.press('Space');
      await wait(p, 300);
    }
  });

  // B. 바닥이 무너진다
  await run('B', PLAY, async p => {
    await p.click('[data-job="adventurer"]'); await stage(p);
    await p.evaluate(() => { spawn('chaser'); spawn('chaser'); spawn('archer'); render(); });
    await cap(p, '한 칸이 생사를 가른다');
    p.mark();
    await wait(p, 600);
    await p.keyboard.press('Space'); await wait(p, 900);
    for (let k = 0; k < 2; k++) {
      const to = await p.evaluate(() => legalSteps()[0]);
      if (to !== undefined) await cellClick(p, to);
      await wait(p, 650);
    }
    await p.evaluate(() => { const free = all().filter(i => S.tiles[i] > 0 && i !== S.player && !enemyAt(i)); S.warn = free.sort(() => Math.random() - .5).slice(0, 10); render(); });
    await cap(p, '바닥이 무너진다');
    await wait(p, 900);
    await p.keyboard.press('Enter'); await wait(p, 1800);
    await p.keyboard.press('Space'); await wait(p, 700);
    const to = await p.evaluate(() => legalSteps()[0]);
    if (to !== undefined) await cellClick(p, to);
    await wait(p, 1200);
  });

  // C. 직업 장면
  await run('C', PLAY, async p => {
    await p.click('[data-job="spiderman"]'); await stage(p);
    await cap(p, '13개의 직업', 'top');
    await p.evaluate(() => { spawn('heavy'); spawn('chaser'); spawn('chaser'); render(); });
    await cap(p, '거미인간 - 거미줄로 날아가고 묶는다');
    p.mark();
    await wait(p, 500); await p.keyboard.press('Space'); await wait(p, 700);
    await p.click('#wshot'); await wait(p, 400);
    const t = await p.evaluate(() => webTargets()); await cellClick(p, t[t.length - 1]); await wait(p, 900);
    await p.click('#wnet').catch(() => {}); await wait(p, 300);
    const f = await p.evaluate(() => netFoes().map(e => e.pos)); if (f.length) await cellClick(p, f[0]);
    await wait(p, 1200);
    await NEW('summoner')(p);
    await p.evaluate(() => { spawn('heavy'); spawn('chaser'); render(); });
    await cap(p, '소환사 - 하수인 군단');
    await wait(p, 500);
    for (const id of ['#sumsoldier', '#sumarcher', '#sumgolem', '#sumbat']) { await p.click(id).catch(() => {}); await wait(p, 450); }
    await p.keyboard.press('Space'); await wait(p, 500); await p.keyboard.press('Enter'); await wait(p, 1500);
    await NEW('creditor')(p);
    await p.evaluate(() => { S.zix = 400; spawn('chaser'); spawn('heavy'); render(); });
    await cap(p, '채권자 - 주식과 보호막');
    await wait(p, 500);
    await p.click('#sbuya').catch(() => {}); await wait(p, 400); await p.click('#cshield').catch(() => {}); await wait(p, 400);
    await p.keyboard.press('Space'); await wait(p, 600);
    const to = await p.evaluate(() => legalSteps()[0]); if (to !== undefined) await cellClick(p, to);
    await wait(p, 900); await p.keyboard.press('Enter'); await wait(p, 1500);
  });

  // D. 그림자왕
  await run('D', PLAY, async p => {
    await p.click('[data-job="adventurer"]'); await stage(p);
    await p.evaluate(() => { newGame('wizard'); S.floor = 50; newFloor(); S.maxHp = S.hp = 99; render(); renderOverlay(); });
    await cap(p, '그림자왕이 깨어난다');
    p.mark();
    await wait(p, 1500);
    for (let k = 0; k < 4; k++) {
      await p.keyboard.press('Space'); await wait(p, 600);
      const to = await p.evaluate(() => legalSteps()[0]); if (to !== undefined) await cellClick(p, to);
      await wait(p, 600); await p.keyboard.press('Enter'); await wait(p, 1500);
    }
  });

  // E. 마지막 카드
  await run('E', PLAY, async p => {
    await p.click('[data-job="adventurer"]');
    await p.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<div id="endcard" style="position:fixed;inset:0;background:#ffcd1c;color:#0e0d08;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;z-index:99999;font-family:'Noto Sans CJK KR','Noto Sans CJK SC',sans-serif;animation:ec 1s steps(6) both">
        <style>@keyframes ec{from{opacity:0}to{opacity:1}} #endcard svg,#endcard img,#endcard canvas{width:100%;height:100%;image-rendering:pixelated}</style>
        <div style="display:flex;gap:26px;margin-bottom:6px">${['player', 'spiderman', 'summoner', 'creditor', 'shadow'].map(n => `<div style="width:100px;height:100px">${sprite(n, '')}</div>`).join('')}</div>
        <div style="font-size:132px;font-weight:900;letter-spacing:6px;line-height:1">DIE OR FALL</div>
        <div style="font-size:52px;font-weight:900">무너지는 던전</div>
        <div style="font-size:30px;margin-top:10px;font-weight:700">한 칸이 생사를 가른다</div>
        <div style="font-size:26px;margin-top:18px;border-top:4px solid #0e0d08;padding-top:14px;font-weight:700">7109jun.github.io/DIE_OR_FALL</div></div>`);
    });
    p.mark();
    await wait(p, 5200);
  });
  await b.close();
})();
