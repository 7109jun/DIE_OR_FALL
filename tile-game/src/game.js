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
const enemyAt = i => S.enemies.find(e => e.pos === i);
const allyAt = i => S.allies.find(a => a.pos === i);
const occupied = i => i === S.player || !!enemyAt(i) || !!allyAt(i);
const has = id => S.equipped.includes(id);
const weapon = () => WEAPONS[S.weapon].tiers[S.weapons[S.weapon]];
const isBossFloor = () => S.floor % CFG.bossEvery === 0;
const isShopOpen = () => S.phase === 'camp' && isBossFloor();
const freeTiles = () => all().filter(i => S.tiles[i] > 0 && i !== S.key && !occupied(i));
const playing = () => S.phase === 'play';
const acting = () => playing() && !S.picking;
const say = text => { S.log.unshift(text); S.log.length = Math.min(S.log.length, 6); };
function heal(n) {
  const before = S.hp;
  S.hp = Math.min(S.maxHp, S.hp + n);
  if (S.hp > before) emit('heal', { pos: S.player, n: S.hp - before });
}
// 날개를 펼친 상태
const flying = () => has('wings') && !S.folded;
const collapseCount = (floor = S.floor) => Math.min(CFG.collapseMax, CFG.collapse + Math.floor((floor - 1) / CFG.collapseStep));
// 구멍 한 칸이 복구되는 간격(턴)
const refillGap = (floor = S.floor) => Math.min(CFG.refillMaxGap, 1 + Math.floor((floor - 1) / CFG.refillStep));
const held = type => S.items.filter(id => ITEMS[id].type === type);
const worn = type => S.equipped.filter(id => ITEMS[id].type === type);

// ───── 시작과 웨이브 ─────
function newGame() {
  S = { v: 3, phase: 'play', floor: 1, hp: CFG.maxHp, maxHp: CFG.maxHp, zix: 0,
        weapon: 'sword', weapons: { sword: 0 }, items: [], equipped: [], supplies: [],
        nextId: 1, log: [], enemies: [], allies: [], corpses: [], choices: [], pending: null, notice: '', cause: '' };
  newFloor();
}

function newFloor() {
  Object.assign(S, { phase: 'play', tiles: Array(CELLS).fill(2), fire: Array(CELLS).fill(0), player: 45,
                     enemies: [], allies: [], corpses: [], bombs: [], returns: [], drop: null,
                     kills: 0, hasKey: false, key: null, turn: 1, warn: [], witch: 0, frozen: false, glassUsed: false, folded: false,
                     cd: { hook: 0, eye: 0, burger: 0, witch: 0 } });
  if (isBossFloor()) spawn('golem');
  while (S.enemies.length < CFG.startEnemies) spawn();
  if (!isBossFloor()) S.key = pick(freeTiles().filter(i => dist(i, S.player) >= 3));
  say(isBossFloor() ? `${S.floor}웨이브. 골렘이 열쇠를 품고 있습니다.` : `${S.floor}웨이브 시작.`);
  if (S.floor > 1 && collapseCount() > collapseCount(S.floor - 1)) say(`바닥이 더 빨리 무너집니다. 턴마다 ${collapseCount()}칸.`);
  if (S.floor > 1 && refillGap() > refillGap(S.floor - 1)) say(`복구가 느려집니다. ${refillGap()}턴마다 1칸.`);
  startTurn();
}

function startTurn() {
  if (S.turn > 1) {
    for (const id in S.cd) if (S.cd[id] > 0) S.cd[id]--;
    if (S.witch > 0) S.witch--;
  }
  Object.assign(S, { dice: [], chosen: null, steps: 0, rolled: false, bonus: false, bonusUsed: false,
                     picking: false, picks: [], moved: false, attacked: false, chained: false,
                     supplied: false, guard: false, mode: null, lock: 0 });
  if (flying()) Object.assign(S, { rolled: true, steps: CFG.wingSteps }); // 날개는 주사위를 굴리지 않는다
  if (S.turn > 1 && !S.drop && Math.random() < CFG.dropChance) {
    const spots = freeTiles().filter(i => !S.fire[i]);
    if (spots.length) { S.drop = { pos: pick(spots), id: pick(Object.keys(SUPPLIES)) }; say('보급품이 떨어졌습니다.'); emit('drop', { pos: S.drop.pos }); }
  }
  S.path = [snapshot()];
  const pool = all().filter(i => S.tiles[i] > 0);
  S.warn = [];
  while (S.warn.length < collapseCount() && pool.length) S.warn.push(pool.splice(rand(pool.length), 1)[0]);
}

