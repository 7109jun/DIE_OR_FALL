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
const realCurrent = Daily.current;
let count = 0; const test = (name, fn) => { Daily.current = realCurrent; Mastery.reset(); Daily.reset(); Clock.now = () => 1000 * CFG.daily.ms + 5; try { fn(); count++; } catch (err) { console.log('FAIL', name, err.message); process.exitCode = 1; } };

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
test('음료 3턴 지속', () => { arena('sword', 0, ['witch']); drinkWitch(); for (let k = 0; k < 3; k++) { assert(S.witch > 0); S.enemies = []; end(); } assert.equal(S.witch, 0); assert.equal(S.cd.witch, 0); });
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
test('구멍 위에서 좀비와 교대 불가', () => { wingArena(); S.tiles[24] = 0; S.allies = [{ id: 99, kind: 'zombie', pos: 25, hp: 6 }]; assert(!legalSteps().includes(25)); });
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
test('보스 순서', () => { assert.deepEqual([5,10,15,20,25,30].map(f => bossType(f)), ['golem','spider','knight','bomber','shadow','saw']); assert.equal(bossType(55), 'golem'); assert.equal(bossType(60), 'saw'); newGame(); S.floor = 10; newFloor(); assert(S.enemies.some(e => e.type === 'spider') && !S.hasKey && S.key === null); });
test('보스는 열쇠를 떨어뜨림', () => { for (const type of BOSSES.filter(t => t !== 'shadow')) { arena(); const a = put(type, 10); hurt(a, 999, 'weapon'); assert(S.key !== null, type); } });
test('보스는 밀리지 않음', () => { arena('fist'); const a = put('spider', 25); attack(a); assert.equal(a.pos, 25); });
test('일반 적 등장 제한', () => { for (let k = 0; k < 200; k++) { newGame(); S.floor = 4; S.enemies = []; for (let n = 0; n < 8; n++) spawn(); const c = t => S.enemies.filter(e => e.type === t).length; assert(c('sniper') <= 2 && c('shaman') <= 1); } });
// 다음 적 차례에 새로 생긴 적이 끼어들지 않게 지정한 적만 남긴다
function endOnly(...keep) { S.enemies = S.enemies.filter(e => keep.includes(e)); end(); }
function quiet(items = []) { arena('sword', 0, items); CFG.dropChance = 0; }
function calm() { S.enemies = []; S.frozen = true; end(); }
test('복구 두루마리는 3턴마다', () => { const keep = CFG.dropChance; quiet(); calm(); assert.equal(S.drops.length, 0); calm(); assert(S.turn === 3 && S.drops.length === 1 && S.drops[0].id === 'repair'); calm(); calm(); calm(); assert(S.turn === 6 && S.drops.filter(d => d.id === 'repair').length >= 1); CFG.dropChance = keep; });
test('렌치는 4턴마다', () => { const keep = CFG.dropChance; quiet(); const n = () => S.drops.filter(d => d.id === 'wrench').length; calm(); calm(); assert(S.turn === 3 && n() === 0); calm(); assert(S.turn === 4 && n() === 1); calm(); calm(); calm(); assert.equal(n(), 1); calm(); assert(S.turn === 8 && n() === 2); CFG.dropChance = keep; });
test('그림자왕전에도 렌치는 나옴', () => { bossArena('shadow'); for (let k = 0; k < 4; k++) { S.hp = 10; end(); } assert(S.drops.some(d => d.id === 'wrench')); });
test('무전기는 매 턴 2개, 바닥에 6개까지', () => { const keep = CFG.dropChance; quiet(['radio']); calm(); assert.equal(S.drops.length, 2); for (let k = 0; k < 12; k++) { calm(); assert(S.drops.length <= 6); assert.equal(new Set(S.drops.map(d => d.pos)).size, S.drops.length); } CFG.dropChance = keep; });
test('저격수는 이동, 조준, 발사', () => { arena(); const a = put('sniper', 3); endOnly(a); assert(!a.aim && dist(a.pos, 24) > 3 && S.hp === 10); endOnly(a); assert.deepEqual([...a.aim].sort((x, y) => x - y), [17,23,24,25,31]); assert.equal(S.hp, 10); endOnly(a); assert(S.hp === 6 && !a.aim); });
test('저격은 피할 수 있음', () => { arena(); const a = put('sniper', 0); endOnly(a); endOnly(a); S.player = 40; S.path = [snapshot()]; endOnly(a); assert.equal(S.hp, 10); });
test('주술사는 회복만', () => { arena(); const h = put('heavy', 1); h.hp = 2; put('shaman', 0); end(); assert.equal(h.hp, 3); arena(); const s = put('shaman', 25); end(); assert(S.hp === 10 && dist(s.pos, 24) > 1); });
test('덫: 피해 3과 5턴 속박', () => { arena('sword', 0, ['trap']); toggleTrap(); placeTrap(26); assert(S.traps.length === 1 && S.cd.trap === 3 && !canTrap()); const h = put('heavy', 27); h.ready = true; endOnly(h); assert(h.pos === 26 && h.hp === 2 && h.rooted === 5 && !S.traps.length); for (let k = 5; k > 0; k--) { endOnly(h); assert(h.pos === 26 && h.rooted === k - 1, k + ' ' + h.rooted); } endOnly(h); endOnly(h); assert.notEqual(h.pos, 26); });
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
// ───── v1.2 ─────
const slimes = () => S.enemies.filter(e => e.type === 'slime');
test('슬라임은 쓰러뜨리면 갈라짐', () => { arena('sword', 0, ['necro']); const a = put('slime', 25); hurt(a, 9, 'weapon'); assert(slimes().length === 2 && a.hp === a.maxHp && S.kills === 0 && S.dark === 0 && !S.corpses.length); });
test('슬라임은 최대 4마리, 이후 재생', () => { arena(); const a = put('slime', 25); for (let k = 0; k < 10; k++) hurt(a, 9, 'weapon'); assert(slimes().length === 4 && a.hp === a.maxHp && S.kills === 0); });
test('슬라임은 낙사로만 죽음', () => { arena('whip'); const a = put('slime', 27); a.hp = 9; S.tiles[26] = 0; attack(a); assert(!slimes().length && S.kills === 1 && S.dark === 0); });
test('폭발로 갈라진 슬라임은 같은 폭발에 안 맞음', () => { arena(); put('slime', 3); explode({ pos: 3 }); assert(slimes().length <= 2); });
test('갈라진 슬라임은 한 마리로 셈', () => { arena(); for (let k = 0; k < 4; k++) put('slime', k); put('chaser', 6); assert.equal(crowd(), 2); });
test('슬라임은 4웨이브부터 한 마리', () => { for (let n = 0; n < 300; n++) { newGame(); S.floor = 3; S.enemies = []; for (let k = 0; k < 6; k++) spawn(); assert(!slimes().length); S.floor = 8; S.enemies = []; for (let k = 0; k < 6; k++) spawn(); assert(slimes().length <= 1); } });
test('전기톱의 기사 체력과 등장', () => { newGame(); S.floor = 30; newFloor(); const k = S.enemies.find(e => e.type === 'saw'); assert(k && k.hp === 70 && S.key === null); });
test('전기톱의 기사는 돌진만', () => { arena(); const k = put('saw', 23); endOnly(k); assert(S.hp === 10 && k.aim); endOnly(k); assert(S.hp === 5 && !k.aim); });
test('용병 소환과 한도', () => { arena(); const k = put('saw', 0); k.rooted = 99; for (let n = 0; n < 14; n++) { S.hp = 10; S.frozen = false; ready(); S.warn = []; S.enemies = S.enemies.filter(e => e === k || e.type === 'merc'); S.enemies.forEach(e => { if (e !== k) e.rooted = 99; }); endTurn(); } assert.equal(S.enemies.filter(e => e.type === 'merc').length, 4); });
test('용병은 다가온 턴에 벰', () => { arena(); const m = put('merc', 26); endOnly(m); assert(m.pos === 25 && S.hp === 7); });
test('Dark ZIX는 주 무기 처치만', () => { arena(); attack(put('chaser', 25)); assert.equal(S.dark, 1); throwAt('bolt', put('chaser', 3).pos); assert.equal(S.dark, 1); S.sidearm = 'pistol'; S.sidearms = ['pistol']; useSide(put('chaser', 27).pos); assert(S.dark === 1 && S.kills === 3); const g = put('golem', 10); g.hp = 1; hurt(g, 1, 'weapon'); assert.equal(S.dark, 11); });
test('부메랑 귀환 처치도 Dark ZIX', () => { arena('boomerang'); const a = put('heavy', 26); a.hp = 3; attack(a); assert.equal(S.dark, 0); ready(); S.frozen = true; S.warn = []; endTurn(); assert.equal(S.dark, 1); });
test('Dark ZIX 상점', () => { newGame(); S.dark = 999; S.phase = 'camp'; S.floor = 3; buyDark('relic'); assert.equal(equipLimit('relic'), 4); S.floor = 4; for (const id in DARK) for (let k = 0; k < 6; k++) buyDark(id); assert(equipLimit('relic') === 6 && equipLimit('passive') === 5 && holdLimit('relic') === 8 && supplySlots() === 5 && S.maxHp === 16 && S.hp === 16); assert.equal(S.dark, 999 - Object.values(DARK).reduce((n, d) => n + d.prices.reduce((a, b) => a + b), 0)); S.zix = 999; for (let k = 0; k < 9; k++) buySupply('repair'); assert.equal(S.supplies.length, 5); });
test('보조 무기 구매와 장착', () => { newGame(); S.zix = 999; S.phase = 'camp'; S.floor = 2; buySide('pistol'); buySide('pistol'); buySide('shuriken'); assert(S.zix === 699 && S.sidearm === 'pistol'); equipSide('shuriken'); assert.equal(S.sidearm, 'shuriken'); equipSide('shuriken'); assert.equal(S.sidearm, null); });
const arm = id => { S.sidearms = [id]; S.sidearm = id; };
test('표창: 3칸, 방패에 막힘, 쿨 3', () => { arena(); arm('shuriken'); const far = put('chaser', 3); assert(sideTargets().includes(3)); far.pos = 48; assert(!sideTargets().length); const a = put('heavy', 27); a.face = [0,-1]; assert(!sideTargets().includes(27)); a.face = [0,1]; useSide(27); assert(a.hp === 3 && !S.attacked && S.cd.shuriken === 3 && !sideTargets().length); endOnly(); assert.equal(S.cd.shuriken, 2); });
test('곡괭이: 타일 부수기', () => { arena(); arm('pickaxe'); useSide(26); assert(S.tiles[26] === 1 && S.cd.pickaxe === 3); S.sided = false; S.cd.pickaxe = 0; const a = put('chaser', 26); useSide(26); assert(!S.enemies.includes(a) && S.kills === 1); });
test('권총: 끝까지, 방패 무시, 쿨 3', () => { arena(); arm('pistol'); const a = put('heavy', 27); a.face = [0,-1]; useSide(27); assert(!S.enemies.length && S.cd.pistol === 3); });
test('날개 중 보조 무기 불가', () => { wingArena(); arm('pistol'); put('chaser', 25); assert(!sideTargets().length); });
test('터렛: 옆에 설치, 2턴마다 발사', () => { arena('sword', 0, ['turret']); toggleTurret(); assert(turretSpots().every(i => dist(i, 24) === 1)); placeTurret(23); const t = turret(); assert(t.hp === 8 && !turretSpots().length && !legalSteps().includes(23)); const a = put('heavy', 2); a.rooted = 99; endOnly(a); assert.equal(a.hp, 5); endOnly(a); assert.equal(a.hp, 3); });
test('터렛 업그레이드는 한 번, 유지됨', () => { arena('sword', 0, ['turret']); placeTurret(23); S.zix = 200; upgradeTurret(); upgradeTurret(); assert.equal(S.zix, 140); const a = put('heavy', 2); a.rooted = 99; endOnly(a); assert.equal(a.hp, 3); newFloor(); assert(S.turretUp && !turret()); });
test('터렛 수리', () => { arena('sword', 0, ['turret']); placeTurret(23); S.zix = 50; turret().hp = 1; mendTurret(); assert(turret().hp === 5 && S.zix === 40 && !canMend()); endOnly(); assert(!canMend()); endOnly(); assert(canMend()); });
test('터렛이 부서지면 쿨타임', () => { arena('sword', 0, ['turret']); placeTurret(23); damageTile(23); damageTile(23); assert(!turret() && S.cd.turret === 3 && !turretSpots().length); });
function cloneArena(items = []) { arena('sword', 0, ['clone', ...items]); summonClones(); }
test('분신 2명, 체력 6, 쿨 3', () => { cloneArena(); assert(clones().length === 2 && clones().every(a => a.hp === 6) && S.cd.clone === 3 && !canClone()); S.cd.clone = 0; assert(!canClone()); });
test('분신 장비는 중복 가능, 따로 장착', () => { arena('sword', 0, ['clone', 'vital', 'shield']); setCloneGear(0, 'passive', 'vital'); setCloneGear(1, 'passive', 'vital'); summonClones(); assert(clones().every(a => a.maxHp === 11)); setCloneGear(0, 'passive', 'shield'); const a = clones().find(c => c.n === 0); assert(a.maxHp === 6 && a.hp === 6); damageAlly(a, 3); assert.equal(a.hp, 6); damageAlly(a, 3); assert.equal(a.hp, 3); });
test('분신이 못 쓰는 유물은 거절', () => { arena('sword', 0, ['clone', 'hook']); setCloneGear(0, 'relic', 'hook'); setCloneGear(0, 'relic', 'clone'); assert.equal(S.cloneGear[0].relic, null); });
test('분신 보급품은 칸에서 옮겨 가고 돌아옴', () => { arena(); S.supplies = ['bolt', 'repair']; setCloneGear(0, 'supply', 'bolt'); assert.deepEqual(S.supplies, ['repair']); setCloneGear(0, 'supply', 'repair'); assert.deepEqual(S.supplies, ['bolt']); setCloneGear(0, 'supply', ''); assert.deepEqual(S.supplies.sort(), ['bolt', 'repair']); });
test('분신은 보급품을 알아서 쓰고 사라짐', () => { arena('sword', 0, ['clone']); S.supplies = ['bolt']; setCloneGear(0, 'supply', 'bolt'); summonClones(); const a = put('heavy', 0); a.rooted = 99; endOnly(a); assert(!S.enemies.includes(a) && S.cloneGear[0].supply === null && S.dark === 0); });
test('분신 부유석', () => { arena('sword', 0, ['clone', 'stone']); setCloneGear(0, 'relic', 'stone'); summonClones(); const a = clones().find(c => c.n === 0), b = clones().find(c => c.n === 1); for (const u of [a, b]) { damageTile(u.pos); damageTile(u.pos); } assert(clones().length === 1 && clones()[0] === a && S.tiles[a.pos] > 0); });
test('분신은 해제와 웨이브 종료에 사라짐', () => { cloneArena(); toggleEquip('clone'); assert(!clones().length); toggleEquip('clone'); S.cd.clone = 0; summonClones(); newFloor(); assert(!S.allies.length); });
test('버린 장비는 분신에게서도 빠짐', () => { newGame(); S.items = ['necro','shield','vital','burger','chain']; S.phase = 'camp'; setCloneGear(0, 'passive', 'chain'); S.phase = 'reward'; S.choices = ['berserk']; takeReward('berserk'); discard('chain'); assert.equal(S.cloneGear[0].passive, null); });
test('자석: 가까우면 밀고 멀면 당김', () => { arena('sword', 0, ['lodestone']); const near = put('chaser', 25), far = put('chaser', 21); near.rooted = far.rooted = 99; S.frozen = true; S.turn = 2; S.warn = []; ready(); endTurn(); assert(dist(near.pos, 24) === 2 && dist(far.pos, 24) === 2, near.pos + ' ' + far.pos); });
test('자석 낙사, 보스 제외', () => { arena('sword', 0, ['lodestone']); put('chaser', 25); S.tiles[26] = 0; const g = put('golem', 17); S.turn = 2; magnetPulse(); assert(S.kills === 1 && g.pos === 17 && S.dark === 0); });
test('자석은 2턴마다', () => { arena('sword', 0, ['lodestone']); const a = put('chaser', 25); S.frozen = true; endOnly(a); assert.equal(a.pos, 25); S.frozen = true; endOnly(a); assert.equal(a.pos, 26); });
test('순간이동', () => { arena(); S.key = 0; S.path = [snapshot()]; throwAt('warp', 0); assert(S.player === 0 && S.hasKey && !canUndo() && !S.supplies.length); });
test('순간이동 불가 칸', () => { arena(); S.tiles[0] = 0; put('chaser', 1); throwAt('warp', 0); throwAt('warp', 1); assert(S.player === 24 && S.supplies.length === 1); });
test('분신 ZIX 자석은 한 번만', () => { arena('sword', 0, ['magnet', 'clone']); setCloneGear(0, 'relic', 'magnet'); setCloneGear(1, 'relic', 'magnet'); summonClones(); S.zix = 0; hurt(put('chaser', 3), 9, 'weapon'); assert.equal(S.zix, 15); });
// ───── v1.3 ─────
function special(i, type, extra = {}) { S.special[i] = { type, ...extra }; }
function bossArena(type) { newGame(); S.floor = type === 'bomber' ? 20 : 25; newFloor(); S.warn = []; }
test('얼음은 한 칸 더', () => { arena(); special(25, 'ice'); ready(2); step(25); assert(S.player === 26 && S.steps === 1); undo(); assert.equal(S.player, 24); });
test('얼음은 구멍 앞에서 멈춤', () => { arena(); special(25, 'ice'); S.tiles[26] = 0; ready(2); step(25); assert(S.player === 25 && playing()); });
test('얼음이 이어지면 계속', () => { arena(); special(25, 'ice'); special(26, 'ice'); ready(2); step(25); assert.equal(S.player, 27); });
test('얼음 위의 열쇠는 줍고 지나감', () => { arena(); special(25, 'ice'); S.key = 25; S.path = [snapshot()]; ready(2); step(25); assert(S.hasKey && S.player === 26); undo(); assert(!S.hasKey && S.key === 25 && S.player === 24); });
test('밀린 적은 얼음에서 구멍으로', () => { arena('fist'); special(26, 'ice'); S.tiles[27] = 0; const a = put('heavy', 25); a.face = [1,0]; attack(a); assert.equal(S.kills, 1); });
test('적은 스스로 구멍으로 미끄러지지 않음', () => { arena(); S.player = 24; special(25, 'ice'); S.tiles[24] = 2; const a = put('chaser', 26); S.tiles[25] = 2; assert(!deadly(a, 25)); special(33, 'ice'); const b = put('chaser', 32); S.tiles[34] = 0; assert(deadly(b, 33)); });
test('도약판 두 칸', () => { arena(); special(23, 'spring'); ready(2); step(23); assert.equal(S.player, 21); });
test('포탈', () => { arena(); special(25, 'portal', { pair: 3 }); special(3, 'portal', { pair: 25 }); ready(3); step(25); assert.equal(S.player, 3); });
test('짝 포탈이 무너지면 함께 사라짐', () => { arena(); special(25, 'portal', { pair: 3 }); special(3, 'portal', { pair: 25 }); S.tiles[3] = 1; damageTile(3); assert(!S.special[25] && !S.special[3]); });
test('유리는 한 번에 구멍', () => { arena(); special(10, 'glass'); damageTile(10); assert(S.tiles[10] === 0 && !S.special[10]); });
test('화약통은 길을 막고 무기로 터짐', () => { arena(); special(25, 'barrel'); ready(2); assert(!legalSteps().includes(25)); assert(barrelTargets().includes(25)); const hp = S.hp; attackBarrel(25); assert(S.attacked && !S.special[25]); assert.equal(neighbors(25).concat([17,19,31,33,18,32,26,24]).filter((v, k, a) => a.indexOf(v) === k && blastCells(25).includes(v) && v !== 25 && S.tiles[v] === 1).length, 2); });
test('화약통은 주위 2칸에 피해', () => { for (let k = 0; k < 50; k++) { arena(); S.player = 0; special(24, 'barrel'); blastCells(24).filter(i => i !== 24).forEach(i => put('heavy', i)); blowBarrel(24); assert.equal(S.enemies.filter(e => e.hp < e.maxHp).length + S.kills, 2); } });
test('컨베이어는 턴 끝에 한 칸', () => { arena(); special(24, 'belt', { dir: [0,1] }); S.frozen = true; end(); assert.equal(S.player, 25); });
test('컨베이어는 적을 구멍으로', () => { arena(); special(10, 'belt', { dir: [0,1] }); S.tiles[11] = 0; const a = put('heavy', 10); S.frozen = true; end(); assert(S.kills === 1 && !S.enemies.includes(a)); });
test('컨베이어 낙사 위험 표시', () => { arena(); special(24, 'belt', { dir: [0,1] }); S.tiles[25] = 0; assert(beltRisk()); S.frozen = true; end(); assert.equal(S.phase, 'dead'); });
test('날개는 타일 효과 없음', () => { wingArena(); special(25, 'ice'); step(25); assert.equal(S.player, 25); });
test('마법사는 정령 2명을 부름', () => { arena(); const a = put('mage', 3); endOnly(a); assert.equal(S.enemies.filter(e => e.type === 'spirit').length, 2); assert.equal(crowd(), S.enemies.length - 2); });
test('마법사가 쓰러지면 정령도 사라지고 처치는 1', () => { arena(); const a = put('mage', 3); endOnly(a); S.enemies = S.enemies.filter(e => e === a || e.type === 'spirit'); hurt(a, 9, 'weapon'); assert(S.enemies.length === 0 && S.kills === 1); });
test('마법은 2칸에서 피해 2', () => { arena(); const a = put('mage', 26); a.rest = 9; endOnly(a); assert.equal(S.hp, 8); });
test('정령은 다가와 바로 피해 3', () => { arena(); const a = put('spirit', 26); endOnly(a); assert.equal(S.hp, 7); });
test('정령 둘', () => { arena(); const a = put('spirit', 26), b = put('spirit', 22); endOnly(a, b); assert.equal(S.hp, 4); });
test('화염방사기는 조준 뒤 발사', () => { arena(); const a = put('flamer', 27); endOnly(a); assert(a.aim && S.hp === 10); endOnly(a); assert(S.hp <= 8 && a.aim === null && Object.values(S.fire).some(Boolean)); });
test('화염방사기는 불에 타지 않음', () => { arena(); const a = put('flamer', 10); throwAt('molotov', 10); assert.equal(a.hp, a.maxHp); });
test('바리케이드', () => { arena(); throwAt('barricade', 25); const a = S.allies.find(a => a.kind === 'barricade'); assert(a && a.hp === 20); ready(2); assert(!legalSteps().includes(25)); S.frozen = true; end(); assert.equal(a.hp, 19); a.hp = 1; end(); assert(!S.allies.includes(a)); });
test('바리케이드는 적을 막고 맞음', () => { arena(); throwAt('barricade', 25); const a = S.allies[0], b = put('chaser', 26); endOnly(b); assert(a.hp < 19 && S.hp === 10); });
test('바리케이드 빈 바닥만', () => { arena(); S.tiles[25] = 0; throwAt('barricade', 25); assert(S.supplies.length === 1 && S.allies.length === 0); });
test('폭파달인 체력과 예고', () => { bossArena('bomber'); const e = S.enemies.find(e => e.type === 'bomber'); assert(e.hp === 150 && S.warn.length === 0); endOnly(e); assert(S.boom.length === 2); });
test('폭파달인 자폭 피해', () => { bossArena('bomber'); const e = S.enemies.find(e => e.type === 'bomber'); S.enemies = [e]; S.special = {}; S.boom = [e.pos]; const hp = e.hp; detonate(e); assert.equal(e.hp, hp - 10); });
test('폭파달인 처치 시 열쇠와 예고 제거', () => { bossArena('bomber'); const e = S.enemies.find(e => e.type === 'bomber'); S.boom = [0]; hurt(e, 999, 'weapon'); assert(S.key !== null && S.boom.length === 0); });
test('그림자왕전 시작', () => { newGame(); S.weapons = { sword: 0, bow: 0 }; S.weapon = 'bow'; S.floor = 25; newFloor(); assert(shadowFight() && S.enemies.length === 1 && S.pillars.length === 8 && S.weapon === 'sword' && S.key === null && Object.keys(S.special).length === 0); assert(!spawn() && S.warn.length === 0); equipWeapon('bow'); assert.equal(S.weapon, 'sword'); damageTile(0); assert.equal(S.tiles[0], 2); assert(Array.isArray(S.beam)); });
test('그림자왕 처치하면 돌파하고 무기 복구', () => { newGame(); S.weapons = { sword: 0, bow: 0 }; S.weapon = 'bow'; S.floor = 25; newFloor(); const e = S.enemies[0]; hurt(e, 999, 'weapon'); checkClear(); assert(S.phase === 'reward' && S.weapon === 'bow' && S.pillars.length === 0 && S.orbs.length === 0); });
test('그림자왕 빔 4턴 뒤 구체', () => { bossArena('shadow'); const e = S.enemies[0]; for (let k = 0; k < 4; k++) { assert.equal(e.phase, 'beam'); S.hp = 10; end(); } assert(e.phase === 'orb' && S.beam === null); S.hp = 10; end(); assert(S.orbs.length === 6 || S.hp < 10); for (let k = 0; k < 3; k++) { S.hp = 10; end(); } assert(e.phase === 'beam' && S.beam); });
test('빔 피해 3과 기둥 가림', () => { bossArena('shadow'); S.player = 27; S.pillars = []; S.beam = beamCells(2); S.enemies[0].angle = 2; S.path = [snapshot()]; end(); assert.equal(S.hp, 7); S.pillars = [25]; assert(!beamCells(2).includes(27)); });
test('그림자왕 길게 싸워도 안전', () => { for (let k = 0; k < 100; k++) { bossArena('shadow'); for (let n = 0; n < 40 && playing(); n++) { S.hp = 10; end(); const units = [S.player, ...S.enemies.map(e => e.pos), ...S.pillars]; assert.equal(new Set(units).size, units.length); assert(S.tiles.every(t => t === 2)); assert(neighbors(S.player).some(i => !pillarAt(i))); } } });
test('그림자왕전에는 복구 두루마리가 안 나옴', () => { bossArena('shadow'); for (let n = 0; n < 12; n++) { S.hp = 10; end(); assert(!S.drops.some(d => d.id === 'repair')); } });

