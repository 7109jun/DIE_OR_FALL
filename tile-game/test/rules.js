// node test/rules.js : 규칙 검사 + 자동 플레이
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = n => fs.readFileSync(path.join(__dirname, '../src', n), 'utf8');
eval(src('data.js') + src('game.js') + `
function arena(family = 'sword', tier = 0, items = []) {
  newGame(); S.weapon = family; S.weapons[family] = tier; items.forEach(id => { S.items.push(id); S.equipped.push(id); });
  S.enemies = []; S.key = null; S.drops = []; S.player = 24; S.path = [snapshot()]; S.warn = [];
}
function put(type, pos) { spawn(type); const e = S.enemies.at(-1); e.pos = pos; e.face = [-1,0]; return e; }
function ready(steps = 0) { S.rolled = true; S.dice = [1, 1]; S.steps = steps; }
function end() { ready(); S.warn = []; endTurn(); }
function throwAt(id, i) { S.supplies = [id]; S.supplied = false; selectSupply(0); useSupply(i); }
let count = 0; const test = (name, fn) => { try { fn(); count++; } catch (err) { console.log('FAIL', name, err.message); process.exitCode = 1; } };

test('검으로 시작', () => { newGame(); assert.equal(S.phase, 'play'); assert.deepEqual(S.weapons, { sword: 0 }); assert.equal(S.zix, 0); });
test('긴 검 광역', () => { arena('sword', 1); const a = put('heavy', 17), b = put('heavy', 16); attack(a); assert(a.hp === 2 && b.hp === 3); });
test('활 가림과 인접', () => { arena('bow'); assert(!canTarget(put('chaser', 23))); const a = put('chaser', 26), b = put('chaser', 27); assert(canTarget(a) && !canTarget(b)); });
test('창 관통', () => { arena('spear'); const a = put('heavy', 25), b = put('heavy', 26), c = put('heavy', 27); attack(a); assert(a.hp === 3 && b.hp === 3 && c.hp === 5); });
test('용창 돌진', () => { arena('spear', 2); const a = put('heavy', 25); S.key = 26; attack(a); assert(S.player === 26 && S.hasKey && !canUndo()); });
test('망치 금', () => { arena('hammer'); const a = put('heavy', 25); attack(a); assert(a.hp === 2 && S.tiles[25] === 1); });
test('대지 망치 십자', () => { arena('hammer', 1); attack(put('heavy', 25)); assert([25,18,32,26].every(i => S.tiles[i] === 1) && S.tiles[24] === 2); });
test('채찍 낙사', () => { arena('whip'); const a = put('heavy', 27); S.tiles[26] = 0; attack(a); assert.equal(S.kills, 1); });
test('가시 채찍 두 칸', () => { arena('whip', 1); const a = put('heavy', 27); attack(a); assert.equal(a.pos, 25); });
test('부메랑 귀환', () => { arena('boomerang'); const a = put('heavy', 26); attack(a); assert.equal(a.hp, 3); ready(); S.frozen = true; S.warn = []; endTurn(); assert.equal(a.hp, 1); assert.equal(S.returns.length, 0); });
test('쌍부메랑 양방향', () => { arena('boomerang', 1); const a = put('heavy', 26), b = put('heavy', 22); attack(a); assert(a.hp === 2 && b.hp === 2 && S.returns.length === 2); });
test('연속 베기 1회', () => { arena('sword', 0, ['chain']); attack(put('chaser', 25)); assert(!S.attacked); attack(put('chaser', 23)); assert(S.attacked); });
test('광전사', () => { arena('sword', 0, ['berserk']); S.hp = 5; const a = put('heavy', 25); attack(a); assert.equal(a.hp, 2); });
test('마녀의 음료수', () => { arena('sword', 0, ['witch']); drinkWitch(); assert(inReach(21)); roll(); assert.equal(S.steps, Math.ceil((S.dice[0] + S.dice[1]) / 2)); const a = put('heavy', 25); attack(a); assert.equal(a.hp, 1); });
test('음료 3턴 지속', () => { arena('sword', 0, ['witch']); drinkWitch(); for (let k = 0; k < 3; k++) { assert(S.witch > 0); S.enemies = []; end(); } assert.equal(S.witch, 0); assert(S.cd.witch > 0); });
test('모래시계', () => { arena('sword', 0, ['hourglass']); put('chaser', 25); useHourglass(); end(); assert.equal(S.hp, 10); assert(!canGlass()); });
test('ZIX와 자석', () => { arena(); attack(put('chaser', 25)); assert.equal(S.zix, 10); arena('sword', 0, ['magnet']); attack(put('chaser', 25)); assert.equal(S.zix, 15); });
test('폭탄 다음 턴 폭발', () => { arena(); const a = put('heavy', 10); throwAt('bomb', 10); S.frozen = true; end(); assert(S.enemies.includes(a)); a.pos = 10; S.frozen = true; end(); assert.equal(a.hp, 1); assert.equal(S.tiles[9], 1); });
test('폭탄 자해', () => { arena(); throwAt('bomb', 24); S.enemies = []; end(); S.enemies = []; end(); assert.equal(S.hp, 6); });
test('번개 방패 무시', () => { arena(); const a = put('heavy', 3); a.face = [1,0]; throwAt('bolt', 3); assert.equal(S.kills, 1); });
test('번개 빈 칸 불가', () => { arena(); throwAt('bolt', 3); assert.equal(S.supplies.length, 1); });
test('화염병', () => { arena(); const a = put('heavy', 10); throwAt('molotov', 10); assert(a.hp === 3 && S.fire[3] === 2 && S.fire[11] === 2); ready(2); S.fire[25] = 1; step(25); assert(S.hp === 8 && !canUndo()); });
test('복구 두루마리', () => { arena(); S.tiles[47] = S.tiles[48] = S.tiles[40] = 0; throwAt('repair', 48); assert([40,41,47,48].every(i => S.tiles[i] === 2)); });
test('보급품 턴당 1개', () => { arena(); S.supplies = ['repair','repair']; selectSupply(0); useSupply(0); selectSupply(0); assert.equal(S.mode, null); });
test('줍기와 취소', () => { arena(); S.drops = [{ pos: 25, id: 'bomb' }]; S.path = [snapshot()]; ready(2); step(25); assert.deepEqual(S.supplies, ['bomb']); undo(); assert(S.supplies.length === 0 && S.drops[0].pos === 25); });
test('장착 제한', () => { newGame(); S.phase = 'camp'; S.items = ['vamp','hook','eye','magnet','witch']; S.items.forEach(toggleEquip); assert.equal(S.equipped.length, 4); });
test('체력 +5 반복 착용 악용 없음', () => { newGame(); S.phase = 'camp'; S.items = ['vital']; S.hp = 5; for (let k = 0; k < 4; k++) toggleEquip('vital'); assert(S.hp === 5 && S.maxHp === 10); });
test('가득 차면 버리기', () => { newGame(); S.items = ['necro','shield','vital','burger','chain']; S.phase = 'reward'; S.choices = ['berserk']; takeReward('berserk'); assert.equal(S.phase, 'discard'); discard('chain'); assert(S.items.includes('berserk') && !S.items.includes('chain') && S.phase === 'camp'); });
test('다음 웨이브', () => { arena(); S.kills = 8; S.hasKey = true; checkClear(); assert.equal(S.choices.length, 3); skipReward(); nextWave(); assert(S.floor === 2 && S.phase === 'play'); });
test('연출 이벤트 순서', () => { arena(); resetFx(); attack(put('chaser', 25)); const types = FX.map(e => e.type); assert(types.indexOf('attack') < types.indexOf('hit') && types.includes('die')); assert(FX.find(e => e.type === 'hit').t > FX.find(e => e.type === 'attack').t); });
test('적 차례는 박자가 나뉨', () => { arena(); put('chaser', 25); put('chaser', 23); resetFx(); end(); const times = FX.filter(e => e.type === 'hurt').map(e => e.t); assert(times.length === 2 && times[1] > times[0]); });
test('웨이브별 붕괴와 복구', () => { assert.deepEqual([1,4,5,8,9,30].map(f => collapseCount(f)), [3,3,4,4,5,5]); assert.deepEqual([1,5,6,10,11,30].map(f => refillGap(f)), [1,1,2,2,3,3]); arena(); S.floor = 9; startTurn(); assert.equal(S.warn.length, 5); });
test('복구 간격', () => { arena(); S.floor = 11; S.tiles[0] = 0; const seen = []; for (let k = 0; k < 3; k++) { S.enemies = []; S.frozen = true; end(); seen.push(S.tiles[0]); } assert.deepEqual(seen, [0, 0, 2]); });
test('걸음이 남아도 턴 종료', () => { arena(); ready(3); assert(canEnd()); S.warn = []; endTurn(); assert.equal(S.turn, 2); });
test('굴리기 전에는 종료 불가', () => { arena(); assert(!canEnd()); });
test('장대로 구멍 두 칸', () => { arena('sword', 0, ['pole']); S.tiles[25] = S.tiles[26] = 0; ready(2); assert(legalSteps().includes(27)); step(27); assert(S.player === 27 && S.steps === 1); assert.equal(reachFrom(27, [0,-1]), 24); undo(); assert(S.player === 24 && S.steps === 2); });
test('장대로 세 칸은 불가', () => { arena('sword', 0, ['pole']); S.player = 21; S.path = [snapshot()]; S.tiles[22] = S.tiles[23] = S.tiles[24] = 0; ready(2); assert.equal(reachFrom(21, [0,1]), -1); });
test('장대 없으면 못 넘음', () => { arena(); S.tiles[25] = 0; ready(2); assert(!legalSteps().includes(26) && !legalSteps().includes(25)); });
test('장대 착지에 적', () => { arena('sword', 0, ['pole']); S.tiles[25] = 0; put('chaser', 26); ready(2); assert(!legalSteps().includes(26)); });
function wingArena(items = []) { arena('sword', 0, ['wings', ...items]); startTurn(); S.warn = []; S.drops = []; }
test('날개는 주사위 없이 5칸', () => { wingArena(); assert(S.rolled && S.steps === 5 && !canDrink()); });
test('날개는 구멍 위를 지나고 머묾', () => { wingArena(); S.tiles[25] = 0; step(25); assert(S.player === 25 && playing()); S.frozen = true; S.warn = []; endTurn(); assert(playing() && S.tiles[25] === 0 && S.steps === 5); });
test('날개는 발밑 붕괴 무시', () => { wingArena(); S.tiles[24] = 1; damageTile(24); assert(playing() && S.tiles[24] === 0); });
test('날개는 공격 불가', () => { wingArena(); const a = put('chaser', 25); assert(!canTarget(a)); attack(a); assert.equal(a.hp, 2); });
test('날개로 열쇠 획득', () => { wingArena(); S.key = 25; S.path = [snapshot()]; step(25); assert(S.hasKey); });
test('구멍 위에서 좀비와 교대 불가', () => { wingArena(); S.tiles[24] = 0; S.allies = [{ id: 99, pos: 25, hp: 6 }]; assert(!legalSteps().includes(25)); });
test('상점은 2웨이브마다', () => { newGame(); S.zix = 999; S.phase = 'camp'; S.floor = 3; buyWeapon('spear'); assert(!('spear' in S.weapons)); S.floor = 4; buyWeapon('spear'); assert(S.weapons.spear === 0 && S.zix === 799); buyWeapon('spear'); buyWeapon('spear'); assert(S.weapons.spear === 2 && S.zix === 399 && weaponPrice('spear') === null); equipWeapon('spear'); assert.equal(S.weapon, 'spear'); });
test('보급품 구매 한도', () => { newGame(); S.zix = 999; S.phase = 'camp'; S.floor = 6; for (let k = 0; k < 5; k++) buySupply('repair'); assert(S.supplies.length === 3 && S.zix === 909); });
test('전투 중 장비는 몇 번이든 교체', () => { arena(); S.items = ['vamp']; for (let k = 0; k < 5; k++) toggleEquip('vamp'); assert(has('vamp')); S.weapons.spear = 0; equipWeapon('spear'); assert.equal(S.weapon, 'spear'); equipWeapon('sword'); assert.equal(S.weapon, 'sword'); end(); toggleEquip('vamp'); assert(!has('vamp')); });
test('교체해도 공격은 턴당 한 번', () => { arena(); S.weapons.spear = 0; attack(put('heavy', 25)); equipWeapon('spear'); assert(S.attacked); });
test('교체하면 이동 취소 불가', () => { arena(); S.items = ['vamp']; ready(2); step(25); toggleEquip('vamp'); assert(!canUndo()); });
test('전투 중 체력 +5 악용 없음', () => { arena(); S.items = ['vital']; S.hp = 2; toggleEquip('vital'); assert.equal(S.hp, 7); S.hp = 2; for (let k = 0; k < 6; k++) toggleEquip('vital'); assert(S.hp === 2 && has('vital'), 'hp ' + S.hp); toggleEquip('vital'); toggleEquip('vital'); assert.equal(S.hp, 2); });
test('음료수를 벗으면 효과 종료', () => { arena('sword', 0, ['witch']); drinkWitch(); toggleEquip('witch'); assert.equal(S.witch, 0); });
test('날개는 이동 전에만 교체', () => { arena(); S.items = ['wings']; toggleEquip('wings'); assert(flying() && S.rolled && S.steps === 5); toggleEquip('wings'); assert(!flying() && !S.rolled && S.steps === 0); roll(); assert(!canToggle('wings')); });
test('날개는 난 뒤나 구멍 위에서 벗기 불가', () => { wingArena(); S.tiles[25] = 0; step(25); assert(!canToggle('wings')); S.frozen = true; S.warn = []; endTurn(); assert(!canToggle('wings')); });
test('날아서 취소하면 벗기 가능', () => { wingArena(); step(25); assert(!canToggle('wings')); undo(); assert(canToggle('wings')); });
test('죽은 뒤에는 교체 불가', () => { arena(); S.items = ['vamp']; S.phase = 'dead'; toggleEquip('vamp'); assert(!has('vamp')); });
test('보스 순서', () => { assert.deepEqual([5,10,15,20,25,30].map(f => bossType(f)), ['golem','spider','knight','golem','spider','knight']); newGame(); S.floor = 10; newFloor(); assert(S.enemies.some(e => e.type === 'spider') && !S.hasKey && S.key === null); });
test('보스는 열쇠를 떨어뜨림', () => { for (const type of BOSSES) { arena(); const a = put(type, 10); hurt(a, 99, 'weapon'); assert(S.key !== null, type); } });
test('보스는 밀리지 않음', () => { arena('fist'); const a = put('spider', 25); attack(a); assert.equal(a.pos, 25); });
test('일반 적 등장 제한', () => { for (let k = 0; k < 200; k++) { newGame(); S.floor = 4; S.enemies = []; for (let n = 0; n < 8; n++) spawn(); const c = t => S.enemies.filter(e => e.type === t).length; assert(c('sniper') <= 2 && c('shaman') <= 1); } });
// 다음 적 차례에 새로 생긴 적이 끼어들지 않게 지정한 적만 남긴다
function endOnly(...keep) { S.enemies = S.enemies.filter(e => keep.includes(e)); end(); }
function quiet(items = []) { arena('sword', 0, items); CFG.dropChance = 0; }
function calm() { S.enemies = []; S.frozen = true; end(); }
test('복구 두루마리는 3턴마다', () => { const keep = CFG.dropChance; quiet(); calm(); assert.equal(S.drops.length, 0); calm(); assert(S.turn === 3 && S.drops.length === 1 && S.drops[0].id === 'repair'); calm(); calm(); calm(); assert(S.turn === 6 && S.drops.filter(d => d.id === 'repair').length >= 1); CFG.dropChance = keep; });
test('무전기는 매 턴 2개, 바닥에 6개까지', () => { const keep = CFG.dropChance; quiet(['radio']); calm(); assert.equal(S.drops.length, 2); for (let k = 0; k < 12; k++) { calm(); assert(S.drops.length <= 6); assert.equal(new Set(S.drops.map(d => d.pos)).size, S.drops.length); } CFG.dropChance = keep; });
test('저격수는 이동, 조준, 발사', () => { arena(); const a = put('sniper', 3); endOnly(a); assert(!a.aim && dist(a.pos, 24) > 3 && S.hp === 10); endOnly(a); assert.deepEqual([...a.aim].sort((x, y) => x - y), [17,23,24,25,31]); assert.equal(S.hp, 10); endOnly(a); assert(S.hp === 6 && !a.aim); });
test('저격은 피할 수 있음', () => { arena(); const a = put('sniper', 0); endOnly(a); endOnly(a); S.player = 40; S.path = [snapshot()]; endOnly(a); assert.equal(S.hp, 10); });
test('주술사는 회복만', () => { arena(); const h = put('heavy', 1); h.hp = 2; put('shaman', 0); end(); assert.equal(h.hp, 3); arena(); const s = put('shaman', 25); end(); assert(S.hp === 10 && dist(s.pos, 24) > 1); });
test('덫: 피해 3과 5턴 속박', () => { arena('sword', 0, ['trap']); toggleTrap(); placeTrap(26); assert(S.traps.length === 1 && S.cd.trap === 4 && !canTrap()); const h = put('heavy', 27); h.ready = true; endOnly(h); assert(h.pos === 26 && h.hp === 2 && h.rooted === 5 && !S.traps.length); for (let k = 5; k > 0; k--) { endOnly(h); assert(h.pos === 26 && h.rooted === k - 1, k + ' ' + h.rooted); } endOnly(h); endOnly(h); assert.notEqual(h.pos, 26); });
test('덫 범위와 최대 2개', () => { arena('sword', 0, ['trap']); assert(trapSpots().every(i => dist(i, 24) <= 2 && i !== 24)); for (const i of [23, 25, 17]) { S.cd.trap = 0; placeTrap(i); } assert.deepEqual(S.traps, [25, 17]); });
test('밀쳐도 덫 발동, 처치는 좀비로', () => { arena('fist', 0, ['trap', 'necro']); S.traps = [26]; const a = put('chaser', 25); a.hp = a.maxHp = 4; attack(a); assert(!S.enemies.length && S.allies.length === 1); });
test('부유석은 웨이브당 한 번', () => { arena('sword', 0, ['stone']); S.tiles[24] = 1; damageTile(24); assert(playing() && S.stoneUsed && S.tiles[S.player] > 0 && dist(S.player, 24) === 1); S.tiles[S.player] = 1; damageTile(S.player); assert.equal(S.phase, 'dead'); });
test('가벼운 발', () => { arena('sword', 0, ['feet']); S.tiles[24] = 1; ready(); S.warn = [24, 10]; endTurn(); assert(playing() && S.tiles[24] === 1 && S.tiles[10] === 1); });
test('거미줄은 이동을 끝냄', () => { arena('sword', 0, ['hook']); S.webs = [25]; ready(3); step(25); assert(S.webbed && S.steps === 0 && !canUndo() && !legalSteps().length && !hookTargets().length && !S.webs.length); end(); assert(!S.webbed); });
test('거미는 두 턴에 한 번 거미줄', () => { arena(); const a = put('spider', 0); endOnly(a); assert.equal(S.webs.length, 0); endOnly(a); assert(S.webs.length === 3 && S.webs.every(i => dist(i, S.player) <= 2)); });
test('화염병으로 거미줄 태우기', () => { arena(); const a = put('spider', 0); S.webs = [10, 40]; throwAt('molotov', 10); assert(a.hp === a.maxHp - 4 && S.webs.length === 1); });
test('기사 돌진', () => { arena(); const k = put('knight', 21); endOnly(k); assert(k.aim && S.hp === 10); endOnly(k); assert(S.hp === 6 && k.pos === 23 && !k.aim); endOnly(k); assert.equal(S.hp, 6); });
test('돌진 기사는 구멍에 빠지면 피해', () => { arena(); const k = put('knight', 21); endOnly(k); S.player = 38; S.path = [snapshot()]; S.tiles[22] = 0; endOnly(k); assert(k.hp === k.maxHp - 6 && S.tiles[k.pos] > 0); });
test('기사 정면 방패', () => { arena(); const k = put('knight', 25); k.face = [0,-1]; assert(!worthHitting(k)); k.face = [0,1]; assert(worthHitting(k)); });
test('튜토리얼 중에는 무작위 요소 정지', () => { arena(); S.tutorial = true; S.rig = [2,2]; S.tiles[0] = 0; for (let n = 0; n < 6; n++) { S.frozen = true; ready(); endTurn(); assert(!S.warn.length && !S.drops.length && !S.enemies.length && S.tiles[0] === 0); } roll(); assert.equal(S.steps, 4); S.kills = 8; S.hasKey = true; assert(!checkClear()); });
console.log('rules passed', count);

// 자동 플레이
const bad = new Set(), st = { runs: 1500, turns: 0, clears: 0, maxWave: 1, traps: 0, bosses: new Set(), weapons: new Set(), used: new Set() };
function check(w) {
  if (!playing()) return;
  const units = [S.player, ...S.enemies.map(e => e.pos), ...S.allies.map(a => a.pos)];
  if (new Set(units).size !== units.length) bad.add(w + ': overlap');
  if (S.tiles[S.player] <= 0 && !flying()) bad.add(w + ': player on hole');
  if (S.enemies.some(e => e.type !== 'ghost' && S.tiles[e.pos] <= 0)) bad.add(w + ': enemy floating');
  if (S.allies.some(a => S.tiles[a.pos] <= 0) || S.allies.length > 2) bad.add(w + ': ally');
  if (S.key !== null && S.tiles[S.key] <= 0) bad.add(w + ': key in hole');
  if (!S.hasKey && S.key === null && !S.enemies.some(isBoss)) bad.add(w + ': key lost');
  if (S.drops.length > 6 || new Set(S.drops.map(d => d.pos)).size !== S.drops.length || S.drops.some(d => S.tiles[d.pos] <= 0)) bad.add(w + ': drops');
  if (S.traps.length > 2 || S.traps.some(i => S.tiles[i] <= 0)) bad.add(w + ': traps');
  if (S.webs.length > 8 || S.webs.some(i => S.tiles[i] <= 0)) bad.add(w + ': webs');
  if (S.enemies.some(e => !(e.hp > 0))) bad.add(w + ': dead enemy');
  if (S.hp > S.maxHp || !(S.hp > 0)) bad.add(w + ': hp ' + S.hp);
  if (S.supplies.length > 3) bad.add(w + ': supplies');
  if (worn('relic').length > 4 || worn('passive').length > 3 || held('relic').length > 5 || held('passive').length > 5) bad.add(w + ': limit');
}
for (let run = 0; run < st.runs; run++) {
  newGame();
  const god = run % 2 === 0;
  for (let n = 0; n < 700 && S.phase !== 'dead'; n++) {
    if (S.phase === 'reward') { takeReward(pick(S.choices)); st.clears++; continue; }
    if (S.phase === 'discard') { discard(pick(held(ITEMS[S.pending].type))); continue; }
    if (S.phase === 'camp') {
      if (isShopOpen()) { if (god) S.zix += 300; for (let k = 0; k < 6; k++) { buyWeapon(pick(Object.keys(WEAPONS))); buySupply(pick(Object.keys(SUPPLIES))); } }
      S.items.forEach(id => { if (Math.random() < .3) toggleEquip(id); });
      equipWeapon(pick(Object.keys(S.weapons))); nextWave(); st.maxWave = Math.max(st.maxWave, S.floor); check('camp'); continue;
    }
    if (god) { S.hp = S.maxHp; if (Math.random() < .1 && S.supplies.length < 3) S.supplies.push(pick(Object.keys(SUPPLIES))); }
    st.weapons.add(weapon().name);
    S.enemies.filter(isBoss).forEach(e => st.bosses.add(e.type));
    const hit = () => { if (Math.random() < .15) useShield(); for (let k = 0; k < 2; k++) { const e = S.enemies.find(e => !S.attacked && worthHitting(e)); if (e) { attack(e); check('attack ' + weapon().name); } } };
    if (Math.random() < .5) eatBurger();
    if (Math.random() < .3) drinkWitch();
    if (Math.random() < .1) useHourglass();
    const swap = () => { if (S.items.length && Math.random() < .2) { toggleEquip(pick(S.items)); check('swap'); } if (Math.random() < .05) { equipWeapon(pick(Object.keys(S.weapons))); check('weapon'); } };
    swap();
    if (Math.random() < .5 && trapSpots().length) { toggleTrap(); placeTrap(pick(trapSpots())); st.traps++; check('trap'); }
    roll(); if (Math.random() < .5) rollBonus();
    if (canEye()) { useEye(); pickDie(rand(3)); pickDie(3 + rand(3)); check('eye'); }
    if (canSupply() && Math.random() < .6) { selectSupply(rand(S.supplies.length)); const id = S.supplies[S.mode.index]; st.used.add(id); useSupply(id === 'bolt' && S.enemies.length ? pick(S.enemies).pos : rand(CELLS)); S.mode = null; check('supply ' + id); }
    hit();
    if (playing() && Math.random() < .4 && hookTargets().length) { hook(pick(hookTargets())); check('hook'); }
    let g = 0;
    while (legalSteps().length && g++ < 30) {
      const o = legalSteps(); const score = i => (S.warn.includes(i) && S.tiles[i] === 1 ? -10 : 0) + (i === S.key ? 5 : 0) - (S.fire[i] ? 4 : 0) + Math.random() * 3;
      o.sort((a, b) => score(b) - score(a)); step(o[0]); check('step');
      if (Math.random() < .15 && canUndo()) { undo(); check('undo'); }
      hit(); if (playing()) swap(); roll();
    }
    if (playing()) { roll(); if (!canEnd()) { bad.add('stuck'); break; } endTurn(); st.turns++; check('end'); }
  }
}
console.log({ ...st, weapons: st.weapons.size, bosses: [...st.bosses].join(), used: [...st.used].join(), bad: [...bad] });
if (bad.size) process.exitCode = 1;
`);
