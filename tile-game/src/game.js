// ───── 게임 규칙 (화면 코드 없음) ─────

// 좌표
const row = i => Math.floor(i / N), col = i => i % N;
const dist = (a, b) => Math.abs(row(a) - row(b)) + Math.abs(col(a) - col(b));
const DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
function offset(i, dr, dc) {
  const r = row(i) + dr, c = col(i) + dc;
  return r < 0 || c < 0 || r >= N || c >= N ? -1 : r * N + c;
}
const neighbors = i => DIRS.map(d => offset(i, d[0], d[1])).filter(j => j >= 0);
const rand = n => Math.floor(Math.random() * n);
const pick = list => list[rand(list.length)];
const die = () => 1 + rand(3);
const all = () => Array.from({ length: CELLS }, (_, i) => i);

// 연출 이벤트. 화면은 이 목록을 재생만 하고 규칙에는 영향을 주지 않는다
const FX = [];
let beat = 0;
function emit(type, data = {}) {
  FX.push({ type, t: beat, ...data });
  if (FX.length > 300) FX.shift();
}
function resetFx() { FX.length = 0; beat = 0; }
// 직전 지점 이후에 이벤트가 있었으면 다음 박자로 넘어간다
const nextBeat = mark => { if (FX.length > mark) beat++; };

// ───── 상태 조회 ─────
let S;
let HIST = []; // 되감기 시계: 최근 턴 시작 상태
const enemyAt = i => S.enemies.find(e => e.pos === i);
const allyAt = i => S.allies.find(a => a.pos === i || a.cells?.includes(i));
const pillarAt = i => S.pillars.includes(i);
const barrelAt = i => S.special[i]?.type === 'barrel';
const blocked = i => pillarAt(i) || barrelAt(i); // 누구도 들어갈 수 없는 칸
const occupied = i => i === S.player || !!enemyAt(i) || !!allyAt(i) || blocked(i);
const shadowFight = () => S.arena === 'shadow';
const bomberAlive = () => S.enemies.some(e => e.type === 'bomber');
const quietFight = () => shadowFight() || bomberAlive(); // 턴 끝의 붕괴가 없는 싸움
const FIXED = ['turret', 'barricade', 'larry', 'king']; // 움직이지 않는 아군
const clones = () => S.allies.filter(a => a.kind === 'clone');
const turrets = () => S.allies.filter(a => a.kind === 'turret');
const turret = () => turrets()[0];
const turretMax = () => JOBS[S.job].turrets || 1;
const cloneMax = () => JOBS[S.job].clones || CFG.cloneCount;
// 셰이프시프터: 괴물인 동안
const morphed = () => !!JOBS[S.job].morph && (S.morphLeft || 0) > 0;
const jobAtk = () => (JOBS[S.job].atk || 0) + (morphed() ? CFG.morph.atk : 0) + (S.suit ? CFG.robot.atk : 0) + (S.power > 0 ? CFG.alchemist.power.atk : 0);
const gearHas = (a, id) => a.kind === 'clone' && (S.cloneGear[a.n].relic === id || S.cloneGear[a.n].passive === id);
const equipLimit = type => CFG.limit[type].equip + S.perks[type];
const holdLimit = type => CFG.limit[type].hold + S.perks.hold;
const supplySlots = () => CFG.supplySlots + S.perks.supply;
const equipped = id => S.equipped.includes(id);
// 장착했고 내구도가 남아 있으며 수리 중이 아니어야 효과가 있다. 피 섞인 검은 한 번 휘두른 턴에는 끝까지 간다
const innate = id => JOBS[S.job].innate.includes(id); // 직업이 타고난 능력
const has = id => innate(id) || equipped(id) && (usable(id) || (id === 'bloodsword' && !!S.bloody));
const wornOut = family => !usable(gearKey(family));
// 부러졌거나 수리 중인 주 무기는 옆 칸에 피해 1만 준다
function weapon() {
  const tier = WEAPONS[S.weapon].tiers[S.weapons[S.weapon]];
  if (!wornOut(S.weapon)) return tier;
  return { icon: tier.icon, name: `${repairing(gearKey(S.weapon)) ? '수리 중인' : '부서진'} ${tier.name}`, shape: 'line', max: 1, dmg: 1, broken: true, desc: '옆 칸에 피해 1. 특수 효과가 없습니다.' };
}

// ───── 내구도 ─────
// key는 유물, 패시브, 보조 무기의 id 또는 'w:' + 주 무기 계열. S.wear에는 닳은 양을 적는다
const gearKey = family => `w:${family}`;
const gearMax = key => key.startsWith('w:') ? CFG.durability.weapon : SIDEARMS[key] ? CFG.durability.side : CFG.durability[ITEMS[key].type] + (mastered(key) ? CFG.mastery.durability : 0);
const gearTitle = key => key.startsWith('w:') ? WEAPONS[key.slice(2)].tiers[S.weapons[key.slice(2)]].name : (SIDEARMS[key] || ITEMS[key]).name;
const durability = key => gearMax(key) - (S.wear[key] || 0);
const repairing = key => S.repairs.some(r => r.key === key);
const usable = key => durability(key) > 0 && !repairing(key);
function wear(key, n = 1) {
  if (ITEMS[key]?.type === 'relic') countUse(key);
  if (innate(key) || durability(key) <= 0) return;
  S.wear[key] = Math.min(gearMax(key), (S.wear[key] || 0) + n);
  if (durability(key) > 0) return;
  say(`${gearTitle(key)}의 내구도가 다 닳았습니다.`);
  emit('broke', { pos: S.player });
  settleGear(key);
}
// 장비가 멈췄을 때 뒷정리: 날개 달린 열쇠가 설 수 없는 곳에 있으면 옮긴다
function settleGear(key) {
  if (key === 'keyfinder' && S.key !== null && (S.tiles[S.key] <= 0 || blocked(S.key))) moveKey();
}
// 렌치로 고칠 수 있는 것: 가진 장비 가운데 닳았고 수리 중이 아닌 것
const repairTargets = () => [...Object.keys(S.weapons).map(gearKey), ...S.sidearms, ...S.items].filter(key => (S.wear[key] || 0) > 0 && !repairing(key));
function tickRepairs() {
  for (const r of [...S.repairs]) {
    if (--r.turns > 0) continue;
    S.repairs.splice(S.repairs.indexOf(r), 1);
    S.wear[r.key] = Math.max(0, (S.wear[r.key] || 0) - CFG.wrench.amount);
    say(`${gearTitle(r.key)} 수리 완료 (내구도 ${durability(r.key)}/${gearMax(r.key)}).`);
    emit('fixed', { pos: S.player });
  }
}

// ───── 감옥과 석화 ─────
const jailAt = i => S.jails.some(j => j.pos === i);
const jailed = u => jailAt(u.pos) && S.enemies.includes(u) && !isBig(u); // 갇힌 적은 움직이지도 공격하지도 못한다
const stoneLocked = () => !!S.slate && (CFG.slate.turns - S.slate.turns) % 2 === 0; // 돌이 된 뒤 첫 턴, 셋째 턴은 못 움직인다
const inFoot = i => has('footprint') && (S.foot.includes(i) || S.footPrev.includes(i));
const holdFast = i => jailAt(i) || (i === S.player && stoneLocked()) || inFoot(i); // 이 칸은 무너지지 않는다
const isBossFloor = () => S.floor % CFG.bossEvery === 0;
const isShopOpen = () => S.phase === 'camp' && S.floor % CFG.shopEvery === 0;
const bossType = (floor = S.floor) => floor % CFG.chainsawEvery === 0 ? 'saw' : CFG.quintFloors.includes(floor) ? 'quint' : BOSSES[(Math.floor(floor / CFG.bossEvery) - 1) % BOSSES.length];
const isBoss = e => !!TYPES[e.type].boss;
const isElite = e => !!TYPES[e.type].elite;
const isBig = e => isBoss(e) || isElite(e); // 가두거나 밀거나 끌어올 수 없고, 구멍에 빠져도 죽지 않는다
const isEliteFloor = (floor = S.floor) => !S.tutorial && floor >= CFG.elite.from && floor % CFG.bossEvery !== 0 && (floor - CFG.elite.from) % CFG.elite.every === 0;
const eliteType = (floor = S.floor) => ELITES[Math.floor((floor - CFG.elite.from) / CFG.elite.every) % ELITES.length];
const dropAt = i => S.drops.find(d => d.pos === i);
const chestAt = i => S.chests.find(c => c.pos === i);
const buffed = id => S.buffs[id] ? BUFFS[id].amount : 0;
const trapAt = i => S.traps.includes(i);
const webAt = i => S.webs.includes(i);
// 받침에 맞는 주격 조사
const eul = word => word + ((word.charCodeAt(word.length - 1) - 0xAC00) % 28 ? '을' : '를');
const iga = word => word + ((word.charCodeAt(word.length - 1) - 0xAC00) % 28 ? '이' : '가');
const freeTiles = () => all().filter(i => S.tiles[i] > 0 && i !== S.key && !occupied(i));
const playing = () => S.phase === 'play';
const acting = () => playing() && !S.picking;
const say = text => { S.log.unshift(text); S.log.length = Math.min(S.log.length, 6); };
function heal(n) {
  const before = S.hp;
  S.hp = Math.min(S.maxHp, S.hp + n);
  if (S.hp > before) emit('heal', { pos: S.player, n: S.hp - before });
}
// 돌은 날지 못한다. 이번 턴에 날았거나 구멍 위에 있으면 다 닳은 날개도 내려설 때까지 버틴다
const flying = () => equipped('wings') && !S.slate && (usable('wings') || S.winged || S.tiles[S.player] <= 0);
// 본체나 살아 있는 분신 중 누구라도 장착했으면 한 번만 적용되는 효과
const teamHas = id => has(id) || clones().some(a => gearHas(a, id));
// 구역. 그림자왕전에서는 구역의 효과가 없다
const zoneOf = (floor = S.floor) => [...ZONES].reverse().find(z => floor >= z.from);
const zone = () => shadowFight() ? null : zoneOf().id;
const curse = () => S.curse ? CURSES[S.curse.id] : {};
const iced = () => S.chill > 0;
const able = () => acting() && !iced(); // 이동, 공격, 스킬을 쓸 수 있는 상태
// 어둠: 나와 분신 주변만 보인다
const darkness = () => zone() === 'shade' && !S.tutorial;
const lit = i => !darkness() || [S.player, ...clones().map(a => a.pos)].some(p => dist(p, i) <= CFG.shade.sight);
const collapseCount = (floor = S.floor) => zoneOf(floor).id === 'shade' ? CFG.shade.collapse
  : Math.min(CFG.collapseMax, CFG.collapse + Math.floor((floor - 1) / CFG.collapseStep));
// 이번 턴에 실제로 무너지는 칸 수
const crumble = () => {
  if (S.tutorial || quietFight()) return 0;
  const n = collapseCount() + (curse().collapse || 0), mul = JOBS[S.job].crumble || 1;
  return mul > 1 ? Math.min(CFG.crumbleCap, n * mul) : n; // 암살자는 더 많이 무너진다
};
const wingSteps = () => Math.max(1, CFG.wingSteps + (curse().steps || 0) + buffed('speed')); // 날개는 주사위가 아니라서 직업의 영향이 없다
// 구멍 한 칸이 복구되는 간격(턴)
const refillGap = (floor = S.floor) => Math.min(CFG.refillMaxGap, 1 + Math.floor((floor - 1) / CFG.refillStep));
const held = type => S.items.filter(id => ITEMS[id].type === type);
const worn = type => S.equipped.filter(id => ITEMS[id].type === type);

// ───── 시작과 웨이브 ─────
const SAVE_VERSION = 10; // 저장 형식이 바뀌면 올린다. 다른 판의 저장은 버린다

function newGame(job) {
  if (!JOBS[job]) job = 'adventurer';
  const hp = CFG.maxHp + JOBS[job].hp;
  S = { v: SAVE_VERSION, job, calm: 0, curse: null, savedWeapon: null, vitalDebt: 0, dark: 0, perks: { relic: 0, passive: 0, hold: 0, supply: 0, hp: 0 },
        sidearms: [], sidearm: null, turretUp: false,
        morphIn: CFG.morph.every, morphLeft: 0, tickets: { upgrade: 0, master: 0 }, souls: 0, revives: 0, skelIn: CFG.necro.skeletonEvery, mis: {}, misKey: null, cloneGear: Array.from({ length: JOBS[job].clones || CFG.cloneCount }, () => ({ relic: null, passive: null, supply: null })), phase: 'play', floor: 1, hp, maxHp: hp, zix: 0,
        weapon: 'sword', weapons: { sword: 0 }, items: [], equipped: [], supplies: [],
        bag: { grass: 0, flower: 0, herb: 0 }, charges: 0, rewinds: 0, nextId: 1, log: [], enemies: [], allies: [], corpses: [], choices: [], pending: null, notice: '', cause: '',
        wear: {}, repairs: [], jails: [], slate: null, winged: false, bloody: false, usedNow: [], hitWave: false };
  newFloor();
}

// 그림자왕전에서 검으로 바꿔 둔 무기를 돌려준다
function restoreWeapon() {
  if (S.savedWeapon) { S.weapon = S.savedWeapon; S.savedWeapon = null; }
}

function newFloor() {
  restoreWeapon();
  HIST = [];
  if (S.debt > 0) {
    const pay = Math.min(S.zix, S.debt);
    S.zix -= pay; S.debt -= pay;
    if (S.debt > 0) S.debt = Math.ceil(S.debt * (1 + CFG.debtor.interest));
    say(S.debt > 0 ? `빚 ${pay} ZIX$를 갚았습니다. 남은 빚 ${S.debt} ZIX$.` : `빚 ${pay} ZIX$를 모두 갚았습니다.`);
  }
  Object.assign(S, { special: {}, pillars: [], orbs: [], boom: [], beam: null, arena: null,
                     layout: null, curse: null, chill: 0, idle: 0, slew: false, discs: [], fuseAt: null,
                     wear: {}, repairs: [], jails: [], slate: null, winged: false, bloody: false, usedNow: [], hitWave: false, chests: [], chestCount: 0, buffs: {}, over: 0, drain: 0, eliteBonus: 0, bonusRound: false });
  Object.assign(S, { phase: 'play', tiles: Array(CELLS).fill(2), fire: Array(CELLS).fill(0), player: 45,
                     enemies: [], allies: [], corpses: [], bombs: [], returns: [], drops: [], traps: [], webs: [],
                     kills: 0, hasKey: false, key: null, turn: 1, warn: [], witch: 0, frozen: false, stoneUsed: false, balanceUsed: 0, riseUsed: false, debtUsed: false, herbs: [], invuln: 0, power: 0, tentacle: null, tStreak: 0, clouds: [], foot: [], footPrev: [], twin: { prev: null, now: { steps: [], atk: null }, gone: false }, smoke: 0, aegis: null, reload: 0, sanct: null,
                     cloneStone: [], kingRevive: null, cd: { hook: 0, eye: 0, burger: 0, witch: 0, trap: 0, turret: 0, mend: 0, clone: 0, shield: 0, hourglass: 0, shuriken: 0, pickaxe: 0, pistol: 0, shovel: 0, talisman: 0, grapnel: 0, miracle: 0, judgment: 0, nova: 0, stormcloud: 0, clonestar: 0, spiders: 0, seabow: 0, sumsoldier: 0, sumarcher: 0, sumguard: 0, sumbat: 0, sumbomber: 0, sumspirit: 0, sumgolem: 0, webnet: 0 } });
  if (isBossFloor()) S.arena = bossType();
  if (shadowFight()) setupShadow();
  else {
    layTiles();
    if (isBossFloor()) spawn(bossType());
    if (isEliteFloor()) spawn(eliteType());
    if (zoneOf().enemy) spawn(zoneOf().enemy); // 구역 전용 적은 처음부터 하나 있다
    while (S.enemies.length < CFG.startEnemies && spawn());
    if (!isBossFloor()) S.key = pick(freeTiles().filter(i => dist(i, S.player) >= 3 && (S.layout || !S.special[i])));
  }
  say(shadowFight() ? `${S.floor}웨이브. 그림자왕전: 바닥은 무너지지 않고 주 무기는 검만 쓸 수 있습니다.`
    : isBossFloor() ? `${S.floor}웨이브. ${iga(TYPES[bossType()].name)} 열쇠를 품고 있습니다.`
    : isEliteFloor() ? `${S.floor}웨이브. 엘리트 ${TYPES[eliteType()].name}: 쓰러뜨려야 웨이브가 끝납니다.` : `${S.floor}웨이브 시작.`);
  if (S.floor > 1 && collapseCount() > collapseCount(S.floor - 1)) say(`바닥이 더 빨리 무너집니다. 턴마다 ${collapseCount()}칸.`);
  if (S.floor > 1 && refillGap() > refillGap(S.floor - 1) && zoneOf().id !== 'shade') say(`복구가 느려집니다. ${refillGap()}턴마다 1칸.`);
  if (zoneOf().from === S.floor && S.floor > 1) say(`${zoneOf().name} 진입. ${zoneOf().desc}`);
  checkMission();
  startTurn();
}

// 새 기능이 더해지기 전에 저장된 판에는 없는 값을 채운다
function fillDefaults(s) {
  const base = { stock: null, webMoves: 0, twin: { prev: null, now: { steps: [], atk: null }, gone: false }, smoke: 0, aegis: null, herbs: [], bag: { grass: 0, flower: 0, herb: 0 }, charges: 0, invuln: 0, power: 0, tentacle: null, tStreak: 0, clouds: [], foot: [], footPrev: [],
                 riseUsed: false, debtUsed: false, reload: 0, sanct: null, balanceUsed: 0, rewinds: 0 };
  for (const k in base) if (s[k] === undefined) s[k] = base[k];
  for (const k of ['shovel', 'talisman', 'grapnel', 'miracle', 'judgment', 'nova', 'stormcloud', 'clonestar', 'spiders', 'seabow', 'sumsoldier', 'sumarcher', 'sumguard', 'sumbat', 'sumbomber', 'sumspirit', 'sumgolem', 'webnet']) if (s.cd && s.cd[k] === undefined) s.cd[k] = 0;
}

function startTurn() {
  if (S.turn > 1) {
    for (const id in S.cd) if (S.cd[id] > 0) S.cd[id]--;
    if (S.witch > 0) S.witch--;
    tickRepairs();
    tickMorph();
    tickNecro();
    tickWizard();
    tickSuit();
    tickMessiah();
    if (S.reload > 0) S.reload--;
    S.tStreak = S.slew ? S.tStreak + 1 : 0;
    if (S.invuln > 0) S.invuln--;
    if (S.power > 0) S.power--;
    S.footPrev = S.foot;
    for (const id in S.buffs) if (--S.buffs[id] <= 0) delete S.buffs[id];
    if (S.slate && --S.slate.turns <= 0) { S.slate = null; say('돌에서 풀려났습니다.'); }
  }
  tickCurse();
  S.foot = [S.player];
  wakeTentacle();
  spawnTwin();
  tickSpiderman();
  tickStock();
  growHerbs();
  Object.assign(S, { dice: [], chosen: null, steps: 0, rolled: false, bonus: false, bonusUsed: false,
                     picking: false, picks: [], moved: false, attacked: false, chained: false, shots: 0, volley: null, warded: false, slew: false, winged: false, bloody: false, handed: false, usedNow: [], turnKills: S.kills, over: 0,
                     supplied: false, sided: false, guard: false, webbed: false, mode: null, lock: 0, webMoves: 0 });
  if (flying()) Object.assign(S, { rolled: true, steps: wingSteps() }); // 날개는 주사위를 굴리지 않는다
  if (iced() || stoneLocked()) Object.assign(S, { rolled: true, steps: 0 });
  if (S.turn > 1 && zone() === 'cursed' && (S.turn - 1) % CFG.shuffle.every === 0) shuffleEnemies();
  if (S.turn > 1) tinker();
  if (S.turn > 1 && !S.tutorial) {
    if (Math.random() < CFG.dropChance) dropSupply();
    if (S.turn % CFG.repairEvery === 0 && !shadowFight()) dropSupply('repair'); // 부서지지 않는 바닥에는 필요 없다
    if (S.turn % CFG.wrenchEvery === 0) dropSupply('wrench');
    if (teamHas('radio')) {
      for (let k = 0; k < CFG.radioDrops; k++) dropSupply();
      if (has('radio')) wear('radio');
    }
  }
  S.fuseAt = null;
  if (zone() === 'factory' && !S.tutorial && S.turn % CFG.factory.every === 0) {
    const list = all().filter(barrelAt);
    if (list.length) { S.fuseAt = pick(list); say('화약통 하나가 달아오릅니다. 이번 턴이 끝나면 터집니다.'); }
  }
  S.path = [snapshot()];
  const pool = all().filter(i => S.tiles[i] > 0);
  S.warn = [];
  while (S.warn.length < crumble() && pool.length) S.warn.push(pool.splice(rand(pool.length), 1)[0]);
  if (!S.tutorial) { HIST.push(JSON.stringify(S)); if (HIST.length > CFG.rewind.turns + 2) HIST.shift(); }
}

// 저주의 턴: 평범한 턴이 쌓이면 저주 하나가 몇 턴 동안 이어진다
function tickCurse() {
  if (S.curse) {
    if (--S.curse.turns > 0) return;
    say(`${iga(CURSES[S.curse.id].name)} 풀렸습니다.`);
    S.curse = null;
  } else if (!S.tutorial && S.floor >= CFG.curse.from && ++S.calm > CFG.curse.gap) {
    S.curse = { id: pick(Object.keys(CURSES)), turns: CFG.curse.turns };
    S.calm = 0;
    say(`저주의 턴: ${curse().name} (${curse().desc}). ${CFG.curse.turns}턴 동안 이어집니다.`);
    emit('curse', { pos: S.player, name: curse().name });
  }
}

// 저주받은 곳: 적들이 서로의 자리를 바꾼다. 떠다니지 않는 적은 바닥으로만 간다
function shuffleEnemies() {
  const loose = S.enemies.filter(e => !jailed(e));
  if (loose.length < 2) return;
  const mix = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  const spots = mix(loose.map(e => e.pos));
  const order = mix(loose).sort((a, b) => flyer(b) - flyer(a));
  const holes = spots.filter(i => S.tiles[i] <= 0), floor = spots.filter(i => S.tiles[i] > 0);
  const seats = order.map(e => holes.length ? holes.pop() : floor.pop());
  order.forEach((e, k) => {
    if (e.pos === seats[k]) return;
    emit('move', { unit: e.id, from: e.pos, to: seats[k] });
    e.pos = seats[k];
    e.aim = null;
  });
  say('저주가 적들의 자리를 뒤섞었습니다.');
  emit('shuffle', { cells: seats });
}

// 기술자: 내 차례가 시작될 때 컨베이어를 건드린다. 그래서 바뀐 방향과 함정을 보고 움직일 수 있다
function tinker() {
  if (!S.enemies.some(e => e.type === 'engineer' && !jailed(e))) return;
  const pool = all().filter(i => S.special[i]?.type === 'belt'), turned = [];
  while (turned.length < CFG.engineer.turn && pool.length) turned.push(pool.splice(rand(pool.length), 1)[0]);
  for (const i of turned) {
    const s = S.special[i];
    s.dir = pick(DIRS.filter(d => offset(i, d[0], d[1]) >= 0 && d.join() !== s.dir.join()));
  }
  if (turned.length) { say('기술자가 컨베이어의 방향을 바꿨습니다.'); emit('rewire', { cells: turned }); }
  if (S.turn % CFG.engineer.every || all().filter(i => S.special[i]?.trap).length >= CFG.engineer.max) return;
  const near = all().filter(i => S.special[i]?.type === 'belt' && !S.special[i].trap && !occupied(i) && i !== S.key && !dropAt(i) && dist(i, S.player) <= 3);
  if (!near.length) return;
  const at = pick(near);
  S.special[at].trap = true;
  say('기술자가 함정 컨베이어를 놓았습니다.');
  emit('place', { pos: at });
}
// 함정 컨베이어는 한 번 터지면 보통 컨베이어가 된다. 터졌으면 true
function snap(i) {
  if (!S.special[i]?.trap) return false;
  delete S.special[i].trap;
  if (S.special[i].type === 'spike') clearSpecial(i);
  emit('snare', { pos: i });
  return true;
}

// 얼음 동굴: 한동안 아무도 처치하지 못하면 얼어붙는다
function frost() {
  if (zone() !== 'ice' || S.tutorial) return;
  if (S.chill > 0) {
    S.idle = 0;
    if (--S.chill === 0) say('몸이 녹았습니다.');
    return;
  }
  S.idle = S.slew ? 0 : S.idle + 1;
  if (S.idle < CFG.frost.limit) return;
  S.idle = 0;
  S.chill = CFG.frost.turns;
  say(`몸이 얼어붙었습니다. ${CFG.frost.turns}턴 동안 이동, 공격, 스킬을 쓸 수 없습니다.`);
  emit('chill', { pos: S.player });
}

// 빈 바닥에 보급품을 떨어뜨린다. 가득 차면 가장 오래된 것이 사라진다
function dropSupply(id = pick(Object.keys(SUPPLIES).filter(k => k !== 'repair' || !shadowFight()))) {
  const spots = freeTiles().filter(i => !S.fire[i] && !dropAt(i) && !chestAt(i) && !trapAt(i) && !webAt(i));
  if (!spots.length) return;
  if (S.drops.length >= CFG.maxDrops) S.drops.shift();
  const pos = pick(spots);
  S.drops.push({ pos, id });
  say(`${SUPPLIES[id].name} 보급품이 떨어졌습니다.`);
  emit('drop', { pos });
}

const waveWon = () => shadowFight() ? !S.enemies.some(e => e.type === 'shadow') : S.kills >= CFG.goal && S.hasKey && !S.enemies.some(isElite);