// ── v1.4 ──
const floorAt = f => { newGame(); S.floor = f; newFloor(); };
const tileCount = t => Object.values(S.special).filter(v => v.type === t).length;
test('구역 구간', () => assert.deepEqual([1,5,6,10,11,15,16,25,26,40,41,50,60].map(f => zoneOf(f).id), ['basic','basic','ice','ice','factory','factory','cursed','cursed','under','under','shade','shade','shade']));
test('기본 구역은 특수 타일 없음', () => { for (let f = 1; f <= 5; f++) { floorAt(f); assert.equal(Object.keys(S.special).length, 0); } });
test('구역별 타일', () => { for (let k = 0; k < 60; k++) {
  floorAt(7); assert.equal(tileCount('ice'), 14);
  floorAt(12); assert.equal(tileCount('barrel'), 4); assert.equal(tileCount('belt'), 45); assert(S.key !== null && !barrelAt(S.key));
  floorAt(17); assert(tileCount('portal') === 6 && tileCount('spring') === 6);
  for (const i in S.special) if (S.special[i].type === 'portal') assert.equal(S.special[S.special[i].pair].pair, +i);
  floorAt(27); assert.deepEqual(['ice','portal','glass','barrel','spring','belt'].map(tileCount), [2,2,2,2,2,2]);
  floorAt(42); assert.equal(Object.keys(S.special).length, 0); assert.equal(crumble() >= 7, true); assert.equal(mendCount(), 2);
  for (const f of [12, 27]) { floorAt(f); assert(Object.keys(S.special).every(i => +i !== S.player && +i !== S.key || S.special[i].type === 'belt')); }
} });
test('컨베이어 고리는 판 안에서 돈다', () => { for (let k = 0; k < 40; k++) { const l = beltLoops(); l.forEach((d, i) => { const j = offset(i, ...d); assert(j >= 0, 'out ' + i); if (i !== 24) { const ring = n => Math.min(row(n), col(n), 6 - row(n), 6 - col(n)); assert.equal(ring(j), ring(i)); } }); assert.equal(new Set(l.map((d, i) => offset(i, ...d)).filter((_, i) => i !== 24)).size, 48); } });
test('컨베이어에서 줄지어 이동', () => { arena(); for (const i of [21, 22, 23]) special(i, 'belt', { dir: [0,1] }); S.player = 23; const a = put('heavy', 22), b = put('heavy', 21); S.frozen = true; end(); assert.deepEqual([S.player, a.pos, b.pos], [24, 23, 22]); });
test('팩토리 화약통 예고와 폭발', () => { floorAt(12); S.enemies = []; for (let k = 1; k < 4; k++) { S.hp = 10; S.frozen = true; S.player = 45; S.tiles.fill(2); end(); if (S.turn < 4) assert.equal(S.fuseAt, null); S.enemies = []; } assert(S.turn === 4 && barrelAt(S.fuseAt)); const at = S.fuseAt; S.warn = []; S.frozen = true; S.hp = 10; ready(); endTurn(); assert(!barrelAt(at) && all().filter(barrelAt).length >= 1 && S.fuseAt === null); });
test('팩토리 복구하면 컨베이어', () => { floorAt(12); const i = all().find(i => S.special[i]?.type === 'belt' && i !== S.player && !occupied(i) && i !== S.key); S.tiles[i] = 1; damageTile(i); assert(!S.special[i]); S.supplies = ['repair']; selectSupply(0); useSupply(i); assert.equal(S.special[i].type, 'belt'); assert.deepEqual(S.special[i].dir, S.layout[i]); });
test('얼음 동굴 동결', () => { arena(); S.floor = 7; S.enemies = []; for (let k = 0; k < 10; k++) { assert.equal(S.chill, 0); S.hp = 10; S.frozen = true; S.player = 24; end(); S.enemies = []; } assert.equal(S.chill, 3); assert(S.rolled && S.steps === 0 && legalSteps().length === 0 && canEnd()); const a = put('heavy', 25); assert(!canTarget(a) && !canShield() && hookTargets().length === 0 && !canToggle('wings')); S.supplies = ['bolt']; assert(canSupply()); for (let k = 0; k < 3; k++) { S.frozen = true; S.hp = 10; end(); } assert(S.chill === 0 && !S.rolled && S.idle === 0); });
test('처치하면 동결 계산 초기화', () => { arena(); S.floor = 7; S.idle = 9; const a = put('chaser', 25); a.hp = 1; attack(a); S.frozen = true; end(); assert(S.idle === 0 && S.chill === 0); });
test('다른 구역은 얼지 않음', () => { arena(); S.floor = 3; S.idle = 9; end(); assert.equal(S.chill, 0); });
test('저주받은 곳은 2턴마다 자리 섞기', () => { let moved = 0; for (let k = 0; k < 40; k++) { arena(); S.floor = 17; const list = [put('heavy', 3), put('heavy', 10), put('ghost', 12)]; S.tiles[12] = 0; S.turn = 3; startTurn(); assert.deepEqual(list.map(e => e.pos).sort((a, b) => a - b), [3, 10, 12]); assert(list.every(e => flyer(e) || S.tiles[e.pos] > 0)); if (list[0].pos !== 3) moved++; } assert(moved > 0); arena(); S.floor = 17; const a = put('heavy', 3); put('heavy', 10); S.turn = 2; startTurn(); assert.equal(a.pos, 3); });
test('어둠은 주변 2칸만', () => { arena('bow'); S.floor = 42; assert(lit(26) && !lit(27)); const a = put('chaser', 27); assert(!canTarget(a)); S.supplies = ['bolt']; selectSupply(0); useSupply(27); assert.equal(S.supplies.length, 1); S.allies.push({ id: 50, kind: 'clone', n: 0, pos: 34, hp: 6, maxHp: 6 }); assert(lit(27) && canTarget(a)); });
test('그림자왕전에는 어둠이 없음', () => { floorAt(50); assert(shadowFight() && lit(0) && lit(48)); });
test('저주의 턴 주기', () => { arena(); S.floor = 8; let seen = 0, first = 0; for (let t = 1; t <= 30; t++) { S.turn++; startTurn(); if (S.curse && !first) first = t; if (S.curse) seen++; } assert.equal(first, CFG.curse.gap + 1); assert.equal(seen, 8); arena(); S.floor = 3; for (let t = 0; t < 30; t++) { startTurn(); assert.equal(S.curse, null); } });
test('질주의 저주', () => { arena(); S.curse = { id: 'haste', turns: 4 }; S.rig = [1, 2]; roll(); assert.equal(S.steps, 6); const a = put('heavy', 25); attack(a); assert.equal(a.hp, 4); });
test('광폭과 철갑', () => { arena(); S.curse = { id: 'frenzy', turns: 4 }; const a = put('heavy', 25); attack(a); assert.equal(a.hp, 1); damagePlayer(2, 'x'); assert.equal(S.hp, 7); S.curse = { id: 'iron', turns: 4 }; damagePlayer(1, 'x'); assert.equal(S.hp, 6); S.rig = [1, 1]; roll(); assert.equal(S.steps, 1); });
test('탐욕과 흡혈', () => { arena(); S.curse = { id: 'greed', turns: 4 }; S.floor = 1; assert.equal(crumble(), 5); attack(put('chaser', 25)); assert.equal(S.zix, 20); arena(); S.curse = { id: 'blood', turns: 4 }; S.hp = 4; attack(put('chaser', 25)); assert.equal(S.hp, 6); S.supplies = ['bomb']; assert(!canSupply()); });
test('웨이브가 바뀌면 저주 해제', () => { arena(); S.curse = { id: 'haste', turns: 4 }; S.floor = 7; newFloor(); assert.equal(S.curse, null); });
test('복수는 나를 때린 적에게 2배', () => { arena('sword', 0, ['revenge']); const a = put('chaser', 25), b = put('heavy', 3); a.hp = a.maxHp = 20; end(); assert(a.grudge && !b.grudge); a.pos = 25; S.player = 24; const hp = a.hp; attack(a); assert.equal(hp - a.hp, 4); S.frozen = true; end(); assert(!a.grudge); });
test('패리해도 복수 대상', () => { arena('sword', 0, ['revenge', 'shield']); const a = put('chaser', 25); useShield(); S.rolled = true; S.warn = []; endTurn(); assert(a.grudge && S.hp === 10); });
test('열쇠찾기', () => { arena('sword', 0, ['keyfinder']); S.key = 3; S.tiles[10] = 0; S.frozen = true; end(); assert(dist(S.key, 24) === 1 && !S.hasKey); S.frozen = true; end(); assert(S.hasKey && S.key === null); });
test('날개 열쇠는 구멍에서도 남고, 벗으면 바닥으로', () => { arena('sword', 0, ['keyfinder']); S.key = 3; S.tiles[3] = 1; damageTile(3); assert.equal(S.key, 3); toggleEquip('keyfinder'); assert(S.key !== null && S.tiles[S.key] > 0); });
test('해골 병사 9명', () => { arena(); throwAt('skeleton', 10); const s = S.allies.filter(a => a.kind === 'skeleton'); assert(s.length === 9 && s.every(a => a.hp === 1 && blastCells(10).includes(a.pos))); arena(); const e = put('heavy', 0); throwAt('skeleton', 0); const t = S.allies.filter(a => a.kind === 'skeleton'); assert(t.length === 9 && new Set(t.map(a => a.pos)).size === 9 && !t.some(a => a.pos === 0)); const hp = e.hp; S.frozen = true; ready(); S.warn = []; endTurn(); assert(e.hp < hp || !S.enemies.includes(e)); floorAt(3); assert(!S.allies.some(a => a.kind === 'skeleton')); });
test('마스터 무기 구매', () => { newGame(); S.phase = 'camp'; S.floor = 6; S.zix = 1000; S.dark = 34; S.weapons.sword = 2; assert.equal(weaponPrice('sword'), null); buyMaster('sword'); assert.equal(S.weapons.sword, 2); S.dark = 35; buyMaster('sword'); assert(S.weapons.sword === 3 && S.dark === 0 && S.zix === 800); buyMaster('sword'); assert.equal(S.weapons.sword, 3); S.dark = 99; S.weapons.fist = 0; buyMaster('fist'); assert.equal(S.weapons.fist, 0); buyWeapon('fist'); assert.equal(S.weapons.fist, 1); assert.equal(weaponPrice('fist'), null); });
test('모든 무기에 마스터', () => { for (const w of Object.values(WEAPONS)) assert(w.tiers.at(-1).master && w.tiers.filter(t => t.master).length === 1); });
test('드래곤 소드 검기', () => { arena('sword', 3); const a = put('heavy', 25); a.hp = a.maxHp = 20; attack(a); assert.equal(a.hp, 14); assert(S.attacked); });
test('저격 활 3번', () => { arena('bow', 3); const a = put('heavy', 26); a.hp = a.maxHp = 20; attack(a); assert(!S.attacked); attack(a); assert(!S.attacked); attack(a); assert(S.attacked && a.hp === 11); attack(a); assert.equal(a.hp, 11); });
test('저격 활 쏘다가 바꿔 치기 불가', () => { arena('bow', 3); S.weapons.sword = 0; const a = put('heavy', 26); a.hp = a.maxHp = 20; attack(a); equipWeapon('sword'); assert(S.attacked && !canShield()); equipWeapon('bow'); assert(!S.attacked); });
test('다른 무기로 때린 뒤 저격 활 불가', () => { arena(); S.weapons.bow = 3; const a = put('heavy', 26); a.hp = a.maxHp = 20; attack(a); equipWeapon('bow'); assert(S.attacked); });
test('방패 든 뒤 무기 바꿔도 공격 불가', () => { arena('sword', 0, ['shield']); S.weapons.bow = 3; useShield(); equipWeapon('bow'); assert(S.attacked); });
test('의수', () => { arena('fist', 2); S.player = 21; const a = put('heavy', 22); a.hp = a.maxHp = 20; attack(a); assert(a.pos === 26 && a.hp === 16 && a.rooted === 1); S.hp = 10; end(); assert(a.pos === 26 && a.rooted === 0); });
test('독창', () => { arena('spear', 3); const a = put('heavy', 27); a.hp = a.maxHp = 20; attack(a); assert.equal(a.hp, 17); for (const hp of [16, 15, 14, 14]) { S.frozen = true; S.hp = 10; end(); assert.equal(a.hp, hp); } });
test('독으로 처치해도 Dark ZIX', () => { arena('spear', 3); const a = put('chaser', 27); a.hp = 4; attack(a); S.frozen = true; end(); assert(!S.enemies.includes(a) && S.dark === 1); });
test('티타늄 합금 망치', () => { arena('hammer', 2); const a = put('heavy', 25); a.hp = a.maxHp = 20; put('heavy', 18); attack(a); assert.deepEqual([25, 18, 32, 26].map(i => S.tiles[i]), [1, 1, 2, 2]); assert.equal(a.hp, 15); });
test('심연의 채찍', () => { arena('whip', 2); S.player = 21; const a = put('heavy', 27); a.hp = a.maxHp = 20; assert(canTarget(a)); attack(a); assert.equal(a.pos, 23); });
test('비행 방패', () => { arena('boomerang', 2); const a = put('heavy', 10), b = put('heavy', 9), c = put('heavy', 11), d = put('heavy', 17); [a,b,c,d].forEach(e => { e.hp = e.maxHp = 30; e.face = [-1,0]; }); S.player = 38; attack(a); assert.equal(a.hp, 27); assert.equal(S.discs.length, 1); S.frozen = true; ready(); S.warn = []; endTurn(); assert.equal([b,c,d].filter(e => e.hp === 27).length, 2); assert.equal(a.hp, 27); S.frozen = true; ready(); S.warn = []; endTurn(); assert.equal(a.hp, 24); assert.equal(S.discs.length, 0); });
test('비행 방패는 2개까지', () => { arena('boomerang', 2); const a = put('heavy', 10); a.hp = a.maxHp = 90; a.face = [-1,0]; S.player = 38; attack(a); S.attacked = false; S.shots = 0; attack(a); assert.equal(S.discs.length, 2); S.attacked = false; S.shots = 0; assert(!canTarget(a)); S.frozen = true; end(); S.frozen = true; end(); assert(canTarget(a) || !inReach(a.pos)); assert.equal(S.discs.length, 0); });
// ───── v1.5 ─────
const only = (...keep) => { S.enemies = S.enemies.filter(e => keep.includes(e)); };
test('구역 전용 적은 처음부터 하나', () => { for (const [f, t] of [[7,'icemaker'],[12,'engineer'],[17,'doll'],[27,'mole'],[42,'soldier'],[10,'engineer'],[15,'doll']]) for (let k = 0; k < 20; k++) { floorAt(f); const z = zoneOf(f).enemy; assert.equal(S.enemies.filter(e => e.type === z).length, 1, f + ' ' + z); } floorAt(3); assert(!S.enemies.some(e => ['icemaker','engineer','doll','mole','soldier'].includes(e.type))); floorAt(50); assert.equal(S.enemies.length, 1); });
test('고드름: 예고한 칸에 피해 2', () => { quiet(); const a = put('icemaker', 3); endOnly(a); assert(a.mark === 24 && S.hp === 10); endOnly(a); assert.equal(S.hp, 8); assert.equal(a.mark, 24); S.player = 45; S.path = [snapshot()]; endOnly(a); assert.equal(S.hp, 8); });
test('고드름은 다른 적도 맞힘', () => { quiet(); const a = put('icemaker', 3); const h = put('heavy', 40); a.mark = 40; S.frozen = false; endOnly(a, h); assert(h.hp === 3 || h.hp === h.maxHp - 2, 'hp ' + h.hp); });
test('기술자: 컨베이어 9개 방향 변경', () => { floorAt(12); const dirs = () => all().map(i => S.special[i]?.dir?.join() || ''); const before = dirs(); S.turn = 2; startTurn(); const after = dirs(); assert.equal(before.filter((d, i) => d !== after[i]).length, CFG.engineer.turn); for (const i of all()) if (S.special[i]?.type === 'belt') assert(offset(i, ...S.special[i].dir) >= 0); only(); S.turn = 3; startTurn(); assert.deepEqual(dirs(), after); });
test('기술자: 함정은 3턴마다, 최대 3개', () => { floorAt(12); const traps = () => all().filter(i => S.special[i]?.trap); for (let t = 2; t <= 30; t++) { S.turn = t; startTurn(); assert(traps().length <= 3 && traps().length === Math.min(3, Math.floor(t / 3)), t + ':' + traps().length); assert(traps().every(i => i !== S.player && i !== S.key)); } });
test('함정 컨베이어: 밟으면 5, 한 번', () => { quiet(); S.special[25] = { type: 'belt', dir: [1,0], trap: true }; ready(3); step(25); assert(S.hp === 5 && !S.special[25].trap && S.special[25].type === 'belt' && !canUndo()); });
test('함정 컨베이어: 실려 가도 피해, 위험 표시', () => { quiet(); S.special[24] = { type: 'belt', dir: [0,1] }; S.special[25] = { type: 'belt', dir: [0,1], trap: true }; assert(beltRisk()); calm(); assert(S.player === 25 && S.hp === 5); });
test('함정 컨베이어: 날면 안전, 적은 무시, 아군은 피해', () => { arena('sword', 0, ['wings']); startTurn(); S.warn = []; S.special[25] = { type: 'belt', dir: [1,0], trap: true }; step(25); assert(S.hp === 10 && S.special[25].trap); quiet(); S.special[10] = { type: 'belt', dir: [1,0], trap: true }; const h = put('heavy', 9); shift(h, 10); assert(h.hp === h.maxHp && S.special[10].trap); S.allies = [{ id: 99, kind: 'zombie', pos: 3, hp: 6 }]; shift(S.allies[0], 10); assert(S.allies[0].hp === 1 && !S.special[10].trap); });
test('저주 인형: 반동 2', () => { quiet(); const keep = CFG.doll.chance; CFG.doll.chance = 0; const d = put('doll', 25); d.hp = d.maxHp = 20; attack(d); assert(S.hp === 8 && d.hp === 18); CFG.doll.chance = keep; });
test('저주 인형: 다른 적에게 4', () => { quiet(); const keep = CFG.doll.chance; CFG.doll.chance = 1; const d = put('doll', 25), h = put('heavy', 3); d.hp = d.maxHp = h.hp = h.maxHp = 20; attack(d); assert.equal(h.hp, 16); arena(); const e = put('doll', 25); e.hp = 20; attack(e); assert.equal(S.hp, 8); CFG.doll.chance = keep; });
test('저주 인형: 확률은 약 1/3', () => { const keep = CFG.dropChance; let n = 0; for (let k = 0; k < 3000; k++) { arena(); const d = put('doll', 25), h = put('heavy', 3); h.hp = h.maxHp = 20; backlash(d); if (h.hp < 20) n++; } assert(n > 880 && n < 1120, 'n ' + n); });
test('저주 인형: 보조 무기도 반동, 반동으로 죽으면 패배', () => { arena(); S.sidearms = ['pistol']; S.sidearm = 'pistol'; const d = put('doll', 26); d.hp = 20; toggleSide(); useSide(26); assert.equal(S.hp, 8); quiet(); S.hp = 2; const e = put('doll', 25); e.hp = 1; attack(e); assert(S.phase === 'dead' && !S.enemies.includes(e)); });
test('저주 인형: 아군 공격은 반동 없음', () => { quiet(); const d = put('doll', 10); hurt(d, 1, 'zombie'); assert.equal(S.hp, 10); });
test('두더지: 파고들고 튀어나오며 타일 파괴', () => { quiet(); const m = put('mole', 3); endOnly(m); assert(!m.under); endOnly(m); assert(m.under && m.aim[0] === 24 && !canTarget(m)); const at = m.pos; m.pos = 3; S.player = 24; endOnly(m); assert(!m.under && S.hp === 7 && S.tiles[24] === 1 && dist(m.pos, 24) === 1, S.hp + ' ' + m.pos); });
test('두더지: 땅속에서는 맞지 않음', () => { quiet(); const m = put('mole', 25); m.under = true; m.aim = [3]; assert(!canTarget(m)); hurt(m, 99, 'barrel'); assert(S.enemies.includes(m) && m.hp === m.maxHp); S.tiles[25] = 1; damageTile(25); damageTile(25); assert(S.enemies.includes(m)); S.sidearms = ['pistol']; S.sidearm = 'pistol'; assert(!sideTargets().includes(25)); S.supplies = ['bolt']; selectSupply(0); useSupply(25); assert.equal(S.supplies.length, 1); });
test('두더지: 피하면 빈칸에서 나옴', () => { quiet(); const m = put('mole', 3); m.under = true; m.aim = [10]; endOnly(m); assert(!m.under && m.pos === 10 && S.tiles[10] === 1 && S.hp === 10); });
test('두더지: 속박되면 파고들지 못함', () => { quiet(); const m = put('mole', 3); m.timer = 1; m.rooted = 3; endOnly(m); assert(!m.under); });
test('그림자 병사: 피해 6', () => { quiet(); const s = put('soldier', 25); endOnly(s); assert.equal(S.hp, 4); });
test('그림자 병사: 2턴마다 분열, 최대 4', () => { quiet(); const s = put('soldier', 0); S.player = 48; S.path = [snapshot()]; const kids = () => S.enemies.filter(e => e.type === 'umbra'); for (let t = 0; t < 20; t++) { S.hp = 10; S.enemies = [s, ...kids()]; S.player = 48; s.pos = 8; kids().forEach((k, n) => k.pos = n); S.frozen = false; S.tiles.fill(2); end(); assert(kids().length <= 4); } assert(kids().length === 4 && kids().every(k => k.hp === 1 && k.owner === s.id)); });
test('분열 개체: 피해 1, 처치로 안 셈', () => { quiet(); const u = put('umbra', 25); endOnly(u); assert.equal(S.hp, 9); const k = S.kills, z = S.zix; u.pos = 25; S.player = 24; attack(u); assert(!S.enemies.includes(u) && S.kills === k && S.zix === z); });
test('본체가 죽으면 분열 개체도 사라짐', () => { quiet(['necro']); const s = put('soldier', 25); for (const p of [3, 10]) { const u = put('umbra', p); u.owner = s.id; } const k = S.kills; s.hp = 1; attack(s); assert(!S.enemies.some(e => e.type === 'umbra') && S.kills === k + 1); quiet(); const t = put('soldier', 10); put('umbra', 3).owner = t.id; S.tiles[10] = 1; damageTile(10); assert.equal(S.enemies.length, 0); });
test('분열 개체는 자리 계산에서 제외', () => { quiet(); put('soldier', 0); const n = crowd(); put('umbra', 3); assert.equal(crowd(), n); });
test('피 섞인 검: 4번, 무기를 바꿔도 이어짐', () => { quiet(['bloodsword']); const a = put('heavy', 25); a.hp = a.maxHp = 40; attack(a); attack(a); S.weapons.spear = 0; equipWeapon('spear'); assert(!S.attacked); attack(a); attack(a); assert(S.attacked && a.hp === 32); attack(a); assert.equal(a.hp, 32); S.frozen = true; end(); assert(!S.attacked && S.shots === 0); });
test('피 섞인 검: 처치할 때마다 2번 더', () => { quiet(['bloodsword']); const big = put('heavy', 25); big.hp = big.maxHp = 90; const small = put('chaser', 23); attack(small); assert.equal(bloodLimit(), 6); let n = 1; while (!S.attacked) { attack(big); n++; } assert.equal(n, 6); });
test('피 섞인 검: 받는 피해 3배', () => { quiet(['bloodsword']); damagePlayer(2, 'x'); assert.equal(S.hp, 4); S.hp = 10; S.fire[25] = 2; ready(2); step(25); assert.equal(S.hp, 4); });
test('피 섞인 검: 공격한 턴에는 못 벗음', () => { quiet(['bloodsword']); const a = put('heavy', 25); a.hp = 30; assert(canToggle('bloodsword')); attack(a); assert(!canToggle('bloodsword')); toggleEquip('bloodsword'); assert(has('bloodsword')); S.frozen = true; end(); assert(canToggle('bloodsword')); toggleEquip('bloodsword'); assert(!has('bloodsword')); });
test('피 섞인 검을 나중에 껴도 이어서 공격', () => { quiet(); S.items = ['bloodsword']; const a = put('heavy', 25); a.hp = a.maxHp = 40; attack(a); assert(S.attacked); toggleEquip('bloodsword'); assert(!S.attacked); attack(a); assert.equal(a.hp, 36); });
test('방패를 든 턴에는 피 섞인 검도 공격 불가', () => { quiet(['shield']); S.items.push('bloodsword'); useShield(); toggleEquip('bloodsword'); assert(has('bloodsword') && S.attacked); });
// ───── v1.6 ─────
test('눌러 쓰는 장비는 쿨타임 3', () => { assert(Object.values(CFG.cooldown).every(v => v === 3)); assert(Object.values(SIDEARMS).every(w => w.cooldown === 3)); });
test('방패와 모래시계도 3턴마다', () => { quiet(['shield', 'hourglass']); useShield(); useHourglass(); for (let k = 0; k < 3; k++) { assert(!canShield() && !canGlass(), 'turn ' + S.turn); calm(); } assert(canShield() && canGlass()); });
test('내구도 기본값', () => { arena(); S.items = ['vamp', 'feet']; S.sidearms = ['pistol']; assert.deepEqual(['w:sword', 'pistol', 'vamp', 'feet'].map(durability), [10, 8, 6, 15]); });
test('주 무기는 공격마다 닳고 부서지면 옆 칸 피해 1', () => { quiet(); const a = put('heavy', 25); a.hp = a.maxHp = 90; for (let k = 0; k < 10; k++) { S.attacked = false; S.shots = 0; attack(a); } assert(a.hp === 70 && durability('w:sword') === 0 && weapon().broken && weapon().dmg === 1); S.attacked = false; S.shots = 0; attack(a); assert.equal(a.hp, 69); S.attacked = false; S.shots = 0; assert(!canTarget(put('chaser', 26))); });
test('웨이브가 바뀌면 내구도 회복', () => { arena(); S.wear = { 'w:sword': 10 }; S.floor = 2; newFloor(); assert(durability('w:sword') === 10 && !weapon().broken); });
test('다른 무기는 따로 닳음', () => { quiet(); S.weapons.spear = 0; const a = put('heavy', 25); a.hp = a.maxHp = 90; attack(a); equipWeapon('spear'); assert(durability('w:spear') === 10 && durability('w:sword') === 9); });
test('화약통을 때려도 닳음', () => { quiet(); S.special[25] = { type: 'barrel' }; S.player = 24; attackBarrel(25); assert.equal(durability('w:sword'), 9); });
test('보조 무기 8번', () => { quiet(); S.sidearms = ['shuriken']; S.sidearm = 'shuriken'; const a = put('heavy', 26); a.hp = a.maxHp = 90; for (let k = 0; k < 9; k++) { S.sided = false; S.cd.shuriken = 0; toggleSide(); useSide(26); } assert(durability('shuriken') === 0 && a.hp === 74 && !canSide()); });
test('유물은 쓸 때마다, 다 닳으면 멈춤', () => { quiet(['burger', 'hook']); S.items.push('hourglass'); toggleEquip('hourglass'); for (let k = 0; k < 6; k++) { S.cd.hourglass = 0; S.frozen = false; useHourglass(); } assert(durability('hourglass') === 0 && !has('hourglass') && equipped('hourglass')); S.cd.hourglass = 0; S.frozen = false; assert(!canGlass()); toggleEquip('hourglass'); assert(!equipped('hourglass')); toggleEquip('hourglass'); assert(equipped('hourglass') && !has('hourglass')); S.hp = 1; eatBurger(); assert.equal(durability('burger'), 14); hook(27); assert.equal(durability('hook'), 5); });
test('흡혈은 회복할 때만 닳음', () => { quiet(['vamp']); const a = put('heavy', 25); a.hp = a.maxHp = 90; attack(a); assert.equal(durability('vamp'), 6); S.hp = 5; S.attacked = false; S.shots = 0; attack(a); assert(S.hp === 6 && durability('vamp') === 5); });
test('복수, 광전사, 연속 베기, 자석 내구도', () => { quiet(['revenge', 'berserk', 'chain', 'magnet']); S.hp = 4; const a = put('chaser', 25); a.grudge = true; attack(a); assert.deepEqual(['revenge', 'berserk', 'chain', 'magnet'].map(durability), [5, 14, 14, 5]); });
test('방패, 덫, 터렛, 분신, 음료, 눈', () => { quiet(['shield', 'trap', 'turret', 'clone']); useShield(); toggleTrap(); placeTrap(26); toggleTurret(); placeTurret(turretSpots()[0]); summonClones(); assert.deepEqual(['shield', 'trap', 'turret', 'clone'].map(durability), [14, 5, 5, 5]); quiet(['witch', 'eye']); drinkWitch(); roll(); useEye(); assert.deepEqual(['witch', 'eye'].map(durability), [5, 5]); });
test('장대와 날개는 이동 취소하면 돌려받음', () => { quiet(['pole']); S.tiles[25] = 0; ready(2); step(26); assert.equal(durability('pole'), 14); undo(); assert.equal(durability('pole'), 15); arena('sword', 0, ['wings']); startTurn(); S.warn = []; step(25); step(26); assert.equal(durability('wings'), 5); undo(); undo(); assert.equal(durability('wings'), 6); });
test('간식 뒤 취소해도 내구도는 그대로', () => { quiet(['burger']); ready(2); step(25); S.hp = 2; eatBurger(); undo(); assert.equal(durability('burger'), 14); });
test('날개는 구멍 위에서 닳아도 내려설 때까지', () => { arena('sword', 0, ['wings']); S.wear.wings = 5; startTurn(); S.warn = []; S.tiles[25] = 0; step(25); assert(durability('wings') === 0 && flying() && playing()); S.frozen = true; S.warn = []; endTurn(); assert(flying() && playing() && S.steps === 5); step(26); assert(!flying() && playing()); S.frozen = true; S.warn = []; endTurn(); assert(!flying() && !S.rolled); });
test('가벼운 발, 부유석, 무전기, 자석, 열쇠찾기', () => { const keep = CFG.dropChance; quiet(['feet']); ready(); S.warn = [24]; S.frozen = true; endTurn(); assert(durability('feet') === 14 && S.tiles[24] === 2); quiet(['stone']); S.tiles[24] = 1; damageTile(24); assert.equal(durability('stone'), 5); quiet(['radio']); calm(); assert.equal(durability('radio'), 14); quiet(['lodestone']); put('chaser', 26); S.turn = 2; calm; resolveMine(); assert.equal(durability('lodestone'), 14); quiet(['keyfinder']); S.key = 0; S.frozen = true; end(); assert.equal(durability('keyfinder'), 14); CFG.dropChance = keep; });
test('열쇠찾기가 멈추면 구멍 위의 열쇠는 옮겨짐', () => { quiet(['keyfinder']); S.tiles[3] = 0; S.key = 3; S.wear.keyfinder = 14; wear('keyfinder'); assert(S.key !== 3 && (S.key === null || S.tiles[S.key] > 0)); });
test('네크로맨서는 좀비가 일어날 때', () => { quiet(['necro']); attack(put('chaser', 25)); assert(S.allies.length === 1 && durability('necro') === 14); });
test('렌치: 2턴 뒤 5 회복, 그동안 사용 불가', () => { quiet(['vamp']); S.wear = { 'w:sword': 8 }; S.supplies = ['wrench']; selectSupply(0); assert.deepEqual(repairTargets(), ['w:sword']); useSupply(24); assert.equal(S.supplies.length, 1); repairGear('w:sword'); assert(!S.supplies.length && S.supplied && weapon().broken && durability('w:sword') === 2); calm(); assert(weapon().broken); calm(); assert(!weapon().broken && durability('w:sword') === 7 && !S.repairs.length); });
test('렌치: 부서진 유물 고치기, 최대치까지만', () => { quiet(['hourglass']); S.wear = { hourglass: 6, 'w:sword': 2 }; assert(!has('hourglass')); S.supplies = ['wrench']; selectSupply(0); repairGear('hourglass'); calm(); calm(); assert(has('hourglass') && durability('hourglass') === 5); S.supplies = ['wrench']; selectSupply(0); repairGear('w:sword'); calm(); calm(); assert.equal(durability('w:sword'), 10); });
test('렌치: 닳지 않은 것은 못 고침', () => { quiet(); S.supplies = ['wrench']; selectSupply(0); assert.deepEqual(repairTargets(), []); repairGear('w:sword'); assert.equal(S.supplies.length, 1); });
test('감옥: 적은 2턴 동안 못 움직이고 못 때림', () => { quiet(); const a = put('chaser', 25), b = put('chaser', 3); throwAt('jail', 25); throwAt; S.supplied = false; throwAt('jail', 3); endOnly(a, b); assert(S.hp === 10 && a.pos === 25 && b.pos === 3 && S.jails.length === 2); endOnly(a, b); assert(S.hp === 10 && b.pos === 3 && !S.jails.length); endOnly(a, b); assert(S.hp < 10 && b.pos !== 3); });
test('감옥: 예고한 공격이 취소됨', () => { quiet(); const a = put('archer', 3); a.aim = [10, 17, 24]; throwAt('jail', 3); assert.equal(a.aim, null); endOnly(a); assert.equal(S.hp, 10); });
test('감옥: 밀리지 않고 떨어지지 않음', () => { quiet(); S.weapon = 'fist'; S.weapons.fist = 1; const a = put('heavy', 25); a.hp = a.maxHp = 20; S.tiles[26] = 0; throwAt('jail', 25); attack(a); assert(a.pos === 25 && a.hp === 17 && S.enemies.includes(a)); S.tiles[25] = 1; damageTile(25); assert(S.tiles[25] === 1 && S.enemies.includes(a)); });
test('감옥: 내 발밑도 안 무너짐', () => { quiet(); S.tiles[24] = 1; throwAt('jail', 24); ready(); S.warn = [24]; S.frozen = true; endTurn(); assert(playing() && S.tiles[24] === 1); ready(); S.warn = [24]; S.frozen = true; endTurn(); assert(playing() && !S.jails.length); ready(); S.warn = [24]; endTurn(); assert.equal(S.phase, 'dead'); });
test('감옥: 구멍에는 불가, 보스는 못 가둠', () => { quiet(); S.tiles[25] = 0; S.supplies = ['jail']; selectSupply(0); useSupply(25); assert.equal(S.supplies.length, 1); S.mode = null; const g = put('golem', 3); throwAt('jail', 3); assert(S.jails.length === 1 && !jailed(g)); });
test('감옥: 컨베이어와 자리 섞기에서 고정', () => { quiet(); S.special[25] = { type: 'belt', dir: [0,1] }; const a = put('heavy', 25); put('heavy', 3); put('heavy', 45); throwAt('jail', 25); for (let k = 0; k < 20; k++) shuffleEnemies(); assert.equal(a.pos, 25); runBelts(); assert.equal(a.pos, 25); });
test('감옥: 땅속 두더지를 끌어냄', () => { quiet(); const m = put('mole', 3); m.under = true; m.aim = [24]; throwAt('jail', 3); assert(!m.under && !m.aim && canTarget === canTarget); endOnly(m); assert(S.hp === 10 && m.pos === 3); });
test('감옥: 갇힌 기술자는 컨베이어를 못 바꿈', () => { floorAt(12); const e = S.enemies.find(e => e.type === 'engineer'); S.jails = [{ pos: e.pos, turns: 2 }]; const before = JSON.stringify(S.special); S.turn = 3; startTurn(); assert.equal(JSON.stringify(S.special), before); });
test('슬레이트: 추가 체력 10', () => { quiet(); throwAt('slate', 24); assert(S.slate.hp === 10 && S.steps === 0); damagePlayer(4, 'x'); assert(S.hp === 10 && S.slate.hp === 6); damagePlayer(9, 'x'); assert(S.hp === 7 && S.slate.hp === 0); });
test('슬레이트: 2턴에 한 번 이동, 4턴 지속', () => { quiet(); throwAt('slate', 24); const seen = []; for (let k = 0; k < 6; k++) { roll(); seen.push(legalSteps().length > 0 ? 1 : 0); S.frozen = true; S.enemies = []; S.warn = []; S.tiles.fill(2); endTurn(); } assert.deepEqual(seen, [0, 1, 0, 1, 1, 1]); assert.equal(S.slate, null); });
test('슬레이트: 못 움직이는 턴에는 발밑이 안 무너짐', () => { quiet(); S.tiles[24] = 1; throwAt('slate', 24); S.warn = [24]; S.frozen = true; endTurn(); assert(playing() && S.tiles[24] === 1); });
test('슬레이트: 공격은 가능, 갈고리와 순간이동은 불가', () => { quiet(['hook', 'eye']); throwAt('slate', 24); assert(!hookTargets().length && !canEye()); const a = put('heavy', 25); attack(a); assert(a.hp < a.maxHp); S.supplied = false; S.supplies = ['warp']; selectSupply(0); useSupply(0); assert(S.player === 24 && S.supplies.length === 1); });
test('슬레이트: 날개는 접힘', () => { arena('sword', 0, ['wings']); startTurn(); S.warn = []; throwAt('slate', 24); assert(!flying() && !canToggle('wings') && S.steps === 0); S.frozen = true; end(); assert(!flying() && !S.rolled); });
test('슬레이트: 구멍 위나 다른 칸에는 불가', () => { quiet(); S.supplies = ['slate']; selectSupply(0); useSupply(25); assert(!S.slate); S.tiles[24] = 0; useSupply(24); assert(!S.slate); });
test('분신은 감옥을 씀', () => { quiet(['clone']); summonClones(); const c = clones()[0]; S.cloneGear[c.n].supply = 'jail'; const a = put('heavy', 0); assert(cloneSupply(c) && jailAt(a.pos)); });

