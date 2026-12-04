// ───── 타격 연출 ─────
// 게임이 남긴 이벤트(FX)를 화면과 소리로 재생한다. 게임 상태는 바꾸지 않는다.
const BEAT = 150; // 이벤트 한 박자(ms)

const Effects = (() => {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const stage = () => document.getElementById('stage');
  const layer = () => document.getElementById('fx');
  const cellEl = i => document.getElementById('board').children[i];

  // 칸 i의 위치와 중심
  function box(i) {
    const c = cellEl(i);
    return { x: c.offsetLeft, y: c.offsetTop, s: c.offsetWidth, cx: c.offsetLeft + c.offsetWidth / 2, cy: c.offsetTop + c.offsetHeight / 2 };
  }

  // 연출용 요소를 만들고 애니메이션이 끝나면 지운다
  function spawnNode(cls, rect, html, frames, options) {
    const el = document.createElement('div');
    el.className = `fx ${cls}`;
    Object.assign(el.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w ?? rect.s}px`, height: `${rect.h ?? rect.s}px` });
    el.innerHTML = html || '';
    if (!options.fill) el.style.opacity = 0; // 시작 전에는 보이지 않는다
    layer().appendChild(el);
    const anim = el.animate(frames, { easing: 'ease-out', ...options });
    anim.onfinish = anim.oncancel = () => el.remove();
    return el;
  }

  const flash = (i, cls, delay, duration = 260) =>
    spawnNode(`flash ${cls}`, box(i), '', [{ opacity: .95 }, { opacity: 0 }], { delay, duration });

  const popText = (i, text, cls, delay) => {
    const b = box(i);
    spawnNode(`text ${cls}`, b, `<span>${text}</span>`,
      [{ opacity: 1, transform: 'translateY(0) scale(1.35)' }, { opacity: 1, transform: `translateY(-${b.s * .35}px) scale(1)`, offset: .6 }, { opacity: 0, transform: `translateY(-${b.s * .6}px)` }],
      { delay, duration: 800 });
  };

  const ring = (i, cls, delay, size = 1.8) =>
    spawnNode(`ring ${cls}`, box(i), '', [{ opacity: 1, transform: 'scale(.3)' }, { opacity: 0, transform: `scale(${size})` }], { delay, duration: 380 });

  function particles(i, cls, count, delay, spread = 1) {
    const b = box(i), size = Math.max(4, b.s * .12);
    for (let k = 0; k < count; k++) {
      const angle = Math.PI * 2 * k / count + Math.random(), far = b.s * spread * (.35 + Math.random() * .5);
      spawnNode(`bit ${cls}`, { x: b.cx - size / 2, y: b.cy - size / 2, s: size }, '',
        [{ opacity: 1, transform: 'translate(0,0)' }, { opacity: 0, transform: `translate(${Math.cos(angle) * far}px,${Math.sin(angle) * far + b.s * .2}px) rotate(180deg)` }],
        { delay, duration: 420 + Math.random() * 180 });
    }
  }

  // from에서 to까지 이어지는 선 (베기, 찌르기, 채찍, 총알, 번개)
  function beam(from, to, cls, delay, duration = 260) {
    const a = box(from), b = box(to), dx = b.cx - a.cx, dy = b.cy - a.cy;
    const turn = `rotate(${Math.atan2(dy, dx)}rad)`, length = Math.hypot(dx, dy);
    spawnNode(`beam ${cls}`, { x: a.cx, y: a.cy - 5, w: length, h: 10 }, '',
      [{ opacity: 1, transform: `${turn} scaleX(.05)` }, { opacity: 1, transform: `${turn} scaleX(1)`, offset: .45 }, { opacity: 0, transform: `${turn} scaleX(1)` }],
      { delay, duration });
  }

  function slashArc(i, delay) {
    spawnNode('slash', box(i), '',
      [{ opacity: 1, transform: 'rotate(-80deg) scale(.5)' }, { opacity: 1, transform: 'rotate(30deg) scale(1.25)', offset: .6 }, { opacity: 0, transform: 'rotate(70deg) scale(1.3)' }],
      { delay, duration: 300 });
  }

  // 그림이 경로를 따라 날아간다
  function fly(path, art, delay, duration, spin = 0, angle = 0) {
    const start = box(path[0]);
    const frames = path.map((i, k) => {
      const b = box(i);
      return { opacity: 1, transform: `translate(${b.x - start.x}px,${b.y - start.y}px) rotate(${angle + spin * k / Math.max(1, path.length - 1)}deg)` };
    });
    if (frames.length === 1) frames.push(frames[0]);
    spawnNode('flyer', start, sprite(art, 'sprite'), frames, { delay, duration, easing: 'linear' });
  }

  function shake(power, delay) {
    if (reduced) return;
    const step = k => ({ transform: `translate(${(k % 2 ? -1 : 1) * power * (1 - k / 6)}px, ${(k % 3 - 1) * power * .6 * (1 - k / 6)}px)` });
    stage().animate([{ transform: 'none' }, ...[0, 1, 2, 3, 4, 5].map(step), { transform: 'none' }], { delay, duration: 280 });
  }

  // 이동한 유닛은 이전 칸에서 미끄러져 온다
  function slide(unit, path, delay) {
    const parts = [...document.querySelectorAll(`#board [data-unit="${unit}"]`)];
    if (!parts.length || reduced) return;
    const end = box(path[path.length - 1]);
    const frames = path.map(i => ({ transform: `translate(${box(i).x - end.x}px,${box(i).y - end.y}px)` }));
    if (frames.length < 2) return;
    const cell = parts[0].closest('.cell');
    cell.style.zIndex = 3;
    for (const el of parts) {
      const anim = el.animate(frames, { delay, duration: 120 * (frames.length - 1), fill: 'backwards', easing: 'ease-in-out' });
      anim.onfinish = anim.oncancel = () => { cell.style.zIndex = ''; };
    }
  }

  // 공격 모양과 소리
  const ATTACKS = {
    dagger: ['swing', 'slash'], longsword: ['swing', 'slash'], firesword: ['swing', 'slash'],
    bow: ['bow', 'arrow'], ubow: ['bow', 'arrow'], gun: ['gun', 'shot'],
    fist: ['punch', 'punch'], knuckle: ['punch', 'punch'],
    spear: ['thrust', 'thrust'], longspear: ['thrust', 'thrust'], dragonspear: ['thrust', 'thrust'],
    hammer: ['smash', 'smash'], earthhammer: ['smash', 'smash'],
    scythe: ['whip', 'lash'], spinscythe: ['whip', 'lash'], deadside: ['whip', 'lash'], whip: ['whip', 'lash'], thornwhip: ['whip', 'lash'],
    boomerang: ['boomerang', 'throw'], twinboom: ['boomerang', 'throw'],
    dragonsword: ['swing', 'slash'], sniperbow: ['gun', 'arrow'], prosthetic: ['punch', 'punch'], venomspear: ['thrust', 'thrust'],
    cannon: ['gun', 'shot'], fastcannon: ['gun', 'shot'], multicannon: ['gun', 'shot'], missilepod: ['gun', 'shot'],
    mace: ['smash', 'smash'], ironmace: ['smash', 'smash'], wreckmace: ['smash', 'smash'],
    arifle: ['gun', 'shot'], arifle2: ['gun', 'shot'], mrifle: ['gun', 'shot'], tsword: ['swing', 'slash'], tsword2: ['swing', 'slash'], tsword3: ['swing', 'slash'],
    seabow: ['bow', 'arrow'], deepbow: ['bow', 'arrow'], krakenbow: ['bow', 'arrow'], sniper: ['gun', 'arrow'], sniper2: ['gun', 'arrow'], sniper3: ['gun', 'arrow'],
    titanium: ['smash', 'smash'], abysswhip: ['whip', 'lash'], disc: ['boomerang', 'fling']
  };

  function attack(ev, delay) {
    const [sound, style] = ATTACKS[ev.icon];
    SFX.play(sound, delay / 1000);
    const far = ev.line.length ? ev.line[ev.line.length - 1] : ev.to;
    const angle = to => { const a = box(ev.from), b = box(to); return Math.atan2(b.cy - a.cy, b.cx - a.cx) * 180 / Math.PI + 45; };
    if (style === 'slash') { slashArc(ev.to, delay); if (ev.icon === 'firesword' || ev.icon === 'dragonsword') particles(ev.to, 'ember', 10, delay + 60, 1.2); }
    else if (style === 'arrow') { const end = ev.pierce ? far : ev.to; fly([ev.from, end], 'arrow', delay, BEAT, 0, angle(end)); }
    else if (style === 'shot') { beam(ev.from, far, 'shot', delay, 300); shake(3, delay); }
    else if (style === 'punch') { ring(ev.to, 'impact', delay + 60, 1.3); shake(3, delay + 60); }
    else if (style === 'thrust') beam(ev.from, far, 'thrust', delay);
    else if (style === 'smash') { ring(ev.to, 'impact', delay + 80, 2.4); particles(ev.to, 'stone', 8, delay + 80); shake(7, delay + 80); }
    else if (style === 'lash') beam(ev.from, ev.to, 'lash', delay, 320);
    else if (style === 'fling') fly([ev.from, ev.to], ev.icon, delay, BEAT * 1.2, 720);
    else for (const tip of ev.tips) fly([ev.from, tip], ev.icon, delay, BEAT * 1.5, 720);
  }

  const HANDLERS = {
    dice: (e, d) => { SFX.play('dice', d / 1000); document.querySelectorAll('#dice .die').forEach((el, k) => !reduced && el.animate([{ transform: 'rotate(-200deg) scale(.4)' }, { transform: 'none' }], { delay: k * 40, duration: 320, easing: 'ease-out' })); },
    attack,
    hit: (e, d) => { flash(e.pos, 'white', d); popText(e.pos, `-${e.n}`, 'dmg', d); particles(e.pos, e.ally ? 'green' : 'red', 6, d); shake(2, d); SFX.play('hit', d / 1000); },
    block: (e, d) => { ring(e.pos, 'steel', d, 1.4); popText(e.pos, '막힘', 'info', d); SFX.play('block', d / 1000); },
    die: (e, d) => {
      spawnNode('corpse', box(e.pos), sprite(e.kind, 'sprite'),
        e.fall ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.05) rotate(220deg)' }]
               : [{ opacity: 1, transform: 'none', filter: 'brightness(3)' }, { opacity: 0, transform: 'scale(1.5) rotate(-15deg)', filter: 'brightness(1)' }],
        { delay: d + 60, duration: 420, fill: 'backwards' });
      particles(e.pos, 'red', 8, d + 80);
      if (e.zix) { popText(e.pos, `+${e.zix} ZIX$`, 'zix', d + 220); SFX.play('coin', (d + 240) / 1000); }
      if (e.dark) popText(e.pos, `+${e.dark} Dark`, 'dark', d + 520);
      SFX.play('kill', (d + 60) / 1000);
    },
    hurt: (e, d) => { flash(e.pos, 'red', d, 380); popText(e.pos, `-${e.n}`, 'dmg big', d); shake(8, d); document.body.animate?.([{ boxShadow: 'inset 0 0 90px var(--blood)' }, { boxShadow: 'inset 0 0 0 var(--blood)' }], { delay: d, duration: 350 }); SFX.play('hurt', d / 1000); },
    parry: (e, d) => { ring(e.pos, 'steel', d, 2); popText(e.pos, '패리', 'info', d); particles(e.pos, 'spark', 10, d, 1.2); SFX.play('parry', d / 1000); },
    strike: (e, d) => {
      const el = document.querySelector(`#board [data-unit="${e.unit}"]`);
      if (el && !reduced) {
        const a = box(e.from), b = box(e.to), cell = el.closest('.cell');
        cell.style.zIndex = 3;
        el.animate([{ transform: 'none' }, { transform: `translate(${(b.x - a.x) * .45}px,${(b.y - a.y) * .45}px)` }, { transform: 'none' }], { delay: d, duration: 220 }).onfinish = () => { cell.style.zIndex = ''; };
      }
      slashArc(e.to, d + 80); SFX.play('swing', d / 1000);
    },
    arrow: (e, d) => { if (e.cells.length) fly([e.from, e.cells[e.cells.length - 1]], 'arrow', d, BEAT * 1.4, 0, Math.atan2(box(e.cells[0]).cy - box(e.from).cy, box(e.cells[0]).cx - box(e.from).cx) * 180 / Math.PI + 45); SFX.play('bow', d / 1000); },
    returning: (e, d) => { fly(e.path, e.icon, d, BEAT * 2.2, 900); SFX.play('boomerang', d / 1000); },
    crack: (e, d) => { particles(e.pos, 'stone', 4, d, .6); SFX.play('crack', d / 1000); },
    collapse: (e, d) => {
      spawnNode('debris', box(e.pos), '', [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'translateY(8%) rotate(8deg) scale(.85)', offset: .3 }, { opacity: 0, transform: 'translateY(30%) rotate(35deg) scale(.1)' }], { delay: d, duration: reduced ? 200 : 480, fill: 'backwards' });
      particles(e.pos, 'stone', 7, d + 100); shake(4, d); SFX.play('collapse', d / 1000);
    },
    spin: (e, d) => { e.cells.forEach((i, k) => ring(i, 'steel', d + k * 12, 1.1)); ring(e.pos, 'impact', d, 3); shake(6, d); SFX.play('swing', d / 1000); },
    explode: (e, d) => { e.cells.forEach(i => { flash(i, 'fire', d, 420); particles(i, 'ember', 5, d); }); ring(e.pos, 'impact', d, 4); shake(12, d); SFX.play('explode', d / 1000); },
    bolt: (e, d) => { const b = box(e.pos); spawnNode('lightning', { x: b.x, y: 0, w: b.s, h: b.cy }, '', [{ opacity: 1 }, { opacity: .2, offset: .3 }, { opacity: 1, offset: .5 }, { opacity: 0 }], { delay: d, duration: 360 }); flash(e.pos, 'white', d, 380); shake(6, d); SFX.play('bolt', d / 1000); },
    fire: (e, d) => { e.cells.forEach((i, k) => { flash(i, 'fire', d + k * 30, 420); particles(i, 'ember', 6, d + k * 30, .8); }); SFX.play('fire', d / 1000); },
    repair: (e, d) => { e.cells.forEach((i, k) => { flash(i, 'green', d + k * 50, 450); ring(i, 'green', d + k * 50, 1.2); }); if (!e.quiet) SFX.play('repair', d / 1000); },
    place: (e, d) => { ring(e.pos, 'impact', d, 1.2); SFX.play('place', d / 1000); },
    move: (e, d) => { if (e.unit === 'player') SFX.play(e.how === 'step' ? 'step' : 'hook', d / 1000); },
    heal: (e, d) => { popText(e.pos, `+${e.n}`, 'heal', d); ring(e.pos, 'green', d); SFX.play('heal', d / 1000); },
    skill: (e, d) => { ring(e.pos, 'magic', d, 2.2); particles(e.pos, 'magic', 10, d, 1.3); SFX.play(e.sound || 'skill', d / 1000); },
    key: (e, d) => { popText(e.pos, '열쇠', 'zix', d); particles(e.pos, 'spark', 10, d); SFX.play('key', d / 1000); },
    pickup: (e, d) => { ring(e.pos, 'green', d, 1.4); SFX.play('pickup', d / 1000); },
    drop: (e, d) => { ring(e.pos, 'green', d + 100, 2); SFX.play('drop', d / 1000); },
    slam: (e, d) => { ring(e.pos, 'impact', d, 3.4); shake(10, d); SFX.play('slam', d / 1000); },
    spawn: (e, d) => { ring(e.pos, 'magic', d, 1.3); },
    mend: (e, d) => { ring(e.pos, 'green', d, 1.3); popText(e.pos, `+${e.n}`, 'heal', d); SFX.play('heal', d / 1000); },
    snipe: (e, d) => { beam(e.from, e.to, 'shot', d, 360); e.cells.forEach(i => flash(i, 'red', d + 80, 360)); particles(e.to, 'spark', 8, d + 80); shake(6, d + 80); SFX.play('gun', d / 1000); },
    tentacle: (e, d) => { beam(e.from, e.to, 'tentacle', d, 380); flash(e.to, e.bite ? 'red' : 'white', d + 120, 360); particles(e.to, e.bite ? 'red' : 'spark', e.bite ? 10 : 6, d + 120); shake(e.bite ? 8 : 4, d + 120); SFX.play(e.bite ? 'hurt' : 'whip', d / 1000); },
    web: (e, d) => { e.cells.forEach((i, k) => ring(i, 'steel', d + k * 40, 1.2)); SFX.play('whip', d / 1000); },
    webbed: (e, d) => { popText(e.pos, '거미줄', 'info', d); ring(e.pos, 'steel', d, 1.5); SFX.play('block', d / 1000); },
    trap: (e, d) => { popText(e.pos, '덫', 'info', d); ring(e.pos, 'impact', d, 1.6); particles(e.pos, 'spark', 8, d); SFX.play('block', d / 1000); },
    charge: (e, d) => { ring(e.pos, 'impact', d, 2); shake(8, d); SFX.play('slam', d / 1000); },
    revive: (e, d) => { ring(e.pos, 'green', d + 200, 1.6); particles(e.pos, 'green', 8, d + 200); SFX.play('revive', (d + 200) / 1000); },
    split: (e, d) => { ring(e.pos, 'green', d, 1.8); particles(e.pos, 'green', 10, d, 1.1); popText(e.pos, e.to >= 0 ? '분열' : '재생', 'heal', d + 100); SFX.play('revive', d / 1000); },
    side: (e, d) => {
      if (e.id === 'pistol') { beam(e.from, e.to, 'shot', d, 340); shake(5, d); SFX.play('gun', d / 1000); return; }
      fly([e.from, e.to], e.id, d, BEAT, ['shuriken', 'clonestar'].includes(e.id) ? 720 : 360);
      SFX.play(['shuriken', 'clonestar'].includes(e.id) ? 'boomerang' : 'swing', d / 1000);
    },
    turret: (e, d) => { beam(e.from, e.to, 'shot', d, 260); SFX.play('gun', d / 1000); },
    magic: (e, d) => { beam(e.from, e.to, 'magic', d, 340); ring(e.to, 'magic', d + 80, 1.5); particles(e.to, 'magic', 8, d + 80); SFX.play('skill', d / 1000); },
    flame: (e, d) => { e.cells.forEach((i, k) => { flash(i, 'fire', d + k * 60, 420); particles(i, 'ember', 8, d + k * 60, .9); }); SFX.play('fire', d / 1000); },
    ray: (e, d) => { e.cells.forEach(i => flash(i, 'shadow', d, 460)); shake(6, d); SFX.play('bolt', d / 1000); },
    orb: (e, d) => {
      if (reduced) return;
      const a = box(e.from), b = box(e.to);
      document.querySelectorAll(`#board .orb[data-at="${e.to}"]`).forEach(el => el.animate([{ translate: `${a.x - b.x}px ${a.y - b.y}px` }, { translate: '0 0' }], { delay: d, duration: 200, fill: 'backwards' }));
    },
    orbfire: (e, d) => { ring(e.pos, 'magic', d, 2.6); SFX.play('whip', d / 1000); },
    magnet: (e, d) => { ring(e.pos, 'magic', d, 5); ring(e.pos, 'magic', d + 120, 3); SFX.play('hook', d / 1000); },
    wave: (e, d) => {
      const a = box(e.from), b = box(e.to);
      fly([e.from, e.to], 'wave', d, BEAT * 1.2, 0, Math.atan2(b.cy - a.cy, b.cx - a.cx) * 180 / Math.PI);
      slashArc(e.to, d + BEAT); particles(e.to, 'ember', 8, d + BEAT, 1.1); SFX.play('swing', d / 1000);
    },
    disc: (e, d) => { fly(e.path, 'disc', d, BEAT * 1.8, 900); SFX.play('boomerang', d / 1000); },
    poison: (e, d) => { ring(e.pos, 'green', d, 1.2); particles(e.pos, 'green', 5, d, .7); },
    keyfly: (e, d) => { fly([e.from, e.to], 'keywing', d, BEAT * 1.6); SFX.play('pickup', d / 1000); },
    skeletons: (e, d) => { e.cells.forEach((i, k) => { ring(i, 'steel', d + k * 40, 1.3); particles(i, 'stone', 3, d + k * 40, .6); }); shake(5, d); SFX.play('revive', d / 1000); },
    curse: (e, d) => { popText(e.pos, '저주의 턴', 'info', d); ring(e.pos, 'magic', d, 5); particles(e.pos, 'magic', 14, d, 1.6); SFX.play('skill', d / 1000); },
    shuffle: (e, d) => { e.cells.forEach(i => ring(i, 'magic', d, 1.8)); SFX.play('hook', d / 1000); },
    chill: (e, d) => { popText(e.pos, '동결', 'info', d); ring(e.pos, 'steel', d, 2.6); particles(e.pos, 'spark', 12, d, 1.2); SFX.play('freeze', d / 1000); },
    icicle: (e, d) => {
      const b = box(e.pos);
      spawnNode('flyer', b, sprite('icicle', 'sprite'),
        [{ opacity: 1, transform: `translateY(-${b.y + b.s}px)` }, { opacity: 1, transform: 'translateY(0)' }], { delay: d, duration: BEAT, easing: 'ease-in' });
      ring(e.pos, 'steel', d + BEAT, 1.8); particles(e.pos, 'spark', 9, d + BEAT); shake(4, d + BEAT); SFX.play('freeze', (d + BEAT) / 1000);
    },
    rewire: (e, d) => { e.cells.forEach(i => ring(i, 'steel', d, 1.1)); SFX.play('block', d / 1000); },
    snare: (e, d) => { ring(e.pos, 'impact', d, 2.2); particles(e.pos, 'spark', 12, d, 1.2); popText(e.pos, '함정', 'info', d); SFX.play('slam', d / 1000); },
    dig: (e, d) => { particles(e.pos, 'stone', 9, d, .9); popText(e.pos, '잠복', 'info', d); SFX.play('crack', d / 1000); },
    erupt: (e, d) => { ring(e.pos, 'impact', d, 2.6); particles(e.pos, 'stone', 12, d, 1.4); shake(9, d); SFX.play('slam', d / 1000); },
    recoil: (e, d) => { if (e.from !== e.to) beam(e.from, e.to, 'magic', d, 340); ring(e.to, 'magic', d + 80, 1.6); particles(e.to, 'magic', 7, d + 80); SFX.play('skill', d / 1000); },
    broke: (e, d) => { popText(e.pos, '내구도 0', 'info', d + 120); particles(e.pos, 'spark', 8, d + 120); SFX.play('crack', (d + 120) / 1000); },
    fixed: (e, d) => { popText(e.pos, '수리 완료', 'heal', d); ring(e.pos, 'green', d, 1.5); SFX.play('repair', d / 1000); },
    jail: (e, d) => { ring(e.pos, 'steel', d, 1.9); particles(e.pos, 'stone', 6, d + 60, .8); shake(5, d); SFX.play('slam', d / 1000); },
    petrify: (e, d) => { popText(e.pos, '석화', 'info', d); ring(e.pos, 'steel', d, 2.2); particles(e.pos, 'stone', 12, d, 1.1); SFX.play('block', d / 1000); },
    shell: (e, d) => { popText(e.pos, `-${e.n}`, 'info', d); ring(e.pos, 'steel', d, 1.5); particles(e.pos, 'stone', 5, d, .7); SFX.play('block', d / 1000); },
    chestdrop: (e, d) => { ring(e.pos, 'impact', d + 120, 1.6); SFX.play('drop', (d + 120) / 1000); },
    chest: (e, d) => { popText(e.pos, e.text, 'zix', d + 80); ring(e.pos, 'impact', d + 80, 1.8); particles(e.pos, 'spark', 12, d + 80, 1.2); SFX.play('buy', (d + 80) / 1000); },
    overload: (e, d) => { popText(e.pos, `과부하 ${e.level}`, 'info', d); ring(e.pos, 'impact', d, 1.4 + e.level * .5); particles(e.pos, 'ember', 5 * e.level, d, 1.2); shake(3 + e.level * 3, d); SFX.play('skill', d / 1000); },
    clear: (e, d) => SFX.play('clear', (d + 250) / 1000),
    dead: (e, d) => SFX.play('death', (d + 150) / 1000),
    buy: (e, d) => SFX.play('buy', d / 1000),
    select: (e, d) => SFX.play('select', d / 1000)
  };

  // 이벤트를 모두 재생하고, 마지막 박자까지 걸리는 시간(ms)을 돌려준다
  function play(events) {
    const paths = new Map(), played = new Set();
    let last = 0;
    for (const e of events) {
      const delay = e.t * BEAT;
      last = Math.max(last, delay);
      if (e.type === 'move') {
        const p = paths.get(e.unit);
        if (p) p.path.push(e.to); else paths.set(e.unit, { path: [e.from, e.to], delay });
      }
      // 같은 박자의 같은 소리는 한 번만 낸다
      const once = ['crack', 'collapse', 'drop', 'mend'].includes(e.type) ? `${e.type}:${e.t}` : null;
      if (once && played.has(once)) {
        const quiet = SFX.play;
        SFX.play = () => {};
        HANDLERS[e.type](e, delay);
        SFX.play = quiet;
      } else HANDLERS[e.type]?.(e, delay);
      if (once) played.add(once);
    }
    for (const [unit, p] of paths) slide(unit, p.path, p.delay);
    return last;
  }

  const clear = () => { layer().innerHTML = ''; };

  return { play, clear };
})();