// ───── 도박사의 상자와 버프 ─────
// 처치한 자리에, 그 자리가 안 되면 가까운 바닥에 둔다. 웨이브를 끝낸 처치의 상자는 주울 틈이 없어 바로 연다
function leaveChest(from) {
  if (S.chestCount >= CFG.chest.max) return;
  if (waveWon()) { S.chestCount++; openChest(from); return; }
  const fits = i => S.tiles[i] > 0 && !occupied(i) && i !== S.key && !dropAt(i) && !chestAt(i);
  const score = i => dist(from, i) + (S.warn.includes(i) ? 100 : 0) + Math.random() / 2;
  const pos = fits(from) ? from : all().filter(fits).map(i => [score(i), i]).sort((a, b) => a[0] - b[0])[0]?.[1];
  if (pos === undefined) return;
  S.chestCount++;
  S.chests.push({ pos });
  emit('chestdrop', { pos });
}
const between = ([low, high]) => low + rand(high - low + 1);
const LOOT = {
  zix: (n = between(CFG.chest.zix)) => { S.zix += n; return `${n} ZIX$`; },
  dark: () => { const n = between(CFG.chest.dark); S.dark += n; return `${n} Dark ZIX$`; },
  heal: () => {
    if (S.hp >= S.maxHp) return LOOT.zix();
    const before = S.hp;
    heal(Math.ceil(S.maxHp * CFG.chest.heal));
    return `체력 ${S.hp - before} 회복`;
  },
  buff: () => { const id = pick(Object.keys(BUFFS)); gainBuff(id); return `${BUFFS[id].name} 버프`; },
  // 장비는 보관함에 넣기만 한다. 턴 중에 저절로 장착되면 날개처럼 판이 바뀌는 것이 있다
  gear: () => {
    const pool = [...Object.keys(ITEMS).filter(id => !S.items.includes(id) && !innate(id) && !ITEMS[id].job && held(ITEMS[id].type).length < holdLimit(ITEMS[id].type)),
                  ...Object.keys(SIDEARMS).filter(id => !S.sidearms.includes(id))];
    if (!pool.length) return LOOT.zix(CFG.chest.spare);
    const id = pick(pool);
    if (SIDEARMS[id]) { S.sidearms.push(id); S.sidearm ||= id; return `보조 무기 ${SIDEARMS[id].name}`; }
    S.items.push(id);
    return `${KIND[ITEMS[id].type]} ${ITEMS[id].name}`;
  }
};
function gainBuff(id) {
  const fresh = !S.buffs[id];
  S.buffs[id] = BUFFS[id].turns;
  // 이번 턴에 이미 걸음을 정했으면 바로 더한다
  if (id === 'speed' && fresh && S.rolled && !S.webbed && !stoneLocked() && !iced()) S.steps += BUFFS.speed.amount;
}
function openChest(pos) {
  const odds = Object.entries(CFG.chest.odds);
  let roll = Math.random() * odds.reduce((n, o) => n + o[1], 0);
  const [kind] = odds.find(o => (roll -= o[1]) < 0) || odds[0];
  const text = LOOT[kind]();
  say(`상자를 열었습니다: ${text}.`);
  emit('chest', { pos, text });
}

function checkClear() {
  if (!playing() || S.tutorial || !waveWon()) return false;
  restoreWeapon();
  if (!S.hitWave) note('flawless');
  heal(CFG.clearHeal);
  say(`${S.floor}웨이브 돌파! 체력 ${CFG.clearHeal} 회복.`);
  const pool = Object.keys(ITEMS).filter(id => !S.items.includes(id) && !innate(id) && !ITEMS[id].job);
  S.choices = [];
  while (S.choices.length < 3 && pool.length) S.choices.push(pool.splice(rand(pool.length), 1)[0]);
  if (!S.choices.length) S.choices = ['zix'];
  S.mode = null;
  // 마지막 웨이브는 보상 전에 엔딩을 보고 무한 모드와 끝내기 중에서 고른다
  S.phase = S.floor === CFG.ending && !S.endless ? 'ending' : 'reward';
  emit('clear');
  return true;
}

// ───── 엔딩 ─────
function goEndless() {
  if (S.phase !== 'ending') return;
  S.endless = true;
  S.phase = 'reward';
  emit('select');
}
function finishRun() {
  if (S.phase !== 'ending') return;
  S.phase = 'done';
  emit('select');
}

// ───── 보상, 정비, 상점 ─────
function setEquip(id, on) {
  if (on === equipped(id) || !S.items.includes(id)) return;
  if (on && worn(ITEMS[id].type).length >= equipLimit(ITEMS[id].type)) return;
  if (on) S.equipped.push(id); else S.equipped.splice(S.equipped.indexOf(id), 1);
  if (id === 'vital') {
    const n = on ? CFG.vitalBonus : -CFG.vitalBonus;
    S.maxHp += n;
    // 벗을 때 깎지 못한 체력은 다시 착용할 때 덜 준다 (바꿔 끼며 회복하는 것을 막는다)
    const next = on ? S.hp + n - S.vitalDebt : S.hp + n;
    S.vitalDebt = !on && next < 1 ? 1 - next : 0;
    S.hp = Math.max(1, Math.min(S.maxHp, next));
  }
}
// 날개는 이번 턴에 이동도 공격도 하기 전, 바닥 위에서만 바꾼다
const wingsFree = () => !iced() && !S.slate && !S.attacked && !S.shots && S.tiles[S.player] > 0 && (flying() ? S.steps === wingSteps() : !S.rolled && !S.moved);
const canSwap = () => S.phase === 'camp' || acting();
const canToggle = id => canSwap() && S.items.includes(id) &&
  (equipped(id) || worn(ITEMS[id].type).length < equipLimit(ITEMS[id].type)) &&
  (id !== 'wings' || S.phase === 'camp' || wingsFree()) &&
  !(id === 'bloodsword' && S.phase !== 'camp' && equipped(id) && S.shots > 0);
function toggleEquip(id) {
  if (!canToggle(id)) return;
  setEquip(id, !equipped(id));
  emit('select');
  if (S.phase !== 'play') return;
  S.mode = null;
  recount();
  if (id === 'witch' && !equipped(id)) S.witch = 0;
  // 유물을 벗으면 불러낸 것도 사라진다
  if (id === 'clone' && !equipped(id)) S.allies = S.allies.filter(a => a.kind !== 'clone');
  if (id === 'turret' && !equipped(id) && turret()) { S.allies.splice(S.allies.indexOf(turret()), 1); S.cd.turret = cdOf('turret'); }
  if (id === 'wings') {
    Object.assign(S, { dice: [], chosen: null, bonus: false, rolled: flying(), steps: flying() ? wingSteps() : 0 });
    S.path = [snapshot()];
  }
  // 날개를 잃은 열쇠가 설 수 없는 곳에 있으면 옮긴다
  if (!equipped(id)) settleGear(id);
  commit();
}

// 보상을 받은 뒤: 엘리트를 쓰러뜨렸다면 보상이 한 번 더 나온다
function afterReward() {
  S.bonusRound = false;
  if ((S.eliteBonus || 0) > 0) {
    S.eliteBonus--;
    const pool = Object.keys(ITEMS).filter(id => !S.items.includes(id) && !innate(id) && !ITEMS[id].job);
    S.choices = [];
    while (S.choices.length < 3 && pool.length) S.choices.push(pool.splice(rand(pool.length), 1)[0]);
    if (S.choices.length) { S.phase = 'reward'; S.bonusRound = true; return; }
  }
  S.phase = 'camp';
}
function gain(id) {
  S.items.push(id);
  setEquip(id, true); // 칸이 남으면 바로 장착
  S.pending = null;
  afterReward();
  emit('select');
}

function takeReward(id) {
  if (S.phase !== 'reward' || !S.choices.includes(id)) return;
  if (id === 'zix') { S.zix += CFG.zix.emptyReward; afterReward(); return; }
  const type = ITEMS[id].type;
  if (held(type).length >= holdLimit(type)) { S.pending = id; S.phase = 'discard'; } else gain(id);
}
function skipReward() { if (S.phase === 'reward') afterReward(); }

function discard(id) {
  if (S.phase !== 'discard' || !held(ITEMS[S.pending].type).includes(id)) return;
  setEquip(id, false);
  S.items.splice(S.items.indexOf(id), 1);
  for (const g of S.cloneGear) for (const slot of ['relic', 'passive']) if (g[slot] === id) g[slot] = null;
  gain(S.pending);
}
function cancelDiscard() { if (S.phase === 'discard') { S.pending = null; S.phase = 'reward'; } }

function equipWeapon(family) {
  if (!canSwap() || !(family in S.weapons) || S.weapon === family || (playing() && shadowFight())) return;
  S.weapon = family;
  emit('select');
  if (S.phase === 'play') {
    recount();
    S.mode = null;
    commit();
  }
}

// 상점 가격. 살 수 없는 물건이면 null
function weaponPrice(family) {
  if (!(family in S.weapons)) return CFG.price.weapon;
  const next = S.weapons[family] + 1, tier = WEAPONS[family].tiers[next];
  return tier && !tier.master ? CFG.price.upgrade[next - 1] : null;
}
// 마스터 무기: 상점 등급을 끝까지 올린 주무기를 Dark ZIX$와 ZIX$로 올린다
const masterReady = family => family in S.weapons && !!WEAPONS[family].tiers[S.weapons[family] + 1]?.master;
const canMaster = family => isShopOpen() && masterReady(family) && S.dark >= CFG.master.dark && S.zix >= CFG.master.zix;
function buyMaster(family) {
  if (!canMaster(family)) return;
  S.dark -= CFG.master.dark;
  S.zix -= CFG.master.zix;
  S.weapons[family]++;
  emit('buy');
}
function buyWeapon(family) {
  const price = WEAPONS[family] ? weaponPrice(family) : null;
  if (!isShopOpen() || price === null || S.zix < price) return;
  S.zix -= price;
  emit('buy');
  if (family in S.weapons) S.weapons[family]++; else S.weapons[family] = 0;
}
function buySupply(id) {
  const item = SUPPLIES[id];
  if (!isShopOpen() || !item || S.zix < item.price || S.supplies.length >= supplySlots()) return;
  S.zix -= item.price;
  S.supplies.push(id);
  emit('buy');
}
function buySide(id) {
  const item = SIDEARMS[id];
  if (!isShopOpen() || !item || S.sidearms.includes(id) || S.zix < item.price) return;
  S.zix -= item.price;
  S.sidearms.push(id);
  if (!S.sidearm) S.sidearm = id;
  emit('buy');
}
// 같은 것을 다시 고르면 벗는다
function equipSide(id) {
  if (!canSwap() || !S.sidearms.includes(id)) return;
  S.sidearm = S.sidearm === id ? null : id;
  emit('select');
  if (S.phase === 'play') { S.mode = null; commit(); }
}
const darkPrice = id => DARK[id]?.prices[S.perks[id]] ?? null;
function buyDark(id) {
  const price = darkPrice(id);
  if (!isShopOpen() || price === null || S.dark < price) return;
  S.dark -= price;
  S.perks[id]++;
  if (id === 'hp') { S.maxHp += 2; S.hp += 2; }
  emit('buy');
}

// ───── 분신의 장비 ─────
// slot: relic, passive, supply. value가 비면 벗긴다
function setCloneGear(n, slot, value) {
  const g = S.cloneGear[n], a = clones().find(c => c.n === n);
  value = value || null;
  if (!canSwap() || !g || !(slot in g) || g[slot] === value) return;
  if (slot === 'supply') {
    if (value) {
      const at = S.supplies.indexOf(value);
      if (at < 0) return;
      S.supplies.splice(at, 1);
      if (g.supply) S.supplies.push(g.supply);
    } else {
      if (S.supplies.length >= supplySlots()) { S.notice = '보급품 칸이 가득 차서 돌려받을 수 없습니다.'; return; }
      S.supplies.push(g.supply);
    }
  } else {
    if (value && !(S.items.includes(value) && ITEMS[value].type === slot && CLONE_ITEMS.includes(value))) return;
    if (a && S.phase === 'play' && g[slot] === 'wings' && S.tiles[a.pos] <= 0) return; // 구멍 위의 분신은 날개를 벗지 못한다
  }
  g[slot] = value;
  if (a) {
    a.maxHp = CFG.cloneHp + (gearHas(a, 'vital') ? CFG.vitalBonus : 0); // 늘어난 체력은 다음에 불러낼 때 채워진다
    a.hp = Math.min(a.hp, a.maxHp);
  }
  emit('select');
  if (S.phase === 'play') { S.mode = null; commit(); }
}

function nextWave() {
  if (S.phase !== 'camp') return;
  S.floor++;
  newFloor();
}

// ───── 생성 ─────
function towards(from, to) {
  const dr = row(to) - row(from), dc = col(to) - col(from);
  return Math.abs(dr) >= Math.abs(dc) ? [Math.sign(dr) || 1, 0] : [0, Math.sign(dc)];
}

function spawn(type) {
  if (shadowFight()) return false;
  const free = freeTiles().filter(i => !S.fire[i] && !dropAt(i) && !trapAt(i) && !webAt(i) && !jailAt(i));
  let spots = free.filter(i => dist(i, S.player) >= 3);
  if (!spots.length) spots = free.filter(i => dist(i, S.player) >= 2);
  if (!spots.length) return false;
  if (type === 'quint') {
    for (let k = 0; k < 5 && spots.length; k++) addEnemy('quint', spots.splice(rand(spots.length), 1)[0]);
    return true;
  }
  if (!type) {
    const pool = ['chaser', 'chaser', 'archer'];
    const count = t => S.enemies.filter(e => e.type === t).length;
    if (S.floor >= 2) pool.push('ghost');
    if (S.floor >= 2 && count('sniper') < 2) pool.push('sniper');
    if (S.floor >= 3) pool.push('heavy');
    if (S.floor >= 3 && count('shaman') < 1) pool.push('shaman');
    if (S.floor >= 4 && count('slime') < 1) pool.push('slime');
    if (S.floor >= 5 && count('flamer') < 1) pool.push('flamer');
    if (S.floor >= 7 && count('mage') < 1) pool.push('mage');
    if (S.floor >= 6 && count('bellman') < 1) pool.push('bellman');
    const local = zoneOf().enemy;
    if (local && count(local) < 1) pool.push(local);
    type = pick(pool);
  }
  addEnemy(type, pick(spots));
  return true;
}
function addEnemy(type, pos) {
  const t = TYPES[type], hp = t.hp + t.hpGrow * Math.floor((S.floor - 1) / CFG.bossEvery);
  S.enemies.push({ id: S.nextId++, type, pos, hp, maxHp: hp, ready: type === 'ghost', charging: false, aim: null, mark: null, under: false, rooted: 0, rest: 0, timer: 0, face: towards(pos, S.player) });
  emit('spawn', { pos });
}
// 새로 나올 자리를 셀 때 갈라진 슬라임은 몇 마리든 하나로 세고, 정령과 분열 개체는 세지 않는다
function crowd() {
  const count = t => S.enemies.filter(e => e.type === t).length, slimes = count('slime');
  return S.enemies.length - count('spirit') - count('umbra') - count('fragment') - count('imp') - slimes + Math.min(1, slimes);
}

// ───── 특수 타일 ─────
function layTiles() {
  const z = zoneOf();
  if (z.belts) { S.layout = beltLoops(); all().forEach(relay); }
  const pool = all().filter(i => dist(i, S.player) >= 2);
  const take = () => pool.splice(rand(pool.length), 1)[0];
  for (const [type, count] of Object.entries(z.tiles)) {
    for (let n = 0; n < count && pool.length > 1; n++) {
      const i = take();
      if (type === 'portal') {
        const j = take();
        S.special[i] = { type, pair: j, no: n + 1 };
        S.special[j] = { type, pair: i, no: n + 1 };
      } else if (type === 'belt') S.special[i] = { type, dir: pick(DIRS.filter(d => offset(i, d[0], d[1]) >= 0)) };
      else S.special[i] = { type };
    }
  }
}
// 팩토리의 컨베이어: 바깥부터 겹겹의 고리가 각각 아무 방향으로 돈다
function beltLoops() {
  const spin = [0, 1, 2].map(() => rand(2) === 0), middle = pick(DIRS);
  return all().map(i => {
    const r = row(i), c = col(i), k = Math.min(r, c, N - 1 - r, N - 1 - c), end = N - 1 - k;
    if (k === (N - 1) / 2) return middle;
    if (spin[k]) return r === k && c < end ? [0, 1] : c === end && r < end ? [1, 0] : r === end && c > k ? [0, -1] : [-1, 0];
    return c === k && r < end ? [1, 0] : r === end && c < end ? [0, 1] : c === end && r > k ? [-1, 0] : [0, -1];
  });
}
// 팩토리에서 비어 있는 바닥은 다시 컨베이어가 된다
function relay(i) {
  if (S.layout && S.tiles[i] > 0 && !S.special[i]) S.special[i] = { type: 'belt', dir: S.layout[i] };
}
// 팩토리: 예고한 화약통을 터뜨리고 새 통을 놓는다
function factoryBlast() {
  const at = S.fuseAt;
  if (at === null) return;
  S.fuseAt = null;
  if (barrelAt(at)) blowBarrel(at);
  const want = zoneOf().tiles.barrel;
  const spots = freeTiles().filter(i => i !== at && dist(i, S.player) >= 2 && !S.fire[i] && !dropAt(i) && !trapAt(i) && !webAt(i) && !S.bombs.some(b => b.pos === i));
  if (all().filter(barrelAt).length >= want || !spots.length) return;
  const to = pick(spots);
  S.special[to] = { type: 'barrel' };
  emit('place', { pos: to });
}
function clearSpecial(i) {
  const s = S.special[i];
  if (!s) return;
  delete S.special[i];
  if (s.pair !== undefined) delete S.special[s.pair]; // 포탈은 한쪽이 사라지면 짝도 사라진다
}

// from에서 to로 들어섰을 때 타일이 데려가는 다음 칸. 없으면 null. careful이면 구멍으로는 가지 않는다
function rideTarget(from, to, careful) {
  const s = S.special[to];
  if (!s) return null;
  const dr = Math.sign(row(to) - row(from)), dc = Math.sign(col(to) - col(from));
  const j = s.type === 'ice' ? offset(to, dr, dc) : s.type === 'spring' ? offset(to, dr * 2, dc * 2) : s.type === 'portal' ? s.pair : -1;
  if (j < 0 || j === to || occupied(j) || (careful && S.tiles[j] <= 0)) return null;
  return j;
}
// 내가 i로 걸었을 때 최종 도착하는 칸 (미리 보기)
function rideEnd(i) {
  if (flying()) return i;
  let a = S.player, b = i;
  for (let k = 0; k < CFG.rideMax; k++) {
    const j = rideTarget(a, b, true);
    if (j === null) break;
    const portal = S.special[b].type === 'portal';
    a = b; b = j;
    if (portal) break;
  }
  return b;
}
// 내가 타일에 실려 간다. 되돌릴 수 없는 일이 생겼으면 true
function rideSelf(from, to) {
  let a = from, b = to, locked = false;
  for (let k = 0; k < CFG.rideMax && playing() && !S.webbed && !flying(); k++) {
    const j = rideTarget(a, b, true);
    if (j === null) break;
    const type = S.special[b].type;
    emit('move', { unit: 'player', how: type === 'ice' ? 'step' : type === 'spring' ? 'vault' : 'hook', from: b, to: j });
    S.player = j;
    if (arrive(j)) locked = true;
    if (type === 'portal') break;
    a = b; b = j;
  }
  return locked;
}
const flyer = u => u.type === 'ghost' || u.type === 'spirit' || !!u.under || gearHas(u, 'wings'); // 땅속의 두더지도 바닥의 영향이 없다
// 때리거나 겨눌 수 있는 적 (땅속의 두더지는 빠진다)
const foeAt = i => { const e = enemyAt(i); return e && !e.under ? e : undefined; };
const foes = () => S.enemies.filter(e => !e.under);
// 타일에 실려 가는가. 보스, 나는 것, 고정된 것은 제외
const rides = u => !flyer(u) && !(u.type && isBig(u)) && !FIXED.includes(u.kind);
// 스스로 걸어 들어가면 구멍까지 실려 가는 칸인가
function deadly(unit, to) {
  if (!rides(unit)) return false;
  let a = unit.pos, b = to;
  for (let k = 0; k < CFG.rideMax; k++) {
    const j = rideTarget(a, b, false);
    if (j === null) return false;
    if (S.tiles[j] <= 0) return true;
    if (S.special[b].type === 'portal') return false;
    a = b; b = j;
  }
  return false;
}

// 컨베이어: 턴이 끝날 때 위에 있는 것을 한 칸 옮긴다
const beltNext = i => S.special[i]?.type === 'belt' ? offset(i, ...S.special[i].dir) : -1;
const beltRisk = () => { const j = beltNext(S.player); return !flying() && !jailAt(S.player) && j >= 0 && !occupied(j) && (S.tiles[j] <= 0 || !!S.special[j]?.trap); };
function runBelts() {
  // 앞사람이 비켜야 뒷사람이 움직일 수 있으므로, 더 움직이는 것이 없을 때까지 돈다. 한 번씩만 옮긴다
  // 감옥 칸 위에 있는 것은 실려 가지 않는다
  const waiting = [...(!flying() && !jailAt(S.player) && beltNext(S.player) >= 0 ? [null] : []),
                   ...[...S.enemies, ...S.allies].filter(u => rides(u) && !jailAt(u.pos) && beltNext(u.pos) >= 0)]
    .map(u => ({ u, at: u ? u.pos : S.player }));
  for (let moved = true; moved;) {
    moved = false;
    for (const item of [...waiting]) {
      if (!playing()) return;
      const { u, at } = item, j = beltNext(at);
      const gone = u ? !alive(u) || u.pos !== at : S.player !== at;
      if (!gone && (j < 0 || occupied(j))) continue;
      waiting.splice(waiting.indexOf(item), 1);
      if (gone) continue;
      moved = true;
      if (u) {
        if (u.aim) u.aim = null;
        moveUnit(u, j);
        if (alive(u) && u.pos === j && S.tiles[j] <= 0) drop(u);
        continue;
      }
      emit('move', { unit: 'player', how: 'step', from: at, to: j });
      S.player = j;
      if (S.tiles[j] <= 0) {
        if (!rescue(j)) { say('컨베이어에 밀려 떨어졌습니다.'); defeat('컨베이어에 밀려 구멍에 빠졌습니다.'); }
      } else { arrive(j); rideSelf(at, j); }
    }
  }
}

// 화약통: 주변 8칸 중 일부가 함께 터진다
function blowBarrel(i) {
  if (!barrelAt(i)) return;
  delete S.special[i];
  const pool = blastCells(i).filter(j => j !== i && S.tiles[j] > 0), cells = [];
  while (cells.length < CFG.barrelTiles && pool.length) cells.push(pool.splice(rand(pool.length), 1)[0]);
  say('화약통이 터졌습니다.');
  emit('explode', { pos: i, cells: [i, ...cells] });
  beat++;
  const present = new Set(S.enemies);
  for (const j of cells) {
    if (barrelAt(j)) { blowBarrel(j); continue; }
    const e = enemyAt(j);
    if (e) { if (present.has(e)) hurt(e, CFG.barrelDamage, 'barrel'); }
    else if (allyAt(j)) damageAlly(allyAt(j), CFG.barrelDamage, true);
    else if (j === S.player) damagePlayer(CFG.barrelDamage, '화약통 폭발에 휘말렸습니다.', true);
    damageTile(j);
  }
  relay(i);
  beat++;
}

function reviveCorpses() {
  for (const { pos, own } of S.corpses) {
    if (S.allies.filter(a => a.kind === 'zombie').length >= CFG.maxZombies) break;
    if (S.tiles[pos] > 0 && !occupied(pos) && !S.fire[pos]) {
      S.allies.push({ id: S.nextId++, kind: 'zombie', pos, hp: CFG.zombieHp });
      say('쓰러진 적이 좀비로 일어났습니다.');
      emit('revive', { pos });
      if (own) wear('necro');
    }
  }
  S.corpses = [];
}

// ───── 주사위와 이동 ─────
function snapshot() {
  return { pos: S.player, hasKey: S.hasKey, key: S.key, allies: S.allies.map(a => [a.id, a.pos]),
           supplies: [...S.supplies], drops: [...S.drops], worn: [S.wear.pole || 0, S.wear.wings || 0], winged: S.winged };
}
// 취소할 수 없는 행동 뒤에 호출한다
function commit() {
  S.path[S.path.length - 1] = snapshot();
  S.lock = S.path.length - 1;
}

const stepsFrom = sum => S.witch > 0 ? Math.ceil(sum / 2) : sum;
const rolledSteps = sum => Math.max(1, stepsFrom(sum) + (curse().steps || 0) + JOBS[S.job].steps + (S.suit ? CFG.robot.steps : 0) + buffed('speed') - (S.drain || 0)); // 저주와 직업, 버프는 턴마다 한 번만 적용한다

function roll() {
  if (!acting() || S.rolled) return;
  S.dice = S.rig ? [...S.rig] : [die(), die()]; // rig는 튜토리얼에서만 쓴다
  S.steps = rolledSteps(S.dice[0] + S.dice[1]);
  S.rolled = true;
  S.bonus = S.dice[0] === 3 && S.dice[1] === 3;
  if (S.bonus) say('더블 3! 한 번 더 굴릴 수 있습니다.');
  emit('dice');
}

function rollBonus() {
  if (!acting() || !S.bonus) return;
  const a = die(), b = die(), n = stepsFrom(a + b);
  S.dice.push(a, b);
  S.steps += n;
  S.bonus = false;
  S.bonusUsed = true;
  emit('dice');
  say(`추가 주사위로 ${n}걸음을 더 얻었습니다.`);
}

const canEye = () => able() && !flying() && !stoneLocked() && has('eye') && S.cd.eye === 0 && S.rolled && !S.moved && !S.bonusUsed && !S.chosen;

function useEye() {
  if (!canEye()) return;
  for (let k = 0; k < CFG.eyeDice; k++) S.dice.push(die());
  wear('eye');
  S.picking = true;
  S.picks = [];
  S.mode = null;
  emit('dice');
}

function pickDie(k) {
  if (!playing() || !S.picking || k < 0 || k >= S.dice.length) return;
  const at = S.picks.indexOf(k);
  if (at >= 0) S.picks.splice(at, 1); else S.picks.push(k);
  emit('select');
  if (S.picks.length < 2) return;
  S.chosen = [...S.picks];
  S.steps = rolledSteps(S.dice[S.chosen[0]] + S.dice[S.chosen[1]]);
  S.picking = false;
  S.cd.eye = cdOf('eye');
  say(`도박사의 눈: ${S.steps}걸음.`);
}

// dir 방향으로 한 걸음에 갈 수 있는 칸. 구멍에 막히면 -1
function reachFrom(i, [dr, dc], flies = flying(), vaults = has('pole')) {
  const next = offset(i, dr, dc);
  if (next < 0 || flies || S.tiles[next] > 0) return next;
  if (!vaults) return -1;
  for (let k = 2; k <= CFG.poleGap + 1; k++) {
    const j = offset(i, dr * k, dc * k);
    if (j < 0 || S.tiles[j] > 0) return j;
  }
  return -1;
}