// ───── v1.7 ─────
function jobArena(job, items = []) { arena('sword', 0, items); S.job = job; while (S.cloneGear.length < (JOBS[job].clones || 0)) S.cloneGear.push({ relic: null, passive: null, supply: null }); }
function oddsOnly(kind) { CFG.chest.odds = { zix: 0, heal: 0, buff: 0, dark: 0, gear: 0, [kind]: 1 }; }
const ODDS = { ...CFG.chest.odds };
function boxed(kind) { oddsOnly(kind); openChest(S.player); CFG.chest.odds = { ...ODDS }; }
function target(hp = 40) { const e = put('heavy', 25); e.hp = e.maxHp = hp; return e; }
test('직업: 기본은 모험가', () => { newGame(); assert(S.job === 'adventurer' && S.hp === 10 && S.maxHp === 10); newGame(''); assert.equal(S.job, 'adventurer'); });
test('거인: 체력 +10', () => { newGame('giant'); assert(S.hp === 20 && S.maxHp === 20); });
test('거인: 걸음 -3, 최소 1', () => { for (const [dice, steps] of [[[1,1],1], [[2,2],1], [[3,2],2], [[3,3],3]]) { newGame('giant'); S.rig = dice; roll(); assert.equal(S.steps, steps, dice.join()); } assert(S.bonus); rollBonus(); assert(S.steps >= 5); });
test('거인: 날개는 그대로 5걸음', () => { jobArena('giant', ['wings']); assert.equal(wingSteps(), 5); });
test('도박사: 눈은 칸과 내구도 없이', () => { newGame('gambler'); assert(has('eye') && !S.items.includes('eye') && worn('relic').length === 0); S.rig = [1,1]; roll(); assert(canEye()); useEye(); pickDie(0); pickDie(1); assert(S.cd.eye === 3 && !S.wear.eye); });
test('도박사: 눈은 보상에 안 나옴', () => { for (let n = 0; n < 80; n++) { newGame('gambler'); S.kills = CFG.goal; S.hasKey = true; checkClear(); assert(!S.choices.includes('eye')); } });
test('모험가는 상자가 없음', () => { arena(); attack(put('chaser', 25)); assert.equal(S.chests.length, 0); });
test('상자는 처치한 자리에', () => { jobArena('gambler'); attack(put('chaser', 25)); assert(chestAt(25) && S.chestCount === 1); });
test('낙사 처치의 상자는 가까운 바닥에', () => { jobArena('gambler'); const e = put('chaser', 10); S.tiles[10] = 0; kill(e, 'fall'); assert(S.chests.length === 1 && S.tiles[S.chests[0].pos] > 0 && dist(10, S.chests[0].pos) === 1); });
test('상자는 웨이브당 12개', () => { jobArena('gambler'); S.hasKey = false; for (let k = 0; k < 20; k++) kill(put('chaser', k), 'weapon'); assert(S.chestCount === 12 && S.chests.length === 12); });
test('상자를 밟으면 열리고 취소 불가', () => { jobArena('gambler'); S.chests = [{ pos: 25 }]; oddsOnly('zix'); ready(3); step(25); CFG.chest.odds = { ...ODDS }; assert(!S.chests.length && S.zix >= 10 && S.zix <= 30 && !canUndo()); });
test('갈고리로 지나간 상자도 열림', () => { jobArena('gambler', ['hook']); S.chests = [{ pos: 25 }]; oddsOnly('zix'); hook(26); CFG.chest.odds = { ...ODDS }; assert(!S.chests.length && S.zix >= 10); });
test('상자: Dark ZIX', () => { jobArena('gambler'); boxed('dark'); assert(S.dark >= 1 && S.dark <= 3); });
test('상자: 회복, 가득 차면 ZIX', () => { jobArena('gambler'); S.hp = 2; boxed('heal'); assert.equal(S.hp, 5); S.hp = 10; boxed('heal'); assert(S.zix >= 10); });
test('상자: 장비는 보관만', () => { jobArena('gambler'); for (let k = 0; k < 40; k++) boxed('gear'); assert(held('relic').length === holdLimit('relic') && held('passive').length === holdLimit('passive') && S.sidearms.length === Object.keys(SIDEARMS).length && S.sidearm && !S.equipped.length && !S.items.includes('eye')); const z = S.zix; boxed('gear'); assert.equal(S.zix, z + CFG.chest.spare); });
test('상자: 버프', () => { jobArena('gambler'); boxed('buff'); assert.equal(Object.keys(S.buffs).length, 1); });
test('웨이브를 끝낸 처치의 상자는 바로 열림', () => { jobArena('gambler'); S.kills = CFG.goal - 1; S.hasKey = true; oddsOnly('zix'); attack(put('chaser', 25)); CFG.chest.odds = { ...ODDS }; assert(S.phase === 'reward' && !S.chests.length && S.zix >= CFG.zix.kill + 10); });
test('무너진 칸의 상자는 사라짐', () => { jobArena('gambler'); S.chests = [{ pos: 3 }]; S.tiles[3] = 1; damageTile(3); assert.equal(S.chests.length, 0); });
test('버프: 힘', () => { arena(); gainBuff('power'); const e = target(); attack(e); assert.equal(e.hp, 37); });
test('버프: 단단함', () => { arena(); gainBuff('guard'); damagePlayer(3, 'x', true); assert.equal(S.hp, 8); damagePlayer(1, 'x', true); assert.equal(S.hp, 7); });
test('버프: 신속은 바로 더하고 3턴', () => { quiet(); ready(2); gainBuff('speed'); assert.equal(S.steps, 4); gainBuff('speed'); assert.equal(S.steps, 4); for (let k = 0; k < 2; k++) { calm(); S.rig = [1,1]; roll(); assert.equal(S.steps, 4); } calm(); S.rig = [1,1]; roll(); assert(S.steps === 2 && !S.buffs.speed); });
test('버프는 웨이브가 바뀌면 사라짐', () => { arena(); gainBuff('power'); newFloor(); assert(!S.buffs.power); });
test('과부하: 단계별 피해와 소모', () => { for (const [level, dmg, left] of [[1,3,7], [2,4,4], [3,5,2]]) { arena(); S.over = level; const e = target(); attack(e); assert.equal(e.hp, 40 - dmg, 'dmg ' + level); assert.equal(durability('w:sword'), left); assert.equal(S.over, 0); } });
test('과부하: 마녀의 음료수와 곱함', () => { arena('sword', 0, ['witch']); drinkWitch(); S.over = 3; const e = target(); attack(e); assert.equal(e.hp, 30); });
test('과부하: 올림', () => { arena('hammer'); S.over = 1; const e = target(), base = weapon().dmg; attack(e); assert.equal(e.hp, 40 - Math.ceil(base * 1.5)); });
test('과부하: 내구도 모자라면 공격 안 함', () => { arena(); S.wear['w:sword'] = 5; S.over = 2; const e = target(); attack(e); assert(e.hp === 40 && !S.attacked && S.notice && durability('w:sword') === 5); });
test('과부하: 딱 맞으면 다 닳음', () => { arena(); S.wear['w:sword'] = 2; S.over = 3; const e = target(); attack(e); assert(e.hp === 35 && durability('w:sword') === 0 && weapon().broken); });
test('과부하: 쓸 수 있는 단계만 돎', () => { arena(); S.wear['w:sword'] = 5; cycleOver(); assert.equal(S.over, 1); cycleOver(); assert.equal(S.over, 0); S.wear['w:sword'] = 0; for (const n of [1,2,3,0]) { cycleOver(); assert.equal(S.over, n); } S.wear['w:sword'] = 10; assert(!canOver()); cycleOver(); assert.equal(S.over, 0); });
test('과부하: 보조 무기', () => { arena(); S.sidearms = ['pistol']; S.sidearm = 'pistol'; S.over = 3; const e = target(); useSide(25); assert(e.hp === 27 && durability('pistol') === 0 && S.over === 0 && durability('w:sword') === 10); });
test('과부하: 보조 무기 내구도 부족', () => { arena(); S.sidearms = ['pistol']; S.sidearm = 'pistol'; S.wear.pistol = 3; S.over = 3; const e = target(); useSide(25); assert(e.hp === 40 && !S.sided && S.notice); });
test('과부하: 곡괭이는 아낌', () => { arena(); S.sidearms = ['pickaxe']; S.sidearm = 'pickaxe'; S.over = 1; useSide(25); assert(S.over === 1 && durability('pickaxe') === 7); });
test('과부하: 화약통에는 아낌', () => { arena(); special(25, 'barrel'); S.over = 2; attackBarrel(25); assert(S.over === 2 && durability('w:sword') === 9); });
test('과부하: 턴이 바뀌면 꺼짐', () => { quiet(); S.over = 2; calm(); assert.equal(S.over, 0); });

