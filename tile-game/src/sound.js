// ───── 효과음과 배경음악 ─────
// SOUND_DATA와 MUSIC_DATA는 build.py가 sounds/와 music/의 파일을 data URI로 넣어 만든다
// head와 length(초)는 tools/make_music.py의 HEAD, 곡 길이와 같아야 한다
const MUSIC = { title: '7109jun - Die of fall', head: 1, length: 100, level: 0.6 };
const SFX = (() => {
  let ctx = null, master = null, bgm = null, track = null, source = null;
  const buffers = {};
  const prefs = { on: true, volume: 0.6, music: true, musicVolume: 0.6 };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('sfx') || '{}')); } catch (_) {}
  const save = () => { try { localStorage.setItem('sfx', JSON.stringify(prefs)); } catch (_) {} };
  const gain = () => prefs.on ? prefs.volume : 0;
  const musicGain = () => prefs.music ? prefs.musicVolume * MUSIC.level : 0; // 효과음보다 작게 깐다

  function bytes(uri) {
    const text = atob(uri.slice(uri.indexOf(',') + 1)), out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out.buffer;
  }
  const decode = uri => new Promise(done => ctx.decodeAudioData(bytes(uri), done, () => done(null)));

  // 한 곡을 끊김 없이 반복한다. 꺼 둔 채로 시작하면 켤 때 읽는다
  function startMusic() {
    if (!ctx || !prefs.music || track) return;
    track = decode(MUSIC_DATA).then(buffer => {
      if (!buffer) return;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = MUSIC.head;
      source.loopEnd = MUSIC.head + MUSIC.length;
      source.connect(bgm);
      source.start(0, MUSIC.head);
    });
  }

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

  const status = () => ({ state: ctx?.state, playing: !!source, gain: bgm?.gain.value, duration: source?.buffer.duration });

  return { unlock, play, set, status, prefs };
})();