function legalSteps() {
  if (!able() || !S.rolled || S.webbed || S.steps <= 0) return [];
  const seen = new Set(S.path.map(p => p.pos));
  const hovering = S.tiles[S.player] <= 0; // 구멍 위에서는 좀비와 자리를 바꾸지 않는다
  return DIRS.map(d => reachFrom(S.player, d))
    .filter(i => i >= 0 && !enemyAt(i) && !blocked(i) && !seen.has(i) && !(hovering && allyAt(i)) && !FIXED.includes(allyAt(i)?.kind));
}
const canUndo = () => acting() && S.path.length - 1 > S.lock;
const canEnd = () => acting() && S.rolled; // 걸음이 남아 있어도 끝낼 수 있다

// 칸에 놓인 열쇠와 보급품을 줍고 상자를 연다. 상자를 열었으면 true (되돌릴 수 없다)
function collect(i) {
  if (S.key === i) { S.key = null; S.hasKey = true; say('열쇠를 얻었습니다.'); emit('key', { pos: i }); }
  const drop = dropAt(i);
  if (drop && S.supplies.length < supplySlots()) {
    S.supplies.push(drop.id);
    S.drops.splice(S.drops.indexOf(drop), 1);
    emit('pickup', { pos: i });
    say(`${SUPPLIES[drop.id].name}을(를) 주웠습니다.`);
  }
  pickHerb(i);
  const chest = chestAt(i);
  if (!chest) return false;
  S.chests.splice(S.chests.indexOf(chest), 1);
  openChest(i);
  return true;
}

// 플레이어가 새 칸에 도착한 뒤의 처리. 되돌릴 수 없는 일이 생겼으면 true
function arrive(i) {
  if (has('footprint') && !S.foot.includes(i)) S.foot.push(i);
  const opened = collect(i);
  const caught = !flying() && snap(i);
  if (caught) damagePlayer(CFG.engineer.damage, '함정 컨베이어를 밟았습니다.', true);
  const stuck = webAt(i);
  if (stuck) {
    S.webs.splice(S.webs.indexOf(i), 1);
    Object.assign(S, { webbed: true, steps: 0, bonus: false });
    say('거미줄에 걸려 이동이 끝났습니다.');
    emit('webbed', { pos: i });
  }
  if (!S.fire[i]) return stuck || caught || opened;
  damagePlayer(CFG.fireDamage, '불길에 데었습니다.', true);
  return true;
}

function step(i) {
  if (!legalSteps().includes(i)) return;
  const friend = allyAt(i);
  if (friend) { emit('move', { unit: friend.id, from: i, to: S.player }); friend.pos = S.player; } // 좀비와는 자리를 바꾼다
  const from = S.player;
  emit('move', { unit: 'player', how: dist(from, i) > 1 ? 'vault' : 'step', from, to: i });
  // 날개는 턴에 한 번, 장대는 뛰어넘을 때마다 닳는다
  if (flying()) { if (!S.winged && usable('wings')) { S.winged = true; wear('wings'); } }
  else if (dist(from, i) > 1) wear('pole');
  if (S.twin) S.twin.now.steps.push([row(i) - row(from), col(i) - col(from)]);
  S.player = i;
  S.steps--;
  S.moved = true;
  S.mode = null;
  let locked = arrive(i);
  if (friend && S.fire[friend.pos]) { burnUnit(friend.pos); locked = true; }
  if (rideSelf(from, i)) locked = true;
  S.path.push(snapshot());
  if (locked) S.lock = S.path.length - 1;
  checkClear();
}

function undo() {
  if (!canUndo()) return;
  S.path.pop();
  const last = S.path[S.path.length - 1];
  emit('move', { unit: 'player', how: 'step', from: S.player, to: last.pos });
  Object.assign(S, { player: last.pos, hasKey: last.hasKey, key: last.key, supplies: [...last.supplies], drops: [...last.drops], winged: last.winged });
  [S.wear.pole, S.wear.wings] = last.worn;
  for (const [id, pos] of last.allies) { const a = S.allies.find(x => x.id === id); if (a) a.pos = pos; }
  S.steps++;
}

function hookTargets() {
  const list = [];
  if (!able() || !has('hook') || S.webbed || stoneLocked() || S.cd.hook > 0) return list;
  for (const [dr, dc] of DIRS) {
    for (let k = 1; k < N; k++) {
      const j = offset(S.player, dr * k, dc * k);
      if (j < 0 || enemyAt(j) || blocked(j)) break;
      if (S.tiles[j] > 0 && !allyAt(j) && lit(j)) list.push(j);
    }
  }
  return list;
}

function toggleHook() {
  if (S.mode?.type === 'hook') S.mode = null;
  else if (hookTargets().length) S.mode = { type: 'hook' };
}

function hook(i) {
  if (!hookTargets().includes(i)) return;
  const dr = Math.sign(row(i) - row(S.player)), dc = Math.sign(col(i) - col(S.player));
  for (let j = offset(S.player, dr, dc); j !== i; j = offset(j, dr, dc)) collect(j);
  emit('move', { unit: 'player', how: 'hook', from: S.player, to: i });
  S.player = i;
  S.cd.hook = cdOf('hook');
  wear('hook');
  S.moved = true;
  S.mode = null;
  say('갈고리로 날아갔습니다.');
  arrive(i);
  S.path = [snapshot()];
  S.lock = 0;
  checkClear();
}

// ───── 스킬 ─────
const canShield = () => able() && has('shield') && S.cd.shield === 0 && !S.attacked && !S.shots;
function useShield() {
  if (!canShield()) return;
  S.guard = true;
  S.cd.shield = CFG.cooldown.shield;
  wear('shield');
  S.warded = true; // 무기를 바꿔도 공격 기회는 돌아오지 않는다
  recount();
  commit();
  say('방패를 들었습니다. 다음 공격 한 번을 패리합니다.');
  emit('skill', { pos: S.player });
}

const canEat = () => able() && has('burger') && S.cd.burger === 0 && S.hp < S.maxHp;
function eatBurger() {
  if (!canEat()) return;
  const before = S.hp;
  heal(Math.floor(S.maxHp * CFG.burgerRate));
  S.cd.burger = CFG.cooldown.burger;
  wear('burger');
  say(`치즈버거로 체력 ${S.hp - before} 회복.`);
}

const canSpiders = () => able() && has('spiders') && S.cd.spiders === 0 && S.enemies.length > 0 && !S.frozen;
function useSpiders() {
  if (!canSpiders()) return;
  const spots = all().filter(i => S.tiles[i] > 0 && !occupied(i) && i !== S.key && !S.warn.includes(i)).sort((a, b) => dist(a, S.player) - dist(b, S.player)).slice(0, CFG.spiders.count);
  if (!spots.length) return;
  S.cd.spiders = cdOf('spiders');
  wear('spiders');
  for (const pos of spots) S.allies.push({ id: S.nextId++, kind: 'spiderling', pos, hp: 1, maxHp: 1, turns: CFG.spiders.turns });
  say(`거미 ${spots.length}마리가 나타났습니다. ${CFG.spiders.turns}턴 동안 싸웁니다.`);
  emit('skill', { pos: S.player, sound: 'revive' });
}
function spiderAct(a) {
  let steps = CFG.spiders.steps, hits = CFG.spiders.hits;
  while (S.allies.includes(a) && playing()) {
    const g = nearestFoe(a);
    if (!g) break;
    if (dist(a.pos, g.pos) === 1) {
      if (hits-- <= 0) break;
      emit('strike', { unit: a.id, from: a.pos, to: g.pos });
      hurt(g, g.net > 0 ? 2 : 1, 'spider');
    } else if (steps-- > 0) approach(a, g.pos, true);
    else break;
  }
  if (S.allies.includes(a) && --a.turns <= 0) { S.allies.splice(S.allies.indexOf(a), 1); emit('die', { pos: a.pos, kind: 'spiderling' }); }
}
const canGlass = () => able() && has('hourglass') && S.cd.hourglass === 0 && !S.frozen;
function useHourglass() {
  if (!canGlass()) return;
  S.cd.hourglass = cdOf('hourglass');
  wear('hourglass');
  S.frozen = true;
  say('시간이 멈췄습니다. 적이 이번 차례에 움직이지 못합니다.');
  emit('skill', { pos: S.player, sound: 'freeze' });
}

const canDrink = () => able() && !flying() && has('witch') && S.cd.witch === 0 && !S.rolled;
function drinkWitch() {
  if (!canDrink()) return;
  S.witch = CFG.witchTurns;
  S.cd.witch = cdOf('witch');
  wear('witch');
  say('마녀의 음료수를 마셨습니다.');
  emit('skill', { pos: S.player });
}

// ───── 되감기 시계 ─────
const canRewind = () => able() && !S.tutorial && has('rewind') && (S.rewinds || 0) < CFG.rewind.uses && HIST.length > 1;
function useRewind() {
  if (!canRewind()) return;
  const idx = Math.max(0, HIST.length - 1 - CFG.rewind.turns), old = JSON.parse(HIST[idx]);
  const keep = { zix: S.zix, dark: S.dark, rewinds: (S.rewinds || 0) + 1 };
  countUse('rewind');
  HIST = HIST.slice(0, idx + 1);
  S = Object.assign(old, keep);
  S.mode = null;
  wear('rewind');
  say(`시계를 되감았습니다. ${S.turn}턴으로 돌아왔습니다. ZIX$와 Dark ZIX$는 그대로입니다.`);
  emit('skill', { pos: S.player });
}

// ───── 도굴꾼의 삽 ─────
const canDig = () => able() && has('shovel') && S.cd.shovel === 0 && !shadowFight();
const digSpots = () => !canDig() ? [] : all().filter(i => S.tiles[i] > 0 && i !== S.player && dist(i, S.player) <= CFG.shovel.range && !occupied(i) &&
  !trapAt(i) && !jailAt(i) && !S.special[i] && !S.fire[i] && !dropAt(i) && !chestAt(i) && i !== S.key && lit(i));
function toggleDig() {
  if (S.mode?.type === 'dig') S.mode = null;
  else if (digSpots().length) S.mode = { type: 'dig' };
}
function dig(i) {
  if (!digSpots().includes(i)) return;
  S.cd.shovel = cdOf('shovel');
  wear('shovel');
  S.mode = null;
  emit('place', { pos: i });
  S.tiles[i] = 1;
  damageTile(i);
  let got;
  if (rand(100) < CFG.shovel.supply * 100 && S.supplies.length < supplySlots()) {
    const id = pick(Object.keys(SUPPLIES).filter(k => k !== 'repair'));
    S.supplies.push(id); got = SUPPLIES[id].name;
  } else { const n = between(CFG.shovel.zix); S.zix += n; got = `${n} ZIX$`; }
  say(`땅을 파서 ${eul(got)} 얻었습니다.`);
  commit();
}

// ───── 덫 ─────
const canTrap = () => able() && has('trap') && S.cd.trap === 0;
const trapSpots = () => !canTrap() ? [] : all().filter(i =>
  S.tiles[i] > 0 && dist(i, S.player) <= CFG.trapRange && !occupied(i) && !trapAt(i) && !webAt(i) && !S.fire[i] && i !== S.key);
function toggleTrap() {
  if (S.mode?.type === 'trap') S.mode = null;
  else if (trapSpots().length) S.mode = { type: 'trap' };
}
function placeTrap(i) {
  if (!trapSpots().includes(i)) return;
  S.traps.push(i);
  if (S.traps.length > CFG.trapMax) S.traps.shift();
  S.cd.trap = cdOf('trap');
  wear('trap');
  S.mode = null;
  say('덫을 설치했습니다.');
  emit('place', { pos: i });
  commit();
}
// 적이 덫이 있는 칸에 들어섰을 때
function springTrap(e) {
  S.traps.splice(S.traps.indexOf(e.pos), 1);
  e.rooted = CFG.trapTurns;
  if (e.type === 'knight' || e.type === 'saw') e.aim = null;
  say(`${iga(TYPES[e.type].name)} 덫에 걸렸습니다.`);
  emit('trap', { pos: e.pos });
  hurt(e, CFG.trapDamage, 'trap');
}

// ───── 보급품 ─────
const canSupply = () => acting() && !S.supplied && !curse().noSupply && S.supplies.length > 0;
const skeletonSpot = i => S.tiles[i] > 0 && !occupied(i) && !S.fire[i] && i !== S.key && !S.bombs.some(b => b.pos === i);
function selectSupply(index) {
  if (S.mode?.type === 'supply' && S.mode.index === index) S.mode = null;
  else if (canSupply() && S.supplies[index]) S.mode = { type: 'supply', index };
}

// i를 눌렀을 때 영향을 받는 칸
function supplyArea(id, i) {
  if (id === 'molotov') return [i, ...neighbors(i)];
  if (id === 'bomb' || id === 'skeleton') return blastCells(i);
  if (id === 'repair') {
    const r = Math.min(row(i), N - 2), c = Math.min(col(i), N - 2), top = r * N + c;
    return [top, top + 1, top + N, top + N + 1];
  }
  return [i];
}
function blastCells(i) {
  const cells = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const j = offset(i, dr, dc);
    if (j >= 0) cells.push(j);
  }
  return cells;
}

function useSupply(i) {
  if (!canSupply() || S.mode?.type !== 'supply') return;
  const { index } = S.mode, id = S.supplies[index];
  if (id === 'wrench') { S.notice = '수리할 장비를 고르세요.'; return; }
  if (id === 'jail' && (S.tiles[i] <= 0 || blocked(i) || !lit(i))) { S.notice = '감옥은 보이는 바닥에만 만들 수 있습니다.'; return; }
  if (id === 'slate' && (i !== S.player || S.tiles[i] <= 0)) { S.notice = '슬레이트 포션은 바닥 위의 내 칸에만 쓸 수 있습니다.'; return; }
  if (id === 'aegis' && i === S.player) { S.notice = '방패는 막을 방향의 칸을 누릅니다.'; return; }
  if (id === 'healpotion' && i !== S.player) { S.notice = '체력 회복 물약은 내 칸을 눌러 씁니다.'; return; }
  if (id === 'healpotion' && S.hp >= S.maxHp) { S.notice = '체력이 이미 가득합니다.'; return; }
  if (id === 'warp' && stoneLocked()) { S.notice = '돌이 되어 움직일 수 없습니다.'; return; }
  if ((id === 'bolt' || id === 'warp') && !lit(i)) { S.notice = '어둠 속은 겨눌 수 없습니다.'; return; }
  if (id === 'bolt' && !foeAt(i) && !barrelAt(i)) { S.notice = '번개는 적이나 화약통이 있는 칸에만 쓸 수 있습니다.'; return; }
  if (id === 'skeleton' && !all().some(skeletonSpot)) { S.notice = '해골 병사가 설 자리가 없습니다.'; return; }
  if (id === 'barricade' && !clearSpot(i)) { S.notice = '비어 있는 바닥에만 세울 수 있습니다.'; return; }
  if (id === 'warp' && (S.tiles[i] <= 0 || occupied(i))) { S.notice = '비어 있는 바닥으로만 이동할 수 있습니다.'; return; }
  S.supplies.splice(index, 1);
  S.supplied = true;
  S.mode = null;
  say(`${SUPPLIES[id].name} 사용.`);
  if (id === 'warp') warp(i); else castSupply(id, i);
  reviveCorpses();
  commit();
  checkClear();
}

// 렌치: 고를 장비를 정하면 수리를 시작한다
function repairGear(key) {
  if (!canSupply() || S.supplies[S.mode?.index] !== 'wrench' || S.mode.type !== 'supply' || !repairTargets().includes(key)) return;
  S.supplies.splice(S.mode.index, 1);
  S.supplied = true;
  S.mode = null;
  S.repairs.push({ key, turns: CFG.wrench.turns });
  settleGear(key);
  recount();
  say(`${gearTitle(key)} 수리를 시작합니다. ${CFG.wrench.turns}턴이 걸립니다.`);
  emit('place', { pos: S.player });
  commit();
}

function warp(i) {
  emit('skill', { pos: S.player });
  emit('move', { unit: 'player', how: 'hook', from: S.player, to: i });
  S.player = i;
  S.moved = true;
  arrive(i);
  S.path = [snapshot()];
}

// 던지는 보급품의 효과 (본체와 분신 공통)
function castSupply(id, i) {
  if (id === 'bomb') { S.bombs.push({ pos: i, fuse: 2 }); emit('place', { pos: i }); }
  else if (id === 'jail') buildJail(i);
  else if (id === 'smoke') {
    S.smoke = CFG.smoke.turns;
    for (const e of S.enemies) { e.aim = null; e.charging = false; e.mark = null; }
    say(`연막이 퍼졌습니다. ${CFG.smoke.turns}턴 동안 적이 나를 보지 못합니다.`);
    emit('skill', { pos: S.player, sound: 'freeze' });
  }
  else if (id === 'aegis') {
    S.aegis = { hp: CFG.aegis.hp, dir: [Math.sign(row(i) - row(S.player)), Math.sign(col(i) - col(S.player))] };
    say(`방패를 들었습니다. ${DIR_NAMES[S.aegis.dir.join()] ?? ''}쪽을 막습니다. (체력 ${CFG.aegis.hp})`);
    emit('skill', { pos: S.player, sound: 'parry' });
  }
  else if (id === 'healpotion') { heal(CFG.potion.heal); say(`체력을 ${CFG.potion.heal} 회복했습니다.`); emit('skill', { pos: S.player }); }
  else if (id === 'slate') {
    S.slate = { turns: CFG.slate.turns, hp: CFG.slate.hp };
    Object.assign(S, { rolled: true, steps: 0, bonus: false, picking: false });
    S.path = [snapshot()];
    say(`몸이 돌로 변했습니다. 추가 체력 ${CFG.slate.hp}.`);
    emit('petrify', { pos: S.player });
  }
  else if (id === 'bolt') { emit('bolt', { pos: i }); beat++; if (barrelAt(i)) blowBarrel(i); else hurt(enemyAt(i), CFG.boltDamage, 'supply'); }
  else if (id === 'barricade') {
    S.allies.push({ id: S.nextId++, kind: 'barricade', pos: i, hp: CFG.barricadeHp, maxHp: CFG.barricadeHp });
    emit('place', { pos: i });
  }
  else if (id === 'skeleton') {
    // 3x3부터 채우고, 모자라면 가까운 칸에 선다
    const far = j => Math.max(Math.abs(row(j) - row(i)), Math.abs(col(j) - col(i))) * 100 + dist(i, j);
    const spots = all().filter(skeletonSpot).sort((a, b) => far(a) - far(b)).slice(0, CFG.skeletons);
    for (const j of spots) S.allies.push({ id: S.nextId++, kind: 'skeleton', pos: j, hp: 1, maxHp: 1 });
    say(`해골 병사 ${spots.length}명이 떨어졌습니다.`);
    emit('skeletons', { cells: spots });
  }
  else if (id === 'molotov') {
    emit('fire', { cells: supplyArea(id, i).filter(j => S.tiles[j] > 0) });
    beat++;
    const burnt = supplyArea(id, i).filter(webAt);
    if (burnt.length) {
      S.webs = S.webs.filter(j => !burnt.includes(j));
      say('거미줄이 타올랐습니다.');
      const spider = S.enemies.find(e => e.type === 'spider');
      if (spider) hurt(spider, CFG.webBurnDamage, 'supply');
    }
    supplyArea(id, i).forEach(blowBarrel);
    const lit = supplyArea(id, i).filter(j => S.tiles[j] > 0);
    for (const j of lit) S.fire[j] = CFG.fireTurns; // 갈라진 슬라임이 불길로 튀지 않도록 먼저 전부 붙인다
    lit.forEach(burnUnit);
  } else {
    for (const j of supplyArea(id, i)) { S.tiles[j] = 2; relay(j); }
    emit('repair', { cells: supplyArea(id, i) });
  }
}

// 감옥: 칸을 고정한다. 안에 있는 적은 하던 공격을 거두고, 땅속의 두더지는 끌려 나온다
function buildJail(i) {
  const old = S.jails.find(j => j.pos === i);
  if (old) old.turns = CFG.jail.turns; else S.jails.push({ pos: i, turns: CFG.jail.turns });
  emit('jail', { pos: i });
  const e = enemyAt(i);
  if (!e) return;
  if (isBig(e)) { say('보스는 가둘 수 없습니다. 바닥만 고정됩니다.'); return; }
  Object.assign(e, { under: false, aim: null, mark: null, charging: false });
  say(`${iga(TYPES[e.type].name)} 감옥에 갇혔습니다.`);
}

function burnUnit(i) {
  const e = enemyAt(i);
  if (e) { if (e.type !== 'flamer') hurt(e, CFG.fireDamage, 'supply'); }
  else if (allyAt(i)) damageAlly(allyAt(i), CFG.fireDamage, true);
  else if (i === S.player) damagePlayer(CFG.fireDamage, '불길에 데었습니다.', true);
}

function explode(bomb) {
  say('폭탄이 터졌습니다.');
  const cells = blastCells(bomb.pos);
  emit('explode', { pos: bomb.pos, cells });
  beat++;
  const present = new Set(S.enemies); // 터지는 도중에 갈라져 생긴 슬라임은 맞지 않는다
  for (const i of cells) {
    const e = enemyAt(i);
    if (e) { if (present.has(e)) hurt(e, CFG.bombDamage, 'supply'); }
    else if (allyAt(i)) damageAlly(allyAt(i), CFG.bombDamage, true);
    else if (i === S.player) damagePlayer(CFG.bombDamage, '폭발에 휘말렸습니다.', true);
  }
  cells.forEach(blowBarrel);
  cells.forEach(damageTile);
  beat++;
}

// ───── 보조 무기 ─────
const sidearm = () => SIDEARMS[S.sidearm];
const canSide = () => able() && !!S.sidearm && usable(S.sidearm) && !S.sided && !flying() && S.cd[S.sidearm] === 0;
function sideTargets() {
  if (!canSide()) return [];
  const w = sidearm();
  if (w.fetch) {
    const items = [...S.drops.filter(d => S.supplies.length < supplySlots()).map(d => d.pos), ...S.chests.map(c => c.pos)].filter(lit);
    const pulls = DIRS.map(dir => ray(dir, w.range).find(j => foeAt(j) || blocked(j))).filter(j => j !== undefined && !pillarAt(j) && lit(j) && foeAt(j) && !isBig(foeAt(j)) && dist(j, S.player) > 1);
    return [...items, ...pulls];
  }
  if (w.cloud) return all().filter(i => lit(i) && !pillarAt(i) && dist(i, S.player) <= w.range);
  if (w.dig) return shadowFight() ? [] : all().filter(i => i !== S.player && S.tiles[i] > 0 && !jailAt(i) && dist(i, S.player) <= w.range && lit(i));
  const list = [];
  for (const dir of DIRS) {
    const at = ray(dir, w.range).find(j => foeAt(j) || blocked(j));
    if (at === undefined || pillarAt(at) || !lit(at)) continue;
    const e = enemyAt(at);
    if (!e || w.ignoreShield || !shieldFaces(e, S.player)) list.push(at);
  }
  return list;
}
function toggleSide() {
  if (S.mode?.type === 'side') S.mode = null;
  else if (sideTargets().length) S.mode = { type: 'side' };
}
function useSide(i) {
  if (!sideTargets().includes(i)) return;
  const id = S.sidearm, w = sidearm();
  // 곡괭이질과 화약통은 피해를 늘릴 것이 없어 과부하를 아낀다
  const level = w.dig || w.fetch || w.cloud || barrelAt(i) ? 0 : S.over, { mult, cost } = CFG.overload[level];
  if (level && !overSide(level)) { S.notice = `과부하 ${level}단계에는 ${w.name} 내구도가 ${cost} 필요합니다.`; return; }
  const sTwice = lastShot() && !w.dig && !w.fetch ? 2 : 1;
  if (sTwice > 1) { wear('lastshot'); say('마지막 한 발! 공격이 두 번 들어갑니다.'); }
  S.sided = true;
  S.cd[id] = w.cooldown;
  S.mode = null;
  say(`${w.name} 사용.`);
  if (level) overloaded(level);
  emit('side', { id, from: S.player, to: i });
  beat++;
  if (w.cloud) {
    S.clouds.push({ pos: i, turns: w.turns, dmg: Math.max(1, w.dmg + (curse().atk || 0) + buffed('power') + jobAtk()) * sTwice });
    say(`먹구름을 띄웠습니다. ${w.turns}턴 동안 번개가 내립니다.`);
  } else if (w.fetch) {
    const drop = S.supplies.length < supplySlots() ? dropAt(i) : null, chest = chestAt(i);
    if (drop) {
      S.supplies.push(drop.id); S.drops.splice(S.drops.indexOf(drop), 1);
      emit('pickup', { pos: S.player });
      say(`갈고리로 ${SUPPLIES[drop.id].name}을(를) 끌어왔습니다.`);
    } else if (chest) {
      S.chests.splice(S.chests.indexOf(chest), 1);
      S.chests.push({ pos: S.player });
      collect(S.player);
      say('갈고리로 상자를 끌어와 열었습니다.');
    } else {
      const e = enemyAt(i);
      shove(e, 2, -1);
      say('갈고리로 적을 끌어당겼습니다.');
    }
  } else if (barrelAt(i)) blowBarrel(i);
  else if (w.dig) damageTile(i);
  else if (w.charm) {
    const e = enemyAt(i);
    e.charm = { turns: w.fuse, dmg: Math.ceil(Math.max(1, w.dmg + (curse().atk || 0) + buffed('power') + jobAtk()) * mult) * avenge(e) * sTwice };
    say(`${iga(TYPES[e.type].name)} 부적이 붙었습니다. ${w.fuse}턴 뒤 폭발합니다.`);
  } else {
    const e = enemyAt(i);
    const sd = Math.ceil(Math.max(1, w.dmg + (curse().atk || 0) + buffed('power') + jobAtk()) * mult) * avenge(e) * sTwice;
    hurt(e, sd, 'side');
    if (e.type === 'doll') backlash(e);
    if (w.split && playing()) {
      const near = foes().filter(o => o !== e && lit(o.pos) && dist(o.pos, i) <= 3).sort((a, b) => dist(a.pos, i) - dist(b.pos, i)).slice(0, w.split);
      for (const o of near) if (S.enemies.includes(o)) { beat++; emit('side', { id, from: i, to: o.pos }); hurt(o, Math.max(1, Math.ceil(sd / 2)), 'side'); }
    }
  }
  wear(id, cost);
  reviveCorpses();
  commit();
  checkClear();
}