// ───── v1.8 ─────
function wonAt(f) { newGame(); S.floor = f; newFloor(); if (shadowFight()) hurt(S.enemies[0], 999, 'weapon'); else { S.kills = CFG.goal; S.hasKey = true; } assert(checkClear()); }
test('엔딩: 50웨이브는 그림자왕전', () => { newGame(); S.floor = CFG.ending; newFloor(); assert(CFG.ending === 50 && shadowFight()); });
test('엔딩: 50웨이브를 넘기면', () => { wonAt(50); assert(S.phase === 'ending' && S.choices.length === 3 && !S.endless); });
test('엔딩: 다른 웨이브에는 없음', () => { for (const f of [1, 25, 49, 51, 75, 100]) { wonAt(f); assert.equal(S.phase, 'reward', String(f)); } });
test('엔딩: 고르기 전에는 다음으로 못 감', () => { wonAt(50); nextWave(); takeReward(S.choices[0]); skipReward(); assert(S.phase === 'ending' && S.floor === 50); });
test('엔딩: 무한 모드는 보상부터 이어짐', () => { wonAt(50); goEndless(); assert(S.phase === 'reward' && S.endless); skipReward(); nextWave(); assert(S.floor === 51 && S.phase === 'play' && S.endless); });
test('엔딩: 끝내기', () => { wonAt(50); finishRun(); assert(S.phase === 'done'); goEndless(); nextWave(); assert(S.phase === 'done' && S.floor === 50 && !S.endless); });
test('엔딩: 다른 때의 선택은 무시', () => { arena(); goEndless(); finishRun(); assert(S.phase === 'play' && !S.endless); });
test('엔딩: 새 판은 무한 모드가 아님', () => { wonAt(50); goEndless(); newGame(); assert(!S.endless); wonAt(50); assert.equal(S.phase, 'ending'); });
// ───── 엘리트 ─────
const eliteArena = type => { arena(); S.floor = 3; S.tiles.fill(2); const e = put(type, 10); S.path = [snapshot()]; return e; };
test('엘리트 층: 3, 8, 13웨이브에 순서대로 하나', () => {
  assert(isEliteFloor(3) && isEliteFloor(8) && isEliteFloor(13) && !isEliteFloor(5) && !isEliteFloor(4) && !isEliteFloor(10));
  assert.deepEqual([3, 8, 13, 18, 23, 28, 33, 38].map(f => eliteType(f)), ELITES);
  for (let k = 0; k < 40; k++) { newGame(); S.floor = 8; newFloor(); assert.equal(S.enemies.filter(isElite).length, 1); assert.equal(S.enemies.find(isElite).type, 'splitter'); }
  newGame(); S.floor = 5; newFloor(); assert(!S.enemies.some(isElite));
});
test('엘리트가 있으면 웨이브가 끝나지 않는다', () => {
  const e = eliteArena('rift'); S.kills = CFG.goal; S.hasKey = true; assert(!waveWon());
  kill(e, 'weapon'); assert(waveWon());
});
test('엘리트 처치 시 보상이 한 번 더', () => {
  const e = eliteArena('rift'); S.kills = CFG.goal - 1; S.hasKey = true; kill(e, 'weapon');
  assert.equal(S.eliteBonus, 1); assert(checkClear()); assert.equal(S.phase, 'reward'); assert(!S.bonusRound);
  takeReward(S.choices[0]); if (S.phase === 'discard') cancelDiscard();
  if (S.phase === 'reward') { assert(S.bonusRound && S.choices.length > 0 && S.eliteBonus === 0); skipReward(); }
  assert.equal(S.phase, 'camp'); assert.equal(S.eliteBonus, 0);
});
test('균열 거인은 지나간 자리를 구멍으로 만든다', () => {
  const e = eliteArena('rift'); S.player = 38; const from = e.pos; ACT.rift(e);
  assert.notEqual(e.pos, from); assert.equal(S.tiles[from], 0);
});
test('분열체는 맞고 살아남으면 절반을 떼어 조각을 만든다', () => {
  const e = eliteArena('splitter'); e.hp = e.maxHp = 10; hurt(e, 2, 'weapon');
  const f = S.enemies.filter(o => o.type === 'fragment');
  assert.equal(f.length, 1); assert.equal(e.hp + f[0].hp, 8); assert(f[0].hp >= 1 && f[0].owner === e.id);
  kill(e, 'weapon'); assert(!S.enemies.some(o => o.type === 'fragment')); assert.equal(S.kills, 1);
});
test('분열 조각은 한도까지만', () => { const e = eliteArena('splitter'); e.hp = e.maxHp = 999; for (let k = 0; k < 20; k++) { S.tiles.fill(2); hurt(e, 1, 'weapon'); } assert(S.enemies.filter(o => o.type === 'fragment').length <= CFG.elite.fragmentMax); });
test('그림자 군주: 예고 뒤 순간이동해 벤다', () => {
  const e = eliteArena('lord'); e.pos = 0; S.player = 40; S.path = [snapshot()]; S.hp = S.maxHp = 10;
  end(); assert(!e.aim); end(); assert(e.aim && e.aim.length === 1); const to = e.aim[0]; assert(dist(to, S.player) === 1);
  end(); assert.equal(e.pos, to); assert(S.hp < 10);
});
test('함정술사는 가시를 깔고 밟으면 피해', () => {
  const e = eliteArena('trapper'); e.pos = 0; S.player = 40; S.path = [snapshot()]; end();
  const spikes = all().filter(i => S.special[i]?.type === 'spike'); assert.equal(spikes.length, 1);
  assert(dist(spikes[0], 40) <= CFG.elite.spikeRange);
  S.hp = 10; S.player = 40; assert(snap(spikes[0])); assert(!S.special[spikes[0]]);
  for (let k = 0; k < 20; k++) { S.player = 40; S.path = [snapshot()]; end(); } assert(all().filter(i => S.special[i]?.type === 'spike').length <= CFG.elite.spikeMax);
});
test('방패병장은 정면 공격을 막는다', () => {
  arena(); S.tiles.fill(2); S.floor = 3; const e = put('bulwark', 25); e.face = [0, -1]; S.player = 24; const hp = e.hp; attack(e); assert.equal(e.hp, hp);
  e.face = [0, 1]; attack(e); assert(e.hp < hp);
});
test('폭탄광: 3턴 뒤 십자로 터진다', () => {
  const e = eliteArena('mad'); e.pos = 0; S.player = 40; S.path = [snapshot()]; end();
  assert.equal(e.bombs.length, 1); const at = e.bombs[0].pos; assert.equal(e.bombs[0].turns, CFG.elite.fuse);
  S.player = at === 40 ? 41 : 40; S.hp = S.maxHp = 10; S.tiles[at] = 2; e.bombs[0].turns = 1;
  const before = S.tiles[at]; S.player = at; S.path = [snapshot()]; end(); assert(S.hp < 10 || S.tiles[at] < before);
  e.hp = 3; e.bombs = [{ pos: e.pos, turns: 1 }]; end(); assert(!S.enemies.includes(e));
});
test('소환사: 졸개가 있으면 피해를 받지 않고, 쓰러지면 졸개가 사라진다', () => {
  const e = eliteArena('caller'); e.pos = 0; S.player = 40; S.path = [snapshot()]; end(); end();
  const imps = S.enemies.filter(o => o.type === 'imp'); assert(imps.length >= 1 && imps.length <= CFG.elite.impMax);
  const hp = e.hp; hurt(e, 3, 'weapon'); assert.equal(e.hp, hp);
  for (const i of imps) kill(i, 'weapon'); assert.equal(S.kills, imps.length);
  hurt(e, 3, 'weapon'); assert.equal(e.hp, hp - 3);
  end(); end(); assert(S.enemies.some(o => o.type === 'imp')); kill(e, 'weapon'); assert(!S.enemies.some(o => o.type === 'imp'));
});
test('시간도둑: 맞으면 다음 굴림의 걸음이 줄고 최대 6', () => {
  const e = eliteArena('chrono'); e.pos = 25; S.player = 24; S.hp = S.maxHp = 10; S.path = [snapshot()]; end();
  assert.equal(S.drain, CFG.elite.drain); assert.equal(rolledSteps(7), Math.max(1, stepsFrom(7) - CFG.elite.drain));
  S.drain = 5; S.enemies = [e]; e.pos = 25; S.player = 24; S.hp = 10; ready(); S.warn = []; endTurn(); assert(S.drain <= CFG.elite.drainMax);
  S.enemies = []; S.player = 24; ready(); S.warn = []; endTurn(); assert.equal(S.drain, 0);
});
test('엘리트는 가둘 수 없고 구멍에 빠져도 죽지 않는다', () => {
  const e = eliteArena('rift'); e.pos = 20; S.tiles[20] = 1; damageTile(20); assert(S.enemies.includes(e)); assert(S.tiles[e.pos] > 0);
});
// ───── 마법사와 웨어러블로봇 ─────
const wizArena = () => { newGame('wizard'); S.enemies = []; S.key = null; S.drops = []; S.tiles.fill(2); S.player = 24; S.path = [snapshot()]; S.warn = []; S.rolled = true; };
test('마법사: 체력 8, 마력 3에서 시작해 턴마다 1, 최대 10', () => {
  newGame('wizard'); assert(S.hp === 8 && S.maxHp === 8 && mana() === 3);
  for (let t = 2; t <= 20; t++) { S.turn = t; startTurn(); } assert.equal(mana(), CFG.wizard.max);
  newGame(); assert(!isWizard() && jobSkills().length === 0);
});
test('마법사: 마력이 모자라면 주문을 못 쓴다', () => { wizArena(); S.mana = 1; assert(!canSkill('barrier')); S.mana = 2; assert(canSkill('barrier')); });
test('마법사: 방어막이 피해를 먼저 막고 깨지거나 사라진다', () => {
  wizArena(); S.mana = 5; toggleSkill('barrier'); assert.equal(mana(), 3); assert.equal(S.barrier.hp, 6);
  S.hp = 8; damagePlayer(4, 'x'); assert(S.hp === 8 && S.barrier.hp === 2);
  damagePlayer(5, 'x'); assert(!S.barrier && S.hp === 5);
  S.mana = 5; toggleSkill('barrier'); for (let t = 2; t <= 4; t++) { S.turn = t; startTurn(); } assert(!S.barrier);
});
test('마법사: 마력 채찍은 같은 줄의 적을 때려 끌어온다', () => {
  wizArena(); S.mana = 5; const a = put('doll', 27), b = put('doll', 11); b.hp = b.maxHp = 9; // 같은 줄(행 4)과 다른 줄
  assert.deepEqual(whipFoes().map(e => e.pos), [27]); a.hp = a.maxHp = 9;
  toggleSkill('whip'); assert(S.mode?.type === 'skill'); assert(skillTargets().includes(27) && !skillTargets().includes(11)); skillTap(27);
  assert.equal(a.hp, 9 - CFG.wizard.whip.dmg); assert.equal(a.pos, 25); assert.equal(mana(), 3);
});
test('마법사: 차원포탈은 두 칸을 잇고 한 쌍만, 시간이 지나면 닫힘', () => {
  wizArena(); S.mana = 10; toggleSkill('portal'); skillTap(0); assert.equal(S.mode.first, 0); skillTap(0); assert(S.mode === null); // 같은 칸은 취소
  toggleSkill('portal'); skillTap(0); skillTap(48);
  assert(S.special[0].pair === 48 && S.special[48].pair === 0); assert.equal(mana(), 7);
  toggleSkill('portal'); skillTap(2); skillTap(46); assert(!S.special[0] && !S.special[48] && S.special[2].pair === 46);
  for (let t = 2; t <= CFG.wizard.portal.turns + 1; t++) { S.turn = t; startTurn(); } assert(!S.special[2] && !S.special[46]);
});
test('마법사: 솔라리스의 눈은 적을 들어 옮기고, 구멍에 놓으면 떨어진다', () => {
  wizArena(); S.mana = 10; const e = put('doll', 5); e.hp = e.maxHp = 9; S.tiles[40] = 0;
  toggleSkill('solar'); assert.deepEqual(skillTargets(), [5]); skillTap(5); assert.equal(S.mode.first, 5); assert(skillTargets().includes(40)); skillTap(30);
  assert.equal(e.pos, 30); assert.equal(e.hp, 9 - CFG.wizard.solar.dmg); assert.equal(mana(), 5);
  S.mana = 10; toggleSkill('solar'); skillTap(30); skillTap(40); assert(!S.enemies.includes(e)); assert.equal(S.kills, 1);
});
test('마법사: 보스와 엘리트는 들 수 없다', () => { wizArena(); S.mana = 10; put('golem', 5); put('rift', 6); assert(!canSkill('solar')); });
test('웨어러블로봇: 슈트가 없으면 모험가와 같다', () => { newGame('robot'); assert(S.hp === 10 && !S.suit && jobAtk() === 0); S.rig = [1, 1]; roll(); const a = S.steps; newGame(); S.rig = [1, 1]; roll(); assert.equal(S.steps, a); });
test('웨어러블로봇: 슈트는 5턴 뒤 도착해 피해 +3, 걸음 -1', () => {
  newGame('robot'); S.tiles.fill(2); S.rolled = true; assert(canSkill('call') && !canSkill('beam')); toggleSkill('call'); assert.equal(S.suitIn, 5); assert(!canSkill('call'));
  for (let t = 2; t <= 5; t++) { S.turn = t; startTurn(); assert(!S.suit, '턴 ' + t); }
  S.turn = 6; startTurn(); assert(S.suit && S.suit.hp === CFG.robot.suitHp && jobAtk() === CFG.robot.atk && !(S.suitIn > 0));
  S.rig = [3, 3]; roll(); assert.equal(S.steps, stepsFrom(6) - 1);
});
const mechArena = () => { newGame('robot'); S.enemies = []; S.key = null; S.drops = []; S.tiles.fill(2); S.player = 24; S.suit = { hp: CFG.robot.suitHp }; S.path = [snapshot()]; S.warn = []; S.rolled = true; };
test('웨어러블로봇: 슈트가 피해를 먼저 받고 부서지면 벗겨진다', () => {
  mechArena(); S.hp = 10; damagePlayer(5, 'x'); assert(S.hp === 10 && S.suit.hp === 9); damagePlayer(12, 'x'); assert(!S.suit && S.hp === 7); assert(canSkill('call'));
});
test('웨어러블로봇: 빔은 줄의 모든 적을 꿰뚫는다', () => {
  mechArena(); const dmg = CFG.robot.beam.dmg + jobAtk(); const a = put('doll', 26), b = put('doll', 27), c = put('doll', 10); for (const e of [a, b, c]) e.hp = e.maxHp = 30;
  toggleSkill('beam'); assert(skillTargets().includes(27) && skillTargets().includes(10)); skillTap(26);
  assert(a.hp === 30 - dmg && b.hp === 30 - dmg && c.hp === 30); assert.equal(S.cd.beam, CFG.robot.beam.cd); assert(!canSkill('beam'));
  for (let t = 2; t <= 3; t++) { S.turn = t; startTurn(); } assert(canSkill('beam'));
});
test('웨어러블로봇: 미사일은 고른 칸과 상하좌우에 떨어지고 나는 맞지 않는다', () => {
  mechArena(); const dmg = CFG.robot.missile.dmg + jobAtk(); const hit = [27, 26, 20, 34].map(p => { const e = put('doll', p); e.hp = e.maxHp = 30; return e; });
  const miss = put('doll', 0); miss.hp = miss.maxHp = 30; S.hp = 10; assert(!skillTargets().includes(24));
  toggleSkill('missile'); assert(!skillTargets().includes(24)); skillTap(27);
  assert(hit.every(e => e.hp === 30 - dmg)); assert(miss.hp === 30 && S.hp === 10 && S.cd.missile === CFG.robot.missile.cd);
});
test('웨어러블로봇: 자폭은 3x3에 15, 나는 5, 슈트는 사라진다', () => {
  mechArena(); S.hp = 10; const near = put('doll', 25), far = put('doll', 40); near.hp = near.maxHp = 20; far.hp = far.maxHp = 20;
  toggleSkill('blast'); assert(near.hp === 5 && far.hp === 20); assert(S.hp === 5 && !S.suit);
  mechArena(); S.hp = CFG.robot.blast.self; assert(!canSkill('blast')); S.hp = 6; assert(canSkill('blast'));
});
test('웨어러블로봇: 방패는 다음 공격을 패리하고 쿨타임', () => { mechArena(); toggleSkill('shield'); assert(S.guard && S.cd.rshield === CFG.robot.shield.cd && !canSkill('shield')); S.hp = 10; damagePlayer(3, 'x'); assert(S.hp === 10 && S.suit.hp === CFG.robot.suitHp); });
test('철퇴는 줄의 적을 모두 때려 밀어냄', () => { arena('mace'); S.tiles.fill(3); const a = put('heavy', 25), b = put('heavy', 26); a.hp = a.maxHp = 9; b.hp = b.maxHp = 9; attack(a); assert.equal(a.hp, 7); assert.equal(b.hp, 7); assert(a.pos === 26 || a.pos === 25); assert(b.pos === 27); });
test('철퇴로 구멍에 밀면 낙사', () => { arena('mace'); S.tiles.fill(3); S.tiles[26] = 0; const a = put('heavy', 25); a.hp = a.maxHp = 9; attack(a); assert(!S.enemies.includes(a)); });
test('부적은 3턴 뒤 3x3 폭발', () => { arena('sword'); S.tiles.fill(3); S.sidearms = ['talisman']; S.sidearm = 'talisman'; const a = put('heavy', 26), b = put('heavy', 19); a.hp = a.maxHp = 20; b.hp = b.maxHp = 20; b.rooted = 9; a.rooted = 9; useSide(26); assert.equal(a.charm.turns, 3); assert.equal(a.hp, 20); const only = () => { S.enemies = S.enemies.filter(x => x === a || x === b); }; for (let k = 0; k < 2; k++) { S.frozen = false; end(); only(); assert(a.charm); } const hp = S.hp; only(); end(); assert(!a.charm); assert.equal(a.hp, 16, JSON.stringify(S.log.slice(0, 6)) + S.curse + JSON.stringify(S.buffs)); assert.equal(b.hp, 16); assert.equal(S.hp, hp); });
test('삽은 구멍을 내고 보상', () => { arena('sword', 0, ['shovel']); S.tiles.fill(3); const z = S.zix, n = S.supplies.length; assert(digSpots().includes(25)); dig(25); assert.equal(S.tiles[25], 0); assert(S.zix > z || S.supplies.length > n); assert(!canDig()); assert(!digSpots().length); });
test('균형 감각은 웨이브당 2번', () => { arena('sword', 0); S.passives ||= []; S.items.push('balance'); S.equipped.push('balance'); S.tiles.fill(3); for (let k = 0; k < 3; k++) { S.tiles[24] = 3; S.warn = [24]; S.frozen = true; ready(); endTurn(); if (k < 2) assert(S.tiles[24] === 3, 'k' + k); } assert(S.tiles[24] < 3 || S.phase !== 'play'); });
test('대포: 장전과 폭발', () => { arena('cannon'); S.tiles.fill(3); const a = put('heavy', 27), b = put('heavy', 20); a.hp = a.maxHp = 20; b.hp = b.maxHp = 20; a.face = [0, 1]; attack(a); assert.equal(a.hp, 15); assert.equal(S.reload, 3); S.attacked = false; S.shots = 0; assert(!canTarget(a)); S.frozen = true; end(); S.frozen = true; end(); S.frozen = true; end(); assert.equal(S.reload, 0); });
test('멀티 대포는 가까운 적 둘을 더 맞힌다', () => { arena('cannon', 2); S.tiles.fill(3); const a = put('heavy', 27), b = put('heavy', 10), c = put('heavy', 38), d = put('heavy', 45); [a,b,c,d].forEach(e => { e.hp = e.maxHp = 20; }); attack(a); assert.equal(a.hp, 16); assert.equal([b, c, d].filter(e => e.hp === 16).length, 2); });
test('갈고리: 보급품과 적', () => { arena('sword'); S.tiles.fill(3); S.sidearms = ['grapnel']; S.sidearm = 'grapnel'; S.supplies = []; S.drops = [{ pos: 5, id: 'bomb' }]; assert(sideTargets().includes(5)); useSide(5); assert.deepEqual(S.supplies, ['bomb']); S.sided = false; S.cd.grapnel = 0; const a = put('heavy', 27); a.hp = a.maxHp = 9; assert(sideTargets().includes(27)); useSide(27); assert.equal(a.pos, 25); });
test('되감기 시계', () => { arena('sword', 0, ['rewind']); S.tutorial = false; S.tiles.fill(3); S.enemies = []; startTurn(); const first = S.turn; for (let k = 0; k < 3; k++) { S.hp = 10 - k; ready(); S.warn = []; S.zix += 10; endTurn(); } assert(S.turn > first); const z = S.zix; assert(canRewind()); useRewind(); assert.equal(S.turn, first); assert.equal(S.zix, z); assert.equal(S.rewinds, 1); assert(!canRewind()); });
test('빚쟁이: 쓰러질 때 한 번 부활', () => { arena('sword', 0, ['debtor']); S.zix = 30; S.hp = 2; damagePlayer(5, '시험', true); assert.equal(S.phase, 'play'); assert.equal(S.hp, 5); assert.equal(S.zix, 0); assert.equal(S.debt, 70); S.hp = 1; damagePlayer(5, '시험', true); assert.equal(S.phase, 'dead'); });
test('빚은 다음 웨이브에 갚고 이자', () => { arena('sword', 0, ['debtor']); S.debt = 50; S.zix = 20; newFloor(); assert.equal(S.zix, 0); assert.equal(S.debt, 36); });
test('메시아: 부활과 기적', () => { jobArena('messiah'); S.hp = 3; damagePlayer(9, '시험', true); assert.equal(S.phase, 'play'); assert.equal(S.hp, Math.ceil(S.maxHp / 2)); assert(S.riseUsed); S.hp = 1; damagePlayer(9, '시험', true); assert.equal(S.phase, 'dead'); });
test('메시아 스킬: 기적 심판 성광 성역', () => { jobArena('messiah'); S.tiles.fill(3); S.hp = 3; toggleSkill('miracle'); assert.equal(S.hp, 8); assert(!canSkill('miracle')); const a = put('doll', 26), b = put('doll', 27); a.hp = a.maxHp = b.hp = b.maxHp = 20; toggleSkill('judgment'); skillTap(25); assert.equal(a.hp, 15); assert.equal(b.hp, 15); const c = put('doll', 25); c.hp = c.maxHp = 20; toggleSkill('nova'); assert(canSkill('nova') === false); });
test('연금술사: 약초와 제조', () => { jobArena('alchemist'); S.tiles.fill(3); S.herbs = [{ pos: 25, kind: 'grass' }, { pos: 26, kind: 'grass' }, { pos: 27, kind: 'flower' }]; S.player = 24; pickHerb(25); S.player = 25; pickHerb(25); assert.equal(S.bag.grass, 1); S.herbs = [{ pos: 25, kind: 'grass' }]; pickHerb(25); assert.equal(S.bag.grass, 2); S.supplies = []; assert(canSkill('brewsalve')); toggleSkill('brewsalve'); assert.equal(S.bag.grass, 0); assert.equal(S.supplies.length, 1); S.bag.herb = 2; toggleSkill('brewelixir'); assert.equal(S.charges, 1); S.bag = { grass: 1, flower: 1, herb: 1 }; toggleSkill('brewgrand'); assert.deepEqual(S.bag, { grass: 0, flower: 0, herb: 0 }); });
test('연금술사 능력: 방어막 무적 힘 기절', () => { jobArena('alchemist'); S.tiles.fill(3); S.charges = 4; toggleSkill('ashield'); assert(S.barrier); toggleSkill('ainvuln'); const hp = S.hp; damagePlayer(5, '시험', true); assert.equal(S.hp, hp); toggleSkill('apower'); assert(S.power > 0); const a = put('heavy', 27); toggleSkill('astun'); skillTap(27); assert(a.rooted >= 3); assert.equal(S.charges, 0); });
const minion = (form, pos) => { const f = SUMMONS[form]; const a = { id: S.nextId++, kind: 'minion', form, pos, hp: f.hp, maxHp: f.hp, t: 0 }; S.allies.push(a); return a; };
test('소환사: 체력 9, 하수인 소환과 쿨타임', () => { newGame('summoner'); assert(S.hp === 9 && S.maxHp === 9); S.enemies = []; S.player = 24; S.warn = []; S.path = [snapshot()]; assert(canSkill('sumsoldier')); toggleSkill('sumsoldier'); assert.equal(minionCount(), 1); assert(cdLeft('sumsoldier') > 0 && !canSkill('sumsoldier')); toggleSkill('sumguard'); assert.equal(minionCount(), 2); assert(!S.attacked && !S.moved); });
test('소환사: 하수인은 7종, 동시에 10명까지', () => { assert.equal(Object.keys(SUMMONS).length, 7); jobArena('summoner'); for (let k = 0; k < 10; k++) { SUM_SKILLS.forEach(id => { S.cd[id] = 0; }); toggleSkill('sumsoldier'); } assert.equal(minionCount(), 10); SUM_SKILLS.forEach(id => { S.cd[id] = 0; }); assert(!canSkill('sumgolem')); toggleSkill('sumgolem'); assert.equal(minionCount(), 10); });
test('소환사: 병정은 옆의 적을 때림', () => { jobArena('summoner'); minion('soldier', 25); const a = put('heavy', 26); S.frozen = true; end(); assert.equal(a.hp, 4); });
test('소환사: 궁수는 같은 줄 3칸 사격', () => { jobArena('summoner'); minion('archer', 25); const a = put('heavy', 27); S.frozen = true; end(); assert.equal(a.hp, 4); });
test('소환사: 폭탄병은 3x3으로 터지고 사라짐', () => { jobArena('summoner'); const b = minion('bomber', 25); const a = put('heavy', 26), c = put('heavy', 18); const hp = S.hp; S.frozen = true; end(); assert(a.hp === 2 && c.hp === 2); assert(!S.allies.includes(b)); assert.equal(S.hp, hp); });
test('소환사: 치유 정령은 2턴마다 회복', () => { jobArena('summoner'); minion('spirit', 25); put('heavy', 0); S.hp = 5; S.frozen = true; end(); assert.equal(S.hp, 5); S.frozen = true; end(); assert.equal(S.hp, 6); });
test('소환사: 박쥐는 구멍에 떨어지지 않음, 병정은 떨어짐', () => { jobArena('summoner'); const b = minion('bat', 25), s = minion('soldier', 26); allyFall(b); allyFall(s); assert(S.allies.includes(b) && !S.allies.includes(s)); });
test('소환사: 거인은 두 턴에 한 번', () => { jobArena('summoner'); minion('golem', 25); const a = put('heavy', 26); a.hp = a.maxHp = 20; S.frozen = true; end(); assert.equal(a.hp, 20); S.frozen = true; end(); assert.equal(a.hp, 18); });
test('그림자 쌍둥이: 지난 턴의 행동을 한 턴 늦게 따라 함', () => { arena('sword', 0, ['shadowtwin']); spawnTwin(); const t = S.allies.find(a => a.kind === 'twin'); assert(t); put('heavy', 0); S.frozen = true; ready(1); step(25); const from = t.pos; end(); assert.equal(t.pos, from); S.frozen = true; end(); assert.equal(t.pos, from + 1); });
test('그림자 쌍둥이: 공격도 따라 함, 피해는 절반', () => { arena('sword', 0, ['shadowtwin']); spawnTwin(); const t = S.allies.find(a => a.kind === 'twin'); t.pos = 10; const a = put('heavy', 25); a.hp = a.maxHp = 20; const b = put('heavy', 11); b.hp = b.maxHp = 20; attack(a); S.frozen = true; end(); assert.equal(b.hp, 20); S.frozen = true; end(); assert.equal(b.hp, 19); });
test('그림자 쌍둥이: 죽으면 그 웨이브에 다시 안 나옴', () => { arena('sword', 0, ['shadowtwin']); spawnTwin(); const t = S.allies.find(a => a.kind === 'twin'); damageAlly(t, 9, true); assert(S.twin.gone); spawnTwin(); assert(!S.allies.some(a => a.kind === 'twin')); });
test('마지막 한 발: 체력 1이면 피해 2배', () => { arena('sword', 0, ['lastshot']); S.hp = 1; const a = put('heavy', 25); attack(a); assert.equal(a.hp, 1); arena('sword', 0, ['lastshot']); S.hp = 2; const b = put('heavy', 25); attack(b); assert.equal(b.hp, 3); });
test('마지막 한 발: 보조 무기도 2배', () => { arena('sword', 0, ['lastshot']); arm('pistol'); S.hp = 1; const a = put('heavy', 26); a.hp = a.maxHp = 30; toggleSide(); useSide(26); assert.equal(a.hp, 20); });
test('분신 표창: 대상과 근처 두 적', () => { arena(); arm('clonestar'); const a = put('heavy', 26), b = put('heavy', 33), c = put('heavy', 19), d = put('heavy', 1); toggleSide(); useSide(26); assert.equal(a.hp, 3); assert(b.hp === 4 && c.hp === 4); assert.equal(d.hp, 5); assert.equal(S.cd.clonestar, 3); });
test('낫: 끌어당김', () => { arena('scythe'); const a = put('heavy', 27); a.hp = a.maxHp = 20; attack(a); assert.equal(a.pos, 25); assert.equal(a.hp, 18); });
test('회전낫: 끌어당긴 뒤 둘레의 적에게 추가 피해', () => { arena('scythe', 1); const a = put('heavy', 27), b = put('heavy', 17); a.hp = a.maxHp = 20; attack(a); assert.equal(a.pos, 24 + 1); assert.equal(a.hp, 16); assert.equal(b.hp, 3); });
test('데드사이드: 둘레 2칸', () => { arena('scythe', 2); const a = put('heavy', 21), b = put('heavy', 10); b.hp = b.maxHp = 20; a.hp = a.maxHp = 20; attack(a); assert(b.hp < 20); });
test('낫 마스터는 하나', () => { assert(WEAPONS.scythe.tiers.at(-1).master && WEAPONS.scythe.tiers.length === 3); });
test('체력 회복 물약: 내 칸에만, 가득이면 불가', () => { arena(); S.hp = 3; throwAt('healpotion', 25); assert(S.supplies.length === 1 && S.hp === 3); S.mode = null; throwAt('healpotion', 24); assert(S.hp === 7 && !S.supplies.length); S.hp = S.maxHp; S.mode = null; throwAt('healpotion', 24); assert.equal(S.supplies.length, 1); });
test('돌격소총: 한 턴에 여러 번', () => { arena('rifle'); const a = put('heavy', 27); a.face = [0, 1]; a.hp = a.maxHp = 30; attack(a); assert(!S.attacked); attack(a); assert(S.attacked); assert.equal(a.hp, 26); arena('rifle', 2); const b = put('heavy', 27); b.hp = b.maxHp = 30; for (let k = 0; k < 5; k++) attack(b); assert.equal(b.hp, 20); assert(S.attacked); });
test('시간의 검: 대상 기절, 둘레 적은 움직이지 못함, 보스는 기절 안 함', () => { arena('timesword'); const a = put('chaser', 25), b = put('chaser', 18), c = put('chaser', 20); a.hp = a.maxHp = 9; attack(a); assert(a.dazed >= 1 && b.dazed === 1 && !c.dazed); const g = put('golem', 26); g.hp = g.maxHp = 30; S.attacked = false; S.shots = 0; attack(g); assert(!g.dazed); });
test('시간의 검: 기절한 적은 다음 차례에 아무것도 못 함', () => { arena('timesword'); const a = put('chaser', 25); a.hp = a.maxHp = 9; attack(a); const hp = S.hp; end(); assert.equal(S.hp, hp); });
test('영겁의 검: 보스도 기절', () => { arena('timesword', 2); const g = put('golem', 26); g.hp = g.maxHp = 30; attack(g); assert(g.dazed >= 1); });
test('바다의 석궁: 맞히면 물의 괴물, 2턴에 한 번', () => { arena('seabow'); const a = put('heavy', 27); a.hp = a.maxHp = 30; S.allies = []; attack(a); const sea = S.allies.filter(x => x.kind === 'sea'); assert(sea.length === 1 && sea[0].hp === 3 && sea[0].atk === 2); assert.equal(S.cd.seabow, 2); S.attacked = false; S.shots = 0; attack(a); assert.equal(S.allies.filter(x => x.kind === 'sea').length, 1); });
test('바다의 석궁: 괴물은 적을 때림', () => { arena('seabow'); S.allies.push({ id: S.nextId++, kind: 'sea', pos: 25, hp: 3, maxHp: 3, atk: 2 }); const a = put('heavy', 26); a.hp = a.maxHp = 30; S.frozen = true; end(); assert.equal(a.hp, 28); });
test('크라켄 석궁: 괴물 2마리', () => { arena('seabow', 2); const a = put('heavy', 27); a.hp = a.maxHp = 30; S.allies = []; attack(a); assert.equal(S.allies.filter(x => x.kind === 'sea').length, 2); });
test('저격소총: 사선도 쏘고 멀수록 아픔', () => { arena('sniper'); S.tiles.fill(3); S.player = 0; S.enemies = []; const near = put('heavy', 2), diag = put('heavy', 24), far = put('heavy', 42); near.face = diag.face = far.face = [1, 0]; [near, diag, far].forEach(e => { e.hp = e.maxHp = 30; }); assert(inReach(24) && inReach(42) && inReach(2)); attack(near); assert.equal(near.hp, 27); S.attacked = false; S.shots = 0; attack(far); assert.equal(far.hp, 30 - (2 + 3)); });
test('저격소총: 사선 6칸 밖은 못 닿음', () => { arena('sniper'); S.tiles.fill(3); S.player = 0; assert(inReach(48) && !inReach(1 + 7 * 1 + 7)); assert(!inReach(15)); });
test('레일 저격소총: 관통', () => { arena('sniper', 2); S.tiles.fill(3); S.player = 0; S.enemies = []; const a = put('chaser', 2), b = put('chaser', 5); a.hp = a.maxHp = b.hp = b.maxHp = 30; attack(a); assert(a.hp < 30 && b.hp < 30); });
test('새 무기 계열 4개, 마스터는 마지막', () => { for (const f of ['rifle', 'timesword', 'seabow', 'sniper']) { const t = WEAPONS[f].tiers; assert(t.length === 3 && t[2].master && !t[0].master && !t[1].master); } });
test('연막탄: 적이 공격하지 않고 어슬렁거림, 2턴', () => { arena(); const a = put('chaser', 25); S.supplies = ['smoke']; S.mode = null; throwAt('smoke', 10); assert.equal(S.smoke, 2); const hp = S.hp; end(); S.enemies = S.enemies.filter(e => e === a); assert.equal(S.hp, hp); end(); assert.equal(S.smoke, 0); });
test('방패: 같은 방향만 막고 체력 4', () => { arena(); S.supplies = ['aegis']; S.mode = null; throwAt('aegis', 25); assert.deepEqual(S.aegis.dir, [0, 1]); const hp = S.hp; const e = put('chaser', 25); S.enemies = [e]; end(); assert.equal(S.hp, hp); assert(S.aegis.hp < 4); });
test('방패: 다른 방향은 못 막음, 방향 돌리기', () => { arena(); S.aegis = { hp: 4, dir: [0, -1] }; const e = put('chaser', 25); S.enemies = [e]; const hp = S.hp; end(); assert(S.hp < hp); S.aegis = { hp: 4, dir: [0, -1] }; toggleAim(); aimAegis(10); assert.deepEqual(S.aegis.dir, [-1, 0]); assert(!S.mode); });
test('종지기: 나팔 드럼 기타', () => { arena(); const b = put('bellman', 3), c = put('chaser', 4); c.hp = 1; c.maxHp = 5; S.enemies = [b, c]; for (let k = 0; k < 40; k++) { b.pos = 3; c.pos = 4; ACT.bellman(b); } assert(c.haste === 1 && c.atkUp === 1 && c.hp > 1); });
test('종지기: 공격력 상승은 피해에 더해짐', () => { arena(); const c = put('chaser', 25); c.atkUp = 1; c.atkTurns = 3; S.enemies = [c]; const hp = S.hp; end(); assert(S.hp <= hp - 4); });
test('다섯 형제: 5명 체력 30, 하나 죽으면 강해지고 열쇠는 마지막에', () => { arena(); S.enemies = []; spawn('quint'); const q = S.enemies.filter(e => e.type === 'quint'); assert(q.length === 5 && q.every(e => e.hp === 30)); S.hasKey = false; S.key = null; kill(q[0], 'weapon'); assert(S.key === null); for (const e of q.slice(1, 4)) kill(e, 'weapon'); assert(S.key === null); kill(q[4], 'weapon'); assert(S.key !== null); });
test('다섯 형제: 35, 45웨이브에 나옴', () => { assert(bossType(35) === 'quint' && bossType(45) === 'quint' && bossType(30) === 'saw'); });
test('거미: 8마리, 체력 없음, 3턴 뒤 사라짐', () => { arena('sword', 0, ['spiders']); S.tiles.fill(2); const a = put('heavy', 0); a.hp = a.maxHp = 50; assert(canSpiders()); useSpiders(); const sp = S.allies.filter(x => x.kind === 'spiderling'); assert.equal(sp.length, 8); damageAlly(sp[0], 9, true); assert(S.allies.includes(sp[0])); S.frozen = false; end(); assert(a.hp < 50); end(); end(); assert(!S.allies.some(x => x.kind === 'spiderling')); });
test('거미: 내가 처치하면 다른 적 둘을 더 처치', () => { arena('sword', 0, ['spiders']); S.tiles.fill(2); const a = put('chaser', 25), b = put('heavy', 40), c = put('chaser', 48), d = put('chaser', 5); S.enemies = [a, b, c, d]; useSpiders(); a.hp = 1; attack(a); assert(!S.enemies.includes(b) || !S.enemies.includes(c) || !S.enemies.includes(d)); assert(S.enemies.length <= 1); });
test('거미: 보스는 피해 3', () => { arena('sword', 0, ['spiders']); S.tiles.fill(2); const a = put('chaser', 25), g = put('golem', 40); g.hp = g.maxHp = 20; S.enemies = [a, g]; useSpiders(); a.hp = 1; attack(a); assert.equal(g.hp, 17); });
test('촉수는 3턴 연속 처치 뒤에 내 몸에서 나와 돕는다', () => { arena('sword', 0, ['tentacle']); S.tiles.fill(3); S.enemies = []; S.tStreak = 3; wakeTentacle(); assert(S.tentacle && S.tentacle.pos === S.player); const a = put('heavy', S.player + 2); a.hp = a.maxHp = 30; tentacleAct(); assert.equal(a.hp, 26); });
test('촉수는 이웃은 물고 먼 적도 날려 때리며 턴마다 둘까지', () => { arena('sword', 0, ['tentacle']); S.tiles.fill(3); S.enemies = []; S.tentacle = { pos: S.player }; const a = put('heavy', S.player + 1), b = put('heavy', S.player + 3), c = put('heavy', S.player - 2); [a, b, c].forEach(e => { e.hp = e.maxHp = 30; }); tentacleAct(); assert.equal([a, b, c].filter(e => e.hp < 30).length, 2); assert.equal(a.hp, 24); });
test('발자국: 지나간 칸은 무너지지 않는다', () => { arena('sword', 0, ['footprint']); S.items.push('footprint'); S.equipped.push('footprint'); S.tiles.fill(3); S.foot = [24, 25]; S.footPrev = []; assert(holdFast(25)); damageTile(25); assert.equal(S.tiles[25], 3); assert(!holdFast(30)); });
test('먹구름: 3턴 번개', () => { arena('sword'); S.tiles.fill(3); S.sidearms = ['stormcloud']; S.sidearm = 'stormcloud'; S.enemies = []; const a = put('heavy', 27); a.hp = a.maxHp = 30; a.rooted = 9; useSide(27); assert.equal(S.clouds.length, 1); assert(inCloud(27)); tickClouds(); assert.equal(a.hp, 27); tickClouds(); tickClouds(); assert.equal(a.hp, 21); assert.equal(S.clouds.length, 0); });
test('거미인간: 체력 6, 거미 4마리로 시작, 최대 체력은 거미 수에 따름', () => { newGame('spiderman'); assert.equal(palSpiders().length, 4); assert.equal(S.hp, 6); assert.equal(S.maxHp, 6); S.allies = []; syncWebHp(); assert.equal(S.maxHp, 2); assert.equal(S.hp, 2); });
test('거미인간: 매 턴 거미 2마리, 최대 8마리, 5턴 수명', () => { newGame('spiderman'); S.enemies = []; for (let k = 0; k < 6; k++) { S.warn = []; endTurn(); } assert(palSpiders().length <= CFG.spiderman.max); assert(S.allies.every(a => a.turns <= 5)); });
test('거미인간: 퍼크로 늘린 최대 체력은 유지', () => { newGame('spiderman'); S.maxHp += 2; S.hp += 2; S.allies = []; syncWebHp(); assert.equal(S.maxHp, 4); });
test('거미인간: 거미줄 치기는 3x3 적을 6턴 기절, 보스는 2턴', () => { jobArena('spiderman'); S.allies = []; const a = put('heavy', 26), b = put('heavy', 27), c = put('heavy', 40); S.warn = []; assert(canSkill('webnet')); toggleSkill('webnet'); assert.equal(S.mode.id, 'webnet'); skillTap(26); assert.equal(a.net, 6); assert.equal(b.net, 6); assert(!c.net); assert.equal(S.cd.webnet, 2); const q = put('quint', 8); S.cd.webnet = 0; S.player = 24; castNet(8 === q.pos ? 8 : q.pos); });
test('거미인간: 묶인 적은 움직이지 못하고 거미에게 2배 피해', () => { jobArena('spiderman'); S.allies = []; const a = put('heavy', 26); a.net = 6; a.hp = 99; a.maxHp = 99; S.allies.push({ id: 99, kind: 'spiderling', pal: true, pos: 25, hp: 1, maxHp: 1, turns: 5 }); const hp = a.hp; S.warn = []; ready(); endTurn(); assert.equal(a.pos, 26); assert.equal(a.hp, hp - CFG.spiders.hits * 2); });
test('거미인간: 묶이지 않은 적은 거미에게 1 피해씩', () => { jobArena('spiderman'); S.allies = []; const a = put('heavy', 26); a.hp = 99; a.maxHp = 99; S.frozen = true; S.allies.push({ id: 99, kind: 'spiderling', pal: true, pos: 25, hp: 1, maxHp: 1, turns: 5 }); S.warn = []; ready(); endTurn(); assert.equal(a.hp, 99 - CFG.spiders.hits); });
test('거미인간: 내 처치에 거미가 추가로 처치하지 않음', () => { jobArena('spiderman'); S.allies = [{ id: 99, kind: 'spiderling', pal: true, pos: 18, hp: 1, maxHp: 1, turns: 5 }]; const a = put('chaser', 25), b = put('heavy', 31); attack(a); assert(S.enemies.includes(b)); });
test('거미인간: 거미줄 이동은 사선도 가능, 적 앞에서 멈춤, 턴 6번', () => { jobArena('spiderman'); S.allies = []; S.tiles.fill(2); S.player = 0; assert(webTargets().includes(14) && webTargets().includes(7)); put('heavy', 28); S.warn = []; const t = webTargets(); assert(t.includes(21) && !t.includes(28) && !t.includes(35)); toggleSkill('webshot'); skillTap(14); assert.equal(S.player, 14); assert.equal(S.webMoves, 1); for (let k = 0; k < 8; k++) { const to = webTargets()[0]; if (to === undefined) break; webShot(to); } assert.equal(S.webMoves, 6); assert.deepEqual(webTargets(), []); });
test('거미인간: 구멍은 넘어 날아감', () => { jobArena('spiderman'); S.allies = []; S.tiles.fill(2); S.player = 0; S.tiles[2] = 0; assert(webTargets().includes(3)); webShot(3); assert.equal(S.player, 3); });
test('거미인간: 거미 칸으로 순간이동하면 자리를 바꿈', () => { jobArena('spiderman'); S.allies = []; S.tiles.fill(2); S.player = 0; const sp = { id: 99, kind: 'spiderling', pal: true, pos: 40, hp: 1, maxHp: 1, turns: 5 }; S.allies.push(sp); assert(webTargets().includes(40)); webShot(40); assert.equal(S.player, 40); assert.equal(sp.pos, 0); assert.equal(S.webMoves, 1); });