function checkClear() {
  if (!playing() || S.kills < CFG.goal || !S.hasKey) return false;
  heal(CFG.clearHeal);
  say(`${S.floor}웨이브 돌파! 체력 ${CFG.clearHeal} 회복.`);
  const pool = Object.keys(ITEMS).filter(id => !S.items.includes(id));
  S.choices = [];
  while (S.choices.length < 3 && pool.length) S.choices.push(pool.splice(rand(pool.length), 1)[0]);
  if (!S.choices.length) S.choices = ['zix'];
  S.mode = null;
  S.phase = 'reward';
  emit('clear');
  return true;
}

// ───── 보상, 정비, 상점 ─────
function setEquip(id, on) {
  if (on === has(id) || !S.items.includes(id)) return;
  if (on && worn(ITEMS[id].type).length >= CFG.limit[ITEMS[id].type].equip) return;
  if (on) S.equipped.push(id); else S.equipped.splice(S.equipped.indexOf(id), 1);
  if (id === 'vital') {
    const n = on ? CFG.vitalBonus : -CFG.vitalBonus;
    S.maxHp += n;
    S.hp = Math.max(1, Math.min(S.maxHp, S.hp + n));
  }
}
function toggleEquip(id) { if (S.phase === 'camp') { setEquip(id, !has(id)); emit('select'); } }

function gain(id) {
  S.items.push(id);
  setEquip(id, true); // 칸이 남으면 바로 장착
  S.pending = null;
  S.phase = 'camp';
  emit('select');
}

function takeReward(id) {
  if (S.phase !== 'reward' || !S.choices.includes(id)) return;
  if (id === 'zix') { S.zix += CFG.zix.emptyReward; S.phase = 'camp'; return; }
  const type = ITEMS[id].type;
  if (held(type).length >= CFG.limit[type].hold) { S.pending = id; S.phase = 'discard'; } else gain(id);
}
function skipReward() { if (S.phase === 'reward') S.phase = 'camp'; }

function discard(id) {
  if (S.phase !== 'discard' || !held(ITEMS[S.pending].type).includes(id)) return;
  setEquip(id, false);
  S.items.splice(S.items.indexOf(id), 1);
  gain(S.pending);
}
function cancelDiscard() { if (S.phase === 'discard') { S.pending = null; S.phase = 'reward'; } }

function equipWeapon(family) { if (S.phase === 'camp' && family in S.weapons) { S.weapon = family; emit('select'); } }

// 상점 가격. 살 수 없는 물건이면 null
function weaponPrice(family) {
  if (!(family in S.weapons)) return CFG.price.weapon;
  const next = S.weapons[family] + 1;
  return next < WEAPONS[family].tiers.length ? CFG.price.upgrade[next - 1] : null;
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
  if (!isShopOpen() || !item || S.zix < item.price || S.supplies.length >= CFG.supplySlots) return;
  S.zix -= item.price;
  S.supplies.push(id);
  emit('buy');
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
  const free = freeTiles().filter(i => !S.fire[i] && S.drop?.pos !== i);
  let spots = free.filter(i => dist(i, S.player) >= 3);
  if (!spots.length) spots = free.filter(i => dist(i, S.player) >= 2);
  if (!spots.length) return false;
  if (!type) {
    const pool = ['chaser', 'chaser', 'archer'];
    if (S.floor >= 2) pool.push('ghost');
    if (S.floor >= 3) pool.push('heavy');
    type = pick(pool);
  }
  const t = TYPES[type], hp = t.hp + t.hpGrow * Math.floor((S.floor - 1) / CFG.bossEvery);
  const pos = pick(spots);
  S.enemies.push({ id: S.nextId++, type, pos, hp, maxHp: hp, ready: type === 'ghost', charging: false, aim: null, face: towards(pos, S.player) });
  emit('spawn', { pos });
  return true;
}

function reviveCorpses() {
  for (const pos of S.corpses) {
    if (!has('necro') || S.allies.length >= CFG.maxZombies) break;
    if (S.tiles[pos] > 0 && !occupied(pos) && !S.fire[pos]) {
      S.allies.push({ id: S.nextId++, pos, hp: CFG.zombieHp });
      say('쓰러진 적이 좀비로 일어났습니다.');
      emit('revive', { pos });
    }
  }
  S.corpses = [];
}