// 부적이 붙은 적은 차례가 끝날 때마다 한 턴씩 줄고, 0이 되면 3x3이 터진다
function tickCharms() {
  for (const e of [...S.enemies]) {
    if (!e.charm || !S.enemies.includes(e)) continue;
    if (--e.charm.turns > 0) continue;
    const { dmg } = e.charm, at = e.pos, cells = [at, ...neighbors(at), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([dr, dc]) => offset(at, dr, dc)).filter(j => j >= 0)];
    delete e.charm;
    say('부적이 폭발했습니다.');
    emit('explode', { pos: at, cells });
    beat++;
    const present = new Set(S.enemies);
    for (const i of cells) {
      const f = enemyAt(i);
      if (f && present.has(f)) hurt(f, dmg, 'side');
      blowBarrel(i);
    }
    if (!playing()) return;
  }
}

// ───── 저장소: 마스터리와 일일 도전은 판이 끝나도 남는다 ─────
const keep = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장할 수 없으면 이번 접속에서만 유지 */ } }
};

// ───── 유물 마스터리 ─────
// 쓴 횟수는 유물이 내구도를 쓸 때마다, 처치 수는 그 유물이 일한 턴(또는 직접 처치)에 센다
const Mastery = {
  data: null,
  load() { return this.data ||= { uses: {}, kills: {}, ...(keep.get('die-or-fall-mastery') || {}) }; },
  add(kind, id) { const d = this.load(); d[kind][id] = (d[kind][id] || 0) + 1; keep.set('die-or-fall-mastery', d); },
  count(kind, id) { return this.load()[kind][id] || 0; },
  done(id) { return this.count('uses', id) >= CFG.mastery.uses || this.count('kills', id) >= CFG.mastery.kills; },
  reset() { this.data = { uses: {}, kills: {} }; keep.set('die-or-fall-mastery', this.data); }
};
const mastered = id => ITEMS[id]?.type === 'relic' && Mastery.done(id);
const cdOf = id => Math.max(1, CFG.cooldown[id] - (mastered(id) ? CFG.mastery.cooldown : 0));
function earnMastery(id, before) {
  if (before || !Mastery.done(id)) return;
  say(`${ITEMS[id].name} 마스터리 달성! 내구도 +${CFG.mastery.durability}${CFG.cooldown[id] ? `, 쿨타임 -${CFG.mastery.cooldown}턴` : ''}.`);
  emit('skill', { pos: S.player });
}
function countUse(id) {
  if (S.tutorial) return;
  const before = Mastery.done(id);
  Mastery.add('uses', id);
  (S.usedNow ||= []).includes(id) || S.usedNow.push(id);
  note('relic');
  earnMastery(id, before);
}
// 처치한 적을 일한 유물에 올린다
function creditKills(cause) {
  if (S.tutorial) return;
  const ids = new Set(S.usedNow || []), byHand = cause === 'weapon' || cause === 'side';
  if (['turret', 'clone', 'trap'].includes(cause) && has(cause)) ids.add(cause);
  if (byHand && S.witch > 0 && has('witch')) ids.add('witch');
  if (byHand && has('bloodsword')) ids.add('bloodsword');
  for (const id of ids) {
    if (ITEMS[id]?.type !== 'relic') continue;
    const before = Mastery.done(id);
    Mastery.add('kills', id);
    earnMastery(id, before);
  }
}

// ───── 일일 도전 ─────
const Clock = { now: () => Date.now() };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const Daily = {
  st: null,
  slot: () => Math.floor(Clock.now() / CFG.daily.ms),
  state() {
    if (!this.st) this.st = keep.get('die-or-fall-daily') || { slot: -1, n: 0 };
    if (this.st.slot !== this.slot()) { this.st = { slot: this.slot(), n: 0 }; keep.set('die-or-fall-daily', this.st); }
    return this.st;
  },
  current() { const st = this.state(); return missionAt(st.slot, st.n); },
  done() { this.state().n++; keep.set('die-or-fall-daily', this.st); },
  minutesLeft() { return Math.max(1, Math.ceil(((this.slot() + 1) * CFG.daily.ms - Clock.now()) / 60000)); },
  reset() { this.st = null; keep.set('die-or-fall-daily', null); }
};
// 같은 시간대(slot)와 순번(n)이면 누구에게나 같은 도전이다
function missionAt(slot, n) {
  const r = rng(slot * 7919 + n * 104729 + 17), def = MISSIONS[Math.floor(r() * MISSIONS.length)];
  const span = Math.round((def.max - def.min) / def.step), k = Math.floor(r() * (span + 1)), value = def.min + k * def.step;
  const tier = 1 + (k / span > 0.34 ? 1 : 0) + (k / span > 0.7 ? 1 : 0);
  const table = Object.entries(MISSION_REWARDS[tier - 1]);
  let roll = r() * table.reduce((a, [, w]) => a + w, 0);
  const kind = (table.find(([, w]) => (roll -= w) < 0) || table[0])[0];
  const amount = kind === 'zix' ? 60 * tier + 30 * Math.floor(r() * 3) : kind === 'dark' ? [4, 10, 20][tier - 1] : 0;
  return { id: def.id, value, tier, text: def.text(value), reward: { kind, amount } };
}
const REWARD_NAMES = { zix: r => `${r.amount} ZIX$`, dark: r => `${r.amount} Dark ZIX$`, relic: () => '유물 1개', passive: () => '패시브 1개', sidearm: () => '보조 무기 1개', upgrade: () => '주 무기 업그레이드권', master: () => '마스터 업그레이드권' };
const rewardName = r => REWARD_NAMES[r.kind](r);
const missionKey = () => `${Daily.state().slot}:${Daily.state().n}`;
function missions() {
  if (S.misKey !== missionKey()) { S.mis = {}; S.misKey = missionKey(); } // 도전이 바뀌면 처음부터 센다
  return S.mis;
}
const missionProgress = (m = Daily.current()) => m.id === 'wave' ? S.floor : missions()[m.id] || 0;
function note(id, n = 1) {
  if (S.tutorial || !S.mis) return;
  missions()[id] = (missions()[id] || 0) + n;
  checkMission();
}
function noteKill(e, cause) {
  if (S.tutorial || !S.mis) return;
  const m = missions();
  m.burst = Math.max(m.burst || 0, S.kills - S.turnKills);
  m.kill = (m.kill || 0) + 1;
  if (['weapon', 'side', 'supply', 'fall'].includes(cause)) m[cause] = (m[cause] || 0) + 1;
  if (isBoss(e)) m.boss = (m.boss || 0) + 1;
  checkMission();
}
function checkMission() {
  if (S.tutorial || !S.mis || !['play', 'reward', 'camp'].includes(S.phase)) return;
  const m = Daily.current();
  if (missionProgress(m) < m.value) return;
  const text = giveReward(m.reward);
  Daily.done();
  S.mis = {};
  S.misKey = missionKey();
  say(`일일 도전 완료: ${m.text}. 보상 ${text}.`);
  emit('chest', { pos: S.player, text });
}
function giveReward(r) {
  if (r.kind === 'zix') { S.zix += r.amount; return `${r.amount} ZIX$`; }
  if (r.kind === 'dark') { S.dark += r.amount; return `${r.amount} Dark ZIX$`; }
  if (r.kind === 'upgrade' || r.kind === 'master') { (S.tickets ||= { upgrade: 0, master: 0 })[r.kind]++; return rewardName(r); }
  if (r.kind === 'sidearm') {
    const pool = Object.keys(SIDEARMS).filter(id => !S.sidearms.includes(id));
    if (!pool.length) { S.zix += CFG.chest.spare; return `${CFG.chest.spare} ZIX$`; }
    const id = pick(pool);
    S.sidearms.push(id); S.sidearm ||= id;
    return `보조 무기 ${SIDEARMS[id].name}`;
  }
  const pool = Object.keys(ITEMS).filter(id => ITEMS[id].type === r.kind && !S.items.includes(id) && !innate(id) && !ITEMS[id].job);
  if (!pool.length || held(r.kind).length >= holdLimit(r.kind)) { S.zix += CFG.chest.spare; return `${CFG.chest.spare} ZIX$`; }
  const id = pick(pool);
  S.items.push(id);
  return `${KIND[r.kind]} ${ITEMS[id].name}`;
}
// 업그레이드권: 상점이 열려 있을 때 쓴다. upgrade는 상점 등급을, master는 마스터 등급을 올린다
function canTicket(kind, family) {
  if (!isShopOpen() || !(S.tickets?.[kind] > 0) || !(family in S.weapons)) return false;
  return kind === 'master' ? masterReady(family) : weaponPrice(family) !== null;
}
function useTicket(kind, family) {
  if (!canTicket(kind, family)) return;
  S.tickets[kind]--;
  S.weapons[family]++;
  say(`${WEAPONS[family].tiers[S.weapons[family]].name}(으)로 올렸습니다.`);
  emit('buy');
}

// ───── 터렛과 분신 ─────
const clearSpot = i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i) && !webAt(i) && !S.fire[i] && i !== S.key && !S.bombs.some(b => b.pos === i);
const turretSpots = () => !able() || !has('turret') || S.cd.turret > 0 || turrets().length >= turretMax() ? [] : neighbors(S.player).filter(clearSpot);
function toggleTurret() {
  if (S.mode?.type === 'turret') S.mode = null;
  else if (turretSpots().length) S.mode = { type: 'turret' };
}
function placeTurret(i) {
  if (!turretSpots().includes(i)) return;
  S.allies.push({ id: S.nextId++, kind: 'turret', pos: i, hp: CFG.turretHp, maxHp: CFG.turretHp, charge: 0 });
  S.mode = null;
  wear('turret');
  say(turretMax() > 1 ? `터렛을 설치했습니다. (${turrets().length}/${turretMax()})` : '터렛을 설치했습니다.');
  emit('place', { pos: i });
  commit();
}
const hurtTurret = () => turrets().filter(t => t.hp < t.maxHp).sort((a, b) => a.hp - b.hp)[0];
const canMend = () => able() && has('turret') && !!hurtTurret() && S.cd.mend === 0 && S.zix >= CFG.turretMendCost;
function mendTurret() {
  if (!canMend()) return;
  const t = hurtTurret(), n = Math.min(CFG.turretMend, t.maxHp - t.hp);
  S.zix -= CFG.turretMendCost;
  t.hp += n;
  S.cd.mend = CFG.turretMendGap;
  say(`터렛 수리 +${n}.`);
  emit('mend', { pos: t.pos, n });
  commit();
}
const canUpgradeTurret = () => able() && has('turret') && !S.turretUp && S.zix >= CFG.turretUpCost;
function upgradeTurret() {
  if (!canUpgradeTurret()) return;
  S.zix -= CFG.turretUpCost;
  S.turretUp = true;
  say('터렛을 업그레이드했습니다. 매 턴 발사합니다.');
  emit('skill', { pos: turret()?.pos ?? S.player });
  commit();
}

const cloneSpots = () => all().filter(clearSpot).sort((a, b) => dist(a, S.player) - dist(b, S.player));
const canClone = () => able() && has('clone') && S.cd.clone === 0 && clones().length < cloneMax() && cloneSpots().length > 0;
function summonClones() {
  if (!canClone()) return;
  for (let n = 0; n < cloneMax(); n++) {
    if (clones().some(a => a.n === n)) continue;
    const spots = cloneSpots();
    if (!spots.length) break;
    const near = spots.filter(i => dist(i, S.player) === dist(spots[0], S.player));
    const a = { id: S.nextId++, kind: 'clone', n, pos: pick(near), hp: 0, maxHp: 0, guard: 0, burger: 0, trap: 0 };
    S.allies.push(a);
    a.maxHp = a.hp = CFG.cloneHp + (gearHas(a, 'vital') ? CFG.vitalBonus : 0);
    emit('revive', { pos: a.pos });
  }
  S.cd.clone = cdOf('clone');
  wear('clone');
  S.mode = null;
  say('분신이 나타났습니다.');
  commit();
}


// ───── 네크로맨서: 영혼, 부활권, 래리, 해골왕 ─────
const souls = () => S.souls || 0;
const canSoul = cost => able() && has('necromancer') && souls() >= cost;
const larry = () => S.allies.find(a => a.kind === 'larry');
const king = () => S.allies.find(a => a.kind === 'king');
const cheb = (i, j) => Math.max(Math.abs(row(i) - row(j)), Math.abs(col(i) - col(j)));
const ringOf = a => all().filter(i => !(a.cells || [a.pos]).includes(i) && (a.cells || [a.pos]).some(c => cheb(i, c) === 1));
function gainSouls(n) {
  if (S.tutorial || !has('necromancer')) return;
  S.souls = Math.min(CFG.necro.soulMax, souls() + n);
}
const canSoulHeal = () => canSoul(CFG.necro.heal.cost) && S.hp < S.maxHp;
function soulHeal() {
  if (!canSoulHeal()) return;
  S.souls -= CFG.necro.heal.cost;
  heal(CFG.necro.heal.hp);
  say(`영혼 ${CFG.necro.heal.cost}개로 체력을 회복했습니다.`);
  emit('skill', { pos: S.player });
  commit();
}
const canSoulRevive = () => canSoul(CFG.necro.revive.cost) && (S.revives || 0) < CFG.necro.revive.max;
function soulRevive() {
  if (!canSoulRevive()) return;
  S.souls -= CFG.necro.revive.cost;
  S.revives = (S.revives || 0) + 1;
  say(`영혼 ${CFG.necro.revive.cost}개로 부활권을 만들었습니다. 낭떠러지로 떨어지면 한 번 살아납니다.`);
  emit('skill', { pos: S.player });
  commit();
}
// 래리가 설 4x2 빈 자리. 내 가까이를 고른다
function larrySpot() {
  const { w, h } = CFG.necro.larry;
  let best = null;
  for (let r = 0; r + h <= N; r++) for (let c = 0; c + w <= N; c++) {
    const cells = [];
    for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) cells.push((r + dr) * N + c + dc);
    if (!cells.every(clearSpot)) continue;
    const d = Math.min(...cells.map(i => dist(i, S.player)));
    if (!best || d < best.d) best = { d, cells };
  }
  return best?.cells;
}
const canLarry = () => canSoul(CFG.necro.larry.cost) && !larry() && !!larrySpot();
function summonLarry() {
  if (!canLarry()) return;
  const cells = larrySpot();
  S.souls -= CFG.necro.larry.cost;
  const hp = CFG.necro.larry.hp;
  S.allies.push({ id: S.nextId++, kind: 'larry', pos: cells[0], cells, hp, maxHp: hp, t: 0 });
  say('해골 래리를 불렀습니다.');
  emit('revive', { pos: cells[0] });
  commit();
}
const kingSpot = () => all().filter(clearSpot).sort((a, b) => dist(a, S.player) - dist(b, S.player))[0];
const canKing = () => canSoul(CFG.necro.king.cost) && !king() && !S.kingRevive && kingSpot() !== undefined;
function summonKing() {
  if (!canKing()) return;
  S.souls -= CFG.necro.king.cost;
  const pos = kingSpot();
  S.allies.push({ id: S.nextId++, kind: 'king', pos, hp: CFG.necro.king.hp, maxHp: CFG.necro.king.hp });
  say('해골왕을 불렀습니다.');
  emit('revive', { pos });
  commit();
}
// 해골을 a의 곁에 세운다. 가장 가까운 적 쪽 빈 자리를 고른다
function spawnSkeleton(a, owner) {
  const foe = foes().sort((x, y) => dist(x.pos, a.pos) - dist(y.pos, a.pos))[0];
  const spots = ringOf(a).filter(clearSpot).sort((x, y) => foe ? dist(x, foe.pos) - dist(y, foe.pos) : 0);
  if (!spots.length) return;
  const sk = { id: S.nextId++, kind: 'skeleton', pos: spots[0], hp: 1, maxHp: 1 };
  if (owner) sk.owner = owner;
  S.allies.push(sk);
  emit('revive', { pos: sk.pos });
}
const minionsOf = id => S.allies.filter(s => s.kind === 'skeleton' && s.owner === id);
function larryAct(a) {
  a.t++;
  const L = CFG.necro.larry;
  if (a.t % L.every === 0 && minionsOf(a.id).length < L.cap) spawnSkeleton(a, a.id);
  if (a.t % L.hitEvery === 0) {
    const near = foes().filter(e => a.cells.some(c => cheb(c, e.pos) <= 1));
    if (near.length) {
      emit('strike', { unit: a.id, from: a.pos, to: near[0].pos });
      for (const e of near) if (S.enemies.includes(e)) hurt(e, L.hit, 'skeleton');
    }
  }
}
function kingAct(a) {
  const K = CFG.necro.king;
  if (minionsOf(a.id).length < K.cap) spawnSkeleton(a, a.id);
}
// 해골왕이 쓰러지면 부하는 사라지고, 몇 턴 뒤 다시 일어난다
function kingFalls(a) {
  for (const s of minionsOf(a.id)) { S.allies.splice(S.allies.indexOf(s), 1); emit('die', { pos: s.pos, kind: 'skeleton' }); }
  S.kingRevive = { turns: CFG.necro.king.revive, pos: a.pos };
}
function tickNecro() {
  if (!JOBS[S.job].summoner) return;
  if (S.kingRevive && --S.kingRevive.turns <= 0) {
    const at = S.kingRevive.pos, pos = clearSpot(at) ? at : all().filter(clearSpot).sort((x, y) => dist(x, at) - dist(y, at))[0];
    S.kingRevive = null;
    if (pos !== undefined) {
      S.allies.push({ id: S.nextId++, kind: 'king', pos, hp: CFG.necro.king.hp, maxHp: CFG.necro.king.hp });
      say('해골왕이 다시 일어났습니다.');
      emit('revive', { pos });
    }
  }
  if (!S.tutorial) {
    S.skelIn = (S.skelIn ?? CFG.necro.skeletonEvery) - 1;
    if (S.skelIn <= 0 && S.supplies.length < supplySlots()) {
      S.supplies.push('skeleton');
      S.skelIn = CFG.necro.skeletonEvery;
      say('해골 병사 보급품이 생겼습니다.');
    }
  }
}


// ───── 거미인간 ─────
const DIRS8 = [...DIRS, [-1, -1], [-1, 1], [1, -1], [1, 1]];
const palSpiders = () => S.allies.filter(a => a.kind === 'spiderling' && a.pal);
const netFoes = () => foes().filter(e => lit(e.pos) && cheb(e.pos, S.player) <= CFG.spiderman.net.range);
// 거미가 많을수록 최대 체력이 늘고, 없으면 2까지 약해진다. 다른 곳에서 얻은 최대 체력은 그대로 더한다
function syncWebHp() {
  const was = S.webCap ?? S.maxHp, cap = CFG.spiderman.minHp + palSpiders().length;
  S.maxHp += cap - was;
  S.webCap = cap;
  if (S.hp > S.maxHp) { S.hp = S.maxHp; say('거미가 줄어 최대 체력이 줄었습니다.'); }
}
function tickSpiderman() {
  if (!isSpiderman() || S.tutorial) return;
  const have = palSpiders().length, want = S.turn === 1 ? CFG.spiderman.start - have : Math.min(CFG.spiderman.grow, CFG.spiderman.max - have);
  const spots = all().filter(i => S.tiles[i] > 0 && !occupied(i) && i !== S.key && !S.warn.includes(i)).sort((a, b) => dist(a, S.player) - dist(b, S.player)).slice(0, Math.max(0, want));
  for (const pos of spots) S.allies.push({ id: S.nextId++, kind: 'spiderling', pal: true, pos, hp: 1, maxHp: 1, turns: CFG.spiderman.life });
  syncWebHp();
}
function webTargets() {
  const list = [];
  if (!isSpiderman() || !able() || S.webbed || stoneLocked() || (S.webMoves || 0) >= CFG.spiderman.moves) return list;
  for (const [dr, dc] of DIRS8) {
    for (let k = 1; k < N; k++) {
      const j = offset(S.player, dr * k, dc * k);
      if (j < 0 || enemyAt(j) || blocked(j)) break;
      if (S.tiles[j] > 0 && !allyAt(j) && lit(j)) list.push(j);
    }
  }
  for (const a of palSpiders()) if (S.tiles[a.pos] > 0 && lit(a.pos)) list.push(a.pos);
  return list;
}
function webShot(i) {
  if (!webTargets().includes(i)) return;
  const from = S.player, friend = allyAt(i);
  if (friend) { emit('move', { unit: friend.id, from: i, to: from }); friend.pos = from; }
  else {
    const dr = Math.sign(row(i) - row(from)), dc = Math.sign(col(i) - col(from));
    for (let j = offset(from, dr, dc); j !== i; j = offset(j, dr, dc)) collect(j);
  }
  emit('move', { unit: 'player', how: 'hook', from, to: i });
  S.player = i;
  S.webMoves = (S.webMoves || 0) + 1;
  S.moved = true;
  S.mode = null;
  say(friend ? '거미와 자리를 바꿨습니다.' : '거미줄을 타고 날아갔습니다.');
  arrive(i);
  S.path = [snapshot()];
  S.lock = 0;
  checkClear();
  if (playing() && canSkill('webshot')) S.mode = { type: 'skill', id: 'webshot', first: null };
}
function castNet(i) {
  if (!foeAt(i)) { S.mode = null; return; }
  const cfg = CFG.spiderman.net;
  S.mode = null;
  S.cd.webnet = cfg.cd;
  const caught = foes().filter(e => cheb(e.pos, i) <= 1);
  for (const e of caught) e.net = Math.max(e.net || 0, isBig(e) ? cfg.bossTurns : cfg.turns);
  say(`거미줄을 쳐서 ${caught.length}마리를 묶었습니다. 거미에게 2배 피해를 입습니다.`);
  emit('skill', { pos: i });
  commit();
}


// ───── 채권자 ─────
const shieldCap = () => Math.ceil(S.maxHp * CFG.creditor.shield.cap);
const shieldLeft = () => shieldCap() - (S.barrier?.hp || 0);
function castCshield() {
  const c = CFG.creditor.shield;
  S.zix -= c.cost;
  const add = Math.min(shieldLeft(), Math.max(1, Math.ceil(S.maxHp * c.pct)));
  S.barrier = { hp: (S.barrier?.hp || 0) + add, turns: Math.max(S.barrier?.turns || 0, c.turns) };
  say(`${c.cost} ZIX$로 보호막 ${add}를 쳤습니다. (보호막 ${S.barrier.hp}/${shieldCap()})`);
  emit('skill', { pos: S.player });
  commit();
}
// 맞으면 돈을 뺏기고, 때린 적을 처치하면 절반을 돌려받는다
function stealZix(n) {
  if (!isCreditor() || S.zix <= 0) return;
  const take = Math.min(S.zix, n * Math.max(CFG.creditor.steal, Math.ceil(S.zix * CFG.creditor.stealPct)));
  S.zix -= take;
  stockMove(CFG.creditor.stock.hit);
  if (striker) striker.loot = (striker.loot || 0) + take;
  say(`${take} ZIX$를 뺏겼습니다.${striker ? ' 그 적을 처치하면 절반을 돌려받습니다.' : ''}`);
}
// 주식 A는 정해진 흐름에 내 행동(처치는 오름, 피격은 내림)이 더해져 움직이고, B는 매 턴 무작위로 정해진다
const newStock = () => ({ A: CFG.creditor.stock.start, B: CFG.creditor.stock.start, dA: 0, dB: 0, t: 0, bias: 0, held: { A: 0, B: 0 } });
const NO_STOCK = newStock();
const stock = () => S.stock || (isCreditor() ? (S.stock = newStock()) : NO_STOCK);
const stockClamp = n => Math.max(CFG.creditor.stock.min, Math.min(CFG.creditor.stock.max, n));
const stockWave = t => CFG.creditor.stock.wave[((t % CFG.creditor.stock.wave.length) + CFG.creditor.stock.wave.length) % CFG.creditor.stock.wave.length];
const stockA = st => stockClamp(CFG.creditor.stock.start + stockWave(st.t) + st.bias);
function stockMove(by) {
  if (!isCreditor()) return;
  const st = stock();
  st.bias += by;
  st.A = stockA(st);
}
function tickStock() {
  if (!isCreditor() || S.tutorial) return;
  const st = stock(), c = CFG.creditor.stock, a = st.A, b = st.B;
  st.t++;
  st.bias = st.bias > 0 ? Math.max(0, st.bias - c.decay) : Math.min(0, st.bias + c.decay);
  st.A = stockA(st);
  st.B = stockClamp(between(c.rand) + Math.round((c.start - st.A) / 2)); // 경쟁: A가 오르면 B의 범위는 내려간다
  st.dA = st.A - a;
  st.dB = st.B - b;
}
const canTrade = (k, how) => isCreditor() && playing() && (how === 'buy' ? S.zix >= stock()[k] && stock().held[k] < CFG.creditor.stock.hold : stock().held[k] > 0);
function tradeStock(k, how) {
  if (!canTrade(k, how)) return;
  const st = stock();
  if (how === 'buy') { S.zix -= st[k]; st.held[k]++; say(`주식 ${k} 한 주를 ${st[k]} ZIX$에 샀습니다.`); }
  else { S.zix += st[k]; st.held[k]--; say(`주식 ${k} 한 주를 ${st[k]} ZIX$에 팔았습니다.`); }
  emit('select');
  commit();
}