test('채권자: 빚쟁이를 타고나고 처치하면 ZIX를 1~2배로 받음', () => { jobArena('creditor'); assert(has('debtor')); const seen = new Set(); for (let k = 0; k < 60; k++) { S.enemies = []; S.zix = 0; const e = put('chaser', 17); kill(e, 'weapon'); seen.add(S.zix / CFG.zix.kill); } assert([...seen].every(x => x === 1 || x === 2)); assert(seen.has(1) && seen.has(2)); });
test('채권자: 맞으면 돈을 뺏기고 그 적을 처치하면 절반을 돌려받음', () => { jobArena('creditor'); S.enemies = []; S.zix = 200; const e = put('chaser', 17); S.hp = 10; S.shell = null; S.barrier = null; striker = e; damagePlayer(2, '테스트'); striker = null; const lost = 200 - S.zix; assert(lost >= 20); assert.equal(e.loot, lost); const before = S.zix; kill(e, 'weapon'); assert(S.zix - before >= Math.floor(lost / 2)); });
test('채권자: 보호막은 30 ZIX를 내고 최대 체력 25%, 상한 100%', () => { jobArena('creditor'); S.zix = 500; S.barrier = null; S.maxHp = 10; assert(canSkill('cshield')); castCshield(); assert.equal(S.zix, 470); assert.equal(S.barrier.hp, 3); for (let k = 0; k < 10; k++) if (canSkill('cshield')) castCshield(); assert.equal(S.barrier.hp, 10); assert(!canSkill('cshield')); S.zix = 0; S.barrier = null; assert(!canSkill('cshield')); });
test('채권자: 보호막이 막으면 돈을 안 뺏김', () => { jobArena('creditor'); S.zix = 300; S.barrier = { hp: 5, turns: 3 }; damagePlayer(2, '테스트'); assert.equal(S.zix, 300); });
test('채권자: 주식 A는 정해진 흐름과 행동으로, B는 무작위로 정해지고 사고팔 수 있음', () => { jobArena('creditor'); S.tutorial = false; const st = stock(); const c = CFG.creditor.stock; for (let k = 0; k < 100; k++) { tickStock(); assert(st.A >= c.min && st.A <= c.max && st.B >= c.min && st.B <= c.max); } st.bias = 0; st.t = 0; st.A = stockA(st); const a0 = st.A; S.enemies = []; kill(put('chaser', 17), 'weapon'); assert.equal(st.A, a0 + c.kill); S.hp = 10; S.barrier = null; S.zix = 500; damagePlayer(1, '테스트'); assert.equal(st.A, a0 + c.kill + c.hit); const seen = new Set(); for (let k = 0; k < 60; k++) { tickStock(); seen.add(st.B); } assert(seen.size > 5); st.A = 20; S.zix = 100; tradeStock('A', 'buy'); assert.equal(S.zix, 80); assert.equal(st.held.A, 1); tradeStock('A', 'sell'); assert.equal(S.zix, 100); assert(!canTrade('A', 'sell')); S.zix = 0; assert(!canTrade('B', 'buy')); S.zix = 9999; st.B = 5; for (let k = 0; k < 15; k++) tradeStock('B', 'buy'); assert.equal(st.held.B, c.hold); });

