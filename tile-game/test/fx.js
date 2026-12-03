// node test/fx.js : 모든 효과음과 연출이 오류 없이 재생되는지 확인
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 940, height: 860 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('tutorial-done', '1'); localStorage.setItem('intro-seen', '1'); }); p.on('console', m => m.type() === 'error' && !/fonts|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'domcontentloaded' });
  const src = fs.readFileSync(path.join(__dirname, '../src/fx.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../src/ui.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../src/game.js'), 'utf8');
  // 효과음: 이름 누락과 무음 검사
  const audio = await p.evaluate(async () => {
    const ctx = new OfflineAudioContext(1, 22050, 22050), silent = [];
    for (const [name, uri] of Object.entries(SOUND_DATA)) {
      const bytes = Uint8Array.from(atob(uri.split(',')[1]), c => c.charCodeAt(0)).buffer;
      const buf = await ctx.decodeAudioData(bytes);
      if (!buf.getChannelData(0).some(v => Math.abs(v) > .3)) silent.push(name);
    }
    return { count: Object.keys(SOUND_DATA).length, silent };
  });
  const used = new Set([...src.matchAll(/SFX\.play\('(\w+)'|sound: '(\w+)'/g)].map(m => m[1] || m[2]));
  [...fs.readFileSync(path.join(__dirname, '../src/fx.js'), 'utf8').matchAll(/\['(\w+)', '\w+'\]/g)].forEach(m => used.add(m[1]));
  const missing = [...used].filter(n => !fs.existsSync(path.join(__dirname, '../sounds', n + '.wav')));
  // 연출: 모든 이벤트 종류가 처리되는지, 끝난 뒤 정리되는지
  const emitted = [...new Set([...src.matchAll(/emit\('(\w+)'/g)].map(m => m[1]))];
  // 배경음악: 풀리는지, 반복 구간의 처음과 끝이 이어지는지
  const tracks = await p.evaluate(async () => {
    const out = {};
    for (const [name, song] of Object.entries(MUSIC)) {
      const ctx = new OfflineAudioContext(2, 44100, 44100);
      const bytes = Uint8Array.from(atob(MUSIC_DATA[name].split(',')[1]), c => c.charCodeAt(0)).buffer;
      const buf = await ctx.decodeAudioData(bytes), x = buf.getChannelData(0), sr = buf.sampleRate;
      if (song.once) { out[name] = { duration: +buf.duration.toFixed(3), scenes: buf.duration >= 57.6 }; continue; } // 인트로곡은 반복하지 않는다
      const a = Math.round(song.loopStart * sr), b = Math.round(song.loopEnd * sr);
      let diff = 0, power = 0;
      for (let i = -2000; i < 2000; i++) { diff += (x[a + i] - x[b + i]) ** 2; power += x[a + i] ** 2; }
      out[name] = { duration: +buf.duration.toFixed(3), inside: b < x.length, mismatch: +Math.sqrt(diff / power).toFixed(3), step: +Math.abs(x[b - 1] - x[a]).toFixed(3) };
    }
    return out;
  });
  await p.mouse.click(5, 5);
  await p.waitForFunction(() => SFX.status().playing, null, { timeout: 15000 });
  const music = { started: await p.evaluate(() => SFX.status()) };
  await p.keyboard.press('KeyK');
  music.off = await p.evaluate(() => [SFX.status().gain, document.getElementById('music').textContent, JSON.parse(localStorage.getItem('sfx')).music]);
  await p.evaluate(() => document.getElementById('music').click()); // 직업 선택 창이 덮고 있다
  await p.evaluate(() => { const v = document.getElementById('musicVolume'); v.value = 30; v.dispatchEvent(new Event('input')); });
  music.on = await p.evaluate(() => [+SFX.status().gain.toFixed(3), +SFX.prefs.volume]);
  // 장면에 따라 곡이 바뀌는지
  const scenes = {};
  const expect = async (label, name, fn) => {
    if (fn) await p.evaluate(fn);
    await p.waitForFunction(n => SFX.status().track === n, name, { timeout: 15000 }).catch(() => {});
    const s = await p.evaluate(() => [SFX.status().track, SFX.status().offset, document.getElementById('track').textContent]);
    const title = await p.evaluate(n => MUSIC[n].title, name);
    scenes[label] = s[0] === name && s[2] === title ? 'ok' : s;
    return s[1];
  };
  await expect('직업 선택', 'main');
  await expect('1웨이브', 'main', () => act(() => { newGame(); }));
  await p.waitForTimeout(1500);
  await expect('상점 없는 정비', 'main', () => { act(() => { S.floor = 1; S.phase = 'camp'; }); });
  await expect('상점', 'shop', () => { act(() => { S.floor = CFG.shopEvery; S.phase = 'camp'; }); });
  await expect('암시장', 'shop', () => document.querySelector('[data-darkopen]').click());
  const back = await expect('다음 웨이브', 'main', () => { act(() => { darkOpen = false; S.floor = 6; nextWave(); }); });
  scenes['본곡 이어짐'] = back > 2 ? 'ok' : back;
  await expect('그림자왕전', 'boss', () => { act(() => { S.floor = 24; S.phase = 'camp'; nextWave(); }); });
  scenes['보스곡은 처음부터'] = (await p.evaluate(() => [S.arena, SFX.status().offset])).join() === 'shadow,0' ? 'ok' : await p.evaluate(() => [S.arena, S.floor, SFX.status().offset]);
  await expect('보스 처치', 'main', () => { act(() => { S.enemies = []; checkClear(); }); });
  await expect('엘리트전', 'elite', () => { act(() => { S.floor = 2; S.phase = 'camp'; nextWave(); }); });
  await expect('엘리트 처치', 'main', () => { act(() => { S.enemies = S.enemies.filter(e => !isElite(e)); render(); renderOverlay(); }); });
  await expect('일반 보스전', 'fight', () => { act(() => { S.floor = 4; S.phase = 'camp'; nextWave(); }); });
  await expect('후반부', 'late', () => { act(() => { S.floor = 40; S.phase = 'camp'; nextWave(); }); });
  await expect('다시 상점', 'shop', () => { act(() => { S.floor = CFG.shopEvery; S.phase = 'camp'; }); });
  await expect('쓰러짐', 'main', () => { act(() => { S.phase = 'dead'; S.cause = ''; }); });
  await p.evaluate(() => { newGame(); render(); renderOverlay(); });
  await p.evaluate(async () => {
    for (const family of Object.keys(WEAPONS)) for (let tier = 0; tier < WEAPONS[family].tiers.length; tier++) {
      S.phase = 'play'; newFloor(); S.weapons[family] = tier; S.weapon = family; S.enemies = []; S.player = 24; spawn('heavy'); const e = S.enemies[0]; e.pos = family === 'bow' ? 26 : 25; e.face = [-1,0]; S.path = [snapshot()];
      act(() => attack(e));
      S.rolled = true; S.steps = 0; act(endTurn);
    }
    newFloor(); S.enemies = []; spawn('heavy'); S.enemies[0].pos = 10;
    for (const id of Object.keys(SUPPLIES)) { S.supplies = [id]; S.supplied = false; S.mode = { type: 'supply', index: 0 }; act(() => useSupply(id === 'warp' ? freeTiles()[0] : S.enemies[0]?.pos ?? 3)); }
    for (const id of Object.keys(SIDEARMS)) { newFloor(); S.enemies = []; S.player = 24; spawn('slime'); S.enemies[0].pos = 26; S.sidearms = [id]; S.sidearm = id; S.path = [snapshot()]; act(() => useSide(26)); }
    const cells = [1, 2, 3];
    resetFx(); ['dice','block','parry','strike','arrow','crack','collapse','explode','place','move','heal','skill','key','pickup','drop','slam','spawn','revive','clear','dead','buy','select','die','hurt','returning','mend','snipe','web','webbed','trap','charge','split','side','turret','magnet','magic','flame','ray','orb','orbfire','wave','disc','poison','keyfly','skeletons','curse','shuffle','chill','icicle','rewire','snare','dig','erupt','recoil','broke','fixed','jail','petrify','shell','chestdrop','chest','overload']
      .forEach((type, t) => emit(type, { pos: 10, from: 1, to: 2, cells, path: cells, icon: 'boomerang', kind: 'ghost', unit: 'player', n: 3, id: 'shuriken', dark: 1, zix: 10 }));
    render(); Effects.play(FX);
  });
  const handled = await p.evaluate(types => types.filter(t => !document.documentElement.innerHTML.includes(t + ':') && t !== 'attack'), emitted);
  await p.waitForTimeout(6000);
  const left = await p.evaluate(() => document.getElementById('fx').children.length);
  // 화면 확인용: 폭발과 타격 순간
  await p.evaluate(() => { Effects.clear(); S.phase = 'play'; newGame(); S.player = 24; S.enemies = []; spawn('heavy'); const e = S.enemies[0]; e.pos = 25; e.face = [-1,0]; spawn('chaser'); S.enemies[1].pos = 18; S.weapon = 'hammer'; S.weapons.hammer = 1; S.path = [snapshot()]; S.supplies = ['bolt']; act(() => attack(e)); S.mode = { type: 'supply', index: 0 }; });
  await p.waitForTimeout(260);
  await p.screenshot({ path: 'test/hit.png' });
  await p.evaluate(() => { act(() => { S.kills = 8; S.hasKey = true; checkClear(); }); });
  const early = await p.evaluate(() => document.getElementById('over').hidden);
  await p.waitForTimeout(1500);
  const late = await p.evaluate(() => document.getElementById('over').hidden);
  await p.setViewportSize({ width: 390, height: 800 });
  console.log({ errors, tracks, music, scenes, audio, missing, emitted: emitted.length, left, overlayDelayed: early && !late, overflow: await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) });
  await b.close();
})();