// ───── 주사위와 이동 ─────
function snapshot() {
  return { pos: S.player, hasKey: S.hasKey, key: S.key, allies: S.allies.map(a => a.pos),
           supplies: [...S.supplies], drop: S.drop };
}
// 취소할 수 없는 행동 뒤에 호출한다
function commit() {
  S.path[S.path.length - 1] = snapshot();
  S.lock = S.path.length - 1;
}

const stepsFrom = sum => S.witch > 0 ? Math.ceil(sum / 2) : sum;

function roll() {
  if (!acting() || S.rolled) return;
  S.dice = [die(), die()];
  S.steps = stepsFrom(S.dice[0] + S.dice[1]);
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

const canEye = () => acting() && !flying() && has('eye') && S.cd.eye === 0 && S.rolled && !S.moved && !S.bonusUsed && !S.chosen;

function useEye() {
  if (!canEye()) return;
  for (let k = 0; k < CFG.eyeDice; k++) S.dice.push(die());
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
  S.steps = stepsFrom(S.dice[S.chosen[0]] + S.dice[S.chosen[1]]);
  S.picking = false;
  S.cd.eye = CFG.cooldown.eye;
  say(`도박사의 눈: ${S.steps}걸음.`);
}

// dir 방향으로 한 걸음에 갈 수 있는 칸. 구멍에 막히면 -1
function reachFrom(i, [dr, dc]) {
  const next = offset(i, dr, dc);
  if (next < 0 || flying() || S.tiles[next] > 0) return next;
  if (!has('pole')) return -1;
  for (let k = 2; k <= CFG.poleGap + 1; k++) {
    const j = offset(i, dr * k, dc * k);
    if (j < 0 || S.tiles[j] > 0) return j;
  }
  return -1;
}

function legalSteps() {
  if (!acting() || !S.rolled || S.steps <= 0) return [];
  const seen = new Set(S.path.map(p => p.pos));
  const hovering = S.tiles[S.player] <= 0; // 구멍 위에서는 좀비와 자리를 바꾸지 않는다
  return DIRS.map(d => reachFrom(S.player, d))
    .filter(i => i >= 0 && !enemyAt(i) && !seen.has(i) && !(hovering && allyAt(i)));
}
const canUndo = () => acting() && S.path.length - 1 > S.lock;
const canEnd = () => acting() && S.rolled; // 걸음이 남아 있어도 끝낼 수 있다

// 칸에 놓인 열쇠와 보급품을 줍는다
function collect(i) {
  if (S.key === i) { S.key = null; S.hasKey = true; say('열쇠를 얻었습니다.'); emit('key', { pos: i }); }
  if (S.drop?.pos === i && S.supplies.length < CFG.supplySlots) {
    S.supplies.push(S.drop.id);
    emit('pickup', { pos: i });
    say(`${SUPPLIES[S.drop.id].name}을(를) 주웠습니다.`);
    S.drop = null;
  }
}

// 플레이어가 새 칸에 도착한 뒤의 처리. 불에 닿았으면 true
function arrive(i) {
  collect(i);
  if (!S.fire[i]) return false;
  damagePlayer(CFG.fireDamage, '불길에 데었습니다.', true);
  return true;
}

function step(i) {
  if (!legalSteps().includes(i)) return;
  const friend = allyAt(i);
  if (friend) { emit('move', { unit: friend.id, from: i, to: S.player }); friend.pos = S.player; } // 좀비와는 자리를 바꾼다
  emit('move', { unit: 'player', how: dist(S.player, i) > 1 ? 'vault' : 'step', from: S.player, to: i });
  S.player = i;
  S.steps--;
  S.moved = true;
  S.mode = null;
  const burned = arrive(i);
  if (friend && S.fire[friend.pos]) { burnUnit(friend.pos); }
  S.path.push(snapshot());
  if (burned) S.lock = S.path.length - 1;
  checkClear();
}

function undo() {
  if (!canUndo()) return;
  S.path.pop();
  const last = S.path[S.path.length - 1];
  emit('move', { unit: 'player', how: 'step', from: S.player, to: last.pos });
  Object.assign(S, { player: last.pos, hasKey: last.hasKey, key: last.key, supplies: [...last.supplies], drop: last.drop });
  S.allies.forEach((a, k) => { a.pos = last.allies[k]; });
  S.steps++;
}

function hookTargets() {
  const list = [];
  if (!acting() || !has('hook') || S.cd.hook > 0) return list;
  for (const [dr, dc] of DIRS) {
    for (let k = 1; k < N; k++) {
      const j = offset(S.player, dr * k, dc * k);
      if (j < 0 || enemyAt(j)) break;
      if (S.tiles[j] > 0 && !allyAt(j)) list.push(j);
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
  S.cd.hook = CFG.cooldown.hook;
  S.moved = true;
  S.mode = null;
  say('갈고리로 날아갔습니다.');
  arrive(i);
  S.path = [snapshot()];
  S.lock = 0;
  checkClear();
}

// ───── 스킬 ─────
const canShield = () => acting() && has('shield') && !S.attacked;
function useShield() {
  if (!canShield()) return;
  S.guard = true;
  S.attacked = true;
  commit();
  say('방패를 들었습니다. 다음 공격 한 번을 패리합니다.');
  emit('skill', { pos: S.player });
}

const canEat = () => acting() && has('burger') && S.cd.burger === 0 && S.hp < S.maxHp;
function eatBurger() {
  if (!canEat()) return;
  const before = S.hp;
  heal(Math.floor(S.maxHp * CFG.burgerRate));
  S.cd.burger = CFG.cooldown.burger;
  say(`치즈버거로 체력 ${S.hp - before} 회복.`);
}

const canGlass = () => acting() && has('hourglass') && !S.glassUsed;
function useHourglass() {
  if (!canGlass()) return;
  S.glassUsed = true;
  S.frozen = true;
  say('시간이 멈췄습니다. 적이 이번 차례에 움직이지 못합니다.');
  emit('skill', { pos: S.player, sound: 'freeze' });
}

const canDrink = () => acting() && !flying() && has('witch') && S.cd.witch === 0 && !S.rolled;
function drinkWitch() {
  if (!canDrink()) return;
  S.witch = CFG.witchTurns;
  S.cd.witch = CFG.cooldown.witch;
  say('마녀의 음료수를 마셨습니다.');
  emit('skill', { pos: S.player });
}

// 날개는 이동하기 전에 바닥 위에서만 접는다. 접으면 이번 웨이브 동안 그대로다
const canFold = () => acting() && flying() && S.steps === CFG.wingSteps && S.tiles[S.player] > 0; // 이동을 취소했으면 다시 가능
function foldWings() {
  if (!canFold()) return;
  S.folded = true;
  Object.assign(S, { rolled: false, steps: 0, mode: null });
  commit();
  say('날개를 접었습니다. 주사위를 굴리고 공격할 수 있습니다.');
  emit('skill', { pos: S.player });
}

// ───── 보급품 ─────
const canSupply = () => acting() && !S.supplied && S.supplies.length > 0;
function selectSupply(index) {
  if (S.mode?.type === 'supply' && S.mode.index === index) S.mode = null;
  else if (canSupply() && S.supplies[index]) S.mode = { type: 'supply', index };
}

// i를 눌렀을 때 영향을 받는 칸
function supplyArea(id, i) {
  if (id === 'molotov') return [i, ...neighbors(i)];
  if (id === 'bomb') return blastCells(i);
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
  if (id === 'bolt' && !enemyAt(i)) { S.notice = '번개는 적이 있는 칸에만 쓸 수 있습니다.'; return; }
  S.supplies.splice(index, 1);
  S.supplied = true;
  S.mode = null;
  say(`${SUPPLIES[id].name} 사용.`);
  if (id === 'bomb') { S.bombs.push({ pos: i, fuse: 2 }); emit('place', { pos: i }); }
  else if (id === 'bolt') { emit('bolt', { pos: i }); beat++; hurt(enemyAt(i), CFG.boltDamage, 'supply'); }
  else if (id === 'molotov') {
    emit('fire', { cells: supplyArea(id, i).filter(j => S.tiles[j] > 0) });
    beat++;
    for (const j of supplyArea(id, i)) {
      if (S.tiles[j] <= 0) continue;
      S.fire[j] = CFG.fireTurns;
      burnUnit(j);
    }
  } else {
    for (const j of supplyArea(id, i)) S.tiles[j] = 2;
    emit('repair', { cells: supplyArea(id, i) });
  }
  reviveCorpses();
  commit();
  checkClear();
}

function burnUnit(i) {
  const e = enemyAt(i);
  if (e) hurt(e, CFG.fireDamage, 'supply');
  else if (allyAt(i)) damageAlly(allyAt(i), CFG.fireDamage);
  else if (i === S.player) damagePlayer(CFG.fireDamage, '불길에 데었습니다.', true);
}

function explode(bomb) {
  say('폭탄이 터졌습니다.');
  const cells = blastCells(bomb.pos);
  emit('explode', { pos: bomb.pos, cells });
  beat++;
  for (const i of cells) {
    const e = enemyAt(i);
    if (e) hurt(e, CFG.bombDamage, 'supply');
    else if (allyAt(i)) damageAlly(allyAt(i), CFG.bombDamage);
    else if (i === S.player) damagePlayer(CFG.bombDamage, '폭발에 휘말렸습니다.', true);
  }
  cells.forEach(damageTile);
  beat++;
}

// ───── 무기 ─────
const maxReach = () => weapon().max + (S.witch > 0 ? CFG.witchRange : 0);
function power(base) {
  const boosted = base * (S.witch > 0 ? CFG.witchPower : 1);
  return boosted + (has('berserk') && S.hp * 2 <= S.maxHp ? 1 : 0);
}

// 무기가 닿는 칸 (표시와 판정 공통)
function inReach(i) {
  const w = weapon(), d = dist(i, S.player);
  if (flying() || i === S.player || d > maxReach() || d < (w.min || 1)) return false;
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

function canTarget(e) {
  if (!inReach(e.pos)) return false;
  const w = weapon();
  if (w.shape !== 'line' || w.pierce) return true;
  return !ray(heading(e.pos), dist(e.pos, S.player) - 1).some(enemyAt);
}

function isShielded(e) {
  if (e.type !== 'heavy' || weapon().ignoreShield) return false;
  const dr = row(S.player) - row(e.pos), dc = col(S.player) - col(e.pos);
  const along = dr * e.face[0] + dc * e.face[1];
  const side = Math.abs(dr * e.face[1] - dc * e.face[0]);
  return along > side;
}
// 공격 버튼처럼 보여 줄 수 있는지
const worthHitting = e => canTarget(e) && (!isShielded(e) || !!(weapon().push || weapon().pull || weapon().pierce));

function strikeEnemy(e, dmg) {
  if (isShielded(e)) { say(`${TYPES[e.type].name}의 방패에 막혔습니다.`); emit('block', { pos: e.pos }); return; }
  if (has('vamp')) heal(1);
  hurt(e, dmg, 'weapon');
}

// sign 1이면 밀치고 -1이면 끌어당긴다
function shove(e, count, sign) {
  if (e.type === 'golem') return;
  const [dr, dc] = heading(e.pos);
  for (let k = 0; k < count; k++) {
    const next = offset(e.pos, dr * sign, dc * sign);
    if (next < 0 || occupied(next)) return;
    e.aim = null; // 자리가 바뀌면 조준이 풀린다
    moveUnit(e, next);
    if (!S.enemies.includes(e)) return;
    if (S.tiles[next] === 0 && e.type !== 'ghost') { kill(e, 'fall'); return; }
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
  S.attacked = true;
  S.mode = null;
  const at = target.pos, dir = heading(at), killsBefore = S.kills, dmg = power(w.dmg);
  say(`${w.name} 공격.`);
  const tips = (w.both ? [dir, [-dir[0], -dir[1]]] : [dir]).map(d => ray(d, maxReach()).pop()).filter(j => j !== undefined);
  emit('attack', { icon: w.icon, pierce: !!w.pierce, from: S.player, to: at, line: w.shape === 'line' ? ray(dir, maxReach()) : [], tips });
  beat++;
  if (w.pierce) {
    const dirs = w.both ? [dir, [-dir[0], -dir[1]]] : [dir];
    const reach = [];
    for (const d of dirs) {
      const cells = ray(d, maxReach());
      for (const e of cells.map(enemyAt).filter(Boolean)) {
        reach.push(dist(e.pos, S.player));
        strikeEnemy(e, dmg);
      }
      if (w.returns && cells.length) S.returns.push({ tip: cells[cells.length - 1], dmg });
    }
    if (w.dash) dash(dir, reach);
  } else {
    const around = w.splash ? neighbors(at).map(enemyAt).filter(Boolean) : [];
    strikeEnemy(target, dmg);
    around.forEach(e => strikeEnemy(e, power(w.splash)));
    if (w.push && S.enemies.includes(target)) shove(target, w.push, 1);
    if (w.pull && S.enemies.includes(target)) shove(target, w.pull, -1);
  }
  if (w.crack === 'target') damageTile(at);
  if (w.crack === 'cross') [at, ...neighbors(at)].filter(i => i !== S.player).forEach(damageTile);
  reviveCorpses();
  if (has('chain') && !S.chained && S.kills > killsBefore) {
    S.chained = true;
    S.attacked = false;
    say('연속 베기! 한 번 더 공격할 수 있습니다.');
  }
  commit();
  checkClear();
}

// ───── 피해와 지형 ─────
function hurt(e, n, cause) {
  e.hp -= n;
  emit('hit', { pos: e.pos, n });
  if (e.hp <= 0) kill(e, cause);
}

function kill(e, cause) {
  const at = S.enemies.indexOf(e);
  if (at < 0) return;
  S.enemies.splice(at, 1);
  S.kills++;
  const base = e.type === 'golem' ? CFG.zix.golem : CFG.zix.kill;
  const earned = Math.round(base * (has('magnet') ? CFG.zix.magnet : 1));
  S.zix += earned;
  say(`${TYPES[e.type].name} 처치 (${S.kills}/${CFG.goal}) +${earned} ZIX$`);
  emit('die', { pos: e.pos, kind: e.type, fall: cause === 'fall', zix: earned });
  if (e.type === 'golem') {
    if (!S.hasKey) {
      S.key = S.tiles[e.pos] > 0 && !occupied(e.pos) ? e.pos : pick(freeTiles());
      say('골렘이 열쇠를 떨어뜨렸습니다.');
    }
  } else if (['weapon', 'zombie', 'supply'].includes(cause)) S.corpses.push(e.pos);
}

function defeat(why) {
  S.hp = 0;
  S.phase = 'dead';
  S.cause = why;
  emit('dead');
}

// direct는 패리할 수 없는 피해 (불, 폭발)
function damagePlayer(n, why, direct) {
  if (!playing()) return;
  if (S.guard && !direct) { S.guard = false; say('방패로 패리했습니다.'); emit('parry', { pos: S.player }); return; }
  S.hp = Math.max(0, S.hp - n);
  emit('hurt', { pos: S.player, n });
  say(`${why} (-${n})`);
  if (S.hp === 0) defeat(why);
}

function damageAlly(a, n) {
  a.hp -= n;
  emit('hit', { pos: a.pos, n, ally: true });
  if (a.hp > 0) return;
  emit('die', { pos: a.pos, kind: 'zombie' });
  S.allies.splice(S.allies.indexOf(a), 1);
  say('좀비가 쓰러졌습니다.');
}

function damageTile(i) {
  if (S.tiles[i] <= 0) return;
  S.tiles[i]--;
  if (S.tiles[i] > 0) { emit('crack', { pos: i }); return; }
  emit('collapse', { pos: i });
  S.fire[i] = 0;
  if (S.drop?.pos === i) S.drop = null;
  if (S.player === i && playing() && !flying()) { say('발밑이 무너졌습니다.'); defeat('무너진 바닥 아래로 떨어졌습니다.'); }
  const friend = allyAt(i);
  if (friend) damageAlly(friend, friend.hp);
  const e = enemyAt(i);
  if (e && e.type === 'golem') {
    e.hp -= CFG.golemFallDamage;
    const spots = freeTiles();
    emit('hit', { pos: i, n: CFG.golemFallDamage });
    if (e.hp <= 0 || !spots.length) kill(e, 'fall');
    else { const to = pick(spots); emit('move', { unit: e.id, from: i, to }); e.pos = to; }
  } else if (e && e.type !== 'ghost') kill(e, 'fall');
  if (S.key === i) {
    S.key = null;
    const spots = freeTiles();
    if (spots.length) { S.key = pick(spots); say('열쇠가 다른 칸으로 옮겨 갔습니다.'); }
    else S.hasKey = true;
  }
}

// ───── 적과 좀비의 행동 ─────
function moveUnit(unit, to) {
  emit('move', { unit: unit.id, from: unit.pos, to });
  unit.pos = to;
  if (S.fire[to]) burnUnit(to);
}

// goal을 향해 한 칸 이동
function approach(unit, goal, flies) {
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
  for (const j of neighbors(unit.pos)) if (!occupied(j) && open(j) && score(j) < score(best)) best = j;
  if (best !== unit.pos) {
    if (unit.face) unit.face = [row(best) - row(unit.pos), col(best) - col(unit.pos)];
    moveUnit(unit, best);
  }
}

// 가장 가까운 목표. 거리가 같으면 좀비가 먼저 맞는다
function targetOf(e) {
  let best = S.player;
  for (const a of S.allies) if (dist(e.pos, a.pos) <= dist(e.pos, best)) best = a.pos;
  return best;
}

function enemyHit(pos, n, why, from) {
  const friend = allyAt(pos);
  if (from) { emit('strike', { unit: from.id, from: from.pos, to: pos }); }
  if (friend) damageAlly(friend, n);
  else if (pos === S.player) damagePlayer(n, why);
}

function moveArcher(e, goal) {
  const score = i => {
    const dr = Math.abs(row(i) - row(goal)), dc = Math.abs(col(i) - col(goal));
    return Math.min(dr, dc) * 10 + Math.max(0, Math.max(dr, dc) - 3);
  };
  let best = e.pos;
  for (const j of neighbors(e.pos)) if (S.tiles[j] > 0 && !occupied(j) && score(j) < score(best)) best = j;
  if (best !== e.pos) moveUnit(e, best);
}

function aimCells(e, goal) {
  const dr = row(goal) - row(e.pos), dc = col(goal) - col(e.pos);
  if ((dr && dc) || Math.abs(dr + dc) > 3) return null;
  return [1, 2, 3].map(k => offset(e.pos, Math.sign(dr) * k, Math.sign(dc) * k)).filter(i => i >= 0);
}

const ACT = {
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

function allyAct(a) {
  if (!S.enemies.length || !S.allies.includes(a)) return;
  const goal = S.enemies.reduce((m, e) => dist(a.pos, e.pos) < dist(a.pos, m.pos) ? e : m);
  if (dist(a.pos, goal.pos) === 1) { emit('strike', { unit: a.id, from: a.pos, to: goal.pos }); hurt(goal, CFG.zombieAtk, 'zombie'); }
  else approach(a, goal.pos);
}

// ───── 턴 종료 ─────
// 내 차례가 끝날 때 처리되는 것: 부메랑 귀환, 폭탄, 좀비
function resolveMine() {
  for (const r of S.returns) {
    const path = returnPath(r.tip);
    emit('returning', { icon: weapon().icon, path: [...path, S.player] });
    beat++;
    for (const e of path.map(enemyAt).filter(Boolean)) strikeEnemy(e, r.dmg);
    beat++;
  }
  S.returns = [];
  S.bombs.forEach(b => b.fuse--);
  const due = S.bombs.filter(b => b.fuse <= 0);
  S.bombs = S.bombs.filter(b => b.fuse > 0);
  due.forEach(explode);
  if (!playing()) return;
  for (const a of [...S.allies]) { const mark = FX.length; allyAct(a); nextBeat(mark); }
  reviveCorpses();
}

function endTurn() {
  if (!canEnd()) return;
  S.mode = null;
  resolveMine();
  if (!playing() || checkClear()) return;
  if (!S.frozen) {
    for (const e of [...S.enemies]) {
      if (!playing()) return;
      const mark = FX.length;
      if (S.enemies.includes(e)) ACT[e.type](e);
      nextBeat(mark);
    }
  }
  S.guard = false;
  S.frozen = false;
  if (!playing()) return;
  beat++;
  S.warn.forEach(damageTile);
  beat++;
  reviveCorpses();
  if (!playing() || checkClear()) return;
  S.fire = S.fire.map(f => Math.max(0, f - 1));
  const holes = all().filter(i => S.tiles[i] === 0 && !occupied(i));
  if (S.turn % refillGap() === 0 && holes.length) {
    const back = pick(holes);
    S.tiles[back] = 2;
    emit('repair', { cells: [back], quiet: true }); // 턴 끝의 복구는 소리 없이 표시만
  }
  if (S.enemies.length < CFG.maxEnemies) spawn();
  S.turn++;
  startTurn();
}
