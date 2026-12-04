// ───── 효과음과 배경음악 ─────
// SOUND_DATA와 MUSIC_DATA는 build.py가 sounds/와 music/의 파일을 data URI로 넣어 만든다
// 곡의 시각(초)은 tools/의 합성 코드와 맞춰야 한다. start에서 틀기 시작해 loop 구간을 반복한다
// level은 곡 사이의 크기 맞춤, resume은 다시 돌아왔을 때 멈춘 자리부터, fade는 서서히 켜는 시간
// once는 반복하지 않고, 화면이 cue로 알려 준 자리부터 튼다 (인트로와 엔딩의 장면에 맞추기 위한 것)
const BOSS_INTRO = 583945 / 44100, BOSS_LOOP = 2919724 / 44100;
const MUSIC = {
  main: { title: '7109jun - Die of fall', start: 1, loopStart: 1, loopEnd: 101, level: 1, fade: 0.6, resume: true },
  shop: { title: '7109jun - SHOP with', start: 1, loopStart: 1, loopEnd: 65, level: 1.05, fade: 0.6 },
  boss: { title: '7109jun - Dark Boss fight', start: 0, loopStart: BOSS_INTRO + 1, loopEnd: BOSS_INTRO + BOSS_LOOP + 1, level: 0.9, fade: 0.05 },
  elite: { title: '7109jun - Elite Hunt', start: 1, loopStart: 1, loopEnd: 1 + 32 * 4 * 60 / 140, level: 0.98, fade: 0.05 },
  fight: { title: '7109jun - Boss fight', start: 1, loopStart: 1, loopEnd: 1 + 32 * 4 * 60 / 130, level: 0.98, fade: 0.05 },
  ready: { title: '7109jun - combat ready', start: 1, loopStart: 1, loopEnd: 1 + 32 * 4 * 60 / 120, level: 1.0, fade: 0.4 },
  late: { title: '7109jun - Last Shadows', start: 1, loopStart: 1, loopEnd: 1 + 32 * 4 * 60 / 132, level: 1.1, fade: 0.6, resume: true },
  story: { title: '7109jun - intro music', start: 0, level: 1.05, fade: 0.03, once: true },
  ending: { title: '7109jun - ending music', start: 0, level: 1.05, fade: 0.03, once: true }
};
const MUSIC_VOLUME = 0.6; // 효과음보다 작게 깐다
const MUSIC_OUT = 0.6;    // 곡이 바뀔 때 사라지는 시간
const MUSIC_JUMP = 0.06;  // 같은 곡 안에서 자리를 옮길 때 사라지는 시간
const SFX = (() => {
  let ctx = null, master = null, bgm = null, scene = 'main', playing = null, cueAt = 0;
  const buffers = {}, songs = {}, resumeAt = {};
  const prefs = { on: true, volume: 0.6, music: true, musicVolume: 0.6 };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('sfx') || '{}')); } catch (_) {}
  const save = () => { try { localStorage.setItem('sfx', JSON.stringify(prefs)); } catch (_) {} };
  const gain = () => prefs.on ? prefs.volume : 0;
  const musicGain = () => prefs.music ? prefs.musicVolume * MUSIC_VOLUME : 0;

  function bytes(uri) {
    const text = atob(uri.slice(uri.indexOf(',') + 1)), out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out.buffer;
  }
  const decode = uri => new Promise(done => ctx.decodeAudioData(bytes(uri), done, () => done(null)));

  function stopMusic(out = MUSIC_OUT) {
    if (!playing) return;
    const { name, source, fader, since, offset } = playing, song = MUSIC[name], now = ctx.currentTime;
    if (song.resume) {
      const at = offset + now - since;
      resumeAt[name] = at < song.loopEnd ? at : song.loopStart + (at - song.loopStart) % (song.loopEnd - song.loopStart);
    } else delete songs[name]; // 가끔 나오는 곡은 풀어 둔 소리를 버려 메모리를 아낀다
    fader.gain.cancelScheduledValues(now);
    fader.gain.setValueAtTime(fader.gain.value, now);
    fader.gain.linearRampToValueAtTime(0, now + out);
    source.stop(now + out);
    playing = null;
  }

  // 지금 장면의 곡을 튼다. 반복하는 곡은 끊김 없이 잇는다. 꺼 둔 채로 시작하면 켤 때 읽는다
  function startMusic() {
    if (!ctx) return;
    if (playing && playing.name !== scene) stopMusic();
    const name = scene, song = MUSIC[name];
    if (!prefs.music || playing || !song) return; // 곡이 없는 장면(인트로의 시작 화면)은 조용하다
    songs[name] ||= decode(MUSIC_DATA[name]);
    songs[name].then(buffer => {
      if (!buffer || name !== scene || playing) return; // 읽는 사이에 장면이 바뀌었다
      const source = ctx.createBufferSource(), fader = ctx.createGain(), now = ctx.currentTime;
      const offset = song.once ? cueAt : resumeAt[name] ?? song.start;
      if (offset >= buffer.duration) return;
      source.buffer = buffer;
      if (!song.once) Object.assign(source, { loop: true, loopStart: song.loopStart, loopEnd: song.loopEnd });
      fader.gain.setValueAtTime(0, now);
      fader.gain.linearRampToValueAtTime(song.level, now + song.fade);
      source.connect(fader).connect(bgm);
      source.start(now, offset);
      playing = { name, source, fader, since: now, offset };
    });
  }

  // 화면이 부른다: 'main', 'shop', 'boss', 'story'(인트로), 'ending', 'none'(조용히)
  function setScene(next) {
    scene = next;
    startMusic();
  }

  // 한 번만 트는 곡의 자리(초). 곡을 켜면 여기서 시작하고, jump면 나오던 곡도 여기로 옮긴다
  function cue(at, jump = false) {
    cueAt = at;
    if (!jump || !playing || !MUSIC[playing.name].once) return;
    songs[playing.name] ||= Promise.resolve(playing.source.buffer);
    const name = playing.name, buffer = songs[name];
    stopMusic(MUSIC_JUMP);
    songs[name] = buffer; // 다시 읽지 않는다
    startMusic();
  }
  // 한 번만 트는 곡이 지금 소리 내고 있는 자리. 나오고 있지 않으면 null
  const position = () => playing && playing.name === scene && MUSIC[scene].once && ctx.state === 'running'
    ? playing.offset + ctx.currentTime - playing.since : null;
  // 곧 그 곡이 나올 상황인가 (읽는 중)
  const expects = () => !!ctx && prefs.music && !!MUSIC[scene]?.once;

  // 브라우저 정책상 첫 입력이 있어야 소리를 켤 수 있다
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!ctx) {
      ctx = new Context();
      master = ctx.createGain();
      master.gain.value = gain();
      master.connect(ctx.destination);
      bgm = ctx.createGain();
      bgm.gain.value = musicGain();
      bgm.connect(ctx.destination);
      for (const [name, uri] of Object.entries(SOUND_DATA)) buffers[name] = decode(uri);
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
    startMusic();
  }

  function play(name, delay = 0) {
    if (!ctx || !prefs.on || !buffers[name] || document.hidden) return;
    const when = ctx.currentTime + delay;
    buffers[name].then(buffer => {
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(master);
      source.start(Math.max(when, ctx.currentTime));
    });
  }

  function set(next) {
    Object.assign(prefs, next);
    if (master) master.gain.value = gain();
    if (bgm) bgm.gain.value = musicGain();
    startMusic();
    save();
  }

  // 다른 창이나 탭을 보는 동안에는 멈춘다
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  });

  const status = () => ({ state: ctx?.state, scene, playing: !!playing, track: playing?.name, offset: playing?.offset, gain: bgm?.gain.value, duration: playing?.source.buffer.duration });

  return { unlock, play, set, scene: setScene, cue, position, expects, status, prefs };
})();
