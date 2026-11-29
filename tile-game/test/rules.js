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
test('표창: 3칸, 방패에 막힘, 쿨 2', () => { arena(); arm('shuriken'); const far = put('chaser', 3); assert(sideTargets().includes(3)); far.pos = 48; assert(!sideTargets().length); const a = put('heavy', 27); a.face = [0,-1]; assert(!sideTargets().includes(27)); a.face = [0,1]; useSide(27); assert(a.hp === 3 && !S.attacked && S.cd.shuriken === 2 && !sideTargets().length); endOnly(); assert.equal(S.cd.shuriken, 1); });
test('곡괭이: 타일 부수기', () => { arena(); arm('pickaxe'); useSide(26); assert(S.tiles[26] === 1 && S.cd.pickaxe === 4); S.sided = false; S.cd.pickaxe = 0; const a = put('chaser', 26); useSide(26); assert(!S.enemies.includes(a) && S.kills === 1); });
test('권총: 끝까지, 방패 무시, 쿨 15', () => { arena(); arm('pistol'); const a = put('heavy', 27); a.face = [0,-1]; useSide(27); assert(!S.enemies.length && S.cd.pistol === 15); });
test('날개 중 보조 무기 불가', () => { wingArena(); arm('pistol'); put('chaser', 25); assert(!sideTargets().length); });
test('터렛: 옆에 설치, 2턴마다 발사', () => { arena('sword', 0, ['turret']); toggleTurret(); assert(turretSpots().every(i => dist(i, 24) === 1)); placeTurret(23); const t = turret(); assert(t.hp === 8 && !turretSpots().length && !legalSteps().includes(23)); const a = put('heavy', 2); a.rooted = 99; endOnly(a); assert.equal(a.hp, 5); endOnly(a); assert.equal(a.hp, 3); });
test('터렛 업그레이드는 한 번, 유지됨', () => { arena('sword', 0, ['turret']); placeTurret(23); S.zix = 200; upgradeTurret(); upgradeTurret(); assert.equal(S.zix, 140); const a = put('heavy', 2); a.rooted = 99; endOnly(a); assert.equal(a.hp, 3); newFloor(); assert(S.turretUp && !turret()); });
test('터렛 수리', () => { arena('sword', 0, ['turret']); placeTurret(23); S.zix = 50; turret().hp = 1; mendTurret(); assert(turret().hp === 5 && S.zix === 40 && !canMend()); endOnly(); assert(!canMend()); endOnly(); assert(canMend()); });
test('터렛이 부서지면 쿨타임', () => { arena('sword', 0, ['turret']); placeTurret(23); damageTile(23); damageTile(23); assert(!turret() && S.cd.turret === 6 && !turretSpots().length); });
function cloneArena(items = []) { arena('sword', 0, ['clone', ...items]); summonClones(); }
test('분신 2명, 체력 6, 쿨 7', () => { cloneArena(); assert(clones().length === 2 && clones().every(a => a.hp === 6) && S.cd.clone === 7 && !canClone()); S.cd.clone = 0; assert(!canClone()); });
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
test('특수 타일은 2웨이브부터', () => { for (let k = 0; k < 200; k++) { newGame(); assert.equal(Object.keys(S.special).length, 0); S.floor = k % 2 ? 2 : 12; newFloor(); const keys = Object.keys(S.special).map(Number); assert(keys.length >= (k % 2 ? 4 : 6)); assert(keys.every(i => i !== S.player && i !== S.key)); const portals = keys.filter(i => S.special[i].type === 'portal'); assert(portals.length === 0 || portals.length === 2 && S.special[portals[0]].pair === portals[1]); assert(keys.filter(i => S.special[i].type === 'barrel').length <= 2); } });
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
console.log('rules passed', count);