// ───── 마법사와 웨어러블로봇: 주문과 슈트 ─────
const isWizard = () => !!JOBS[S.job].mana;
const isRobot = () => !!JOBS[S.job].suit;
const mana = () => S.mana ?? CFG.wizard.start;
const isMessiah = () => !!JOBS[S.job].rise;
const inSanct = i => !!S.sanct && cheb(i, S.sanct.at) <= 1;
const isAlchemist = () => !!JOBS[S.job].alchemy;
const ALCH_SKILLS = ['brewsalve', 'brewjuice', 'brewelixir', 'brewgrand', 'ashield', 'ainvuln', 'apower', 'astun'];
const isSummoner = () => !!JOBS[S.job].summon;
const isSpiderman = () => !!JOBS[S.job].web;
const isCreditor = () => !!JOBS[S.job].stocks;
const SUM_SKILLS = Object.keys(SUMMONS).map(k => 'sum' + k);
const jobSkills = () => isCreditor() ? ['cshield'] : isSpiderman() ? ['webnet', 'webshot'] : isSummoner() ? SUM_SKILLS : isAlchemist() ? ALCH_SKILLS : isMessiah() ? ['miracle', 'judgment', 'sanctuary', 'nova'] : isWizard() ? ['barrier', 'whip', 'portal', 'solar'] : isRobot() ? ['call', 'beam', 'missile', 'blast', 'shield'] : [];
const cdLeft = id => S.cd[id] || 0;
function tickWizard() {
  if (isWizard()) {
    S.mana = Math.min(CFG.wizard.max, mana() + CFG.wizard.gain);
    if (S.barrier && --S.barrier.turns <= 0) { S.barrier = null; say('방어막이 사라졌습니다.'); }
  }
  for (const i of all()) {
    const s = S.special[i];
    if (s?.ttl && --s.ttl <= 0) { clearSpecial(i); say('차원포탈이 닫혔습니다.'); }
  }
}
// ── 마법사 ──
const portalSpot = i => clearSpot(i) && !S.special[i];
const whipFoes = () => foes().filter(e => lit(e.pos) && (row(e.pos) === row(S.player) || col(e.pos) === col(S.player)) && dist(e.pos, S.player) <= CFG.wizard.whip.range);
const liftable = () => foes().filter(e => lit(e.pos) && !isBig(e) && e.type !== 'shadow' && !jailed(e));
function canSkill(id) {
  if (!able() || !jobSkills().includes(id)) return false;
  if (isCreditor()) return able() && S.zix >= CFG.creditor.shield.cost && shieldLeft() > 0;
  if (isSpiderman()) return id === 'webnet' ? cdLeft('webnet') === 0 && netFoes().length > 0 : webTargets().length > 0;
  if (isSummoner()) return cdLeft(id) === 0 && minionCount() < CFG.summoner.max && !!summonSpot();
  if (isAlchemist()) {
    const b = S.bag;
    if (id === 'brewsalve') return b.grass >= 2;
    if (id === 'brewjuice') return b.flower >= 2;
    if (id === 'brewelixir') return b.herb >= 2;
    if (id === 'brewgrand') return b.grass >= 1 && b.flower >= 1 && b.herb >= 1;
    if (S.charges < 1) return false;
    if (id === 'ashield') return !S.barrier;
    if (id === 'ainvuln') return S.invuln < 1;
    if (id === 'apower') return S.power < 1;
    return alchStunFoes().length > 0;
  }
  if (isMessiah()) {
    if (cdLeft(id) > 0) return false;
    if (id === 'miracle') return S.hp < S.maxHp;
    if (id === 'sanctuary') return !S.sanct;
    if (id === 'nova') return foes().some(e => lit(e.pos) && cheb(e.pos, S.player) === 1 && !isBig(e));
    return true;
  }
  if (isWizard()) {
    if (mana() < CFG.wizard[id].cost) return false;
    if (id === 'whip') return whipFoes().length > 0;
    if (id === 'portal') return all().filter(portalSpot).length >= 2;
    if (id === 'solar') return liftable().length > 0;
    return id === 'barrier';
  }
  if (id === 'call') return !S.suit && !(S.suitIn > 0);
  if (!S.suit) return false;
  if (id === 'blast') return S.hp > CFG.robot.blast.self;
  if (id === 'shield') return cdLeft('rshield') === 0 && !S.guard;
  return cdLeft(id) === 0;
}
// 칸을 눌러 고르는 스킬의 눌러도 되는 칸
function skillTargets() {
  const m = S.mode;
  if (m?.type !== 'skill') return [];
  if (m.id === 'whip') return whipFoes().map(e => e.pos);
  if (m.id === 'portal') return all().filter(i => portalSpot(i) && i !== m.first);
  if (m.id === 'solar') return m.first === null ? liftable().map(e => e.pos) : all().filter(i => i !== m.first && !occupied(i) && i !== S.key);
  if (m.id === 'beam' || m.id === 'judgment') return DIRS.flatMap(([dr, dc]) => {
    const out = [];
    for (let k = 1; k < N; k++) { const j = offset(S.player, dr * k, dc * k); if (j < 0 || blocked(j)) break; out.push(j); }
    return out;
  });
  if (m.id === 'missile') return all().filter(i => i !== S.player && lit(i));
  if (m.id === 'astun') return alchStunFoes().map(e => e.pos);
  if (m.id === 'webnet') return netFoes().map(e => e.pos);
  if (m.id === 'webshot') return webTargets();
  return [];
}
const needsTarget = id => ['webnet', 'webshot', 'astun', 'whip', 'portal', 'solar', 'beam', 'missile', 'judgment'].includes(id);
function toggleSkill(id) {
  if (S.mode?.type === 'skill' && S.mode.id === id) { S.mode = null; return; }
  if (!canSkill(id)) return;
  S.mode = null;
  if (needsTarget(id)) { S.mode = { type: 'skill', id, first: null }; return; }
  if (id.startsWith('sum')) { summonMinion(id.slice(3)); return; }
  ({ barrier: castBarrier, call: callSuit, blast: selfDestruct, shield: robotShield, miracle: castMiracle, sanctuary: castSanctuary, nova: castNova, cshield: castCshield, brewsalve: () => brew('salve'), brewjuice: () => brew('juice'), brewelixir: () => brew('elixir'), brewgrand: () => brew('grand'), ashield: () => alchemy('shield'), ainvuln: () => alchemy('invuln'), apower: () => alchemy('power') })[id]();
}
function skillTap(i) {
  const m = S.mode;
  if (!skillTargets().includes(i)) { S.mode = null; return; }
  if (m.id === 'whip') castWhip(i);
  else if (m.id === 'portal') { if (m.first === null) m.first = i; else castPortal(m.first, i); }
  else if (m.id === 'solar') { if (m.first === null) m.first = i; else castSolar(m.first, i); }
  else if (m.id === 'beam' || m.id === 'judgment') fireBeam(i);
  else if (m.id === 'missile') fireMissiles(i);
  else if (m.id === 'astun') alchStun(i);
  else if (m.id === 'webnet') castNet(i);
  else if (m.id === 'webshot') webShot(i);
}
const spend = id => { S.mana = mana() - CFG.wizard[id].cost; };
function castBarrier() {
  spend('barrier');
  S.barrier = { hp: CFG.wizard.barrier.hp, turns: CFG.wizard.barrier.turns };
  say(`방어막을 쳤습니다. 피해 ${CFG.wizard.barrier.hp}를 막고 ${CFG.wizard.barrier.turns}턴 이어집니다.`);
  emit('skill', { pos: S.player });
  commit();
}
// 마력 채찍: 같은 줄의 적을 때려 내 앞으로 끌어온다
function castWhip(i) {
  const e = foeAt(i);
  if (!e) { S.mode = null; return; }
  spend('whip');
  S.mode = null;
  emit('magic', { from: S.player, to: e.pos });
  beat++;
  hurt(e, CFG.wizard.whip.dmg + jobAtk(), 'skill');
  if (S.enemies.includes(e) && !isBig(e)) {
    const dr = Math.sign(row(S.player) - row(e.pos)), dc = Math.sign(col(S.player) - col(e.pos));
    for (let k = 0; k < N; k++) {
      const next = offset(e.pos, dr, dc);
      if (next < 0 || next === S.player || !clearSpot(next) || !shift(e, next) || !S.enemies.includes(e)) break;
    }
  }
  say('마력 채찍으로 적을 끌어왔습니다.');
  commit();
}
// 차원포탈: 고른 두 칸을 잇는다. 나와 적 모두 들어가면 반대편으로 나온다. 한 쌍만 둔다
function castPortal(a, b) {
  if (a === b) return;
  spend('portal');
  S.mode = null;
  for (const i of all()) if (S.special[i]?.ttl) clearSpecial(i);
  S.special[a] = { type: 'portal', pair: b, no: 7, ttl: CFG.wizard.portal.turns };
  S.special[b] = { type: 'portal', pair: a, no: 7, ttl: CFG.wizard.portal.turns };
  say(`차원포탈을 열었습니다. ${CFG.wizard.portal.turns}턴 동안 이어집니다.`);
  emit('place', { pos: a });
  emit('place', { pos: b });
  commit();
}
// 솔라리스의 눈: 적 하나를 염력으로 들어 다른 칸에 내려놓는다. 구멍에 놓으면 떨어진다
function castSolar(from, to) {
  const e = foeAt(from);
  if (!e) { S.mode = null; return; }
  spend('solar');
  S.mode = null;
  emit('magic', { from: S.player, to: from });
  say('솔라리스의 눈이 적을 들어 올렸습니다.');
  beat++;
  const free = shift(e, to);
  if (S.enemies.includes(e)) {
    if (S.tiles[to] <= 0) drop(e);
    else if (free) hurt(e, CFG.wizard.solar.dmg + jobAtk(), 'skill');
  }
  commit();
}
// ── 웨어러블로봇 ──
function callSuit() {
  S.suitIn = CFG.robot.callTurns;
  say(`슈트를 불렀습니다. ${CFG.robot.callTurns}턴 뒤 날아옵니다.`);
  emit('skill', { pos: S.player });
  commit();
}
function tickSuit() {
  if (!(S.suitIn > 0) || --S.suitIn > 0) return;
  S.suit = { hp: CFG.robot.suitHp };
  say(`슈트가 날아와 몸을 감쌌습니다. 피해 +${CFG.robot.atk}, 슈트 체력 ${CFG.robot.suitHp}, 걸음 ${CFG.robot.steps}.`);
  emit('slam', { pos: S.player });
}
function fireBeam(i) {
  const dr = Math.sign(row(i) - row(S.player)), dc = Math.sign(col(i) - col(S.player));
  const cells = [];
  for (let k = 1; k < N; k++) { const j = offset(S.player, dr * k, dc * k); if (j < 0 || blocked(j)) break; cells.push(j); }
  if (!cells.length) { S.mode = null; return; }
  const holy = S.mode?.id === 'judgment', cfg = holy ? CFG.messiah.judgment : CFG.robot.beam;
  S.cd[holy ? 'judgment' : 'beam'] = cfg.cd;
  S.mode = null;
  emit('snipe', { from: S.player, to: cells[cells.length - 1], cells });
  beat++;
  let hits = 0;
  for (const j of cells) { const e = foeAt(j); if (e) { hits++; hurt(e, cfg.dmg + jobAtk(), 'skill'); } }
  say(holy ? (hits ? `심판의 빛이 ${hits}명을 꿰뚫었습니다.` : '심판의 빛을 내렸습니다.') : hits ? `빔이 ${hits}명을 꿰뚫었습니다.` : '빔을 쐈습니다.');
  commit();
}
// 미사일 폭격: 고른 칸과 그 상하좌우, 최대 다섯 곳에 떨어진다. 나는 맞지 않는다
function fireMissiles(i) {
  const cells = [i, ...neighbors(i)].filter(j => j !== S.player);
  S.cd.missile = CFG.robot.missile.cd;
  S.mode = null;
  emit('explode', { pos: i, cells });
  beat++;
  let hits = 0;
  for (const j of cells) {
    const e = foeAt(j);
    if (e) { hits++; hurt(e, CFG.robot.missile.dmg + jobAtk(), 'skill'); }
    if (barrelAt(j)) blowBarrel(j);
    else damageTile(j);
  }
  say(hits ? `미사일 ${cells.length}발로 ${hits}명을 맞혔습니다.` : `미사일 ${cells.length}발을 쏘았습니다.`);
  commit();
}
// 자폭: 3x3의 적에게 피해 15, 나는 피해 5. 슈트는 부서진다
function selfDestruct() {
  const cells = [S.player, ...all().filter(i => cheb(i, S.player) === 1)];
  S.suit = null;
  emit('explode', { pos: S.player, cells });
  beat++;
  let hits = 0;
  for (const j of cells) {
    const e = foeAt(j);
    if (e) { hits++; hurt(e, CFG.robot.blast.dmg, 'skill'); }
    if (j !== S.player) { if (barrelAt(j)) blowBarrel(j); else damageTile(j); }
  }
  say(hits ? `슈트가 자폭해 ${hits}명에게 피해 ${CFG.robot.blast.dmg}를 입혔습니다.` : '슈트가 자폭했습니다.');
  damagePlayer(CFG.robot.blast.self, '자폭의 충격을 받았습니다.', true);
  commit();
}
function robotShield() {
  S.guard = true;
  S.cd.rshield = CFG.robot.shield.cd;
  say('방패를 들었습니다. 다음 공격 한 번을 패리합니다.');
  emit('skill', { pos: S.player });
  commit();
}

// ── 연금술사 ──
const HERBS = { grass: '풀', flower: '꽃', herb: '약초' };
const herbAt = i => S.herbs.find(h => h.pos === i);
function growHerbs() {
  if (!isAlchemist() || S.tutorial || S.herbs.length >= CFG.alchemist.herbMax) return;
  const spots = all().filter(i => S.tiles[i] > 0 && !occupied(i) && i !== S.player && !herbAt(i) && !dropAt(i) && !chestAt(i) && !S.special[i] && i !== S.key && !trapAt(i) && !jailAt(i) && !S.fire[i] && !S.warn.includes(i) && lit(i));
  if (!spots.length) return;
  S.herbs.push({ pos: pick(spots), kind: pick(Object.keys(HERBS)) });
}
function pickHerb(i) {
  const h = herbAt(i);
  if (!h || !isAlchemist()) return;
  if (S.bag[h.kind] >= CFG.alchemist.bagMax) return;
  S.herbs.splice(S.herbs.indexOf(h), 1);
  S.bag[h.kind]++;
  emit('pickup', { pos: i });
  say(`${HERBS[h.kind]}을(를) 뽑았습니다. (${HERBS[h.kind]} ${S.bag[h.kind]})`);
}
// 제조: 약초를 섞어 보급품, ZIX$, 능력 사용권, 장비를 얻는다
function brew(kind) {
  const id = 'brew' + kind;
  if (!canSkill(id)) return;
  const A = CFG.alchemist;
  let text;
  if (kind === 'salve') {
    S.bag.grass -= 2;
    if (S.supplies.length < supplySlots()) { const sid = pick(Object.keys(SUPPLIES).filter(k => k !== 'repair')); S.supplies.push(sid); text = SUPPLIES[sid].name; }
    else text = LOOT.zix(A.salveSpare);
  } else if (kind === 'juice') { S.bag.flower -= 2; text = LOOT.zix(between(A.juice)); }
  else if (kind === 'elixir') { S.bag.herb -= 2; S.charges++; text = '능력 사용권 1장'; }
  else {
    S.bag.grass--; S.bag.flower--; S.bag.herb--;
    const odds = Object.entries(A.grand);
    let roll = rand(odds.reduce((n, o) => n + o[1], 0));
    const [pickKind] = odds.find(o => (roll -= o[1]) < 0) || odds[0];
    if (pickKind === 'gear') text = LOOT.gear();
    else if (pickKind === 'dark') text = LOOT.dark();
    else { S.charges += A.grandCharges; text = `능력 사용권 ${A.grandCharges}장`; }
  }
  say(`제조 완료: ${text}.`);
  emit('skill', { pos: S.player });
  commit();
}
const alchStunFoes = () => foes().filter(e => lit(e.pos) && !isBig(e) && dist(e.pos, S.player) <= CFG.alchemist.stun.range);
function alchemy(id) {
  if (!canSkill({ shield: 'ashield', invuln: 'ainvuln', power: 'apower' }[id])) return;
  S.charges--;
  const A = CFG.alchemist;
  if (id === 'shield') { S.barrier = { hp: A.shield.hp, turns: A.shield.turns }; say(`방어막: 피해 ${A.shield.hp}를 ${A.shield.turns}턴 동안 막습니다.`); }
  else if (id === 'invuln') { S.invuln = 1; say('무적: 이번 턴 적의 차례까지 피해를 받지 않습니다.'); }
  else { S.power = A.power.turns; say(`힘: ${A.power.turns}턴 동안 공격력 +${A.power.atk}.`); }
  emit('skill', { pos: S.player });
  commit();
}
function alchStun(i) {
  const e = foeAt(i);
  if (!e || !alchStunFoes().includes(e)) { S.mode = null; return; }
  S.charges--;
  S.mode = null;
  e.rooted = Math.max(e.rooted, CFG.alchemist.stun.turns);
  say(`${TYPES[e.type].name}을(를) 기절시켰습니다. ${CFG.alchemist.stun.turns}턴 동안 움직이지 못합니다.`);
  emit('skill', { pos: e.pos });
  commit();
}

// ── 바다의 석궁 ──
function summonSea(cfg, near) {
  const spots = all().filter(i => S.tiles[i] > 0 && !occupied(i) && i !== S.key && !S.warn.includes(i)).sort((a, b) => dist(a, near) - dist(b, near)).slice(0, cfg.n);
  if (!spots.length) return;
  S.cd.seabow = 2;
  for (const pos of spots) S.allies.push({ id: S.nextId++, kind: 'sea', pos, hp: cfg.hp, maxHp: cfg.hp, atk: cfg.atk });
  say('물의 괴물이 솟아올랐습니다.');
  emit('spawn', { pos: spots[0] });
}
function seaAct(a) {
  const g = nearestFoe(a);
  if (!g) return;
  if (dist(a.pos, g.pos) === 1) { emit('strike', { unit: a.id, from: a.pos, to: g.pos }); hurt(g, a.atk, 'sea'); }
  else approach(a, g.pos);
}
// ── 소환사 ──
const minionCount = () => S.allies.filter(a => a.kind === 'minion').length;
const summonSpot = () => {
  const ok = i => i >= 0 && S.tiles[i] > 0 && !occupied(i) && i !== S.key && !S.warn.includes(i) && !trapAt(i) && !S.fire[i] && !S.special[i];
  return neighbors(S.player).filter(ok)[0] ?? all().filter(ok).filter(i => dist(i, S.player) <= 2)[0];
};
function summonMinion(form) {
  const f = SUMMONS[form], at = summonSpot();
  if (!f || at === undefined || minionCount() >= CFG.summoner.max || cdLeft('sum' + form) > 0) return;
  S.cd['sum' + form] = f.cd;
  S.allies.push({ id: S.nextId++, kind: 'minion', form, pos: at, hp: f.hp, maxHp: f.hp, t: 0 });
  say(`${f.name}을(를) 불러냈습니다. (${minionCount()}/${CFG.summoner.max})`);
  emit('spawn', { pos: at });
  commit();
}
const nearestFoe = a => foes().reduce((m, e) => !m || dist(a.pos, e.pos) < dist(a.pos, m.pos) ? e : m, null);
function minionAct(a) {
  const f = SUMMONS[a.form];
  a.t = (a.t || 0) + 1;
  if (a.form === 'spirit') {
    if (a.t % f.every === 0 && S.hp < S.maxHp) { heal(f.heal); say('치유 정령이 체력을 회복시켰습니다.'); }
    if (dist(a.pos, S.player) > 2) approach(a, S.player);
    return;
  }
  if (a.form === 'golem' && a.t % 2) return;
  const goal = nearestFoe(a);
  if (!goal) return;
  const hit = e => { emit('strike', { unit: a.id, from: a.pos, to: e.pos }); hurt(e, f.atk, 'minion'); };
  if (a.form === 'archer') {
    const line = foes().filter(e => (row(e.pos) === row(a.pos) || col(e.pos) === col(a.pos)) && dist(a.pos, e.pos) <= f.range).sort((x, y) => dist(a.pos, x.pos) - dist(a.pos, y.pos))[0];
    if (line) hit(line); else approach(a, goal.pos);
    return;
  }
  if (a.form === 'bomber') {
    if (dist(a.pos, goal.pos) > 1) { approach(a, goal.pos); if (dist(a.pos, goal.pos) > 1 || !S.allies.includes(a)) return; }
    const cells = [a.pos, ...neighbors(a.pos), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([dr, dc]) => offset(a.pos, dr, dc)).filter(j => j >= 0)];
    say('폭탄병이 터졌습니다.');
    emit('explode', { pos: a.pos, cells });
    beat++;
    for (const i of cells) { const e = foeAt(i); if (e) hurt(e, f.atk, 'minion'); blowBarrel(i); }
    damageAlly(a, a.hp, true);
    return;
  }
  for (let k = 0; k < (a.form === 'bat' ? 2 : 1); k++) {
    const g = nearestFoe(a);
    if (!g) return;
    if (dist(a.pos, g.pos) === 1) { hit(g); return; }
    approach(a, g.pos, a.form === 'bat');
  }
}

// ── 그림자 쌍둥이 ──
function spawnTwin() {
  if (!has('shadowtwin') || S.tutorial || S.twin.gone || S.allies.some(a => a.kind === 'twin')) return;
  const spot = neighbors(S.player).concat(all().filter(i => dist(i, S.player) === 2)).find(i => i >= 0 && S.tiles[i] > 0 && !occupied(i) && !S.warn.includes(i) && i !== S.key);
  if (spot === undefined) return;
  S.allies.push({ id: S.nextId++, kind: 'twin', pos: spot, hp: CFG.twin.hp, maxHp: CFG.twin.hp });
  say('그림자 쌍둥이가 나타났습니다. 내 행동을 한 턴 늦게 따라 합니다.');
  emit('spawn', { pos: spot });
}
// 지난 턴의 행동을 따라 한다. 이번 턴의 행동은 다음 턴에 쓰인다
function twinAct(a) {
  const log = S.twin.prev;
  S.twin.prev = S.twin.now;
  S.twin.now = { steps: [], atk: null };
  if (!log || (!log.steps.length && !log.atk)) return;
  wear('shadowtwin');
  for (const [dr, dc] of log.steps) {
    const to = offset(a.pos, dr, dc);
    if (to < 0 || S.tiles[to] <= 0 || occupied(to) || deadly(a, to) || to === S.key) continue;
    moveUnit(a, to);
    if (!S.allies.includes(a)) return;
  }
  if (log.atk) {
    const at = offset(a.pos, log.atk.dir[0] * log.atk.dist, log.atk.dir[1] * log.atk.dist), e = at >= 0 ? foeAt(at) : null;
    if (e) { emit('strike', { unit: a.id, from: a.pos, to: e.pos }); hurt(e, Math.max(1, Math.ceil(log.atk.dmg / CFG.twin.hurt)), 'twin'); }
  }
}

// ── 촉수 ──
// 3턴 연속으로 매 턴 처치하면 깨어나 웨이브가 끝날 때까지 혼자 싸운다
function wakeTentacle() {
  if (!has('tentacle') && !innate('tentacle')) return;
  if (S.tentacle || S.tStreak < CFG.tentacle.streak || S.tutorial) return;
  S.tentacle = { pos: S.player };
  say('촉수가 몸에서 뻗어 나왔습니다. 이제 내 곁에서 싸웁니다.');
  emit('skill', { pos: S.player, sound: 'revive' });
}
// 한 칸에서 칠 수 있는 것: 이웃(사선 포함)은 물어뜯고, 직선과 사선의 먼 적은 촉수를 날린다
function tentacleOptions(at) {
  const T = CFG.tentacle, out = [];
  for (const e of foes()) {
    if (!lit(e.pos) || e.under) continue;
    const dr = row(e.pos) - row(at), dc = col(e.pos) - col(at), d = Math.max(Math.abs(dr), Math.abs(dc));
    if (!d || (dr && dc && Math.abs(dr) !== Math.abs(dc))) continue; // 직선이나 사선만
    if (d === 1) { out.push({ e, dmg: T.bite, bite: true }); continue; }
    if (d > T.range) continue;
    let clear = true;
    for (let k = 1; k < d && clear; k++) { const j = offset(at, Math.sign(dr) * k, Math.sign(dc) * k); if (j < 0 || pillarAt(j) || foeAt(j)) clear = false; }
    if (clear) out.push({ e, dmg: T.lash, bite: false });
  }
  return out;
}
// 촉수는 내 몸에서 나온다. 내 칸에서 턴마다 서로 다른 적 둘까지 친다
function tentacleAct() {
  const t = S.tentacle;
  if (!t || !foes().length) return;
  t.pos = S.player;
  const picks = tentacleOptions(S.player).map(o => ({ o, score: (o.e.hp <= o.dmg ? 20 : 0) + Math.min(o.dmg, o.e.hp) * 2 + (isBoss(o.e) ? -1 : 0) }))
    .sort((x, y) => y.score - x.score).slice(0, CFG.tentacle.arms);
  for (const { o } of picks) {
    if (!S.enemies.includes(o.e) || !playing()) continue;
    emit('tentacle', { from: S.player, to: o.e.pos, bite: o.bite });
    beat++;
    hurt(o.e, o.dmg, 'tentacle');
  }
}

// ── 먹구름 ──
const cloudCells = c => [c.pos, ...neighbors(c.pos)];
const inCloud = i => S.clouds.some(c => cloudCells(c).includes(i));
function tickClouds() {
  for (const c of [...S.clouds]) {
    for (const i of cloudCells(c)) {
      const e = foeAt(i);
      if (!e) continue;
      emit('bolt', { pos: i });
      beat++;
      hurt(e, c.dmg, 'side');
      if (!playing()) return;
    }
    if (--c.turns <= 0) S.clouds.splice(S.clouds.indexOf(c), 1);
  }
}

// ── 메시아 ──
function tickMessiah() {
  if (S.sanct && --S.sanct.turns <= 0) { S.sanct = null; say('성역이 사라졌습니다.'); }
}
function castMiracle() {
  const before = S.hp;
  S.hp = Math.min(S.maxHp, S.hp + CFG.messiah.miracle.heal);
  S.cd.miracle = CFG.messiah.miracle.cd;
  for (const a of S.allies) a.hp = Math.min(a.maxHp || a.hp, a.hp + CFG.messiah.miracle.heal);
  say(`기적: 체력 ${S.hp - before} 회복.`);
  emit('skill', { pos: S.player });
  commit();
}
function castSanctuary() {
  S.sanct = { at: S.player, turns: CFG.messiah.sanctuary.turns };
  S.cd.sanctuary = CFG.messiah.sanctuary.cd;
  say(`성역을 펼쳤습니다. ${CFG.messiah.sanctuary.turns}턴 동안 이 3x3은 무너지지 않고, 안에서는 받는 피해가 ${CFG.messiah.sanctuary.cut} 줄어듭니다.`);
  emit('skill', { pos: S.player });
  commit();
}
function castNova() {
  S.cd.nova = CFG.messiah.nova.cd;
  const cells = [S.player, ...all().filter(i => cheb(i, S.player) === 1)];
  emit('explode', { pos: S.player, cells });
  beat++;
  let hits = 0;
  for (const e of foes().filter(e => cheb(e.pos, S.player) === 1)) {
    hits++;
    hurt(e, CFG.messiah.nova.dmg + jobAtk(), 'skill');
    if (S.enemies.includes(e) && !isBig(e)) shove(e, 1, 1);
  }
  say(hits ? `성광이 ${hits}명을 밀어냈습니다.` : '성광이 퍼졌습니다.');
  commit();
}