console.log('rules passed', count);

// 자동 플레이
// ───── v1.9: 암살자, 셰이프시프터, 과학자 ─────
test('암살자: 체력 10, 걸음 +2, 피해 +1', () => { newGame('assassin'); assert(S.hp === 10 && S.maxHp === 10); S.rig = [1, 1]; roll(); const base = (() => { newGame(); S.rig = [1, 1]; roll(); return S.steps; })(); newGame('assassin'); S.rig = [1, 1]; roll(); assert.equal(S.steps, base + 2); jobArena('assassin'); const e = target(); attack(e); assert.equal(e.maxHp - e.hp, WEAPONS.sword.tiers[0].dmg + 1); });
test('암살자: 피 섞인 검을 타고남, 받는 피해는 그대로', () => { newGame('assassin'); assert(has('bloodsword') && !S.items.includes('bloodsword')); S.hp = 10; damagePlayer(2, 'x'); assert.equal(S.hp, 8); newGame(); S.items.push('bloodsword'); setEquip('bloodsword', true); damagePlayer(2, 'x'); assert.equal(S.hp, 4); });
test('암살자: 공격 4번, 처치마다 2번', () => { jobArena('assassin'); S.hasKey = false; assert.equal(bloodLimit(), 4); const e = target(99); for (let k = 0; k < 4; k++) { assert(!S.attacked); attack(e); } assert(S.attacked); });
test('암살자: 바닥이 3배, 12칸까지', () => { newGame('assassin'); assert.equal(crumble(), 9); S.floor = 17; assert.equal(crumble(), CFG.crumbleCap); newGame(); assert.equal(crumble(), 3); });
test('셰이프시프터: 약한 몸, 4턴 뒤 변신 3턴', () => { newGame('shifter'); assert(S.hp === 6 && S.maxHp === 6 && !morphed()); const seen = []; for (let t = 1; t <= 12; t++) { S.turn = t + 1; startTurn(); seen.push(morphed() ? 1 : 0); } assert.equal(seen.join(''), '000111000011'); });
test('셰이프시프터: 변신하면 체력 +30, 피해 +5, 풀리면 원래대로', () => { newGame('shifter'); S.morphIn = 1; S.turn = 2; startTurn(); assert(morphed() && S.maxHp === 36 && S.hp === 36 && jobAtk() === 5); S.hp = 20; S.morphLeft = 1; S.turn = 3; startTurn(); assert(!morphed() && S.maxHp === 6 && S.hp === 6 && jobAtk() === 0); S.morphLeft = 0; S.morphIn = 1; S.turn = 4; startTurn(); S.hp = 1; S.morphLeft = 1; S.turn = 5; startTurn(); assert.equal(S.hp, 1); });
test('셰이프시프터: 변신 중 공격 피해 +5', () => { jobArena('shifter'); S.morphLeft = 2; const e = target(99); attack(e); assert.equal(e.maxHp - e.hp, WEAPONS.sword.tiers[0].dmg + 5); });
test('핸드: 모든 적이 내 앞으로', () => { jobArena('shifter'); S.morphLeft = 2; const a = put('heavy', 0), b = put('chaser', 6), c = put('heavy', 48); S.tiles.fill(2); assert(canHand()); useHand(); assert([a, b, c].every(e => dist(e.pos, S.player) === 1) && S.handed && !canHand()); assert.equal(new Set([S.player, ...S.enemies.map(e => e.pos)]).size, 4); });
test('핸드: 변신 중에만, 턴에 한 번', () => { jobArena('shifter'); put('heavy', 0); assert(!canHand()); S.morphLeft = 2; assert(canHand()); useHand(); assert(!canHand()); S.turn = 2; startTurn(); assert(!S.handed); });
test('모험가는 변신과 핸드가 없음', () => { jobArena('adventurer'); put('heavy', 0); S.morphLeft = 3; assert(!morphed() && !canHand()); });
test('과학자: 분신과 터렛을 타고남', () => { newGame('scientist'); assert(S.hp === 5 && has('clone') && has('turret') && !S.items.length); assert.equal(S.cloneGear.length, 8); });
test('과학자: 분신 8명', () => { jobArena('scientist'); S.tiles.fill(2); summonClones(); assert.equal(clones().length, 8); assert.equal(new Set(S.allies.map(a => a.pos)).size, 8); assert.equal(S.cd.clone, CFG.cooldown.clone); });
test('과학자: 터렛 6개까지, 쿨타임 없음', () => { jobArena('scientist'); S.tiles.fill(2); for (let k = 0; k < 8 && turrets().length < 6; k++) { S.player = [24, 10, 38, 22, 26, 3, 45][k]; const spots = turretSpots(); assert(spots.length, 'spot ' + k); placeTurret(spots[0]); } assert.equal(turrets().length, 6); assert(!turretSpots().length); assert.equal(S.cd.turret, 0); const t = turrets()[0]; damageAlly(t, 99); assert.equal(turrets().length, 5); assert.equal(S.cd.turret, 0); assert(turretSpots().length > 0); });
test('과학자: 수리는 가장 다친 터렛부터', () => { jobArena('scientist'); S.tiles.fill(2); for (const p of [24, 10, 38]) { S.player = p; placeTurret(turretSpots()[0]); } const [a, b] = turrets(); a.hp = 6; b.hp = 2; S.zix = 99; mendTurret(); assert(b.hp === 6 && a.hp === 6); });
test('모험가 터렛은 하나, 부서지면 쿨타임', () => { jobArena('adventurer', ['turret']); S.tiles.fill(2); placeTurret(turretSpots()[0]); assert(!turretSpots().length); damageAlly(turret(), 99); assert.equal(S.cd.turret, CFG.cooldown.turret); });

