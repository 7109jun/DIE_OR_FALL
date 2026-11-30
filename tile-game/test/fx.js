// node test/fx.js : 모든 효과음과 연출이 오류 없이 재생되는지 확인
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 940, height: 860 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('tutorial-done', '1')); p.on('console', m => m.type() === 'error' && !/fonts|Failed to load resource/.test(m.text()) && errors.push(m.text()));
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
  // 배경음악: 풀리는지, 반복 구간의 처음과 끝이 이어지는지, 켜고 끄기
  const track = await p.evaluate(async () => {
    const ctx = new OfflineAudioContext(2, 44100, 44100);
    const bytes = Uint8Array.from(atob(MUSIC_DATA.split(',')[1]), c => c.charCodeAt(0)).buffer;
    const buf = await ctx.decodeAudioData(bytes), x = buf.getChannelData(0), sr = buf.sampleRate;
    const a = Math.round(MUSIC.head * sr), n = Math.round(MUSIC.length * sr);
    let diff = 0, power = 0;
    for (let i = -2000; i < 2000; i++) { diff += (x[a + i] - x[a + n + i]) ** 2; power += x[a + i] ** 2; }
    return { duration: +buf.duration.toFixed(3), mismatch: +Math.sqrt(diff / power).toFixed(3), step: +Math.abs(x[a + n - 1] - x[a]).toFixed(3) };
  });
  await p.mouse.click(5, 5);
  await p.waitForFunction(() => SFX.status().playing, null, { timeout: 15000 });
  const music = { started: await p.evaluate(() => SFX.status()) };
  await p.keyboard.press('KeyK');
  music.off = await p.evaluate(() => [SFX.status().gain, document.getElementById('music').textContent, JSON.parse(localStorage.getItem('sfx')).music]);
  await p.evaluate(() => document.getElementById('music').click()); // 직업 선택 창이 덮고 있다
  await p.evaluate(() => { const v = document.getElementById('musicVolume'); v.value = 30; v.dispatchEvent(new Event('input')); });
  music.on = await p.evaluate(() => [+SFX.status().gain.toFixed(3), +SFX.prefs.volume]);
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
  console.log({ errors, track, music, audio, missing, emitted: emitted.length, left, overlayDelayed: early && !late, overflow: await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) });
  await b.close();
})();
