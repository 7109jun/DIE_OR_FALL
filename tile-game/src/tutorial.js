// ───── 튜토리얼 ─────
// 정해진 판을 차려 놓고 한 가지씩 해 보게 한다. 하던 게임은 따로 보관했다가 돌려준다
const Tutorial = (() => {
  const el = id => document.getElementById(id);
  const cell = i => el('board').children[i];
  let on = false, index = 0, passed = false, failed = '', kept = null, timer = null;

  function place(type, pos, extra = {}) {
    const t = TYPES[type];
    S.enemies.push({ id: S.nextId++, type, pos, hp: t.hp, maxHp: t.hp, ready: false, charging: false,
                     aim: null, rooted: 0, rest: 0, timer: 0, face: [1, 0], ...extra });
  }
  const rolled = () => Object.assign(S, { rolled: true, dice: [2, 2], steps: 4 });
  const holes = list => list.forEach(i => { S.tiles[i] = 0; });

  // setup: 판 차리기, done: 성공 조건, fail: 다시 해야 하는 이유, target: 눌러야 할 곳
  const STEPS = [
    { title: '주사위',
      text: '1~3 주사위 두 개를 굴려 나온 합만큼 걷습니다. 주사위 굴리기를 누르세요.',
      setup() {},
      done: () => S.rolled,
      target: () => [el('roll')] },
    { title: '이동',
      text: '초록 점을 누르거나 방향키로 움직여 열쇠를 주우세요. 잘못 갔으면 한 칸 취소를 쓰면 됩니다.',
      setup() { rolled(); S.key = 23; },
      done: () => S.hasKey,
      target: () => [S.key === null ? null : cell(S.key), !S.rolled ? el('roll') : null] },
    { title: '공격',
      text: '빨간 테두리의 적을 누르면 공격합니다. 공격은 턴마다 한 번이고 이동 전이나 후 언제든 됩니다.',
      setup() { rolled(); S.player = 31; place('chaser', 17); },
      done: () => !S.enemies.length,
      target: () => S.enemies.map(e => cell(e.pos)) },
    { title: '무너지는 바닥',
      text: '점선 칸은 턴이 끝날 때 한 단계 무너지고, 두 번 무너지면 구멍이 됩니다. 턴 종료를 눌러 보세요.',
      setup() { rolled(); S.player = 31; S.tiles[32] = 1; S.warn = [17, 30, 32]; },
      done: () => S.turn > 1,
      target: () => [el('end')] },
    { title: '낙사 피하기',
      text: '지금 선 칸은 금이 간 점선 칸입니다. 이대로 턴을 끝내면 떨어집니다. 다른 칸으로 옮긴 뒤 턴을 끝내세요.',
      setup() { rolled(); S.player = 31; S.tiles[31] = 1; S.warn = [31]; },
      done: () => S.turn > 1,
      target: () => [S.player === 31 ? cell(24) : el('end')] },
    { title: '복구 두루마리',
      text: '두루마리를 주운 뒤 보급품 칸에서 고르고, 구멍 난 곳을 눌러 2x2를 복구하세요. 실전에서는 3턴마다 하나씩 떨어집니다.',
      setup() { rolled(); S.player = 31; holes([16, 17, 23]); S.drops = [{ pos: 29, id: 'repair' }]; },
      done: () => [16, 17, 23].some(i => S.tiles[i] > 0),
      fail: () => !S.supplies.length && !S.drops.length && '두루마리를 다른 곳에 썼습니다.',
      target: () => S.drops.length ? [cell(S.drops[0].pos)] : S.mode ? [cell(16)] : [el('supplies').querySelector('button')] },
    { title: '조준 피하기',
      text: '붉은 칸은 다음 적 차례에 공격받는 곳입니다. 붉은 칸에서 벗어난 뒤 턴을 끝내세요.',
      setup() { rolled(); S.player = 31; place('archer', 28, { aim: [29, 30, 31] }); },
      done: () => S.turn > 1 && S.hp === S.maxHp,
      fail: () => S.hp < S.maxHp && '화살에 맞았습니다.',
      target: () => [[29, 30, 31].includes(S.player) ? cell(24) : el('end')] },
    { title: '장비 바꾸기',
      text: '장비의 바꾸기를 눌러 장대를 장착하고, 구멍 두 줄을 뛰어넘어 열쇠를 주우세요. 장비는 전투 중에도 몇 번이든 바꿀 수 있습니다.',
      setup() {
        rolled(); S.player = 31; S.items = ['pole']; S.key = 34;
        holes(all().filter(i => col(i) === 4 || col(i) === 5));
      },
      done: () => S.hasKey && !gearOpen,
      target: () => gearOpen ? [el('dialog').querySelector(has('pole') ? '[data-close]' : '[data-equip="pole"]')]
        : [has('pole') ? (S.key === null ? null : cell(S.key)) : el('swap')] },
    { title: '목표',
      text: `웨이브마다 적 ${CFG.goal}명을 처치하고 열쇠를 얻으면 돌파합니다. ${CFG.bossEvery}웨이브마다 보스가 나오고, ${CFG.shopEvery}웨이브마다 상점이 열립니다.`,
      setup() {} }
  ];
  const last = () => index === STEPS.length - 1;
  const inProgress = () => !!kept && (kept.floor > 1 || kept.turn > 1 || kept.kills > 0);

  function paint() {
    el('coach').hidden = !on;
    if (!on) return;
    const s = STEPS[index];
    el('coach').classList.toggle('done', passed);
    el('coachTitle').textContent = `튜토리얼 ${index + 1}/${STEPS.length} · ${s.title}`;
    el('coachText').textContent = failed ? `${failed} 이 단계를 다시 합니다.` : passed ? '좋아요. 다음으로 넘어가세요.' : s.text;
    el('coachNext').hidden = !(passed || last());
    el('coachNext').textContent = !last() ? '다음' : inProgress() ? '하던 게임으로' : '게임 시작';
    el('coachRetry').hidden = el('coachSkip').hidden = last();
  }

  function highlight() {
    document.querySelectorAll('.coach-on').forEach(n => n.classList.remove('coach-on'));
    if (!on || failed) return;
    const list = passed || last() ? [el('coachNext')] : STEPS[index].target();
    list.filter(Boolean).forEach(n => n.classList.add('coach-on'));
  }

  // 화면을 처음 상태로 되돌려 다시 그린다
  function redraw() {
    stopAuto();
    clearTimeout(overlayTimer);
    gearOpen = darkOpen = false;
    Effects.clear();
    resetFx();
    render();
    renderOverlay();
    paint();
    highlight();
  }

  function enter() {
    clearTimeout(timer);
    passed = false;
    failed = '';
    newGame();
    Object.assign(S, { tutorial: true, rig: [2, 2], enemies: [], key: null, warn: [], log: [] });
    STEPS[index].setup();
    S.path = [snapshot()];
    redraw();
  }

  function start() {
    if (!on) kept = S;
    on = true;
    index = 0;
    enter();
  }

  function finish() {
    clearTimeout(timer);
    on = false;
    try { localStorage.setItem('tutorial-done', '1'); } catch (_) {}
    if (kept) S = kept; else newGame();
    kept = null;
    redraw();
  }

  // 행동이 끝날 때마다 부른다. busy는 재생 중인 연출 시간
  function check(events, busy = 0) {
    if (!on || passed || failed || last()) { highlight(); return; }
    const s = STEPS[index];
    const dead = S.phase === 'dead';
    if (!dead && s.done()) passed = true;
    else {
      const why = dead ? '쓰러졌습니다.' : s.fail?.();
      if (why) { failed = why; timer = setTimeout(enter, busy + 1600); }
    }
    paint();
    highlight();
  }

  const press = (id, fn) => el(id).addEventListener('click', ev => { if (ev.detail > 0) el(id).blur(); fn(); });
  press('coachNext', () => { if (last()) finish(); else { index++; enter(); } });
  press('coachRetry', () => { if (on) enter(); });
  press('coachSkip', finish);
  press('learn', start);

  return {
    start, check, highlight,
    active: () => on,
    saved: () => kept,
    seen() { try { return !!localStorage.getItem('tutorial-done'); } catch (_) { return false; } }
  };
})();