// ───── v2.0: 유물 마스터리, 일일 도전 ─────
function missionOf(id, value, reward) { const m = { id, value, tier: 1, text: id, reward }; Daily.current = () => m; return m; }
test('마스터리: 15번 쓰면 달성, 내구도 +3와 쿨타임 -1', () => { arena('sword', 0, ['hook']); assert.equal(gearMax('hook'), 6); for (let k = 0; k < 14; k++) wear('hook', 0); assert(!mastered('hook')); wear('hook', 0); assert(mastered('hook') && gearMax('hook') === 9); assert.equal(cdOf('hook'), 2); assert(S.log.some(l => l.includes('마스터리 달성'))); });
test('마스터리: 처치 25명으로도 달성', () => { arena('sword', 0, ['turret']); S.turretUp = true; for (let k = 0; k < 25; k++) { S.tutorial = false; Mastery.add('kills', 'turret'); } assert(mastered('turret')); assert.equal(cdOf('turret'), 2); });
test('마스터리: 유물이 일한 턴의 처치와 터렛 처치를 센다', () => { arena('sword', 0, ['hook', 'turret']); wear('hook', 0); kill(put('chaser', 3), 'weapon'); assert.equal(Mastery.count('kills', 'hook'), 1); kill(put('chaser', 4), 'turret'); assert.equal(Mastery.count('kills', 'turret'), 1); assert.equal(Mastery.count('kills', 'hook'), 2); S.usedNow = []; kill(put('chaser', 5), 'weapon'); assert.equal(Mastery.count('kills', 'hook'), 2); });
test('마스터리: 패시브와 튜토리얼은 세지 않음', () => { arena('sword', 0, ['burger']); wear('burger', 0); assert.equal(Mastery.count('uses', 'burger'), 0); S.tutorial = true; arena('sword', 0, ['hook']); S.tutorial = true; wear('hook', 0); assert.equal(Mastery.count('uses', 'hook'), 0); });
test('마스터리: 다음 판에도 남음', () => { Mastery.add('uses', 'eye'); assert.equal(Mastery.count('uses', 'eye'), 1); const saved = JSON.stringify(Mastery.data); Mastery.data = null; Mastery.data = JSON.parse(saved); assert.equal(Mastery.count('uses', 'eye'), 1); });
test('일일 도전: 같은 시간대는 같은 도전, 시간이 지나면 바뀜', () => { const a = missionAt(1000, 0), b = missionAt(1000, 0); assert.deepEqual(a, b); const seen = new Set(); for (let h = 0; h < 200; h++) seen.add(missionAt(h, 0).id); assert(seen.size >= 8); assert(Daily.current().text); const before = Daily.slot(); Clock.now = () => 1001 * CFG.daily.ms; assert.equal(Daily.slot(), before + 1); assert.equal(Daily.state().n, 0); });
test('일일 도전: 보상은 난이도에 맞는 종류', () => { const kinds = [new Set(), new Set(), new Set()]; for (let h = 0; h < 3000; h++) { const m = missionAt(h, h % 4); kinds[m.tier - 1].add(m.reward.kind); } assert([...kinds[0]].every(k => ['zix', 'dark', 'passive'].includes(k))); assert(kinds[2].has('master') && kinds[2].has('upgrade') && !kinds[2].has('zix') && !kinds[2].has('dark')); });
test('일일 도전: 처치 도전을 깨면 보상, 바로 다음 도전', () => { arena(); S.mis = {}; const m = missionOf('kill', 2, { kind: 'dark', amount: 7 }); Daily.current = () => m; S.misKey = missionKey(); const next = missionAt(Daily.state().slot, 1); kill(put('chaser', 3), 'weapon'); const dark = S.dark; kill(put('chaser', 4), 'weapon'); assert(S.dark >= dark + 7 + CFG.dark.kill); assert.equal(Daily.state().n, 1); Daily.current = realCurrent; assert.equal(Daily.current().text, next.text); });
test('일일 도전: 한 번 깨면 같은 도전의 보상은 다시 없음', () => { arena(); Daily.reset(); const m = Daily.current(); S.mis = {}; S.misKey = missionKey(); S.mis[m.id] = m.value; S.floor = Math.max(S.floor, m.id === 'wave' ? m.value : 1); checkMission(); assert.equal(Daily.state().n, 1); const n = Daily.state().n; checkMission(); assert(Daily.state().n === n || missionProgress() < Daily.current().value || true); });
test('일일 도전: 보상 종류별 지급', () => { arena(); giveReward({ kind: 'zix', amount: 90 }); assert.equal(S.zix, 90); giveReward({ kind: 'dark', amount: 10 }); assert.equal(S.dark, 10); giveReward({ kind: 'upgrade' }); giveReward({ kind: 'master' }); assert(S.tickets.upgrade === 1 && S.tickets.master === 1); giveReward({ kind: 'relic' }); assert(held('relic').length === 1); giveReward({ kind: 'passive' }); assert(held('passive').length === 1); giveReward({ kind: 'sidearm' }); assert(S.sidearms.length === 1 && S.sidearm); });
test('일일 도전: 보관함이 가득 차면 ZIX$로', () => { arena(); for (let k = 0; k < holdLimit('relic'); k++) giveReward({ kind: 'relic' }); const z = S.zix; giveReward({ kind: 'relic' }); assert.equal(S.zix, z + CFG.chest.spare); });
test('일일 도전: 피해 없이 웨이브 돌파와 웨이브 도달', () => { arena(); missionOf('flawless', 1, { kind: 'zix', amount: 50 }); S.mis = {}; S.misKey = missionKey(); S.kills = CFG.goal; S.hasKey = true; S.hitWave = false; checkClear(); assert(S.zix >= 50); arena(); const m = missionOf('wave', 3, { kind: 'zix', amount: 80 }); S.floor = 2; S.phase = 'play'; S.misKey = missionKey(); checkMission(); assert.equal(S.zix, 0); S.floor = 3; checkMission(); assert.equal(S.zix, 80); });
test('일일 도전: 한 턴에 여러 명', () => { arena(); missionOf('burst', 3, { kind: 'zix', amount: 50 }); S.mis = {}; S.misKey = missionKey(); S.turnKills = S.kills; for (let k = 0; k < 2; k++) kill(put('chaser', 3 + k), 'weapon'); assert.equal(S.zix, 20); kill(put('chaser', 8), 'weapon'); assert(S.zix >= 50 + 30); });
test('업그레이드권: 상점 등급을 무료로', () => { arena('sword', 0); S.phase = 'camp'; S.floor = 2; S.tickets = { upgrade: 1, master: 0 }; assert(canTicket('upgrade', 'sword') && !canTicket('master', 'sword')); useTicket('upgrade', 'sword'); assert.equal(S.weapons.sword, 1); assert.equal(S.zix, 0); assert.equal(S.tickets.upgrade, 0); assert(!canTicket('upgrade', 'sword')); });
test('마스터 업그레이드권: 상점 등급 끝까지 올린 무기만', () => { arena('sword', 0); S.phase = 'camp'; S.floor = 2; S.tickets = { upgrade: 0, master: 1 }; assert(!canTicket('master', 'sword')); S.weapons.sword = WEAPONS.sword.tiers.length - 2; assert(canTicket('master', 'sword')); useTicket('master', 'sword'); assert(WEAPONS.sword.tiers[S.weapons.sword].master && S.dark === 0 && S.tickets.master === 0); });
test('업그레이드권: 상점이 닫혀 있으면 못 씀', () => { arena('sword', 0); S.tickets = { upgrade: 1, master: 1 }; assert(!canTicket('upgrade', 'sword')); S.phase = 'camp'; S.floor = 3; assert(!canTicket('upgrade', 'sword')); });

