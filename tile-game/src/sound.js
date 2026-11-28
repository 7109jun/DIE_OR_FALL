// ───── 효과음 ─────
// SOUND_DATA는 build.py가 sounds/ 폴더의 파일을 data URI로 넣어 만든다
const SFX = (() => {
  let ctx = null, master = null;
  const buffers = {};
  const prefs = { on: true, volume: 0.6 };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('sfx') || '{}')); } catch (_) {}
  const save = () => { try { localStorage.setItem('sfx', JSON.stringify(prefs)); } catch (_) {} };
  const gain = () => prefs.on ? prefs.volume : 0;

  const bytes = uri => Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer;

  // 브라우저 정책상 첫 입력이 있어야 소리를 켤 수 있다
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!ctx) {
      ctx = new Context();
      master = ctx.createGain();
      master.gain.value = gain();
      master.connect(ctx.destination);
      for (const [name, uri] of Object.entries(SOUND_DATA)) {
        buffers[name] = new Promise(done => ctx.decodeAudioData(bytes(uri), done, () => done(null)));
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function play(name, delay = 0) {
    if (!ctx || !prefs.on || !buffers[name]) return;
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
    save();
  }

  return { unlock, play, set, prefs };
})();
