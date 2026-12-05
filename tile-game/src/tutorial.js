// ───── 튜토리얼 ─────
// 정해진 판을 차려 놓고 한 가지씩 해 보게 한다. 하던 게임은 따로 보관했다가 돌려준다
const Tutorial = (() => {
  const el = id => document.getElementById(id);
  const cell = i => el('board').children[i];
  let on = false, index = 0, passed = false, failed = '', kept = null, timer = null;
  let kind = 'basic', job = null, menu = false; // kind: basic, job, practice
  const lab = { job: 'adventurer', weapon: 'sword', tier: 0 };

  function place(type, pos, extra = {}) {
    const t = TYPES[type];
    S.enemies.push({ id: S.nextId++, type, pos, hp: t.hp, maxHp: t.hp, ready: false, charging: false,
                     aim: null, rooted: 0, rest: 0, timer: 0, face: [1, 0], ...extra });
  }
  const rolled = () => Object.assign(S, { rolled: true, dice: [2, 2], steps: 4 });
  const holes = list => list.forEach(i => { S.tiles[i] = 0; });

  // setup: 판 차리기, done: 성공 조건, fail: 다시 해야 하는 이유, target: 눌러야 할 곳
  const BASIC = [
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
  const via = (btn, cells) => () => S.mode ? cells().map(cell) : [el(btn)];
  const first = (...ids) => ids.map(id => el(id));
  const base = () => { rolled(); S.player = 31; };

  // 직업마다 핵심 능력을 한두 번씩 해 보게 한다. 모험가는 기본 튜토리얼이 곧 직업 튜토리얼이다
  const JOB_STEPS = {
    giant: [
      { title: '느린 걸음', text: '거인은 체력이 매우 많지만 주사위 걸음에서 3이 빠집니다(최소 1칸). 주사위를 굴려 옆 칸의 열쇠를 주우세요.',
        setup() { S.player = 31; S.key = 30; }, done: () => S.hasKey, target: () => [S.rolled ? cell(30) : el('roll')] },
      { title: '버티는 몸', text: '맞아도 쉽게 쓰러지지 않으니 가까이 붙어 싸웁니다. 적을 쓰러뜨리세요.',
        setup() { base(); place('chaser', 17); }, done: () => !S.enemies.length, target: () => S.enemies.map(e => cell(e.pos)) }
    ],
    gambler: [
      { title: '도박사의 상자', text: '적을 처치하면 상자가 떨어지고, 지나가면 열립니다. 상자를 열어 보세요. 타일이 무너지면 상자도 사라집니다.',
        setup() { base(); S.chests = [{ pos: 30 }]; }, done: () => !S.chests.length, target: () => S.chests.map(c => cell(c.pos)) },
      { title: '도박사의 눈', text: '도박사의 눈은 굴린 뒤 이동 전에 주사위 4개를 더 굴려, 6개 중 2개를 걸음으로 고르게 합니다. 단추를 누르고 주사위 두 개를 고르세요.',
        setup() { base(); place('chaser', 17); }, done: () => S.cd.eye > 0, target: () => S.picking ? [...document.querySelectorAll('[data-die]')] : [el('eye')] }
    ],
    assassin: [
      { title: '날카로운 공격', text: '암살자는 공격 피해가 1 늘고 주사위 걸음이 2 늘어납니다. 적을 쓰러뜨리세요.',
        setup() { base(); place('chaser', 17); }, done: () => !S.enemies.length, target: () => S.enemies.map(e => cell(e.pos)) },
      { title: '빨리 무너지는 바닥', text: '대신 바닥이 3배 빨리 무너집니다. 턴을 끝내고 무너지는 칸을 보세요.',
        setup() { base(); S.warn = [17, 30, 32]; }, done: () => S.turn > 1, target: () => [el('end')] }
    ],
    shifter: [
      { title: '변신', text: '4턴마다 빨간 괴물로 변해 3턴 동안 체력과 피해가 크게 오릅니다. 턴을 끝내서 변신하세요.',
        setup() { base(); S.morphIn = 1; place('chaser', 2); }, done: () => morphed(), target: () => [el('end')] },
      { title: '핸드', text: '변신하면 핸드를 씁니다. 모든 적을 내 앞으로 끌어옵니다(턴에 한 번).',
        setup() { base(); S.morphLeft = CFG.morph.turns; S.maxHp += CFG.morph.hp; S.hp = S.maxHp; place('chaser', 2); place('archer', 4); place('chaser', 0); },
        done: () => S.handed, target: () => [el('hand')] }
    ],
    necro: [
      { title: '영혼으로 회복', text: '적이 쓰러질 때마다 영혼을 얻고, 영혼으로 회복, 부활권, 래리, 해골왕을 씁니다. 영혼 회복을 눌러 보세요.',
        setup() { base(); S.hp = 2; S.souls = 6; }, done: () => S.hp > 2, target: () => [el('soulheal')] },
      { title: '해골 병사', text: '6턴마다 해골 병사를 보급품으로 받습니다. 보급품에서 고르고 떨어뜨릴 칸을 누르세요.',
        setup() { base(); S.supplies = ['skeleton']; place('chaser', 3); }, done: () => S.allies.some(a => a.kind === 'skeleton'),
        target: () => S.mode ? [cell(24)] : [el('supplies').querySelector('button')] }
    ],
    wizard: [
      { title: '방어막', text: '마력은 턴마다 1씩 차오르고 주문에 씁니다. 방어막(마력 2)으로 화살을 막아 보세요.',
        setup() { base(); S.mana = 6; place('archer', 28, { aim: [29, 30, 31] }); }, done: () => S.mana < 6, target: () => [el('mbarrier')] },
      { title: '마력 채찍', text: '마력 채찍(마력 2)은 가까운 적을 때립니다. 단추를 누르고 적을 누르세요.',
        setup() { base(); S.mana = 6; place('chaser', 24); }, done: () => S.mana < 6, target: via('mwhip', () => skillTargets().concat([])) }
    ],
    alchemist: [
      { title: '채집', text: '땅에 자란 풀, 꽃, 약초를 밟아 뽑아 모읍니다. 풀 두 개를 모으세요.',
        setup() { S.herbs = [{ pos: 30, kind: 'grass' }, { pos: 23, kind: 'grass' }]; rolled(); S.player = 31; }, done: () => S.bag.grass >= 2, target: () => S.herbs.map(h => cell(h.pos)) },
      { title: '제조', text: '풀 2개로 연고를 만들면 보급품이 나옵니다. 꽃은 ZIX$, 약초는 능력 사용권이 됩니다.',
        setup() { base(); S.bag.grass = 2; }, done: () => S.bag.grass < 2, target: () => [el('abrew1')] },
      { title: '능력', text: '사용권으로 방어막, 무적, 힘, 기절을 씁니다. 기절을 눌러 적을 멈추세요.',
        setup() { base(); S.charges = 2; place('chaser', 24); }, done: () => S.charges < 2, target: via('aab4', () => skillTargets()) }
    ],
    messiah: [
      { title: '기적', text: '기적은 체력을 회복합니다. 웨이브마다 한 번은 쓰러져도 체력 절반으로 부활합니다. 단추를 눌러 보세요.',
        setup() { base(); S.hp = 3; }, done: () => S.hp > 3, target: () => [el('mmiracle')] },
      { title: '심판의 빛', text: '심판은 한 줄의 모든 적을 꿰뚫습니다. 단추를 누르고 쏠 방향의 칸을 누르세요. 성역과 성광도 쓸 수 있습니다.',
        setup() { base(); place('chaser', 24); place('archer', 17); }, done: () => cdLeft('judgment') > 0, target: () => S.mode ? [cell(24)] : [el('mjudgment')] }
    ],
    robot: [
      { title: '슈트 호출', text: '슈트를 부르면 5턴 뒤 날아와 몸을 감쌉니다. 호출을 눌러 보세요.',
        setup() { base(); }, done: () => S.suitIn > 0, target: () => [el('rcall')] },
      { title: '빔', text: '슈트를 입으면 빔, 미사일, 자폭, 방패를 씁니다. 빔을 누르고 방향의 칸을 누르세요.',
        setup() { base(); S.suit = { hp: CFG.robot.suitHp }; place('chaser', 24); }, done: () => cdLeft('beam') > 0, target: () => S.mode ? [cell(24)] : [el('rbeam')] }
    ],
    creditor: [
      { title: '처치 보상', text: '채권자는 적을 처치하면 ZIX$를 1~2배로 받습니다. 대신 적에게 맞으면 돈을 뺏기고, 그 적을 처치하면 절반을 돌려받습니다. 적을 쓰러뜨리세요.',
        setup() { base(); S.zix = 100; place('chaser', 17); }, done: () => !S.enemies.length && S.zix > 100, target: () => S.enemies.map(e => cell(e.pos)) },
      { title: '보호막', text: '30 ZIX$를 내고 최대 체력 25%(최소 1)의 보호막을 칩니다. 맞기 전에 막으면 돈도 뺏기지 않습니다. 단추를 눌러 보세요.',
        setup() { base(); S.zix = 100; }, done: () => !!S.barrier, target: () => [el('cshield')] },
      { title: '주식 사기', text: '주식 A는 정해진 흐름을 따르고 내가 적을 처치하면 오르고 맞으면 내립니다. B는 매 턴 무작위입니다. 싸게 사서 비싸게 파세요. A를 한 주 사 보세요.',
        setup() { base(); S.zix = 100; }, done: () => stock().held.A > 0, target: () => [el('sbuya')] },
      { title: '주식 팔기', text: '가진 주식은 값이 오르면 팔아 이익을 냅니다. 한 주씩 사고팔고 턴을 쓰지 않습니다. A를 파세요.',
        setup() { base(); S.zix = 100; stock().held.A = 1; }, done: () => stock().held.A === 0, target: () => [el('ssella')] }
    ],
    spiderman: [
      { title: '거미줄 이동', text: '갈고리처럼 날아가고 사선도 됩니다. 턴에 6번까지 쓰고, 거미가 있는 칸을 누르면 자리를 바꿔 순간이동합니다.',
        setup() { base(); S.allies = [3, 5, 1].map((pos, n) => ({ id: S.nextId++, kind: 'spiderling', pal: true, pos, hp: 1, maxHp: 1, turns: 5 })); },
        done: () => S.webMoves > 0, target: () => S.mode ? S.allies.map(a => cell(a.pos)) : [el('wshot')] },
      { title: '거미줄 치기', text: '적과 둘레의 적을 6턴 동안 기절시킵니다. 묶인 적은 거미에게 2배 피해를 입습니다.',
        setup() { base(); place('chaser', 17); place('chaser', 18); }, done: () => S.enemies.some(e => e.net > 0),
        target: via('wnet', () => netFoes().map(e => e.pos)) }
    ],
    summoner: [
      { title: '하수인 소환', text: '소환은 턴을 쓰지 않고, 하수인마다 쿨타임이 있습니다. 병정을 불러 보세요.',
        setup() { base(); place('chaser', 3); }, done: () => S.allies.length > 0, target: () => [el('sumsoldier')] },
      { title: '알아서 싸우는 하수인', text: '하수인은 턴이 끝날 때 알아서 싸웁니다. 턴을 끝내 보세요.',
        setup() { base(); summonMinion('soldier'); place('chaser', 17); }, done: () => S.turn > 1, target: () => [el('end')] }
    ],
    scientist: [
      { title: '분신', text: '분신은 내 곁에서 함께 싸웁니다. 8명까지 만들 수 있습니다. 분신을 눌러 보세요.',
        setup() { base(); place('chaser', 3); }, done: () => clones().length > 0, target: () => [el('clone')] },
      { title: '터렛', text: '터렛은 옆 칸에 세워 두고 쏘게 합니다. 단추를 누르고 놓을 칸을 누르세요.',
        setup() { base(); place('chaser', 3); }, done: () => turrets().length > 0, target: () => S.mode ? turretSpots().map(cell) : [el('turret')] }
    ]
  };
  const JOB_TIP = { giant: '걸음이 적은 몸으로 싸우기', gambler: '상자와 도박사의 눈', assassin: '빠른 공격과 빨리 무너지는 바닥', shifter: '변신과 핸드', necro: '영혼과 해골 병사',
    wizard: '마력과 주문', alchemist: '채집, 제조, 사용권', messiah: '기적과 심판의 빛', robot: '슈트 호출과 빔', spiderman: '거미줄 이동과 거미줄 치기', summoner: '하수인 소환', scientist: '분신과 터렛', creditor: '주식과 보호막, 뺏긴 돈' };
  const jobSteps = id => [...JOB_STEPS[id], { title: '마무리', text: `${JOBS[id].name} 튜토리얼을 마쳤습니다. 이 직업으로 바로 시작하거나, 연습 모드에서 더 해 보세요.`, setup() { base(); } }];
  const STEPS = () => kind === 'job' ? jobSteps(job) : BASIC;
  const last = () => index === STEPS().length - 1;
  const inProgress = () => !!kept && (kept.floor > 1 || kept.turn > 1 || kept.kills > 0);

  const practice = () => on && kind === 'practice';

  function paint() {
    el('coach').hidden = !on;
    el('lab').hidden = !practice();
    if (!on) return;
    const s = practice() ? null : STEPS()[index];
    const steps = practice() ? 0 : STEPS().length;
    el('coach').classList.toggle('done', passed);
    el('coachTitle').textContent = practice() ? '연습 모드' : `${kind === 'job' ? JOBS[job].name : '튜토리얼'} ${index + 1}/${steps} · ${s.title}`;
    el('coachText').textContent = practice() ? '직업, 무기, 적, 장비를 마음대로 골라 해 보세요. 쓰러지면 판이 다시 차려지고, 열쇠와 보상은 나오지 않습니다.'
      : failed ? `${failed} 이 단계를 다시 합니다.` : passed ? '좋아요. 다음으로 넘어가세요.' : s.text;
    el('coachNext').hidden = practice() || !(passed || last());
    el('coachNext').textContent = !last() ? '다음' : inProgress() ? '하던 게임으로' : kind === 'job' ? '이 직업으로 시작' : '게임 시작';
    el('coachRetry').hidden = practice() || last();
    el('coachSkip').hidden = !practice() && last();
    el('coachSkip').textContent = practice() ? '연습 끝내기' : '건너뛰기';
  }

  function highlight() {
    document.querySelectorAll('.coach-on').forEach(n => n.classList.remove('coach-on'));
    if (!on || failed || practice()) return;
    const list = passed || last() ? [el('coachNext')] : STEPS()[index].target();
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

  // ───── 연습 모드 ─────
  const labFill = () => {
    S.hp = S.maxHp; S.zix = 999; S.souls = 30; S.charges = 5; S.mana = CFG.wizard.max; S.bag = { grass: 6, flower: 6, herb: 6 };
    for (const k of Object.keys(S.cd)) S.cd[k] = 0;
  };
  function labNew() {
    newGame(lab.job);
    Object.assign(S, { tutorial: true, practice: true, enemies: [], key: null, warn: [], log: [] });
    delete S.rig;
    S.weapons = { [lab.weapon]: lab.tier };
    S.weapon = lab.weapon;
    labFill();
    S.path = [snapshot()];
  }
  function labTiers() {
    const n = WEAPONS[lab.weapon].tiers.length;
    lab.tier = Math.min(lab.tier, n - 1);
    el('labTier').innerHTML = WEAPONS[lab.weapon].tiers.map((t, k) => `<option value="${k}" ${k === lab.tier ? 'selected' : ''}>${t.name}</option>`).join('');
  }
  function buildLab() {
    const opt = (list, cur) => list.map(([v, n]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${n}</option>`).join('');
    const group = (name, list) => `<optgroup label="${name}">${opt(list)}</optgroup>`;
    el('labJob').innerHTML = opt(Object.entries(JOBS).map(([k, j]) => [k, j.name]), lab.job);
    el('labWeapon').innerHTML = opt(Object.entries(WEAPONS).map(([k, w]) => [k, w.tiers[0].name]), lab.weapon);
    labTiers();
    el('labEnemy').innerHTML = opt(Object.entries(TYPES).filter(([k]) => k !== 'shadow').map(([k, t]) => [k, t.name]));
    el('labGive').innerHTML = group('장비', Object.entries(ITEMS).map(([k, v]) => ['item:' + k, v.name])) +
      group('보조무기', Object.entries(SIDEARMS).map(([k, v]) => ['side:' + k, v.name])) +
      group('보급품', Object.entries(SUPPLIES).map(([k, v]) => ['supply:' + k, v.name]));
  }
  function labGive(v) {
    const [type, id] = v.split(':');
    if (type === 'item') { if (!S.items.includes(id)) S.items.push(id); setEquip(id, true); }
    else if (type === 'side') { if (!S.sidearms.includes(id)) S.sidearms.push(id); S.sidearm = id; }
    else if (S.supplies.length < supplySlots()) S.supplies.push(id);
    labSync();
  }
  const labSync = () => { S.path = [snapshot()]; redraw(); };
  function labSpawn() {
    const before = S.enemies.length;
    spawn(el('labEnemy').value);
    if (S.enemies.length === before) say('빈 칸이 없어 적을 부르지 못했습니다.');
    labSync();
  }
  function labReset() {
    clearTimeout(timer);
    labNew();
    redraw();
  }
  function labBind() {
    el('labJob').addEventListener('change', ev => { lab.job = ev.target.value; labReset(); });
    el('labWeapon').addEventListener('change', ev => { lab.weapon = ev.target.value; lab.tier = 0; labTiers(); labReset(); });
    el('labTier').addEventListener('change', ev => { lab.tier = +ev.target.value; labReset(); });
    el('labSpawn').addEventListener('click', labSpawn);
    el('labClear').addEventListener('click', () => { S.enemies = []; labSync(); });
    el('labGet').addEventListener('click', () => labGive(el('labGive').value));
    el('labFill').addEventListener('click', () => { labFill(); labSync(); });
    el('labReset').addEventListener('click', labReset);
  }

  function enter() {
    clearTimeout(timer);
    passed = false;
    failed = '';
    if (practice()) { labReset(); return; }
    newGame(kind === 'job' ? job : undefined);
    Object.assign(S, { tutorial: true, rig: [2, 2], enemies: [], key: null, warn: [], log: [] });
    STEPS()[index].setup();
    S.path = [snapshot()];
    redraw();
  }

  function begin(k, j = null) {
    if (!on) kept = S;
    menu = false;
    on = true;
    kind = k;
    job = j;
    index = 0;
    if (k === 'practice') buildLab();
    enter();
  }
  const start = () => begin('basic');

  function finish() {
    clearTimeout(timer);
    const jobRun = kind === 'job' && last() && !inProgress() ? job : null;
    const wasBasic = kind === 'basic';
    on = false;
    if (wasBasic) { try { localStorage.setItem('tutorial-done', '1'); } catch (_) {} }
    if (jobRun) newGame(jobRun); else if (kept) S = kept; else newGame();
    kept = null;
    redraw();
  }

  // 행동이 끝날 때마다 부른다. busy는 재생 중인 연출 시간
  function check(events, busy = 0) {
    if (practice()) {
      if (S.phase === 'dead' && !failed) { failed = '쓰러졌습니다.'; timer = setTimeout(() => { failed = ''; labReset(); }, busy + 1200); }
      else if (!failed && S.phase !== 'play' && S.phase !== 'dead') { S.phase = 'play'; S.key = null; render(); }
      paint();
      return;
    }
    if (!on || passed || failed || last()) { highlight(); return; }
    const s = STEPS()[index];
    const dead = S.phase === 'dead';
    if (!dead && s.done()) passed = true;
    else {
      const why = dead ? '쓰러졌습니다.' : s.fail?.();
      if (why) { failed = why; timer = setTimeout(enter, busy + 1600); }
    }
    paint();
    highlight();
  }

  // ───── 메뉴 ─────
  function menuHtml() {
    const jobs = Object.entries(JOBS).filter(([id]) => id !== 'adventurer').map(([id, j]) =>
      card(`data-tut="job:${id}"`, j.icon, `${JOB_STEPS[id].length}단계`, j.name, JOB_TIP[id])).join('');
    return '<h2>튜토리얼</h2><p>배우고 싶은 것을 고르세요. 하던 게임은 그대로 보관됩니다.</p>' +
      '<div class="cards">' + card('data-tut="basic"', 'player', `${BASIC.length}단계`, '기본 튜토리얼', '주사위, 이동, 공격, 무너지는 바닥, 장비 바꾸기.') +
      card('data-tut="practice"', 'chaser', '자유', '연습 모드', '직업, 무기, 적, 장비를 마음대로 골라 해 봅니다.') + '</div>' +
      '<h3>직업별 튜토리얼 <em>그 직업의 핵심 능력을 해 봅니다</em></h3><div class="cards">' + jobs + '</div>' +
      '<p class="choose"><button class="btn" data-tutclose>닫기</button></p>';
  }
  const open = () => { menu = true; render(); renderOverlay(); };
  const close = () => { menu = false; render(); renderOverlay(); };
  function pick(v) {
    if (v === 'basic') begin('basic');
    else if (v === 'practice') begin('practice');
    else begin('job', v.slice(4));
  }

  const press = (id, fn) => el(id).addEventListener('click', ev => { if (ev.detail > 0) el(id).blur(); fn(); });
  press('coachNext', () => { if (last()) finish(); else { index++; enter(); } });
  press('coachRetry', () => { if (on) enter(); });
  press('coachSkip', finish);
  press('learn', open);
  labBind();

  return {
    start, check, highlight, open, close, pick, menuHtml,
    menuOpen: () => menu,
    active: () => on,
    practicing: practice,
    saved: () => kept,
    seen() { try { return !!localStorage.getItem('tutorial-done'); } catch (_) { return false; } },
    steps: id => id ? jobSteps(id) : BASIC
  };
})();