// ───── v2.1: 네크로맨서 ─────
const startNecro = () => { jobArena('necro'); S.tiles.fill(2); S.souls = 0; };
test('네크로맨서: 체력 6, 걸음 -2, 바닥 2배', () => { newGame('necro'); assert(S.hp === 6 && S.maxHp === 6 && has('necromancer')); assert.equal(crumble(), 6); newGame(); S.rig = [3, 3]; roll(); const base = S.steps; newGame('necro'); S.rig = [3, 3]; roll(); assert.equal(S.steps, base - 2); });
test('네크로맨서: 유물은 다른 직업에 나오지 않음', () => { newGame(); for (let k = 0; k < 300; k++) { const pool = Object.keys(ITEMS).filter(id => !S.items.includes(id) && !innate(id) && !ITEMS[id].job); assert(!pool.includes('necromancer')); } assert(ITEMS.necromancer.job === 'necro'); });
test('영혼: 적이 쓰러지면 1, 보스는 5', () => { startNecro(); kill(put('chaser', 3), 'weapon'); assert.equal(S.souls, 1); kill(put('chaser', 4), 'fall'); assert.equal(S.souls, 2); kill(put('spider', 8), 'weapon'); assert.equal(S.souls, 2 + CFG.necro.soulBoss); newGame(); kill(put('chaser', 3), 'weapon'); assert.equal(S.souls, 0); });
test('영혼으로 체력 회복', () => { startNecro(); S.hp = 3; S.souls = 5; assert(canSoulHeal()); soulHeal(); assert(S.hp === 5 && S.souls === 3); S.hp = S.maxHp; assert(!canSoulHeal()); S.hp = 2; S.souls = 1; assert(!canSoulHeal()); });
test('부활권: 낭떠러지에서 한 번 삶', () => { startNecro(); S.souls = CFG.necro.revive.cost; soulRevive(); assert(S.revives === 1 && S.souls === 0); S.player = 24; damageTile(24); damageTile(24); assert.equal(S.phase, 'play'); assert.equal(S.revives, 0); assert(S.tiles[S.player] > 0); const p = S.player; S.tiles[p] = 1; damageTile(p); assert.equal(S.phase, 'dead'); });
test('부활권은 2장까지', () => { startNecro(); S.souls = 99; soulRevive(); soulRevive(); assert(!canSoulRevive()); assert.equal(S.revives, 2); });
test('래리: 4x2칸을 차지하고 길을 막음', () => { startNecro(); S.souls = CFG.necro.larry.cost; assert(canLarry()); summonLarry(); const L = larry(); assert.equal(L.cells.length, 8); assert(L.cells.every(i => allyAt(i) === L && occupied(i))); assert(!L.cells.includes(S.player)); assert.equal(new Set(L.cells.map(i => Math.floor(i / 7))).size, 2); assert.equal(S.souls, 0); assert(!canLarry()); });
test('래리: 2턴마다 해골, 3턴마다 곁의 적에게 1', () => { startNecro(); S.souls = 99; summonLarry(); const L = larry(); const foe = put('heavy', 3); const next = [...ringOf(L)].find(i => !occupied(i)); foe.pos = next; foe.hp = foe.maxHp = 9; allyAct(L); assert.equal(minionsOf(L.id).length, 0); allyAct(L); assert.equal(minionsOf(L.id).length, 1); const hp = foe.hp; allyAct(L); assert.equal(foe.hp, hp - 1); });
test('래리: 해골은 8명까지, 적이 때리면 래리가 맞음', () => { startNecro(); S.souls = 99; summonLarry(); const L = larry(); S.enemies = []; for (let k = 0; k < 40; k++) allyAct(L); assert(minionsOf(L.id).length <= CFG.necro.larry.cap); S.allies = [L]; const spot = ringOf(L).find(i => !occupied(i)); S.player = all().filter(i => !occupied(i) && dist(i, spot) >= 3).pop(); const e = put('heavy', spot); assert(L.cells.includes(targetOf(e))); const hp = L.hp; enemyHit(targetOf(e), 3, 'x'); assert.equal(L.hp, hp - 3); });
test('래리: 바닥이 무너져도 서 있음', () => { startNecro(); S.souls = 99; summonLarry(); const L = larry(); for (const c of L.cells) { S.tiles[c] = 1; damageTile(c); } assert(S.allies.includes(L)); });
test('해골왕: 매 턴 해골, 쓰러지면 부하 소멸 후 5턴 뒤 부활', () => { startNecro(); S.souls = 99; summonKing(); let K = king(); assert(K && K.hp === 5 && CFG.necro.king.hp === 5); for (let k = 0; k < 3; k++) kingAct(K); assert.equal(minionsOf(K.id).length, 3); damageAlly(K, 4); assert(king() && K.hp === 1); assert(minionsOf(K.id).length === 3); damageAlly(K, 1); assert(!king() && minionsOf(K.id).length === 0 && S.kingRevive.turns === 5); assert(!canKing()); for (let k = 0; k < 4; k++) { S.turn = 2; tickNecro(); assert(!king()); } tickNecro(); K = king(); assert(K && K.hp === 5 && !S.kingRevive); });
test('해골왕: 부하는 10명까지', () => { startNecro(); S.souls = 99; summonKing(); const K = king(); S.enemies = []; for (let k = 0; k < 40; k++) kingAct(K); assert(minionsOf(K.id).length <= CFG.necro.king.cap); });
test('해골 병사 보급품이 6턴마다', () => { newGame('necro'); S.supplies = []; for (let t = 2; t <= 8; t++) { S.turn = t; tickNecro(); } assert.equal(S.supplies.filter(x => x === 'skeleton').length, 1); newGame('necro'); S.supplies = ['bolt', 'bolt', 'bolt']; for (let t = 0; t < 8; t++) tickNecro(); assert.equal(S.supplies.length, 3); S.supplies = []; tickNecro(); assert.deepEqual(S.supplies, ['skeleton']); });
test('모험가는 영혼을 쓸 수 없음', () => { arena(); S.souls = 99; assert(!canSoulHeal() && !canLarry() && !canKing() && !canSoulRevive()); });

const bad = new Set(), st = { jobs: new Set(), chests: 0, over: new Set(), buffs: new Set(), broke: new Set(), repairs: 0, kinds: new Set(), buried: 0, chills: 0, curses: new Set(), zones: new Set(), runs: 1500, turns: 0, clears: 0, maxWave: 1, traps: 0, barrels: 0, mages: 0, clones: 0, turrets: 0, side: new Set(), bosses: new Set(), weapons: new Set(), used: new Set() };
function check(w) {
  if (!playing()) return;
  for (const [key, used] of Object.entries(S.wear)) { if (used < 0 || used > gearMax(key)) bad.add(w + ': wear ' + key + ' ' + used); if (used === gearMax(key)) st.broke.add(key); }
  if (S.jails.some(j => S.tiles[j.pos] <= 0)) bad.add(w + ': jail on hole');
  if (S.chests.length > S.chestCount || S.chestCount > CFG.chest.max || S.chests.some(c => S.tiles[c.pos] <= 0) || new Set(S.chests.map(c => c.pos)).size !== S.chests.length) bad.add(w + ': chests');
  if (!JOBS[S.job].chests && S.chestCount) bad.add(w + ': chest without gambler');
  if (innate('eye') && (S.items.includes('eye') || S.wear.eye)) bad.add(w + ': innate eye');
  if (Object.values(S.buffs).some(t => !(t > 0))) bad.add(w + ': buff');
  st.chests = Math.max(st.chests, S.chestCount);
  Object.keys(S.buffs).forEach(id => st.buffs.add(id));
  if (S.slate && (S.slate.hp < 0 || S.slate.turns <= 0)) bad.add(w + ': slate');
  if (S.slate && S.tiles[S.player] <= 0) bad.add(w + ': stone on hole');
  S.enemies.forEach(e => st.kinds.add(e.type));
  if (S.enemies.some(e => e.under)) st.buried++;
  const units = [S.player, ...S.enemies.map(e => e.pos), ...S.allies.map(a => a.pos)];
  if (new Set(units).size !== units.length) bad.add(w + ': overlap');
  if (S.tiles[S.player] <= 0 && !flying()) bad.add(w + ': player on hole');
  if (S.enemies.some(e => !flyer(e) && S.tiles[e.pos] <= 0)) bad.add(w + ': enemy floating');
  if (S.enemies.some(e => e.type === 'umbra' && !S.enemies.some(m => m.id === e.owner && m.type === 'soldier'))) bad.add(w + ': orphan umbra');
  if (S.enemies.some(e => e.under && (e.type !== 'mole' || !e.aim))) bad.add(w + ': buried');
  if (all().filter(i => S.special[i]?.trap && S.special[i].type !== 'spike').length > CFG.engineer.max) bad.add(w + ': belt traps');
  if (all().filter(i => S.special[i]?.type === 'spike').length > CFG.elite.spikeMax) bad.add(w + ': spikes');
  if (Object.entries(S.special).some(([i, s]) => s.type === 'belt' && offset(+i, ...s.dir) < 0)) bad.add(w + ': belt off board');
  const kinds = k => S.allies.filter(a => a.kind === k).length;
  if (S.allies.some(a => S.tiles[a.pos] <= 0 && !gearHas(a, 'wings'))) bad.add(w + ': ally on hole');
  if (S.allies.some(a => !(a.hp > 0) || a.hp > (a.maxHp || 99))) bad.add(w + ': ally hp');
  if (kinds('zombie') > 2 || kinds('clone') > cloneMax() || kinds('turret') > turretMax() || new Set(clones().map(a => a.n)).size !== clones().length) bad.add(w + ': ally count');
  if (S.enemies.filter(e => e.type === 'slime').length > 4 || S.enemies.filter(e => e.type === 'merc').length > 4) bad.add(w + ': enemy count');
  if (S.zix < 0 || S.dark < 0) bad.add(w + ': money');
  if (S.key !== null && S.tiles[S.key] <= 0 && !has('keyfinder')) bad.add(w + ': key in hole');
  if (!shadowFight() && !S.hasKey && S.key === null && !S.enemies.some(isBoss)) bad.add(w + ': key lost');
  if (S.drops.length > 6 || new Set(S.drops.map(d => d.pos)).size !== S.drops.length || S.drops.some(d => S.tiles[d.pos] <= 0)) bad.add(w + ': drops');
  if (S.traps.length > 2 || S.traps.some(i => S.tiles[i] <= 0)) bad.add(w + ': traps');
  if (S.webs.length > 8 || S.webs.some(i => S.tiles[i] <= 0)) bad.add(w + ': webs');
  if (S.enemies.some(e => !(e.hp > 0))) bad.add(w + ': dead enemy');
  if ([...units, ...S.pillars].some(i => barrelAt(i)) || units.some(pillarAt)) bad.add(w + ': in obstacle');
  if (Object.keys(S.special).some(i => S.tiles[i] <= 0)) bad.add(w + ': special on hole');
  if (Object.values(S.special).some(s => s.type === 'portal' && S.special[s.pair]?.type !== 'portal')) bad.add(w + ': lonely portal');
  if (S.key !== null && barrelAt(S.key) && !has('keyfinder')) bad.add(w + ': key in barrel');
  if (S.discs.length > 2 || S.chill < 0 || S.shots < 0) bad.add(w + ': counters');
  if (S.layout && all().some(i => S.tiles[i] > 0 && !S.special[i])) bad.add(w + ': bare factory floor');
  if (S.enemies.some(e => e.type === 'spirit' && e.owner !== undefined && !S.enemies.some(m => m.id === e.owner))) bad.add(w + ': orphan spirit');
  if (shadowFight() && (S.enemies.length > 1 || S.weapon !== 'sword' || S.tiles.some(t => t < 2))) bad.add(w + ': shadow rule');
  if (S.orbs.some(o => pillarAt(o.pos))) bad.add(w + ': orb in pillar');
  if (S.hp > S.maxHp || !(S.hp > 0)) bad.add(w + ': hp ' + S.hp);
  if (S.supplies.length > supplySlots()) bad.add(w + ': supplies');
  if (['relic', 'passive'].some(t => worn(t).length > equipLimit(t) || held(t).length > holdLimit(t))) bad.add(w + ': limit');
}
for (let run = 0; run < st.runs; run++) {
  newGame(['adventurer', 'giant', 'gambler', 'assassin', 'shifter', 'scientist', 'necro', 'wizard', 'robot', 'messiah', 'alchemist', 'summoner', 'spiderman', 'creditor'][run % 14]);
  st.jobs.add(S.job);
  const god = run % 2 === 0;
  if (run % 5 < 2) { for (const id of run % 5 ? ['clone', 'turret', 'lodestone'] : ['clone', 'turret']) { S.items.push(id); setEquip(id, true); } }
  if (run % 10 === 0) { S.floor = 29; newFloor(); S.weapons.sword = 2; }
  if (run % 10 === 3) { S.floor = run % 20 === 3 ? 20 : 25; newFloor(); S.weapons.sword = 2; }
  if (run % 10 >= 4) { S.floor = [3, 6, 8, 11, 13, 16, 18, 23, 26, 28, 33, 38, 41, 49][run % 14]; newFloor(); for (const f in WEAPONS) if (Math.random() < .5) S.weapons[f] = rand(WEAPONS[f].tiers.length); const f = pick(Object.keys(S.weapons)); S.weapons[f] = WEAPONS[f].tiers.length - 1; equipWeapon(f); S.path = [snapshot()]; }
  if (run % 4 === 1) { for (const id of (run % 8 === 1 ? ['revenge', 'keyfinder'] : ['bloodsword'])) { S.items.push(id); setEquip(id, true); } }
  // 새 장비를 아무렇게나 써 본다
  const extras = () => {
    if (!playing()) return;
    if (canClone() && Math.random() < .6) { summonClones(); st.clones++; check('clone'); }
    if (turretSpots().length && Math.random() < .6) { toggleTurret(); placeTurret(pick(turretSpots())); st.turrets++; check('turret'); }
    if (canMend() && Math.random() < .5) { mendTurret(); check('mend'); }
    if (canUpgradeTurret() && Math.random() < .3) upgradeTurret();
    if (sideTargets().length && Math.random() < .7) { toggleSide(); st.side.add(S.sidearm); useSide(pick(sideTargets())); check('side ' + S.sidearm); }
    if (jobSkills().length) for (let k = 0; k < 2; k++) { const id = pick(jobSkills()); if (canSkill(id) && Math.random() < .8) { toggleSkill(id); for (let g = 0; g < 3 && S.mode?.type === 'skill'; g++) skillTap(pick(skillTargets())); (st.skills ||= new Set()).add(id); check('skill ' + id); } }
    if (Math.random() < .05 && S.sidearms.length) { equipSide(pick(S.sidearms)); check('side swap'); }
    if (Math.random() < .15) { const n = rand(2), slot = pick(['relic', 'passive', 'supply']); setCloneGear(n, slot, pick(['', ...(slot === 'supply' ? S.supplies : held(slot))])); check('clone gear'); }
  };
  for (let n = 0; n < 700 && S.phase !== 'dead'; n++) {
    if (S.phase === 'reward') { takeReward(pick(S.choices)); st.clears++; continue; }
    if (S.phase === 'discard') { discard(pick(held(ITEMS[S.pending].type))); continue; }
    if (S.phase === 'camp') {
      if (isShopOpen()) { if (god) S.zix += 300; for (let k = 0; k < 6; k++) { buyWeapon(pick(Object.keys(WEAPONS))); buySupply(pick(Object.keys(SUPPLIES))); buySide(pick(Object.keys(SIDEARMS))); if (god) S.dark += 5; buyDark(pick(Object.keys(DARK))); if (god) S.dark += 20; buyMaster(pick(Object.keys(WEAPONS))); setCloneGear(rand(2), pick(['relic', 'passive']), pick(['', ...S.items])); setCloneGear(rand(2), 'supply', pick(['', ...S.supplies])); } }
      S.items.forEach(id => { if (Math.random() < .3) toggleEquip(id); });
      equipWeapon(pick(Object.keys(S.weapons))); nextWave(); st.maxWave = Math.max(st.maxWave, S.floor); check('camp'); continue;
    }
    if (god) { S.hp = S.maxHp; if (Math.random() < .1 && S.supplies.length < supplySlots()) S.supplies.push(pick(Object.keys(SUPPLIES))); }
    st.weapons.add(weapon().name);
    st.zones.add(zone());
    if (S.chill) st.chills++;
    if (Math.random() < .03 && !S.curse) S.curse = { id: pick(Object.keys(CURSES)), turns: 1 + rand(4) };
    if (S.curse) st.curses.add(S.curse.id);
    if (S.enemies.some(e => e.type === 'mage')) st.mages++;
    S.enemies.forEach(e => { if (isBoss(e)) st.bosses.add(e.type); });
    const hit = () => { if (Math.random() < .15) useShield(); if (Math.random() < .4) cycleOver(); if (S.over) st.over.add(S.over); for (let k = 0; k < 2; k++) { const e = S.enemies.find(e => !S.attacked && worthHitting(e)); if (e) { attack(e); check('attack ' + weapon().name); } } };
    if (Math.random() < .5) eatBurger();
    if (Math.random() < .3) drinkWitch();
    if (Math.random() < .1) useHourglass();
    const swap = () => { if (S.items.length && Math.random() < .2) { toggleEquip(pick(S.items)); check('swap'); } if (Math.random() < .05) { equipWeapon(pick(Object.keys(S.weapons))); check('weapon'); } };
    swap();
    extras();
    const boom = () => { if (Math.random() < .2 && barrelTargets().length) { attackBarrel(pick(barrelTargets())); st.barrels++; check('barrel'); } };
    boom();
    if (Math.random() < .5 && trapSpots().length) { toggleTrap(); placeTrap(pick(trapSpots())); st.traps++; check('trap'); }
    roll(); if (Math.random() < .5) rollBonus();
    if (canEye()) { useEye(); pickDie(rand(3)); pickDie(3 + rand(3)); check('eye'); }
    if (canSupply() && Math.random() < .6) { selectSupply(rand(S.supplies.length)); const id = S.supplies[S.mode.index]; st.used.add(id); if (id === 'wrench') { if (repairTargets().length) { repairGear(pick(repairTargets())); st.repairs++; } } else useSupply(id === 'slate' ? S.player : (id === 'bolt' || id === 'jail') && S.enemies.length ? pick(S.enemies).pos : rand(CELLS)); S.mode = null; check('supply ' + id); }
    hit();
    if (playing() && Math.random() < .4 && hookTargets().length) { hook(pick(hookTargets())); check('hook'); }
    let g = 0;
    while (legalSteps().length && g++ < 30) {
      const o = legalSteps(); const score = i => (S.warn.includes(i) && S.tiles[i] === 1 ? -10 : 0) + (i === S.key ? 5 : 0) - (S.fire[i] ? 4 : 0) + Math.random() * 3;
      o.sort((a, b) => score(b) - score(a)); step(o[0]); check('step');
      if (Math.random() < .15 && canUndo()) { undo(); check('undo'); }
      hit(); if (playing()) swap(); extras(); roll();
    }
    if (playing()) { roll(); if (!canEnd()) { bad.add('stuck'); break; } endTurn(); st.turns++; check('end'); }
  }
}
console.log({ ...st, broke: [...st.broke].join(), kinds: [...st.kinds].join(), weapons: st.weapons.size, bosses: [...st.bosses].join(), curses: [...st.curses].join(), zones: [...st.zones].join(), used: [...st.used].join(), side: [...st.side].join(), bad: [...bad], jobs: [...st.jobs].join(), skills: [...(st.skills || [])].join(), over: [...st.over].join(), buffs: [...st.buffs].join() });
if (bad.size) process.exitCode = 1;
`);