// ───── 셰이프시프터: 변신과 핸드 ─────
function tickMorph() {
  if (!JOBS[S.job].morph) return;
  if (S.morphLeft > 0) {
    if (--S.morphLeft > 0) return;
    S.maxHp -= CFG.morph.hp;
    S.hp = Math.max(1, Math.min(S.hp, S.maxHp));
    S.morphIn = CFG.morph.every;
    say('괴물의 모습이 풀렸습니다.');
    emit('skill', { pos: S.player });
    return;
  }
  if (--S.morphIn > 0) return;
  S.morphLeft = CFG.morph.turns;
  S.maxHp += CFG.morph.hp;
  S.hp += CFG.morph.hp;
  say(`빨간 괴물로 변했습니다. ${CFG.morph.turns}턴 동안 피해 +${CFG.morph.atk}, 체력 +${CFG.morph.hp}, 핸드를 씁니다.`);
  emit('skill', { pos: S.player });
}
const handFoes = () => foes().filter(e => e.type !== 'shadow');
const canHand = () => able() && morphed() && !S.handed && handFoes().length > 0;
// 모든 적을 내 앞(가까운 빈 칸)으로 끌어온다. 가까운 적부터 자리를 잡는다
function useHand() {
  if (!canHand()) return;
  for (const e of handFoes().sort((a, b) => dist(a.pos, S.player) - dist(b.pos, S.player))) {
    const spots = all().filter(clearSpot).filter(i => dist(i, S.player) < dist(e.pos, S.player))
      .sort((a, b) => dist(a, S.player) - dist(b, S.player) || dist(a, e.pos) - dist(b, e.pos));
    if (!spots.length) continue;
    emit('move', { unit: e.id, from: e.pos, to: spots[0] });
    e.pos = spots[0];
  }
  S.handed = true;
  say('핸드: 모든 적을 끌어왔습니다.');
  emit('magnet', { pos: S.player });
  commit();
}

// ───── 무기 ─────
const maxReach = () => weapon().max + (S.witch > 0 ? CFG.witchRange : 0);
const lastShot = () => has('lastshot') && S.hp === 1;
function power(base) {
  const boosted = base * (S.witch > 0 ? CFG.witchPower : 1);
  return Math.max(1, boosted + (has('berserk') && S.hp * 2 <= S.maxHp ? 1 : 0) + (curse().atk || 0) + buffed('power') + jobAtk());
}
// 복수: 지난 적 차례에 나를 공격한 적은 두 배로 아프다
const vengeance = e => has('revenge') && e.grudge ? 2 : 1;
// 실제로 때릴 때의 배율. 복수가 일했으면 닳는다
function avenge(e) {
  const k = vengeance(e);
  if (k > 1) wear('revenge');
  return k;
}
// 비행 방패는 날아가 있지 않은 것이 있어야 던진다
const armed = () => !weapon().disc || S.discs.length < weapon().disc;

// 무기가 닿는 칸 (표시와 판정 공통)
function inReach(i) {
  const w = weapon(), d = dist(i, S.player);
  if (w.shape === 'star') {
    if (flying() || iced() || i === S.player) return false;
    const dr = Math.abs(row(i) - row(S.player)), dc = Math.abs(col(i) - col(S.player));
    if (dr && dc && dr !== dc) return false;
    const n = Math.max(dr, dc), lim = (dr && dc ? w.maxDiag || w.max : w.max) + (S.witch > 0 ? CFG.witchRange : 0);
    return n <= lim && n >= (w.min || 1);
  }
  if (flying() || iced() || i === S.player || d > maxReach() || d < (w.min || 1)) return false;
  return w.shape === 'diamond' || row(i) === row(S.player) || col(i) === col(S.player);
}

const heading = target => [Math.sign(row(target) - row(S.player)), Math.sign(col(target) - col(S.player))];

// 플레이어에서 dir 방향으로 뻗는 직선 칸
function ray([dr, dc], length) {
  const cells = [];
  for (let k = 1; k <= length; k++) {
    const j = offset(S.player, dr * k, dc * k);
    if (j >= 0) cells.push(j);
  }
  return cells;
}

// 직선과 사선을 가리지 않고 몇 칸 떨어졌는가
const steps = pos => Math.max(Math.abs(row(pos) - row(S.player)), Math.abs(col(pos) - col(S.player)));
const farBonus = e => weapon().far ? Math.floor(steps(e.pos) / weapon().far) : 0;
function canTarget(e) {
  if (weapon().reload && S.reload > 0) return false;
  if (e.under || !inReach(e.pos) || !lit(e.pos) || !armed()) return false;
  const w = weapon();
  if (w.shape === 'diamond') return true;
  const n = steps(e.pos);
  if (w.pierce) return !ray(heading(e.pos), n - 1).some(pillarAt);
  return !ray(heading(e.pos), n - 1).some(j => foeAt(j) || blocked(j));
}

const hasShield = e => e.type === 'heavy' || e.type === 'knight' || e.type === 'bulwark';

// from 위치에서 때리면 방패 정면인가
function shieldFaces(e, from) {
  if (!hasShield(e)) return false;
  const dr = row(from) - row(e.pos), dc = col(from) - col(e.pos);
  const along = dr * e.face[0] + dc * e.face[1];
  const side = Math.abs(dr * e.face[1] - dc * e.face[0]);
  return along > side;
}
const isShielded = e => !weapon().ignoreShield && shieldFaces(e, S.player);
// 공격 버튼처럼 보여 줄 수 있는지
const worthHitting = e => canTarget(e) && (!isShielded(e) || !!(weapon().push || weapon().pull || weapon().pierce || weapon().disc));

// ───── 과부하 ─────
// 내구도를 더 써서 이번 공격의 피해를 늘린다. 곡괭이는 피해가 없고, 부서진 무기는 과부하할 수 없다
const overCost = level => CFG.overload[level].cost;
const overWeapon = level => !weapon().broken && durability(gearKey(S.weapon)) >= overCost(level);
const overSide = level => !!S.sidearm && !sidearm().dig && usable(S.sidearm) && durability(S.sidearm) >= overCost(level);
const overReady = level => overWeapon(level) || overSide(level);
const canOver = () => able() && !S.tutorial && CFG.overload.some((_, n) => n > 0 && overReady(n));
// 쓸 수 있는 다음 단계로 넘어간다. 끝에서는 끈다
function cycleOver() {
  if (!able() || S.tutorial) return;
  let n = S.over;
  do n = (n + 1) % CFG.overload.length; while (n && !overReady(n));
  S.over = n;
  emit('select');
}
function overloaded(level) {
  S.over = 0;
  say(`과부하 ${level}단계: 피해 ${CFG.overload[level].mult}배.`);
  emit('overload', { pos: S.player, level });
}

// 방패에 막히지 않고 맞았으면 true
function strikeEnemy(e, dmg) {
  if (!S.enemies.includes(e) || e.under) return false;
  if (isShielded(e)) { say(`${TYPES[e.type].name}의 방패에 막혔습니다.`); emit('block', { pos: e.pos }); return false; }
  woundEnemy(e, dmg);
  return true;
}
function woundEnemy(e, dmg) {
  if (!playing() || !S.enemies.includes(e) || e.under) return;
  if (has('vamp') && S.hp < S.maxHp) { heal(1); wear('vamp'); }
  hurt(e, dmg * avenge(e), 'weapon');
  if (e.type === 'doll') backlash(e);
}
// 저주 인형: 때리면 나도 다치고, 가끔 저주가 다른 적에게 튄다
function backlash(doll) {
  if (!playing()) return;
  emit('recoil', { from: doll.pos, to: S.player });
  damagePlayer(CFG.doll.recoil, '저주 인형의 저주가 돌아왔습니다.', true);
  const others = foes().filter(o => o !== doll);
  if (!playing() || !others.length || Math.random() >= CFG.doll.chance) return;
  const o = pick(others);
  say(`저주가 ${TYPES[o.type].name}에게 튀었습니다.`);
  emit('recoil', { from: doll.pos, to: o.pos });
  hurt(o, CFG.doll.damage, 'doll');
}
// 피 섞인 검으로 이번 턴에 할 수 있는 공격 횟수
const bloodLimit = () => CFG.blood.attacks + CFG.blood.perKill * (S.kills - S.turnKills);
// 이번 턴의 공격을 다 썼는가. 처음 쓴 무기로만 남은 횟수가 있다. 피 섞인 검은 어떤 무기든 정해진 횟수까지 친다
function recount() {
  S.attacked = S.warded || (has('bloodsword') ? S.shots >= bloodLimit()
    : S.shots > 0 && (S.volley !== S.weapon || S.shots >= (weapon().shots || 1)));
}
function spendShot() {
  // 피 섞인 검은 공격한 턴마다 한 번 닳는다
  if (has('bloodsword') && !S.bloody) { S.bloody = true; wear('bloodsword'); }
  S.shots++;
  S.volley = S.weapon;
  recount();
}
// 연속 베기: 처치하면 공격 기회를 하나 돌려받는다
function chainBonus(killsBefore) {
  if (!has('chain') || has('bloodsword') || S.chained || S.kills === killsBefore) return;
  S.chained = true;
  S.shots = Math.max(0, S.shots - 1);
  S.attacked = false;
  wear('chain');
  say('연속 베기! 한 번 더 공격할 수 있습니다.');
}

// sign 1이면 밀치고 -1이면 끌어당긴다
function shove(e, count, sign) {
  if (isBig(e)) return;
  const [dr, dc] = heading(e.pos);
  for (let k = 0; k < count; k++) {
    const next = offset(e.pos, dr * sign, dc * sign);
    if (next < 0 || occupied(next)) return;
    e.aim = null; // 자리가 바뀌면 조준이 풀린다
    const trapped = trapAt(next);
    moveUnit(e, next);
    if (!S.enemies.includes(e) || e.pos !== next) return; // 타일에 실려 갔으면 거기서 끝
    if (S.tiles[next] === 0 && !flyer(e)) { kill(e, 'fall'); return; }
    if (trapped) return;
  }
}

// 부메랑이 tip에서 플레이어에게 돌아오는 경로
function returnPath(tip) {
  const cells = [];
  let cur = tip;
  while (cur !== S.player) {
    cells.push(cur);
    const dr = Math.sign(row(S.player) - row(cur));
    cur = offset(cur, dr, dr ? 0 : Math.sign(col(S.player) - col(cur)));
  }
  return cells;
}

function dash(dir, hits) {
  const far = Math.max(...hits);
  for (let k = far + 1; k <= maxReach() + 1; k++) {
    const j = offset(S.player, dir[0] * k, dir[1] * k);
    if (j < 0) return;
    if (S.tiles[j] > 0 && !occupied(j)) {
      emit('move', { unit: 'player', how: 'hook', from: S.player, to: j });
      S.player = j;
      say('용창과 함께 돌진했습니다.');
      arrive(j);
      return;
    }
  }
}

function attack(target) {
  if (!acting() || S.attacked || !canTarget(target)) return;
  const w = weapon();
  if (!worthHitting(target)) { S.notice = '정면은 방패에 막힙니다. 옆이나 뒤로 돌아가세요.'; return; }
  if (w.reload && S.reload > 0) { S.notice = `대포를 장전하는 중입니다. ${S.reload}턴 뒤에 쏠 수 있습니다.`; return; }
  const level = S.over, { mult, cost } = CFG.overload[level];
  if (level && !overWeapon(level)) { S.notice = `과부하 ${level}단계에는 주 무기 내구도가 ${cost} 필요합니다.`; return; }
  spendShot();
  S.mode = null;
  // 과부하는 마녀의 음료수까지 계산한 피해에 곱하고 올림한다
  const boost = base => Math.ceil(power(base) * mult);
  const twice = lastShot() ? 2 : 1;
  const at = target.pos, dir = heading(at), killsBefore = S.kills, dmg = boost(w.dmg) * twice, splash = w.splash ? boost(w.splash) * twice : 0;
  if (twice > 1) { wear('lastshot'); say('마지막 한 발! 공격이 두 번 들어갑니다.'); }
  if (S.twin) S.twin.now.atk = { dir, dist: dist(at, S.player), dmg };
  const tire = !w.broken, family = S.weapon;
  if (has('berserk') && S.hp * 2 <= S.maxHp) wear('berserk');
  say(`${w.name} 공격.`);
  if (level) overloaded(level);
  const tips = (w.both ? [dir, [-dir[0], -dir[1]]] : [dir]).map(d => ray(d, maxReach()).pop()).filter(j => j !== undefined);
  emit('attack', { icon: w.icon, pierce: !!w.pierce, from: S.player, to: at, line: w.shape !== 'diamond' ? ray(dir, maxReach()) : [], tips });
  beat++;
  if (w.pierce) {
    const dirs = w.both ? [dir, [-dir[0], -dir[1]]] : [dir];
    const reach = [];
    for (const d of dirs) {
      const cells = ray(d, maxReach());
      const foes = cells.map(foeAt).filter(Boolean);
      for (const e of foes) {
        reach.push(dist(e.pos, S.player));
        if (strikeEnemy(e, dmg + farBonus(e) * twice) && w.poison && S.enemies.includes(e)) e.poison = CFG.poison.turns;
      }
      // 철퇴: 먼 적부터 밀어야 앞의 적에게 막히지 않는다
      if (w.push) for (const e of [...foes].reverse()) if (S.enemies.includes(e)) shove(e, w.push, 1);
      cells.forEach(blowBarrel);
      if (w.returns && cells.length) S.returns.push({ tip: cells[cells.length - 1], dmg, icon: w.icon });
    }
    if (w.dash && playing() && !stoneLocked()) dash(dir, reach);
  } else {
    const around = w.splash ? neighbors(at).map(foeAt).filter(Boolean) : [];
    const struck = [at, ...neighbors(at)].filter(foeAt); // 티타늄 합금 망치가 금을 낼 칸
    if (w.boom) emit('explode', { pos: at, cells: [at, ...neighbors(at)] });
    // 멀티 대포: 사거리 안의 가까운 적에게 포탄이 따로 날아간다
    const extra = w.multi ? foes().filter(e => e !== target && lit(e.pos) && dist(e.pos, S.player) <= maxReach()).sort((a, b) => dist(a.pos, S.player) - dist(b.pos, S.player)).slice(0, w.multi) : [];
    strikeEnemy(target, dmg + farBonus(target) * twice);
    around.forEach(e => strikeEnemy(e, splash));
    for (const e of extra) if (S.enemies.includes(e)) { beat++; emit('explode', { pos: e.pos, cells: [e.pos] }); strikeEnemy(e, dmg); }
    if (w.echo && S.enemies.includes(target)) {
      beat++;
      emit('wave', { from: S.player, to: target.pos });
      beat++;
      strikeEnemy(target, dmg);
    }
    if (w.disc) S.discs.push({ target: target.id, pos: at, turns: CFG.disc.turns, dmg });
    if (w.push && S.enemies.includes(target)) shove(target, w.push, 1);
    if (w.pull && S.enemies.includes(target)) shove(target, w.pull, -1);
    if (w.stun && S.enemies.includes(target) && !isBig(target)) target.rooted = Math.max(target.rooted, w.stun);
    if (w.daze) {
      if (S.enemies.includes(target) && (!isBig(target) || w.dazeBig)) target.dazed = Math.max(target.dazed || 0, w.daze);
      for (const o of foes()) if (o !== target && cheb(o.pos, at) <= w.freeze && (!isBig(o) || w.dazeBig)) o.dazed = Math.max(o.dazed || 0, 1);
      emit('skill', { pos: at, sound: 'freeze' });
    }
    if (w.spin) {
      const R = w.spinR || 1, ring = foes().filter(e => cheb(e.pos, S.player) <= R), sd = boost(w.spin) * twice;
      const cells = all().filter(i => i !== S.player && cheb(i, S.player) <= R);
      beat++;
      emit('spin', { pos: S.player, cells });
      beat++;
      ring.forEach(e => strikeEnemy(e, sd));
    }
    if (w.crack === 'foes') struck.forEach(damageTile);
  }
  if (w.sea && S.cd.seabow === 0 && playing()) summonSea(w.sea, at);
  if (w.reload) S.reload = w.reload;
  if (w.crack === 'target') damageTile(at);
  if (w.crack === 'cross') [at, ...neighbors(at)].filter(i => i !== S.player).forEach(damageTile);
  if (tire) wear(gearKey(family), cost);
  recount();
  reviveCorpses();
  chainBonus(killsBefore);
  commit();
  checkClear();
}

// 주 무기로 터뜨릴 수 있는 화약통
const barrelTargets = () => !acting() || S.attacked || flying() ? [] : all().filter(i => barrelAt(i) && canTarget({ pos: i }));
function attackBarrel(i) {
  if (!barrelTargets().includes(i)) return;
  const w = weapon(), dir = heading(i), killsBefore = S.kills;
  spendShot();
  S.mode = null;
  emit('attack', { icon: w.icon, pierce: false, from: S.player, to: i, line: w.shape !== 'diamond' ? ray(dir, maxReach()) : [], tips: [i] });
  beat++;
  blowBarrel(i);
  if (!w.broken) wear(gearKey(S.weapon));
  recount();
  reviveCorpses();
  chainBonus(killsBefore);
  commit();
  checkClear();
}

// ───── 피해와 지형 ─────
function hurt(e, n, cause) {
  if (e.under) return; // 땅속에는 닿지 않는다
  if (e.type === 'caller' && S.enemies.some(o => o.type === 'imp' && o.owner === e.id)) {
    say('졸개가 소환사를 지킵니다. 졸개부터 쓰러뜨리세요.');
    emit('block', { pos: e.pos });
    return;
  }
  e.hp -= n;
  emit('hit', { pos: e.pos, n });
  if (e.hp > 0) { if (e.type === 'splitter') divide(e); return; }
  if (e.type === 'slime') split(e); else kill(e, cause);
}

// 분열체는 맞고도 살아남으면 남은 체력의 절반을 떼어 낸다
function divide(e) {
  const half = Math.floor(e.hp / 2);
  if (half < 1 || S.enemies.filter(o => o.type === 'fragment' && o.owner === e.id).length >= CFG.elite.fragmentMax) return;
  const spots = neighbors(e.pos).filter(i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i) && !S.fire[i] && i !== S.key);
  if (!spots.length) return;
  const to = pick(spots);
  e.hp -= half;
  addEnemy('fragment', to);
  Object.assign(S.enemies.at(-1), { owner: e.id, hp: half, maxHp: half });
  say('분열체에서 조각이 떨어져 나왔습니다.');
  emit('split', { pos: e.pos, to });
}

// 슬라임은 맞아 쓰러지면 되살아나고, 자리가 있으면 한 마리가 더 생긴다
function split(e) {
  if (!S.enemies.includes(e)) return;
  e.hp = e.maxHp;
  const room = S.enemies.filter(o => o.type === 'slime').length < CFG.slimeMax;
  const spots = room ? neighbors(e.pos).filter(i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i) && !S.fire[i]) : [];
  const to = spots.length ? pick(spots) : -1;
  if (to >= 0) addEnemy('slime', to);
  say(to >= 0 ? '슬라임이 갈라졌습니다. 떨어뜨려야 죽습니다.' : '슬라임이 되살아났습니다. 떨어뜨려야 죽습니다.');
  emit('split', { pos: e.pos, to });
}

const MINIONS = { mage: 'spirit', soldier: 'umbra', splitter: 'fragment', caller: 'imp' };

// 지금 공격하고 있는 분신 (본체의 차례면 null)
let attacker = null;

function kill(e, cause) {
  const at = S.enemies.indexOf(e);
  if (at < 0) return;
  S.enemies.splice(at, 1);
  // 분열 개체는 처치로 세지 않고 보상도 없다
  if (e.type === 'umbra' || e.type === 'fragment') { emit('die', { pos: e.pos, kind: e.type, fall: cause === 'fall' }); return; }
  S.kills++;
  S.slew = true;
  noteKill(e, cause);
  if (playing() && has('bloodsword')) recount(); // 처치하면 공격 횟수가 늘어난다
  if (playing() && curse().killHeal) heal(curse().killHeal);
  // 마법사의 정령과 그림자 병사의 분열 개체는 주인이 쓰러지면 처치로 세지 않고 사라진다
  if (MINIONS[e.type]) for (const o of S.enemies.filter(o => o.type === MINIONS[e.type] && o.owner === e.id)) {
    S.enemies.splice(S.enemies.indexOf(o), 1);
    emit('die', { pos: o.pos, kind: o.type });
  }
  const base = isBoss(e) ? CFG.zix.boss : isElite(e) ? CFG.zix.elite : CFG.zix.kill;
  const earned = Math.round(base * (teamHas('magnet') ? CFG.zix.magnet : 1) * (curse().zix || 1)) * (isCreditor() ? between(CFG.creditor.mult) : 1);
  const back = isCreditor() ? Math.floor((e.loot || 0) / 2) : 0;
  stockMove(CFG.creditor.stock.kill);
  if (back) S.zix += back;
  if (has('magnet')) wear('magnet');
  creditKills(cause);
  gainSouls(isBoss(e) ? CFG.necro.soulBoss : isElite(e) ? 3 : 1);
  S.zix += earned;
  // Dark ZIX$는 주 무기로 직접 쓰러뜨렸을 때만 얻는다
  const dark = cause === 'weapon' && S.floor >= CFG.dark.from ? CFG.dark[isBoss(e) ? 'boss' : isElite(e) ? 'elite' : 'kill'] : 0;
  S.dark += dark;
  say(`${TYPES[e.type].name} 처치 (${S.kills}/${CFG.goal}) +${earned} ZIX$${back ? ` (뺏긴 돈 ${back} 회수)` : ''}${dark ? ` +${dark} Dark ZIX$` : ''}`);
  emit('die', { pos: e.pos, kind: e.type, fall: cause === 'fall', zix: earned, dark });
  if (e.type === 'bomber') S.boom = [];
  if (isElite(e)) { S.eliteBonus = (S.eliteBonus || 0) + 1; say('엘리트 처치! 유물 보상이 한 번 더 나옵니다.'); }
  if (e.type === 'shadow') {
    Object.assign(S, { hasKey: true, orbs: [], pillars: [], beam: null });
  } else if (e.type === 'quint' && S.enemies.some(o => o.type === 'quint')) {
    const left = S.enemies.filter(o => o.type === 'quint').length;
    say(`형제가 쓰러졌습니다. 남은 ${left}명이 더 강해집니다. (피해 +${5 - left})`);
    emit('skill', { pos: e.pos, sound: 'revive' });
  } else if (isBoss(e)) {
    if (e.type === 'spider') S.webs = [];
    if (!S.hasKey) {
      S.key = S.tiles[e.pos] > 0 && !occupied(e.pos) ? e.pos : pick(freeTiles());
      say(`${iga(TYPES[e.type].name)} 열쇠를 떨어뜨렸습니다.`);
    }
  } else if (['weapon', 'zombie', 'skeleton', 'supply', 'trap', 'side', 'turret', 'clone', 'barrel', 'doll'].includes(cause) &&
             (attacker ? gearHas(attacker, 'necro') : has('necro'))) S.corpses.push({ pos: e.pos, own: !attacker });
  if (JOBS[S.job].chests && playing() && !S.tutorial) leaveChest(e.pos);
  if (!spiderLock && (cause === 'weapon' || cause === 'side') && playing() && S.allies.some(a => a.kind === 'spiderling' && !a.pal)) spiderPounce(e.pos);
}
let spiderLock = false;
function spiderPounce(from) {
  spiderLock = true;
  const prey = S.enemies.filter(o => o.type !== 'umbra' && o.type !== 'fragment').sort((a, b) => dist(a.pos, from) - dist(b.pos, from)).slice(0, CFG.spiders.bonus);
  const web = S.allies.find(a => a.kind === 'spiderling' && !a.pal);
  for (const o of prey) {
    if (!S.enemies.includes(o) || !playing()) continue;
    beat++;
    emit('strike', { unit: web.id, from: web.pos, to: o.pos });
    hurt(o, isBig(o) ? CFG.spiders.bossDmg : 99, 'spider');
  }
  spiderLock = false;
}

function defeat(why) {
  S.hp = 0;
  S.phase = 'dead';
  S.cause = why;
  emit('dead');
}

// 지금 행동하고 있는 적
let striker = null;

// direct는 패리할 수 없는 피해 (불, 폭발)
const sideOf = pos => [Math.sign(row(pos) - row(S.player)), Math.sign(col(pos) - col(S.player))].join();
function aimAegis(i) {
  S.mode = null;
  if (!S.aegis || i === S.player) return;
  S.aegis.dir = [Math.sign(row(i) - row(S.player)), Math.sign(col(i) - col(S.player))];
  say(`방패를 ${DIR_NAMES[S.aegis.dir.join()] ?? ''}쪽으로 돌렸습니다.`);
}
const toggleAim = () => { if (S.aegis && able()) S.mode = S.mode?.type === 'aim' ? null : { type: 'aim' }; };
function damagePlayer(n, why, direct) {
  if (!playing()) return;
  if (striker && !direct) striker.grudge = true; // 복수의 대상
  if (S.invuln > 0) { say(`${why} (무적)`); emit('parry', { pos: S.player }); return; }
  if (S.guard && !direct) { S.guard = false; say('방패로 패리했습니다.'); emit('parry', { pos: S.player }); return; }
  n = Math.max(1, n + (curse().hurt || 0) - buffed('guard') - (inSanct(S.player) ? CFG.messiah.sanctuary.cut : 0)) * (has('bloodsword') && !innate('bloodsword') ? CFG.bloodHurt : 1); // 암살자의 피 섞인 검은 대가가 없다
  if (S.aegis && !direct && blockFrom && sideOf(blockFrom.pos) === S.aegis.dir.join()) {
    S.aegis.hp -= n;
    emit('parry', { pos: S.player });
    say(`${why} (방패가 막았습니다${S.aegis.hp > 0 ? `, 방패 ${S.aegis.hp}` : ''})`);
    if (S.aegis.hp <= 0) { S.aegis = null; say('방패가 부서졌습니다.'); }
    return;
  }
  // 돌의 추가 체력이 먼저 깎인다
  const shell = Math.min(S.slate?.hp || 0, n);
  if (shell) {
    S.slate.hp -= shell;
    n -= shell;
    emit('shell', { pos: S.player, n: shell });
    if (!n) { say(`${why} (추가 체력 -${shell})`); return; }
  }
  // 방어막과 슈트가 먼저 막는다
  for (const [k, name] of [['barrier', '방어막'], ['suit', '슈트']]) {
    const pool = S[k];
    if (!pool) continue;
    const take = Math.min(pool.hp, n);
    pool.hp -= take;
    n -= take;
    emit('shell', { pos: S.player, n: take });
    if (pool.hp <= 0) { S[k] = null; say(k === 'suit' ? '슈트가 부서졌습니다. 다시 불러야 합니다.' : '방어막이 깨졌습니다.'); }
    if (n <= 0) { say(`${why} (${name} -${take})`); return; }
  }
  S.hitWave = true;
  S.hp = Math.max(0, S.hp - n);
  stealZix(n);
  emit('hurt', { pos: S.player, n });
  say(`${why} (-${n})`);
  if (S.hp === 0 && !lastChance(false)) defeat(why);
}