// 자동 플레이
const bad = new Set(), st = { runs: 1500, turns: 0, clears: 0, maxWave: 1, traps: 0, barrels: 0, mages: 0, clones: 0, turrets: 0, side: new Set(), bosses: new Set(), weapons: new Set(), used: new Set() };
function check(w) {
  if (!playing()) return;
  const units = [S.player, ...S.enemies.map(e => e.pos), ...S.allies.map(a => a.pos)];
  if (new Set(units).size !== units.length) bad.add(w + ': overlap');
  if (S.tiles[S.player] <= 0 && !flying()) bad.add(w + ': player on hole');
  if (S.enemies.some(e => !flyer(e) && S.tiles[e.pos] <= 0)) bad.add(w + ': enemy floating');
  const kinds = k => S.allies.filter(a => a.kind === k).length;
  if (S.allies.some(a => S.tiles[a.pos] <= 0 && !gearHas(a, 'wings'))) bad.add(w + ': ally on hole');
  if (S.allies.some(a => !(a.hp > 0) || a.hp > (a.maxHp || 99))) bad.add(w + ': ally hp');
  if (kinds('zombie') > 2 || kinds('clone') > 2 || kinds('turret') > 1 || new Set(clones().map(a => a.n)).size !== clones().length) bad.add(w + ': ally count');
  if (S.enemies.filter(e => e.type === 'slime').length > 4 || S.enemies.filter(e => e.type === 'merc').length > 4) bad.add(w + ': enemy count');
  if (S.zix < 0 || S.dark < 0) bad.add(w + ': money');
  if (S.key !== null && S.tiles[S.key] <= 0) bad.add(w + ': key in hole');
  if (!shadowFight() && !S.hasKey && S.key === null && !S.enemies.some(isBoss)) bad.add(w + ': key lost');
  if (S.drops.length > 6 || new Set(S.drops.map(d => d.pos)).size !== S.drops.length || S.drops.some(d => S.tiles[d.pos] <= 0)) bad.add(w + ': drops');
  if (S.traps.length > 2 || S.traps.some(i => S.tiles[i] <= 0)) bad.add(w + ': traps');
  if (S.webs.length > 8 || S.webs.some(i => S.tiles[i] <= 0)) bad.add(w + ': webs');
  if (S.enemies.some(e => !(e.hp > 0))) bad.add(w + ': dead enemy');
  if ([...units, ...S.pillars].some(i => barrelAt(i)) || units.some(pillarAt)) bad.add(w + ': in obstacle');
  if (Object.keys(S.special).some(i => S.tiles[i] <= 0)) bad.add(w + ': special on hole');
  if (Object.values(S.special).some(s => s.type === 'portal' && S.special[s.pair]?.type !== 'portal')) bad.add(w + ': lonely portal');
  if (S.key !== null && barrelAt(S.key)) bad.add(w + ': key in barrel');
  if (S.enemies.some(e => e.type === 'spirit' && e.owner !== undefined && !S.enemies.some(m => m.id === e.owner))) bad.add(w + ': orphan spirit');
  if (shadowFight() && (S.enemies.length > 1 || S.weapon !== 'sword' || S.tiles.some(t => t < 2))) bad.add(w + ': shadow rule');
  if (S.orbs.some(o => pillarAt(o.pos))) bad.add(w + ': orb in pillar');
  if (S.hp > S.maxHp || !(S.hp > 0)) bad.add(w + ': hp ' + S.hp);
  if (S.supplies.length > supplySlots()) bad.add(w + ': supplies');
  if (['relic', 'passive'].some(t => worn(t).length > equipLimit(t) || held(t).length > holdLimit(t))) bad.add(w + ': limit');
}
for (let run = 0; run < st.runs; run++) {
  newGame();
  const god = run % 2 === 0;
  if (run % 5 < 2) { for (const id of run % 5 ? ['clone', 'turret', 'lodestone'] : ['clone', 'turret']) { S.items.push(id); setEquip(id, true); } }
  if (run % 10 === 0) { S.floor = 29; newFloor(); S.weapons.sword = 2; }
  if (run % 10 === 3) { S.floor = run % 20 === 3 ? 20 : 25; newFloor(); S.weapons.sword = 2; }
  // 새 장비를 아무렇게나 써 본다
  const extras = () => {
    if (!playing()) return;
    if (canClone() && Math.random() < .6) { summonClones(); st.clones++; check('clone'); }
    if (turretSpots().length && Math.random() < .6) { toggleTurret(); placeTurret(pick(turretSpots())); st.turrets++; check('turret'); }
    if (canMend() && Math.random() < .5) { mendTurret(); check('mend'); }
    if (canUpgradeTurret() && Math.random() < .3) upgradeTurret();
    if (sideTargets().length && Math.random() < .7) { toggleSide(); st.side.add(S.sidearm); useSide(pick(sideTargets())); check('side ' + S.sidearm); }
    if (Math.random() < .05 && S.sidearms.length) { equipSide(pick(S.sidearms)); check('side swap'); }
    if (Math.random() < .15) { const n = rand(2), slot = pick(['relic', 'passive', 'supply']); setCloneGear(n, slot, pick(['', ...(slot === 'supply' ? S.supplies : held(slot))])); check('clone gear'); }
  };
  for (let n = 0; n < 700 && S.phase !== 'dead'; n++) {
    if (S.phase === 'reward') { takeReward(pick(S.choices)); st.clears++; continue; }
    if (S.phase === 'discard') { discard(pick(held(ITEMS[S.pending].type))); continue; }
    if (S.phase === 'camp') {
      if (isShopOpen()) { if (god) S.zix += 300; for (let k = 0; k < 6; k++) { buyWeapon(pick(Object.keys(WEAPONS))); buySupply(pick(Object.keys(SUPPLIES))); buySide(pick(Object.keys(SIDEARMS))); if (god) S.dark += 5; buyDark(pick(Object.keys(DARK))); setCloneGear(rand(2), pick(['relic', 'passive']), pick(['', ...S.items])); setCloneGear(rand(2), 'supply', pick(['', ...S.supplies])); } }
      S.items.forEach(id => { if (Math.random() < .3) toggleEquip(id); });
      equipWeapon(pick(Object.keys(S.weapons))); nextWave(); st.maxWave = Math.max(st.maxWave, S.floor); check('camp'); continue;
    }
    if (god) { S.hp = S.maxHp; if (Math.random() < .1 && S.supplies.length < supplySlots()) S.supplies.push(pick(Object.keys(SUPPLIES))); }
    st.weapons.add(weapon().name);
    if (S.enemies.some(e => e.type === 'mage')) st.mages++;
    S.enemies.forEach(e => { if (isBoss(e)) st.bosses.add(e.type); });
    const hit = () => { if (Math.random() < .15) useShield(); for (let k = 0; k < 2; k++) { const e = S.enemies.find(e => !S.attacked && worthHitting(e)); if (e) { attack(e); check('attack ' + weapon().name); } } };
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
    if (canSupply() && Math.random() < .6) { selectSupply(rand(S.supplies.length)); const id = S.supplies[S.mode.index]; st.used.add(id); useSupply(id === 'bolt' && S.enemies.length ? pick(S.enemies).pos : rand(CELLS)); S.mode = null; check('supply ' + id); }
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
console.log({ ...st, weapons: st.weapons.size, bosses: [...st.bosses].join(), used: [...st.used].join(), side: [...st.side].join(), bad: [...bad] });
if (bad.size) process.exitCode = 1;
`);