const allyName = a => a.kind === 'sea' ? '물의 괴물' : a.kind === 'spiderling' ? '거미' : a.kind === 'minion' ? SUMMONS[a.form].name : a.kind === 'twin' ? '그림자 쌍둥이' : ALLY_NAMES[a.kind];
const ALLY_NAMES = { zombie: '좀비', turret: '터렛', clone: '분신', barricade: '바리케이드', skeleton: '해골 병사', larry: '래리', king: '해골왕' };
// direct는 방패로 막을 수 없는 피해
function damageAlly(a, n, direct) {
  if (!S.allies.includes(a) || a.kind === 'spiderling') return;
  if (!direct && gearHas(a, 'shield') && !a.guard) { a.guard = CFG.cloneGuardGap; emit('parry', { pos: a.pos }); return; }
  a.hp -= n;
  emit('hit', { pos: a.pos, n, ally: true });
  if (a.hp > 0) return;
  emit('die', { pos: a.pos, kind: a.kind === 'minion' ? 'sm_' + a.form : a.kind });
  S.allies.splice(S.allies.indexOf(a), 1);
  if (a.kind === 'king') kingFalls(a);
  if (a.kind === 'turret' && turretMax() === 1) S.cd.turret = cdOf('turret');
  if (a.kind === 'twin') S.twin.gone = true;
  say(['turret', 'barricade'].includes(a.kind) ? `${iga(allyName(a))} 부서졌습니다.` : `${iga(allyName(a))} 쓰러졌습니다.`);
}
// 아군의 발밑이 무너졌을 때
function allyFall(a) {
  if (a.kind === 'larry' || a.kind === 'spiderling' || a.form === 'bat' || gearHas(a, 'wings')) return;
  if (gearHas(a, 'stone') && !S.cloneStone[a.n]) {
    const spots = all().filter(i => S.tiles[i] > 0 && !occupied(i));
    if (spots.length) {
      const to = spots.sort((x, y) => dist(a.pos, x) - dist(a.pos, y))[0];
      S.cloneStone[a.n] = true;
      emit('move', { unit: a.id, from: a.pos, to });
      a.pos = to;
      return;
    }
  }
  damageAlly(a, a.hp, true);
}

function damageTile(i) {
  if (S.tiles[i] <= 0 || shadowFight() || holdFast(i) || inSanct(i)) return; // 그림자왕전의 바닥, 감옥, 못 움직이는 돌의 발밑은 부서지지 않는다
  S.tiles[i] = S.special[i]?.type === 'glass' ? 0 : S.tiles[i] - 1;
  if (S.tiles[i] > 0) { emit('crack', { pos: i }); return; }
  emit('collapse', { pos: i });
  clearSpecial(i);
  S.fire[i] = 0;
  S.drops = S.drops.filter(d => d.pos !== i);
  S.chests = S.chests.filter(c => c.pos !== i);
  S.traps = S.traps.filter(j => j !== i);
  S.webs = S.webs.filter(j => j !== i);
  if (S.player === i && playing() && !flying() && !rescue(i)) { say('발밑이 무너졌습니다.'); defeat('무너진 바닥 아래로 떨어졌습니다.'); }
  const friend = allyAt(i);
  if (friend) allyFall(friend);
  const e = enemyAt(i);
  if (e && isBig(e)) bossFall(e, CFG.bossFallDamage);
  else if (e && !flyer(e)) kill(e, 'fall');
  if (S.key === i && !has('keyfinder')) moveKey(); // 날개 달린 열쇠는 떨어지지 않는다
}
function moveKey() {
  S.key = null;
  const spots = freeTiles();
  if (spots.length) { S.key = pick(spots); say('열쇠가 다른 칸으로 옮겨 갔습니다.'); }
  else S.hasKey = true;
}
// 열쇠찾기: 날개 달린 열쇠가 나를 따라온다
function flyKey() {
  if (!has('keyfinder') || S.key === null) return;
  const from = S.key;
  let at = from;
  for (let k = 0; k < CFG.keySpeed && at !== S.player; k++) {
    const dr = row(S.player) - row(at), dc = col(S.player) - col(at);
    at = Math.abs(dr) >= Math.abs(dc) ? offset(at, Math.sign(dr), 0) : offset(at, 0, Math.sign(dc));
  }
  if (at === from && at !== S.player) return;
  S.key = at;
  emit('keyfly', { from, to: at });
  if (at === S.player) collect(at);
  wear('keyfinder');
}

// 보스는 빠져도 피해를 입고 다른 바닥으로 옮겨 간다
function bossFall(e, n) {
  e.hp -= n;
  e.aim = null;
  emit('hit', { pos: e.pos, n });
  const spots = freeTiles().filter(i => !trapAt(i));
  if (e.hp <= 0 || !spots.length) { kill(e, 'fall'); return; }
  const to = pick(spots);
  emit('move', { unit: e.id, from: e.pos, to });
  e.pos = to;
}

// 메시아의 부활과 빚쟁이: 쓰러질 때 웨이브당 한 번씩 살려 준다
const riseReady = () => !!JOBS[S.job].rise && !S.riseUsed;
const debtReady = () => has('debtor') && !S.debtUsed && !(S.debt > 0);
const chanceKind = () => riseReady() ? 'rise' : debtReady() ? 'debt' : null;
// fall이면 체력은 그대로 두고 자리만 옮긴다
function lastChance(fall) {
  const kind = chanceKind();
  if (!kind) return false;
  if (kind === 'rise') {
    S.riseUsed = true;
    if (!fall) S.hp = Math.max(1, Math.ceil(S.maxHp / 2));
    say('메시아의 부활! 쓰러진 몸이 빛 속에서 일어났습니다.');
  } else {
    const pay = Math.min(S.zix, CFG.debtor.cost);
    S.zix -= pay;
    S.debt = (S.debt || 0) + CFG.debtor.cost - pay;
    S.debtUsed = true;
    if (!fall) S.hp = Math.min(S.maxHp, CFG.debtor.hp);
    wear('debtor');
    say(`빚쟁이: ${pay} ZIX$를 내고 살아났습니다.${S.debt > 0 ? ` 빚 ${S.debt} ZIX$가 남았습니다.` : ''}`);
  }
  emit('skill', { pos: S.player });
  return true;
}

// 부유석: 웨이브당 한 번, 가까운 바닥으로 올라온다
function rescue(from) {
  const stone = has('stone') && !S.stoneUsed;
  if (!stone && !(S.revives > 0) && !chanceKind()) return false;
  const risk = i => dist(from, i) + (S.tiles[i] === 1 && S.warn.includes(i) ? 100 : 0) + (S.fire[i] ? 50 : 0) + Math.random() / 2;
  const spots = all().filter(i => i !== from && S.tiles[i] > 0 && !enemyAt(i) && !allyAt(i) && !blocked(i));
  if (!spots.length) return false;
  const to = spots.map(i => [risk(i), i]).sort((a, b) => a[0] - b[0])[0][1];
  if (stone) { S.stoneUsed = true; wear('stone'); say('부유석이 몸을 띄웠습니다.'); }
  else if (S.revives > 0) { S.revives--; say('부활권을 썼습니다. 영혼이 몸을 일으켰습니다.'); }
  else lastChance(true);
  emit('skill', { pos: to });
  emit('move', { unit: 'player', how: 'hook', from, to });
  S.player = to;
  collect(to);
  return true;
}

// ───── 적과 좀비의 행동 ─────
const alive = u => S.enemies.includes(u) || S.allies.includes(u);
const drop = u => { if (S.enemies.includes(u)) kill(u, 'fall'); else allyFall(u); };
// 한 칸 옮긴다. 덫에 걸리면 false
function shift(unit, to) {
  if (jailed(unit)) return false;
  emit('move', { unit: unit.id, from: unit.pos, to });
  unit.pos = to;
  if (S.fire[to]) burnUnit(to);
  if (S.allies.includes(unit) && !flyer(unit) && snap(to)) damageAlly(unit, CFG.engineer.damage, true);
  if (trapAt(to) && S.enemies.includes(unit)) { springTrap(unit); return false; }
  return true;
}
function moveUnit(unit, to) {
  const from = unit.pos;
  if (!shift(unit, to) || !rides(unit)) return;
  let a = from, b = to;
  for (let k = 0; k < CFG.rideMax && alive(unit) && unit.pos === b && !jailed(unit); k++) {
    const j = rideTarget(a, b, false);
    if (j === null) return;
    const portal = S.special[b].type === 'portal';
    const free = shift(unit, j);
    if (!alive(unit)) return;
    if (S.tiles[j] <= 0) { drop(unit); return; }
    if (!free || portal) return;
    a = b; b = j;
  }
}

// goal을 향해 한 칸 이동
function approach(unit, goal, flies) {
  if (unit.rooted > 0) return;
  const open = i => (flies || S.tiles[i] > 0) && (i === goal || i === unit.pos || !occupied(i));
  const d = Array(CELLS).fill(Infinity);
  d[goal] = 0;
  const queue = [goal];
  while (queue.length) {
    const cur = queue.shift();
    for (const j of neighbors(cur)) if (d[j] === Infinity && open(j)) { d[j] = d[cur] + 1; queue.push(j); }
  }
  const reachable = d[unit.pos] !== Infinity;
  const score = i => reachable ? d[i] : dist(i, goal);
  let best = unit.pos;
  for (const j of neighbors(unit.pos)) if (!occupied(j) && open(j) && !deadly(unit, j) && score(j) < score(best)) best = j;
  if (best !== unit.pos) {
    if (unit.face) unit.face = [row(best) - row(unit.pos), col(best) - col(unit.pos)];
    moveUnit(unit, best);
  }
}

// 가장 가까운 목표. 거리가 같으면 좀비가 먼저 맞는다
function targetOf(e) {
  let best = S.player;
  for (const a of S.allies) {
    // 바리케이드는 바로 앞을 막고 있을 때만 때린다
    if (a.kind === 'barricade' && !(dist(e.pos, a.pos) === 1 && dist(e.pos, S.player) > 1)) continue;
    for (const c of a.cells || [a.pos]) if (dist(e.pos, c) <= dist(e.pos, best)) best = c;
  }
  return best;
}

function enemyHit(pos, n, why, from) {
  const friend = allyAt(pos);
  n += from?.atkUp || 0;
  if (from) { emit('strike', { unit: from.id, from: from.pos, to: pos }); }
  if (friend) damageAlly(friend, n);
  else if (pos === S.player) { blockFrom = from || null; damagePlayer(n, why); blockFrom = null; }
}
let blockFrom = null;

function moveArcher(e, goal) {
  if (e.rooted > 0) return;
  const score = i => {
    const dr = Math.abs(row(i) - row(goal)), dc = Math.abs(col(i) - col(goal));
    return Math.min(dr, dc) * 10 + Math.max(0, Math.max(dr, dc) - 3);
  };
  let best = e.pos;
  for (const j of neighbors(e.pos)) if (S.tiles[j] > 0 && !occupied(j) && !deadly(e, j) && score(j) < score(best)) best = j;
  if (best !== e.pos) moveUnit(e, best);
}

function aimCells(e, goal) {
  const dr = row(goal) - row(e.pos), dc = col(goal) - col(e.pos);
  if ((dr && dc) || Math.abs(dr + dc) > 3) return null;
  return [1, 2, 3].map(k => offset(e.pos, Math.sign(dr) * k, Math.sign(dc) * k)).filter(i => i >= 0);
}

// 플레이어에게서 한 칸 멀어진다
function flee(e) {
  if (e.rooted > 0) return;
  let best = e.pos;
  for (const j of neighbors(e.pos)) if (S.tiles[j] > 0 && !occupied(j) && !deadly(e, j) && dist(j, S.player) > dist(best, S.player)) best = j;
  if (best !== e.pos) moveUnit(e, best);
}

// 거미줄: 내 주변 빈 바닥에 친다
function weave() {
  const pool = all().filter(i => S.tiles[i] > 0 && dist(i, S.player) <= 2 && i !== S.player && i !== S.key &&
    !blocked(i) && !enemyAt(i) && !webAt(i) && !trapAt(i) && !S.fire[i]);
  const cells = [];
  while (cells.length < CFG.webCount && pool.length) cells.push(pool.splice(rand(pool.length), 1)[0]);
  S.webs.push(...cells);
  if (S.webs.length > CFG.webMax) S.webs.splice(0, S.webs.length - CFG.webMax);
  if (cells.length) emit('web', { cells });
}

// 기사에서 goal 쪽으로 판 끝까지 뻗는 돌진 경로
function chargeLine(e, goal) {
  const dr = row(goal) - row(e.pos), dc = col(goal) - col(e.pos);
  if (dr && dc) return null;
  const cells = [];
  for (let k = 1; k < N; k++) {
    const j = offset(e.pos, Math.sign(dr) * k, Math.sign(dc) * k);
    if (j >= 0) cells.push(j);
  }
  return cells;
}

function charge(e) {
  const cells = e.aim;
  e.aim = null;
  e.rest = 1;
  if (e.rooted > 0) return;
  say(`${TYPES[e.type].name}의 돌진!`);
  emit('charge', { pos: e.pos });
  beat++;
  for (const j of cells) {
    if (S.tiles[j] <= 0) {
      emit('move', { unit: e.id, from: e.pos, to: j });
      e.pos = j;
      say(`${iga(TYPES[e.type].name)} 구멍에 빠졌습니다.`);
      beat++;
      bossFall(e, CFG.chargeFallDamage);
      return;
    }
    if (blocked(j)) { blowBarrel(j); return; }
    if (j === S.player || allyAt(j)) { enemyHit(j, TYPES[e.type].atk, `${TYPES[e.type].name}에게 들이받혔습니다.`, e); return; }
    const other = enemyAt(j);
    if (other) { hurt(other, TYPES[e.type].atk, 'charge'); return; }
    moveUnit(e, j);
    if (!S.enemies.includes(e) || e.rooted > 0) return;
  }
}

// 돌진할 수 있는 일직선으로 한 칸 옮긴다
function lineUp(e, goal) {
  if (e.rooted > 0) return;
  const score = i => Math.min(Math.abs(row(i) - row(goal)), Math.abs(col(i) - col(goal))) * 10 + dist(i, goal);
  let best = e.pos;
  for (const j of neighbors(e.pos)) if (S.tiles[j] > 0 && !occupied(j) && !deadly(e, j) && score(j) < score(best)) best = j;
  if (best !== e.pos) moveUnit(e, best);
}
function summon(boss) {
  if (S.enemies.filter(e => e.type === 'merc').length >= CFG.mercMax) return;
  const open = list => list.filter(i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i) && !webAt(i) && !S.fire[i] && i !== S.key);
  let spots = open(neighbors(boss.pos)).filter(i => dist(i, S.player) >= 2);
  if (!spots.length) spots = open(all()).filter(i => dist(i, S.player) >= 3);
  if (!spots.length) return;
  addEnemy('merc', pick(spots));
  say('전기톱의 기사가 용병을 불렀습니다.');
  emit('skill', { pos: boss.pos, sound: 'revive' });
}

function summonSpirits(mage) {
  const open = list => list.filter(i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i) && !S.fire[i] && i !== S.key && dist(i, S.player) >= 2);
  let called = 0;
  while (called < CFG.spirits) {
    let spots = open(neighbors(mage.pos));
    if (!spots.length) spots = open(all());
    if (!spots.length) break;
    addEnemy('spirit', pick(spots));
    S.enemies[S.enemies.length - 1].owner = mage.id;
    called++;
  }
  if (!called) return false;
  say('마법사가 정령을 불렀습니다.');
  emit('skill', { pos: mage.pos, sound: 'revive' });
  return true;
}

// ── 폭파달인 ──
const boomCells = c => [c, ...neighbors(c)];
function detonate(boss) {
  const marks = S.boom;
  S.boom = [];
  for (const c of marks) {
    if (!playing()) return;
    emit('explode', { pos: c, cells: boomCells(c) });
    beat++;
    const present = new Set(S.enemies);
    for (const i of boomCells(c)) {
      const e = enemyAt(i);
      if (e) { if (present.has(e)) hurt(e, e === boss ? CFG.bomber.selfDamage : TYPES.bomber.atk, 'bossbomb'); }
      else if (allyAt(i)) damageAlly(allyAt(i), TYPES.bomber.atk);
      else if (i === S.player) damagePlayer(TYPES.bomber.atk, '폭파달인의 폭탄에 휘말렸습니다.');
    }
    boomCells(c).forEach(blowBarrel);
    // 가운데 타일과 둘레의 한 칸이 부서진다
    const around = neighbors(c).filter(i => S.tiles[i] > 0);
    damageTile(c);
    if (around.length) damageTile(pick(around));
  }
}

// ── 그림자왕 ──
const CENTER = 24;
const BEAMS = [[-1,0], [-1,1], [0,1], [1,1]]; // 중앙을 지나는 네 방향의 선
const HEX = [[[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]], [[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]];
const EIGHT = [18, 10, 16, 24, 32, 38, 30, 24]; // 느슨한 8자
function setupShadow() {
  addEnemy('shadow', CENTER);
  Object.assign(S.enemies[0], { phase: 'beam', angle: 2, path: 0 });
  if (S.weapon !== 'sword') { S.savedWeapon = S.weapon; S.weapon = 'sword'; }
  movePillars();
  aimBeam();
}
function movePillars() {
  S.pillars = [];
  const pool = all().filter(i => S.tiles[i] > 0 && i !== CENTER && !occupied(i) && dist(i, S.player) > 1 && !dropAt(i) && !trapAt(i));
  while (S.pillars.length < CFG.shadow.pillars && pool.length) S.pillars.push(pool.splice(rand(pool.length), 1)[0]);
  S.orbs = S.orbs.filter(o => !pillarAt(o.pos)); // 옮겨 온 기둥에 깔린 구체는 사라진다
}
// 중앙에서 양쪽으로 뻗고 기둥에 막힌다
function beamCells(angle) {
  const [dr, dc] = BEAMS[angle], cells = [];
  for (const sign of [1, -1]) for (let k = 1; k < N; k++) {
    const j = offset(CENTER, dr * k * sign, dc * k * sign);
    if (j < 0 || pillarAt(j)) break;
    cells.push(j);
  }
  if (enemyAt(CENTER)?.type !== 'shadow') cells.push(CENTER);
  return cells;
}
function aimBeam() {
  const king = S.enemies.find(e => e.type === 'shadow');
  S.beam = king && king.phase === 'beam' ? beamCells(king.angle) : null;
}
function moveOrbs() {
  const kept = [];
  for (const o of S.orbs) {
    const j = offset(o.pos, ...o.dir);
    if (j < 0 || pillarAt(j) || !playing()) continue;
    emit('orb', { from: o.pos, to: j });
    o.pos = j;
    if (j === S.player) damagePlayer(CFG.shadow.orbDamage, '구체에 맞았습니다.');
    else if (allyAt(j)) damageAlly(allyAt(j), CFG.shadow.orbDamage);
    else kept.push(o);
  }
  S.orbs = kept;
}
function jumpKing(e, to) {
  if (to === e.pos || occupied(to)) return false;
  emit('move', { unit: e.id, from: e.pos, to });
  e.pos = to;
  return true;
}

// 두더지가 예고한 칸에서 튀어나온다. 설 자리가 없으면 땅속에 남는다
function erupt(e) {
  const at = e.aim?.[0] ?? e.pos, other = enemyAt(at);
  e.aim = null;
  emit('erupt', { pos: at });
  beat++;
  if (other && other !== e) hurt(other, TYPES.mole.atk, 'arrow');
  else if (!other) enemyHit(at, TYPES.mole.atk, '두더지가 발밑에서 튀어나왔습니다.');
  damageTile(at);
  if (!playing()) return;
  const open = i => S.tiles[i] > 0 && (i === e.pos || !occupied(i));
  const spot = [at, ...neighbors(at)].find(open) ?? all().filter(open).sort((a, b) => dist(a, at) - dist(b, at))[0];
  if (spot === undefined) { e.aim = [targetOf(e)]; return; }
  e.under = false;
  if (spot !== e.pos) shift(e, spot);
}

// 폭탄광의 폭탄: 십자로 터지고 가운데 타일이 부서진다
function blastBomb(owner, c) {
  emit('explode', { pos: c, cells: boomCells(c) });
  beat++;
  const present = new Set(S.enemies);
  for (const i of boomCells(c)) {
    const o = enemyAt(i);
    if (o) { if (present.has(o)) hurt(o, o === owner ? CFG.elite.bombSelf : TYPES.mad.atk, 'bossbomb'); }
    else if (allyAt(i)) damageAlly(allyAt(i), TYPES.mad.atk);
    else if (i === S.player) damagePlayer(TYPES.mad.atk, '폭탄광의 폭탄에 휘말렸습니다.');
  }
  boomCells(c).forEach(blowBarrel);
  damageTile(c);
}
const bite = (e, why) => {
  const goal = targetOf(e);
  if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES[e.type].atk, why, e);
  else approach(e, goal);
};

// 연막 속에서는 아무 데나 어슬렁거린다
function wander(e) {
  if (e.rooted > 0) return;
  const to = neighbors(e.pos).filter(j => S.tiles[j] > 0 && !occupied(j) && !deadly(e, j) && j !== S.key);
  if (to.length) moveUnit(e, pick(to));
}
const ACT = {
  bellman(e) {
    if (dist(e.pos, S.player) <= 2) flee(e);
    if (!S.enemies.includes(e)) return;
    const mates = S.enemies.filter(o => o !== e && dist(o.pos, e.pos) <= CFG.bell.range);
    const song = (e.song = ((e.song ?? rand(3)) + 1 + rand(2)) % 3); // 지난 턴과 다른 연주
    if (song === 0) {
      say('종지기가 나팔을 불었습니다. 주변 적이 빨라집니다.');
      mates.forEach(o => { o.haste = 1; });
    } else if (song === 1) {
      say('종지기가 드럼을 쳤습니다. 주변 적이 힘을 얻습니다.');
      for (const o of mates) {
        if (o.hp >= o.maxHp) { o.maxHp++; o.hp++; } else o.hp = Math.min(o.maxHp, o.hp + CFG.bell.heal);
        emit('mend', { pos: o.pos, n: CFG.bell.heal });
      }
    } else {
      say('종지기가 기타를 쳤습니다. 주변 적의 공격력이 오릅니다.');
      mates.forEach(o => { o.atkUp = CFG.bell.atkUp; o.atkTurns = CFG.bell.atkTurns; });
    }
    emit('skill', { pos: e.pos, sound: 'revive' });
  },
  quint(e) {
    const d = 5 - S.enemies.filter(o => o.type === 'quint').length;
    for (let k = 0; k < 1 + (d >= 2 ? 1 : 0) + (d >= 4 ? 1 : 0); k++) {
      const goal = targetOf(e);
      if (dist(e.pos, goal) === 1) { e.face = towards(e.pos, goal); enemyHit(goal, TYPES.quint.atk + d, '다섯 형제에게 맞았습니다.', e); return; }
      approach(e, goal);
      if (!S.enemies.includes(e)) return;
    }
  },
  rift(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) { e.face = towards(e.pos, goal); enemyHit(goal, TYPES.rift.atk, '균열 거인에게 맞았습니다.', e); return; }
    const from = e.pos;
    approach(e, goal);
    if (e.pos === from || !S.enemies.includes(e)) return;
    emit('slam', { pos: from });
    beat++;
    for (let k = 0; k < CFG.elite.riftCracks; k++) damageTile(from);
  },
  splitter(e) { bite(e, '분열체에게 맞았습니다.'); },
  fragment(e) { bite(e, '분열 조각에게 맞았습니다.'); },
  imp(e) { bite(e, '졸개에게 맞았습니다.'); },
  lord(e) {
    const goal = targetOf(e);
    if (e.aim) {
      const [to] = e.aim, open = i => S.tiles[i] > 0 && !occupied(i);
      e.aim = null;
      const spot = open(to) ? to : neighbors(goal).find(open);
      if (spot !== undefined && !e.rooted) {
        emit('skill', { pos: e.pos, sound: 'revive' });
        beat++;
        shift(e, spot);
        if (!S.enemies.includes(e)) return;
      }
      const near = targetOf(e);
      if (dist(e.pos, near) === 1) enemyHit(near, TYPES.lord.atk, '그림자 군주에게 베였습니다.', e);
      return;
    }
    if (dist(e.pos, goal) === 1) { enemyHit(goal, TYPES.lord.atk, '그림자 군주에게 베였습니다.', e); return; }
    const spots = neighbors(goal).filter(i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i));
    if (spots.length && ++e.timer >= 2 && !e.rooted) { e.timer = 0; e.aim = [pick(spots)]; }
    else approach(e, goal);
  },
  trapper(e) {
    if (dist(e.pos, S.player) <= 2) flee(e);
    if (!S.enemies.includes(e)) return;
    const pool = all().filter(i => S.tiles[i] > 0 && !S.special[i] && !occupied(i) && i !== S.key && !dropAt(i) && !trapAt(i) && !webAt(i) && !S.fire[i] && dist(i, S.player) <= CFG.elite.spikeRange);
    if (!pool.length) return;
    const spikes = all().filter(i => S.special[i]?.type === 'spike');
    if (spikes.length >= CFG.elite.spikeMax) clearSpecial(spikes[0]);
    const at = pick(pool);
    S.special[at] = { type: 'spike', trap: true };
    say('함정술사가 가시를 깔았습니다.');
    emit('place', { pos: at });
  },
  bulwark(e) {
    const goal = targetOf(e);
    e.face = towards(e.pos, goal);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.bulwark.atk, '방패병장에게 맞았습니다.', e);
    else approach(e, goal);
  },
  mad(e) {
    e.bombs ||= [];
    for (const b of e.bombs) b.turns--;
    const due = e.bombs.filter(b => b.turns <= 0);
    e.bombs = e.bombs.filter(b => b.turns > 0);
    for (const b of due) {
      if (!playing() || !S.enemies.includes(e)) return;
      blastBomb(e, b.pos);
    }
    if (!playing() || !S.enemies.includes(e)) return;
    const goal = targetOf(e), d = dist(e.pos, goal);
    if (d <= 2) flee(e); else if (d > 4) approach(e, goal);
    if (!S.enemies.includes(e) || e.bombs.length >= CFG.elite.bombMax) return;
    const pool = all().filter(i => S.tiles[i] > 0 && dist(i, goal) <= 1 && !e.bombs.some(b => b.pos === i));
    if (!pool.length) return;
    const at = pool.includes(goal) && Math.random() < .5 ? goal : pick(pool);
    e.bombs.push({ pos: at, turns: CFG.elite.fuse });
    say('폭탄광이 폭탄을 던졌습니다.');
    emit('place', { pos: e.pos });
  },
  caller(e) {
    if (dist(e.pos, S.player) <= 2) flee(e);
    if (!S.enemies.includes(e) || ++e.timer < CFG.elite.callEvery) return;
    const mine = () => S.enemies.filter(o => o.type === 'imp' && o.owner === e.id).length;
    if (mine() >= CFG.elite.impMax) return;
    e.timer = 0;
    const open = list => list.filter(i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i) && !S.fire[i] && i !== S.key && dist(i, S.player) >= 2);
    for (let k = 0; k < CFG.elite.impCall && mine() < CFG.elite.impMax; k++) {
      let spots = open(neighbors(e.pos));
      if (!spots.length) spots = open(all());
      if (!spots.length) break;
      addEnemy('imp', pick(spots));
      S.enemies.at(-1).owner = e.id;
    }
    say('소환사가 졸개를 불렀습니다.');
    emit('skill', { pos: e.pos, sound: 'revive' });
  },
  chrono(e) {
    let goal = targetOf(e);
    for (let k = 0; k < CFG.elite.chronoSteps && dist(e.pos, goal) !== 1; k++) {
      approach(e, goal);
      if (!S.enemies.includes(e)) return;
      goal = targetOf(e);
    }
    if (dist(e.pos, goal) !== 1) return;
    const guarded = S.guard;
    enemyHit(goal, TYPES.chrono.atk, '시간도둑에게 시간을 뺏겼습니다.', e);
    if (goal === S.player && playing() && !guarded) {
      S.drain = Math.min(CFG.elite.drainMax, (S.drain || 0) + CFG.elite.drain);
      emit('skill', { pos: S.player });
    }
  },
  icemaker(e) {
    if (e.mark !== null) {
      const at = e.mark, other = enemyAt(at);
      e.mark = null;
      emit('icicle', { pos: at });
      beat++;
      if (other) hurt(other, CFG.icicle, 'arrow');
      else enemyHit(at, CFG.icicle, '고드름에 맞았습니다.');
    }
    if (!playing() || !S.enemies.includes(e)) return;
    if (dist(e.pos, S.player) <= 2) flee(e);
    if (S.enemies.includes(e)) e.mark = targetOf(e);
  },
  engineer(e) { if (dist(e.pos, S.player) <= 2) flee(e); }, // 컨베이어는 내 차례가 시작될 때 건드린다
  doll(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.doll.atk, '저주 인형에게 맞았습니다.', e);
    else approach(e, goal);
  },
  mole(e) {
    if (e.under) { erupt(e); return; }
    const goal = targetOf(e);
    // 한 번 올라와 있다가 다음 차례에 파고든다. 덫에 걸리면 파고들지 못한다
    if (e.timer < 1 || e.rooted > 0) {
      e.timer++;
      if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.mole.atk, '두더지에게 할퀴었습니다.', e);
      else approach(e, goal);
    } else {
      e.under = true;
      e.timer = 0;
      e.aim = [goal];
      emit('dig', { pos: e.pos });
    }
  },
  soldier(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.soldier.atk, '그림자 병사에게 베였습니다.', e);
    else approach(e, goal);
    if (!playing() || !S.enemies.includes(e) || ++e.timer < CFG.soldier.every) return;
    if (S.enemies.filter(o => o.type === 'umbra' && o.owner === e.id).length >= CFG.soldier.max) return;
    const spots = neighbors(e.pos).filter(i => S.tiles[i] > 0 && !occupied(i) && !trapAt(i) && !S.fire[i] && i !== S.key);
    if (!spots.length) return;
    e.timer = 0;
    addEnemy('umbra', pick(spots));
    S.enemies[S.enemies.length - 1].owner = e.id;
    say('그림자 병사가 분열했습니다.');
    emit('skill', { pos: e.pos, sound: 'revive' });
  },
  umbra(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.umbra.atk, '분열 개체에게 맞았습니다.', e);
    else approach(e, goal);
  },
  mage(e) {
    const mine = S.enemies.some(o => o.type === 'spirit' && o.owner === e.id);
    if (!mine) {
      if (e.rest > 0) e.rest--;
      else if (summonSpirits(e)) { e.rest = CFG.spiritWait; return; }
    }
    const goal = targetOf(e);
    if (dist(e.pos, goal) <= CFG.mageRange) {
      emit('magic', { from: e.pos, to: goal });
      beat++;
      enemyHit(goal, TYPES.mage.atk, '마법에 맞았습니다.');
    } else approach(e, goal);
  },
  spirit(e) {
    let goal = targetOf(e);
    if (dist(e.pos, goal) !== 1) approach(e, goal, true);
    if (!S.enemies.includes(e)) return;
    goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.spirit.atk, '정령에게 맞았습니다.', e);
  },
  flamer(e) {
    if (!e.aim) {
      const goal = targetOf(e);
      e.aim = aimCells(e, goal);
      if (!e.aim) moveArcher(e, goal);
      return;
    }
    const cells = e.aim;
    e.aim = null;
    emit('flame', { from: e.pos, cells });
    beat++;
    for (const i of cells) {
      if (blocked(i)) { blowBarrel(i); break; }
      if (S.tiles[i] > 0) S.fire[i] = CFG.fireTurns;
      const other = enemyAt(i);
      if (other) { if (other !== e && other.type !== 'flamer') hurt(other, TYPES.flamer.atk, 'arrow'); }
      else enemyHit(i, TYPES.flamer.atk, '화염방사기에 그을렸습니다.');
    }
  },
  bomber(e) {
    // 먼저 움직이고 터뜨린다. 그래서 어디에 서 있느냐에 따라 자기 폭탄 속으로 끌어들일 수 있다
    const goal = targetOf(e);
    if (dist(e.pos, goal) > 1) approach(e, goal);
    if (!playing() || !S.enemies.includes(e)) return;
    detonate(e);
    if (!playing() || !S.enemies.includes(e)) return;
    const marks = [S.player];
    const pool = all().filter(i => S.tiles[i] > 0 && i !== S.player);
    while (marks.length < CFG.bomber.bombs && pool.length) marks.push(pool.splice(rand(pool.length), 1)[0]);
    S.boom = marks;
    emit('place', { pos: e.pos });
  },
  shadow(e) {
    moveOrbs();
    if (!playing() || !S.enemies.includes(e)) return;
    if (e.phase === 'beam') {
      const cells = S.beam || beamCells(e.angle);
      S.beam = null;
      emit('ray', { cells });
      beat++;
      for (const i of cells) if (i !== e.pos) enemyHit(i, TYPES.shadow.atk, '그림자 빔에 맞았습니다.');
      e.angle = (e.angle + 1) % BEAMS.length;
      if (++e.timer >= CFG.shadow.beamTurns) { e.phase = 'orb'; e.timer = 0; }
    } else {
      for (let k = 0; k < EIGHT.length; k++) {
        e.path = (e.path + 1) % EIGHT.length;
        if (jumpKing(e, EIGHT[e.path])) break;
      }
      beat++;
      for (const dir of HEX[e.timer % 2]) S.orbs.push({ pos: e.pos, dir });
      emit('orbfire', { pos: e.pos });
      if (++e.timer >= CFG.shadow.volleys) { e.phase = 'beam'; e.timer = 0; jumpKing(e, CENTER); }
    }
  },
  slime(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.slime.atk, '슬라임에게 맞았습니다.', e);
    else approach(e, goal);
  },
  merc(e) {
    let goal = targetOf(e);
    if (dist(e.pos, goal) !== 1) approach(e, goal);
    if (!S.enemies.includes(e)) return;
    goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.merc.atk, '전기톱에 베였습니다.', e);
  },
  saw(e) {
    if (e.aim) charge(e);
    else if (e.rest > 0) e.rest--;
    else {
      const goal = targetOf(e), line = e.rooted > 0 ? null : chargeLine(e, goal);
      if (line) { e.aim = line; e.face = towards(e.pos, goal); }
      else lineUp(e, goal);
    }
    if (S.enemies.includes(e) && playing() && ++e.timer >= CFG.summonEvery) { e.timer = 0; summon(e); }
  },
  sniper(e) {
    if (e.aim) {
      const [center] = e.aim, cells = e.aim, atk = TYPES.sniper.atk;
      e.aim = null;
      e.timer = 0;
      emit('snipe', { from: e.pos, to: center, cells });
      beat++;
      if (cells.includes(S.player)) { blockFrom = e; damagePlayer(atk, '저격당했습니다.'); blockFrom = null; }
      else if (allyAt(center)) damageAlly(allyAt(center), atk);
      return;
    }
    // 3턴 주기: 이동, 조준, 발사
    if (++e.timer >= 2) { const goal = targetOf(e); e.aim = [goal, ...neighbors(goal)]; }
    else if (dist(e.pos, S.player) < CFG.sniperKeep) flee(e);
  },
  shaman(e) {
    const others = S.enemies.filter(o => o !== e);
    if (dist(e.pos, S.player) <= 2) flee(e);
    else if (others.length && !others.some(o => dist(o.pos, e.pos) <= CFG.healRange)) {
      approach(e, others.reduce((m, o) => dist(e.pos, o.pos) < dist(e.pos, m.pos) ? o : m).pos);
    }
    if (!S.enemies.includes(e)) return;
    for (const o of others) {
      if (o.hp >= o.maxHp || dist(o.pos, e.pos) > CFG.healRange) continue;
      o.hp = Math.min(o.maxHp, o.hp + CFG.healAmount);
      emit('mend', { pos: o.pos, n: CFG.healAmount });
    }
  },
  spider(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.spider.atk, '거대 거미에게 물렸습니다.', e);
    else approach(e, goal);
    if (e.ready) weave();
    e.ready = !e.ready;
  },
  knight(e) {
    if (e.aim) { charge(e); return; }
    if (e.rest > 0) { e.rest--; return; }
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) { e.face = towards(e.pos, goal); enemyHit(goal, TYPES.knight.atk, '할로윈의 기사에게 베였습니다.', e); return; }
    const line = e.rooted > 0 ? null : chargeLine(e, goal);
    if (line) { e.aim = line; e.face = towards(e.pos, goal); }
    else approach(e, goal);
  },
  chaser(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.chaser.atk, '추적자에게 물렸습니다.', e);
    else approach(e, goal);
  },
  archer(e) {
    if (e.aim) {
      const cells = e.aim, atk = TYPES.archer.atk;
      e.aim = null;
      emit('arrow', { from: e.pos, cells });
      beat++;
      cells.forEach(i => {
        const other = enemyAt(i);
        if (other && other !== e) hurt(other, atk, 'arrow');
        else enemyHit(i, atk, '화살에 맞았습니다.');
      });
    } else {
      const goal = targetOf(e);
      e.aim = aimCells(e, goal);
      if (!e.aim) moveArcher(e, goal);
    }
  },
  ghost(e) {
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) { if (e.ready) enemyHit(goal, TYPES.ghost.atk, '유령이 할퀴었습니다.', e); }
    else approach(e, goal, true);
    e.ready = !e.ready;
  },
  heavy(e) {
    if (!e.ready) { e.ready = true; return; }
    const goal = targetOf(e);
    if (dist(e.pos, goal) === 1) { e.face = towards(e.pos, goal); enemyHit(goal, TYPES.heavy.atk, '중갑병에게 맞았습니다.', e); }
    else approach(e, goal);
    e.ready = false;
  },
  golem(e) {
    if (e.charging) {
      e.charging = false;
      say('골렘이 바닥을 내리쳤습니다.');
      emit('slam', { pos: e.pos });
      beat++;
      neighbors(e.pos).forEach(damageTile);
    } else {
      const goal = targetOf(e);
      if (dist(e.pos, goal) === 1) enemyHit(goal, TYPES.golem.atk, '골렘에게 맞았습니다.', e);
      else approach(e, goal);
      e.charging = true;
    }
  }
};

function turretAct(a) {
  const every = S.turretUp ? CFG.turretUpEvery : CFG.turretEvery;
  if (++a.charge < every) return;
  const near = foes().filter(e => dist(e.pos, a.pos) <= CFG.turretRange);
  if (!near.length) return;
  const goal = near.reduce((m, e) => dist(a.pos, e.pos) < dist(a.pos, m.pos) ? e : m);
  a.charge = 0;
  emit('turret', { from: a.pos, to: goal.pos });
  hurt(goal, CFG.turretDamage, 'turret');
}

function cloneStrike(a, e) {
  attacker = a;
  const boosted = CFG.cloneDamage * (gearHas(a, 'witch') ? CFG.witchPower : 1);
  emit('strike', { unit: a.id, from: a.pos, to: e.pos });
  if (gearHas(a, 'vamp')) a.hp = Math.min(a.maxHp, a.hp + 1);
  hurt(e, boosted + (gearHas(a, 'berserk') && a.hp * 2 <= a.maxHp ? 1 : 0), 'clone');
  attacker = null;
}

// 분신이 들고 있는 보급품을 알아서 쓴다. 썼으면 true
function cloneSupply(a) {
  const g = S.cloneGear[a.n], id = g.supply;
  if (!id) return false;
  const seen = foes();
  const foe = seen.length ? seen.reduce((m, e) => dist(a.pos, e.pos) < dist(a.pos, m.pos) ? e : m) : null;
  const friendly = cells => cells.some(i => i === S.player || allyAt(i)); // 아군이 휘말리면 던지지 않는다
  let at = -1;
  if (id === 'bolt' && foe) at = foe.pos;
  else if ((id === 'bomb' || id === 'molotov') && foe && !friendly(supplyArea(id, foe.pos))) at = foe.pos;
  else if (id === 'skeleton' && foe) at = foe.pos;
  else if (id === 'jail' && foe && !isBig(foe) && !jailed(foe) && S.tiles[foe.pos] > 0) at = foe.pos;
  else if (id === 'repair') at = all().find(i => S.tiles[i] === 0 && dist(i, a.pos) <= 2) ?? -1;
  else if (id === 'barricade' && foe) at = neighbors(a.pos).filter(clearSpot).sort((x, y) => dist(x, foe.pos) - dist(y, foe.pos))[0] ?? -1;
  else if (id === 'warp' && S.tiles[a.pos] === 1 && S.warn.includes(a.pos)) {
    const safe = all().filter(i => clearSpot(i) && !S.warn.includes(i));
    if (safe.length) at = pick(safe);
  }
  if (at < 0) return false;
  g.supply = null;
  say(`분신의 ${SUPPLIES[id].name} 사용.`);
  if (id === 'warp') { emit('move', { unit: a.id, from: a.pos, to: at }); a.pos = at; }
  else { attacker = a; castSupply(id, at); attacker = null; }
  return true;
}

// 분신: 가까운 적에게 걸어가 때린다. 가끔 엉뚱한 칸으로 간다
function cloneAct(a) {
  for (const key of ['guard', 'burger', 'trap']) if (a[key] > 0) a[key]--;
  if (gearHas(a, 'burger') && !a.burger && a.hp * 2 <= a.maxHp) {
    const n = Math.min(a.maxHp - a.hp, Math.floor(a.maxHp * CFG.burgerRate));
    a.hp += n;
    a.burger = CFG.cooldown.burger;
    emit('mend', { pos: a.pos, n });
  }
  if (cloneSupply(a)) return;
  if (gearHas(a, 'trap') && !a.trap) {
    const spots = neighbors(a.pos).filter(clearSpot);
    if (spots.length) {
      const i = pick(spots);
      S.traps.push(i);
      if (S.traps.length > CFG.trapMax) S.traps.shift();
      a.trap = CFG.cooldown.trap;
      emit('place', { pos: i });
    }
  }
  if (!foes().length) return;
  const reach = () => foes().find(e => dist(a.pos, e.pos) === 1 && !shieldFaces(e, a.pos));
  const e = reach();
  if (e) {
    const before = S.kills;
    cloneStrike(a, e);
    if (gearHas(a, 'chain') && S.kills > before && reach()) cloneStrike(a, reach());
    return;
  }
  if (gearHas(a, 'witch') && S.turn % 2) return; // 음료수를 든 분신은 걸음이 절반
  const flies = gearHas(a, 'wings');
  const ways = DIRS.map(d => reachFrom(a.pos, d, flies, gearHas(a, 'pole'))).filter(i => i >= 0 && !occupied(i) && !deadly(a, i));
  if (!ways.length) return;
  if (Math.random() < CFG.cloneMistake) { moveUnit(a, pick(ways)); return; }
  const goal = foes().reduce((m, o) => dist(a.pos, o.pos) < dist(a.pos, m.pos) ? o : m);
  const best = ways.reduce((m, i) => dist(i, goal.pos) < dist(m, goal.pos) ? i : m);
  if (dist(best, goal.pos) < dist(a.pos, goal.pos)) moveUnit(a, best); else approach(a, goal.pos, flies);
}

function allyAct(a) {
  if (!S.allies.includes(a)) return;
  if (a.kind === 'turret') { turretAct(a); return; }
  if (a.kind === 'clone') { cloneAct(a); return; }
  if (a.kind === 'barricade') return;
  if (a.kind === 'minion') { minionAct(a); return; }
  if (a.kind === 'sea') { seaAct(a); return; }
  if (a.kind === 'spiderling') { spiderAct(a); return; }
  if (a.kind === 'twin') { twinAct(a); return; }
  if (a.kind === 'larry') { larryAct(a); return; }
  if (a.kind === 'king') { kingAct(a); return; }
  if (!foes().length) return;
  const goal = foes().reduce((m, e) => dist(a.pos, e.pos) < dist(a.pos, m.pos) ? e : m);
  const atk = a.kind === 'skeleton' ? CFG.skeletonAtk : CFG.zombieAtk;
  if (dist(a.pos, goal.pos) === 1) { emit('strike', { unit: a.id, from: a.pos, to: goal.pos }); hurt(goal, atk, a.kind); }
  else approach(a, goal.pos);
}

// ───── 자석 ─────
// sign 1이면 한 칸 밀고 -1이면 한 칸 당긴다. 긴 쪽 방향을 먼저 고른다
function magnetMove(e, sign) {
  const dr = row(e.pos) - row(S.player), dc = col(e.pos) - col(S.player);
  const tall = Math.abs(dr) >= Math.abs(dc);
  const first = tall ? [(Math.sign(dr) || 1) * sign, 0] : [0, (Math.sign(dc) || 1) * sign];
  const before = dist(e.pos, S.player);
  const ways = [offset(e.pos, ...first), ...neighbors(e.pos)]
    .filter(i => i >= 0 && !occupied(i) && (dist(i, S.player) - before) * sign > 0);
  if (!ways.length) return;
  const to = ways[0];
  e.aim = null;
  moveUnit(e, to);
  if (S.enemies.includes(e) && e.pos === to && S.tiles[to] === 0 && !flyer(e)) kill(e, 'fall');
}
function magnetPulse() {
  const movable = foes().filter(e => !isBig(e) && !jailed(e)).map(e => [e, dist(e.pos, S.player)]);
  const push = movable.filter(([, d]) => d <= CFG.magnetPush).sort((a, b) => b[1] - a[1]);
  const pull = movable.filter(([, d]) => d > CFG.magnetPush && d <= CFG.magnetPull).sort((a, b) => a[1] - b[1]);
  if (!push.length && !pull.length) return;
  wear('lodestone');
  say('자석이 적을 밀고 당깁니다.');
  emit('magnet', { pos: S.player });
  beat++;
  for (const [e] of push) if (S.enemies.includes(e)) magnetMove(e, 1);
  for (const [e] of pull) if (S.enemies.includes(e)) magnetMove(e, -1);
  beat++;
}

// ───── 턴 종료 ─────
// 내 차례가 끝날 때 처리되는 것: 부메랑 귀환, 폭탄, 좀비
function resolveMine() {
  for (const r of S.returns) {
    const path = returnPath(r.tip);
    emit('returning', { icon: r.icon, path: [...path, S.player] });
    beat++;
    for (const e of path.map(foeAt).filter(Boolean)) strikeEnemy(e, r.dmg);
    beat++;
  }
  S.returns = [];
  flyDiscs();
  tickPoison();
  if (!playing()) return;
  S.bombs.forEach(b => b.fuse--);
  const due = S.bombs.filter(b => b.fuse <= 0);
  S.bombs = S.bombs.filter(b => b.fuse > 0);
  due.forEach(explode);
  if (!playing()) return;
  for (const a of [...S.allies]) { if (!playing()) return; const mark = FX.length; allyAct(a); nextBeat(mark); }
  if (playing()) tentacleAct();
  reviveCorpses();
  if (has('lodestone') && S.turn % CFG.magnetEvery === 0) { magnetPulse(); reviveCorpses(); }
}

// 비행 방패: 대상 주변의 다른 적을 치고, 마지막에 대상을 다시 때린 뒤 돌아온다
function flyDiscs() {
  for (const d of [...S.discs]) {
    const target = S.enemies.find(e => e.id === d.target);
    if (target) d.pos = target.pos;
    const near = foes().filter(e => e !== target && dist(e.pos, d.pos) <= CFG.disc.range)
      .sort((a, b) => dist(a.pos, d.pos) - dist(b.pos, d.pos)).slice(0, CFG.disc.hits);
    if (near.length) {
      emit('disc', { path: [d.pos, ...near.map(e => e.pos), d.pos] });
      beat++;
      near.forEach(e => woundEnemy(e, d.dmg));
      beat++;
    }
    if (--d.turns > 0) continue;
    if (target && S.enemies.includes(target)) { woundEnemy(target, d.dmg); beat++; }
    emit('returning', { icon: 'disc', path: [...returnPath(d.pos), S.player] });
    S.discs.splice(S.discs.indexOf(d), 1);
    beat++;
  }
}
function tickPoison() {
  for (const e of S.enemies.filter(e => e.poison > 0)) {
    if (!S.enemies.includes(e)) continue;
    e.poison--;
    emit('poison', { pos: e.pos });
    hurt(e, CFG.poison.damage, 'weapon');
  }
}

// 가벼운 발이 지켜 주는 칸
const lightFoot = i => (has('feet') && i === S.player) || clones().some(a => a.pos === i && gearHas(a, 'feet'));

// 이번 턴 끝에 복구되는 칸 수
const mendCount = () => bomberAlive() ? CFG.bomber.refill : zone() === 'shade' ? CFG.shade.refill : S.turn % refillGap() === 0 ? 1 : 0;

function endTurn() {
  if (!canEnd()) return;
  S.mode = null;
  S.drain = 0; // 이번 굴림에 적용된 시간도둑의 효과는 여기서 끝난다
  resolveMine();
  if (!playing() || checkClear()) return;
  for (const e of S.enemies) e.grudge = false;
  if (!S.frozen) {
    for (const e of [...S.enemies]) {
      if (!playing()) return;
      const mark = FX.length, rooted = e.rooted > 0; // 이번 차례에 새로 걸린 덫은 아직 세지 않는다
      striker = e;
      if (S.enemies.includes(e) && !jailed(e)) {
        if (e.net > 0) e.net--;
        else if (e.dazed > 0) e.dazed--;
        else if (S.smoke > 0) wander(e);
        else {
          ACT[e.type](e);
          if (e.haste > 0 && S.enemies.includes(e) && !isBoss(e)) { e.haste--; ACT[e.type](e); }
        }
      }
      striker = null;
      if (rooted && e.rooted > 0) e.rooted--;
      nextBeat(mark);
    }
    if (playing() && S.enemies.some(e => e.type === 'shadow')) { movePillars(); aimBeam(); }
    if (playing()) tickClouds();
    if (playing()) tickCharms();
  }
  S.guard = false;
  S.frozen = false;
  if (S.smoke > 0) S.smoke--;
  for (const e of S.enemies) if (e.atkTurns > 0 && --e.atkTurns === 0) e.atkUp = 0;
  if (!playing()) return;
  beat++;
  runBelts();
  if (!playing()) return;
  beat++;
  // 균형 감각은 웨이브마다 몇 번, 발밑이 예고 칸일 때 지켜 준다
  const steady = S.warn.includes(S.player) && !lightFoot(S.player) && has('balance') && !flying() && S.tiles[S.player] > 0 && S.balanceUsed < CFG.balance.perWave;
  if (steady) { S.balanceUsed++; wear('balance'); say('균형 감각이 발밑을 지켰습니다.'); }
  const falling = S.warn.filter(i => !lightFoot(i) && !(steady && i === S.player));
  // 가벼운 발은 발밑을 지켜 줄 때 닳는다
  if (S.warn.includes(S.player) && has('feet') && !flying() && !holdFast(S.player) && S.tiles[S.player] > 0) wear('feet');
  if (S.warn.some(inFoot)) wear('footprint');
  falling.forEach(damageTile);
  beat++;
  if (!playing()) return;
  factoryBlast();
  if (!playing()) return;
  flyKey();
  reviveCorpses();
  if (!playing() || checkClear()) return;
  S.fire = S.fire.map(f => Math.max(0, f - 1));
  for (const a of S.allies.filter(a => a.kind === 'barricade')) {
    a.hp -= CFG.barricadeDecay;
    if (a.hp <= 0) { S.allies.splice(S.allies.indexOf(a), 1); emit('die', { pos: a.pos, kind: a.kind }); say('바리케이드가 무너졌습니다.'); }
  }
  const holes = all().filter(i => S.tiles[i] === 0 && !occupied(i));
  const mend = mendCount();
  for (let k = 0; !S.tutorial && k < mend && holes.length; k++) {
    const back = holes.splice(rand(holes.length), 1)[0];
    S.tiles[back] = 2;
    relay(back);
    emit('repair', { cells: [back], quiet: true }); // 턴 끝의 복구는 소리 없이 표시만
  }
  if (crowd() < CFG.maxEnemies && !S.tutorial) spawn();
  for (const j of S.jails) j.turns--;
  S.jails = S.jails.filter(j => j.turns > 0);
  frost();
  S.turn++;
  startTurn();
}
