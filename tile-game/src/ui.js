// ───── 화면과 입력 ─────
const $ = id => document.getElementById(id);
const SIDE = { '-1,0':'up', '1,0':'down', '0,-1':'left', '0,1':'right' };
let best = 1, overlayHtml = '', overlayTimer = null, gearOpen = false, darkOpen = false;
try { best = Number(localStorage.getItem('best-floor')) || 1; } catch (_) {}

// ───── 이어하기 ─────
// 화면을 그릴 때마다 이 브라우저에 저장한다. 튜토리얼 판은 저장하지 않고, 쓰러지거나 끝낸 판은 지운다
const SAVE_KEY = 'die-or-fall-run';
const over = phase => phase === 'dead' || phase === 'done';
let resumeFrom = null; // 이어할지 묻는 중인 판. S가 다른 판으로 바뀌면 묻지 않는다
const asking = () => resumeFrom !== null && resumeFrom === S;

function saveRun() {
  if (S.tutorial) return;
  try {
    if (over(S.phase)) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify(S));
  } catch (_) {} // 저장할 수 없는 곳에서는 이어하기만 빠진다
}
// 이어할 만큼 진행한 저장이 있으면 돌려준다
function loadRun() {
  try {
    const run = JSON.parse(localStorage.getItem(SAVE_KEY));
    const started = run && (run.floor > 1 || run.turn > 1 || run.kills > 0 || run.rolled || run.moved || run.attacked || run.phase !== 'play');
    return started && run.v === SAVE_VERSION && !over(run.phase) ? run : null;
  } catch (_) { return null; }
}

// ───── 직업 선택 ─────
// 새 판은 직업을 고를 때까지 S.fresh로 표시한다
function newRun() { newGame(); S.fresh = true; }
const choosing = () => !!S.fresh && !S.tutorial;

// ───── 내구도 표시 ─────
const gearArt = key => key.startsWith('w:') ? WEAPONS[key.slice(2)].tiers[S.weapons[key.slice(2)]].icon : (SIDEARMS[key] || ITEMS[key]).icon;
// short는 좁은 자리에 쓰는 글, off는 지금 쓸 수 없음. 체력 +5는 닳을 일이 없다
function wearInfo(key) {
  if (key === 'vital') return { text: '', short: '', off: false, low: false };
  const r = S.repairs.find(r => r.key === key), n = durability(key), max = gearMax(key);
  if (r) return { text: `수리 중 ${r.turns}턴`, short: `수리 ${r.turns}`, off: true, low: false };
  if (!n) return { text: '부서짐', short: '부서짐', off: true, low: true };
  return { text: `내구도 ${n}/${max}`, short: `${n}/${max}`, off: false, low: n <= 2 };
}
// 장비 카드의 꼬리표에 붙인다. 정비 중에는 다음 웨이브에 가득 차므로 적지 않는다
const wearTag = (key, tag) => S.phase === 'play' && wearInfo(key).text ? `${tag}, ${wearInfo(key).text}` : tag;

// 다음 적 차례에 옆에 있으면 때리는가
const MELEE = { quint: () => true, rift: () => true, splitter: () => true, fragment: () => true, imp: () => true, lord: e => !e.aim, bulwark: () => true, chrono: () => true, doll: () => true, soldier: () => true, umbra: () => true, mole: e => !e.under && e.timer < 1, spirit: () => true, chaser: () => true, slime: () => true, merc: () => true, ghost: e => e.ready, heavy: e => e.ready, golem: e => !e.charging, spider: () => true, knight: e => !e.aim && !e.rest };
const willStrike = e => !S.frozen && !jailed(e) && !!MELEE[e.type]?.(e);
// 마법사는 2칸 안이면 마법을 쓴다. 정령을 부를 차례는 제외
const willCast = e => !S.frozen && !jailed(e) && e.type === 'mage' && dist(e.pos, S.player) <= CFG.mageRange &&
  (e.rest > 0 || S.enemies.some(o => o.type === 'spirit' && o.owner === e.id));

const TURN = { '-1,0':0, '1,0':180, '0,-1':-90, '0,1':90 };
const place = i => `${row(i) + 1}행 ${col(i) + 1}열`;

const supplyMode = () => S.mode?.type === 'supply' ? S.supplies[S.mode.index] : null;

// 분신이 들고 있는 것의 이름
const gearNames = n => {
  const g = S.cloneGear[n];
  return [ITEMS[g.relic]?.name, ITEMS[g.passive]?.name, SUPPLIES[g.supply]?.name].filter(Boolean).join(', ') || '장비 없음';
};
function describeAlly(a) {
  if (a.kind === 'barricade') return `바리케이드 (체력 ${a.hp}/${a.maxHp}). 길을 막고 턴마다 체력이 ${CFG.barricadeDecay} 줄어듭니다. 앞을 가로막힌 적은 바리케이드를 때립니다.`;
  if (a.kind === 'turret') return `터렛 (체력 ${a.hp}/${a.maxHp}). ${CFG.turretRange}칸 안의 가장 가까운 적에게 ${S.turretUp ? '매 턴' : `${CFG.turretEvery}턴마다`} 피해 ${CFG.turretDamage}.`;
  if (a.kind === 'clone') return `분신 ${a.n + 1} (체력 ${a.hp}/${a.maxHp}, ${gearNames(a.n)}). 스스로 움직여 싸웁니다. 밟으면 자리를 바꿉니다.`;
  if (a.kind === 'larry') return `해골 래리 (체력 ${a.hp}/${a.maxHp}, 4x2칸). 움직이지 않습니다. ${CFG.necro.larry.every}턴마다 해골 병사를 부르고 ${CFG.necro.larry.hitEvery}턴마다 곁의 적에게 피해 ${CFG.necro.larry.hit}을 줍니다.`;
  if (a.kind === 'king') return `해골왕 (체력 ${a.hp}/${a.maxHp}). 움직이지 않고 싸우지 않습니다. 매 턴 해골 병사를 부릅니다. 쓰러지면 부하가 모두 사라지고 ${CFG.necro.king.revive}턴 뒤에 다시 일어납니다.`;
  if (a.kind === 'skeleton') return `해골 병사 (체력 ${a.hp}). 적에게 피해 ${CFG.skeletonAtk}을 줍니다. 밟으면 자리를 바꿉니다.`;
  return `좀비 (체력 ${a.hp}). 적에게 피해 ${CFG.zombieAtk}을 줍니다. 밟으면 자리를 바꿉니다.`;
}

function describe(i) {
  const notes = [];
  if (!lit(i)) {
    notes.push(`어둠. 나와 분신의 ${CFG.shade.sight}칸 안만 보입니다.`);
    if (i === S.key) notes.push('희미한 빛이 보입니다. 열쇠입니다.');
    if (S.boom.some(c => boomCells(c).includes(i))) notes.push(`폭탄이 예고된 칸입니다. 피해 ${TYPES.bomber.atk}.`);
    return notes.join(' ');
  }
  const e = enemyAt(i), a = allyAt(i);
  if (e?.under) notes.push(`땅속의 두더지 (체력 ${e.hp}/${e.maxHp}). 이 칸은 지나갈 수 없고, 두더지는 맞지 않습니다.`);
  else if (e) notes.push(`${TYPES[e.type].name} (체력 ${e.hp}/${e.maxHp}${TYPES[e.type].atk ? `, 공격 ${TYPES[e.type].atk}` : ''}). ${TYPES[e.type].desc}${e.rooted ? ` ${e.rooted}턴 동안 움직이지 못합니다.` : ''}${e.charm ? ` 부적: ${e.charm.turns}턴 뒤 3x3 폭발, 피해 ${e.charm.dmg}.` : ''}${e.poison ? ` 중독: ${e.poison}턴 동안 턴이 끝날 때 피해 ${CFG.poison.damage}.` : ''}${has('revenge') && e.grudge ? ' 복수 대상: 피해 2배.' : ''}`);
  else if (a) notes.push(describeAlly(a));
  else if (i === S.player) notes.push('플레이어.');
  if (pillarAt(i)) return '기둥. 이동, 구체, 빔을 모두 막습니다. 적의 차례가 끝날 때마다 다른 자리로 옮겨 갑니다.';
  const special = S.special[i];
  if (special) {
    const t = TILES[special.type];
    notes.push(`${t.name}. ${t.desc}${special.type === 'belt' ? ` 방향: ${DIR_NAMES[special.dir.join()]}.` : ''}${special.type === 'portal' ? ` 짝: ${place(special.pair)}.` : ''}`);
    if (barrelAt(i)) {
      if (S.fuseAt === i) notes.push('달아올랐습니다. 이번 턴이 끝나면 터집니다.');
      return notes.join(' ');
    }
  }
  const cage = S.jails.find(j => j.pos === i);
  if (cage) notes.push(`감옥 (적 차례 ${cage.turns}번). 갇힌 적은 움직이지도 공격하지도 못합니다. 이 칸은 무너지지 않습니다. 보스는 가둘 수 없습니다.`);
  if (S.special[i]?.trap && S.special[i].type !== 'spike') notes.push(`함정 컨베이어입니다. 밟거나 실려 가면 피해 ${CFG.engineer.damage}. 한 번 터지면 사라집니다.`);
  for (const o of S.enemies) {
    if (o.type === 'lord' && o.aim?.[0] === i) notes.push('그림자 군주가 다음 차례에 순간이동해 올 칸입니다. 도착하자마자 벱니다.');
    const bomb = (o.bombs || []).find(b => b.pos === i);
    if (bomb) notes.push(`폭탄광의 폭탄. ${bomb.turns}번째 적 차례 뒤 십자로 터집니다. 피해 ${TYPES.mad.atk}.`);
    else if ((o.bombs || []).some(b => boomCells(b.pos).includes(i))) notes.push(`폭탄광의 폭탄이 터질 범위입니다. 피해 ${TYPES.mad.atk}.`);
  }
  if (S.enemies.some(o => o.mark === i)) notes.push(`고드름이 떨어질 칸입니다. 피해 ${CFG.icicle}.`);
  if (S.enemies.some(o => o.type === 'mole' && o.aim?.includes(i))) notes.push(`두더지가 튀어나올 칸입니다. 피해 ${TYPES.mole.atk}, 타일이 부서집니다.`);
  if (S.fuseAt !== null && blastCells(S.fuseAt).includes(i)) notes.push('이번 턴 끝에 터지는 화약통의 주변입니다.');
  for (const o of S.orbs.filter(o => o.pos === i)) notes.push(`구체. 적의 차례에 ${DIR_NAMES[o.dir.join()]}으로 한 칸 날아갑니다. 맞으면 피해 ${CFG.shadow.orbDamage}.`);
  if (S.orbs.some(o => offset(o.pos, ...o.dir) === i)) notes.push('다음 적 차례에 구체가 날아옵니다.');
  if (S.beam?.includes(i)) notes.push(`다음 적 차례에 그림자 빔이 지나갑니다. 피해 ${TYPES.shadow.atk}.`);
  if (S.boom.some(c => boomCells(c).includes(i))) notes.push(`폭탄이 예고된 칸입니다. 피해 ${TYPES.bomber.atk}.`);
  const ride = legalSteps().includes(i) ? rideEnd(i) : i;
  if (ride !== i) notes.push(`여기로 걸으면 ${place(ride)}에 도착합니다.`);
  if (i === S.key) notes.push(has('keyfinder') ? `날개 달린 열쇠. 턴이 끝날 때마다 ${CFG.keySpeed}칸씩 따라옵니다.` : '열쇠. 지나가면 얻습니다.');
  for (const d of S.discs.filter(d => d.pos === i)) notes.push(`날아간 방패. ${d.turns}턴 뒤 돌아옵니다.`);
  if (dropAt(i)) notes.push(`보급품: ${SUPPLIES[dropAt(i).id].name}. 지나가면 줍습니다.`);
  if (chestAt(i)) notes.push('도박사의 상자. 지나가면 열립니다. 타일이 무너지면 사라집니다.');
  if (trapAt(i)) notes.push('설치한 덫. 적이 밟으면 발동합니다.');
  if (webAt(i)) notes.push('거미줄. 들어서면 이동이 끝납니다. 화염병으로 태울 수 있습니다.');
  const bomb = S.bombs.find(b => b.pos === i);
  if (bomb) notes.push(bomb.fuse > 1 ? '폭탄. 다음 턴이 끝날 때 터집니다.' : '폭탄. 이번 턴이 끝나면 터집니다.');
  if (S.fire[i]) notes.push('불타는 칸입니다.');
  if (!notes.length) notes.push(['구멍입니다.', '금이 간 타일입니다. 한 번 더 무너지면 사라집니다.', '단단한 타일입니다.'][S.tiles[i]]);
  if (S.warn.includes(i)) notes.push(holdFast(i) ? (jailAt(i) ? '감옥이 있어 이번 턴에는 무너지지 않습니다.' : '돌이 되어 움직이지 못하는 동안에는 무너지지 않습니다.') : lightFoot(i) ? '가벼운 발 덕분에 여기서 턴을 끝내면 무너지지 않습니다.' : '이번 턴이 끝나면 타일이 한 단계 무너집니다.');
  return notes.join(' ');
}

// 지금 때릴 수 없는 까닭
const blockedReason = () => iced() ? '몸이 얼어 공격할 수 없습니다.' : flying() ? '날개를 펼친 동안에는 공격할 수 없습니다.'
  : S.attacked ? '이번 턴의 공격은 이미 썼습니다.' : !armed() ? '방패가 모두 날아가 있습니다.' : '지금 무기가 닿지 않습니다.';

// 구역과 저주의 상태 표시: [글, 설명]
function statusChips() {
  const list = [], z = zone();
  if (S.over) list.push([`과부하 ${S.over}단계: 피해 ${CFG.overload[S.over].mult}배, 내구도 ${overCost(S.over)}`, '다음 공격에 적용됩니다.']);
  for (const [id, turns] of Object.entries(S.buffs)) list.push([`${BUFFS[id].name} ${turns}턴`, BUFFS[id].desc]);
  if (S.drain > 0) list.push([`시간 도둑질: 걸음 -${S.drain}`, '시간도둑에게 맞아 이번 굴림의 걸음이 줄었습니다.']);
  if (S.enemies.some(isElite)) list.push([`엘리트: ${S.enemies.filter(isElite).map(e => TYPES[e.type].name).join(', ')}`, '쓰러뜨려야 웨이브가 끝납니다. 처치하면 유물 보상이 한 번 더 나옵니다.']);
  if (isAlchemist()) list.push([`풀 ${S.bag.grass} 꽃 ${S.bag.flower} 약초 ${S.bag.herb}`, '땅의 풀, 꽃, 약초를 밟아 뽑습니다. 제조에 씁니다.'], [`사용권 ${S.charges}`, '방어막, 무적, 힘, 기절 능력을 쓸 때마다 1장씩 씁니다.']);
  if (S.smoke > 0) list.push([`연막 ${S.smoke}턴`, '적이 나를 보지 못합니다.']);
  if (S.aegis) list.push([`방패 ${S.aegis.hp}`, '공격이 오는 방향과 방패의 방향이 같을 때만 막습니다.']);
  if (isCreditor()) { const st = stock(), f = n => (n > 0 ? '+' : '') + n; list.push([`주식 A ${st.A} (${f(st.dA)}) ${st.held.A}주`, `A는 정해진 흐름을 따라 움직이고, 내가 적을 처치하면 오르고 맞으면 내립니다. 다음 턴 기본 흐름은 ${stockClamp(CFG.creditor.stock.start + stockWave(st.t + 1) + st.bias)}입니다.`], [`주식 B ${st.B} (${f(st.dB)}) ${st.held.B}주`, 'B는 매 턴 무작위로 정해집니다. A가 오르면 B의 범위는 내려갑니다. 한 주씩 사고팔고 턴을 쓰지 않습니다.']); }
  if (isSpiderman()) list.push([`거미 ${palSpiders().length}마리`, '거미가 많을수록 최대 체력이 늘어납니다. 없으면 2까지 약해집니다. 거미는 5턴 뒤 사라집니다.']);
  if (isSummoner()) list.push([`하수인 ${minionCount()}/${CFG.summoner.max}`, '불러낸 하수인의 수입니다. 최대 10명까지 둡니다.']);
  if (S.allies.some(a => a.kind === 'twin')) list.push(['그림자 쌍둥이', '내가 지난 턴에 한 행동을 한 턴 늦게 따라 합니다.']);
  if (lastShot()) list.push(['마지막 한 발', '체력이 1입니다. 주 무기와 보조 무기가 두 번씩 들어갑니다.']);
  if (S.invuln > 0) list.push(['무적', '이번 턴 적의 차례까지 피해를 받지 않습니다.']);
  if (S.power > 0) list.push([`힘 ${S.power}턴`, '공격력이 올랐습니다.']);
  if (has('tentacle') && !S.tentacle) list.push([`촉수 ${Math.min(S.tStreak, CFG.tentacle.streak)}/${CFG.tentacle.streak}`, '3턴 연속으로 매 턴 적을 처치하면 촉수가 깨어납니다.']);
  if (S.tentacle) list.push(['촉수 활동 중', '내 몸에서 뻗어 나와 턴마다 적 둘까지 때리고 물어뜯습니다. 웨이브가 끝나면 거두어집니다.']);
  if (isMessiah()) list.push(S.riseUsed ? ['부활 사용함', '이번 웨이브의 부활을 썼습니다.'] : ['부활 준비됨', '쓰러지거나 떨어져도 체력 절반으로 한 번 살아납니다.']);
  if (S.sanct) list.push([`성역 ${S.sanct.turns}턴`, '3x3은 무너지지 않고 안에서 받는 피해가 줄어듭니다.']);
  if (S.debt > 0) list.push([`빚 ${S.debt} ZIX$`, '다음 웨이브 시작에 갚고, 남으면 이자가 붙습니다.']);
  if (weapon().reload && S.reload > 0) list.push([`대포 장전 ${S.reload}턴`, '장전이 끝나면 다시 쏠 수 있습니다.']);
  if (isWizard()) list.push([`마력 ${mana()}/${CFG.wizard.max}`, '턴마다 1씩 찹니다. 주문에 씁니다.']);
  if (S.barrier) list.push([`방어막 ${S.barrier.hp} (${S.barrier.turns}턴)`, '받는 피해를 먼저 막습니다.']);
  if (isRobot()) list.push(S.suit ? [`슈트 체력 ${S.suit.hp}/${CFG.robot.suitHp}`, `피해 +${CFG.robot.atk}, 걸음 ${CFG.robot.steps}. 슈트가 먼저 피해를 막고, 다 닳으면 벗겨집니다.`]
    : S.suitIn > 0 ? [`슈트 도착까지 ${S.suitIn}턴`, '슈트가 날아오고 있습니다.'] : ['슈트 없음', '슈트를 부르면 5턴 뒤 도착합니다.']);
  if (JOBS[S.job].chests && !S.tutorial) list.push([`상자 ${S.chestCount}/${CFG.chest.max}`, '이번 웨이브에 나온 상자']);
  if (JOBS[S.job].morph && !S.tutorial) list.push([morphed() ? `괴물 ${S.morphLeft}턴: 피해 +${CFG.morph.atk}, 체력 +${CFG.morph.hp}` : `변신까지 ${Math.max(0, S.morphIn)}턴`, '4턴마다 빨간 괴물이 됩니다. 괴물일 때 핸드를 씁니다.']);
  if (!S.tutorial) {
    const m = Daily.current();
    list.push([`오늘의 도전: ${m.text} (${Math.min(m.value, missionProgress(m))}/${m.value}) 보상 ${rewardName(m.reward)}`, `${Daily.minutesLeft()}분 뒤 바뀝니다. 깨면 바로 다음 도전이 나옵니다.`]);
  }
  if (has('necromancer')) list.push([`영혼 ${souls()}개${S.revives ? `, 부활권 ${S.revives}` : ''}`, '적이 쓰러질 때마다 영혼을 얻습니다. 해골 병사 보급품은 6턴마다 받습니다.']);
  if (S.curse) list.push([`${curse().name} ${S.curse.turns}턴: ${curse().desc}`, '저주의 턴']);
  if (z === 'ice' && !S.tutorial) list.push([iced() ? `동결 ${S.chill}턴` : `동결까지 ${CFG.frost.limit - S.idle}턴`, zoneOf().desc]);
  if (z === 'factory') {
    const wait = CFG.factory.every - S.turn % CFG.factory.every;
    list.push([S.fuseAt !== null ? '화약통 폭발: 이번 턴 끝' : `화약통 예고 ${wait}턴 뒤`, zoneOf().desc]);
  }
  if (z === 'cursed') {
    const every = CFG.shuffle.every, wait = every - (S.turn - 1) % every;
    list.push([wait === 1 ? '다음 턴에 적 자리 바뀜' : `${wait}턴 뒤 적 자리 바뀜`, zoneOf().desc]);
  }
  if (S.witch > 0) list.push([`음료 효과 ${S.witch}턴`, ITEMS.witch.desc]);
  if (S.frozen) list.push(['시간 정지', ITEMS.hourglass.desc]);
  if (S.webbed) list.push(['거미줄에 걸림', '이번 턴에는 더 움직일 수 없습니다.']);
  if (weapon().shots > 1 && !S.attacked && !has('bloodsword')) list.push([`저격 ${weapon().shots - S.shots}번 남음`, weapon().desc]);
  if (has('bloodsword')) list.push([`피 섞인 검: 공격 ${S.warded ? 0 : Math.max(0, bloodLimit() - S.shots)}번 남음${innate('bloodsword') ? '' : `, 받는 피해 ${CFG.bloodHurt}배`}`, ITEMS.bloodsword.desc]);
  if (S.slate) list.push([`석화 ${S.slate.turns}턴, 추가 체력 ${S.slate.hp}${stoneLocked() ? ', 이번 턴 이동 불가' : ''}`, SUPPLIES.slate.desc]);
  for (const r of S.repairs) list.push([`${gearTitle(r.key)} 수리 ${r.turns}턴`, SUPPLIES.wrench.desc]);
  if (S.discs.length) list.push([`날아간 방패 ${S.discs.length}`, '턴이 끝날 때 공격하고 돌아옵니다.']);
  return list;
}

// 칸을 눌렀을 때
function tapCell(i) {
  if (!acting()) return;
  const e = lit(i) ? foeAt(i) : null, prev = S.path[S.path.length - 2];
  if (S.mode?.type === 'supply') { S.notice = ''; useSupply(i); return; }
  if (S.mode?.type === 'aim') { S.notice = ''; aimAegis(i); return; }
  if (S.mode?.type === 'hook') { S.notice = ''; if (hookTargets().includes(i)) hook(i); else S.mode = null; return; }
  if (S.mode?.type === 'trap') { S.notice = ''; if (trapSpots().includes(i)) placeTrap(i); else S.mode = null; return; }
  if (S.mode?.type === 'dig') { S.notice = ''; if (digSpots().includes(i)) dig(i); else S.mode = null; return; }
  if (S.mode?.type === 'turret') { S.notice = ''; if (turretSpots().includes(i)) placeTurret(i); else S.mode = null; return; }
  if (S.mode?.type === 'side') { S.notice = ''; if (sideTargets().includes(i)) useSide(i); else S.mode = null; return; }
  if (S.mode?.type === 'skill') { S.notice = ''; skillTap(i); return; }
  S.notice = describe(i);
  if (e) {
    if (!canTarget(e) || S.attacked) S.notice += ` ${blockedReason()}`;
    else { S.notice = ''; attack(e); }
  } else if (lit(i) && barrelAt(i)) {
    if (barrelTargets().includes(i)) { S.notice = ''; attackBarrel(i); }
    else S.notice += ` ${blockedReason()}`;
  } else if (legalSteps().includes(i)) { S.notice = ''; step(i); }
  else if (canUndo() && prev && prev.pos === i) { S.notice = ''; undo(); }
}

function renderHud() {
  if (S.floor > best && !S.tutorial) { best = S.floor; try { localStorage.setItem('best-floor', best); } catch (_) {} }
  const ratio = Math.round(S.hp / S.maxHp * 100);
  $('hud').innerHTML =
    `<span>웨이브<b>${S.floor}${isBossFloor() ? ' 보스' : ''}${S.endless && S.floor > CFG.ending ? ' 무한' : ''}</b></span>` +
    `<span title="${zoneOf().desc}">구역<b>${zoneOf().name}</b></span>` +
    `<span title="${JOBS[S.job].desc}">직업<b>${JOBS[S.job].name}</b></span>` +
    `<span class="life">${sprite('heart', 'sprite icon')}<span class="bar"><span style="width:${ratio}%"></span></span><b>${S.hp}/${S.maxHp}${S.slate?.hp ? `<i class="shell">+${S.slate.hp}</i>` : ''}</b></span>` +
    `<span class="money">${sprite('coin', 'sprite icon')}<b>${S.zix} ZIX$</b></span>` +
    `<span class="money dark">${sprite('darkcoin', 'sprite icon')}<b>${S.dark} Dark ZIX$</b></span>` +
    (shadowFight() ? '<span>목표<b>그림자왕 처치</b></span>' : `<span>처치<b>${S.kills}/${CFG.goal}</b></span>` +
    `<span>열쇠<b>${S.hasKey ? '보유' : '없음'}</b></span>`) +
    `<span>턴<b>${S.turn}</b></span><span>최고<b>${best}</b></span>` +
    `<span>붕괴<b>${quietFight() ? '없음' : `${crumble() || collapseCount()}칸`}</b></span>` +
    (shadowFight() ? '' : `<span>복구<b>${bomberAlive() ? `매 턴 ${CFG.bomber.refill}칸` : zone() === 'shade' ? `매 턴 ${CFG.shade.refill}칸` : refillGap() === 1 ? '매 턴' : `${refillGap()}턴마다`}</b></span>`);
  const gear = [[weapon(), gearKey(S.weapon)], ...(sidearm() ? [[sidearm(), S.sidearm]] : []), ...S.equipped.map(id => [ITEMS[id], id])];
  let chips = gear.map(([g, key]) => {
    const w = wearInfo(key);
    return `<li title="${g.desc} ${w.text}"${w.off ? ' class="off"' : ''}>${sprite(g.icon, 'sprite icon')}${g.name}${w.short ? `<em${w.low ? ' class="low"' : ''}>${w.short}</em>` : ''}</li>`;
  }).join('');
  chips += statusChips().map(([text, title]) => `<li class="status" title="${title}">${text}</li>`).join('');
  $('gear').innerHTML = chips;
}

// 판 옆의 장비 목록
function renderLoadout() {
  const entry = ([g, key]) => {
    const w = wearInfo(key);
    return `<li${w.off ? ' class="off"' : ''}>${sprite(g.icon, 'sprite icon')}<div><strong>${g.name}${w.text ? `<em${w.low ? ' class="low"' : ''}>${w.text}</em>` : ''}</strong><span>${g.desc}</span></div></li>`;
  };
  const group = (title, list, limit) => `<h4>${title} <em>${list.length}/${limit}</em></h4>` +
    (list.length ? `<ul>${list.map(entry).join('')}</ul>` : '<p class="none">없음</p>');
  const items = type => worn(type).map(id => [id === 'stone' && S.stoneUsed ? { ...ITEMS[id], name: `${ITEMS[id].name} (이번 웨이브에 사용함)` } : ITEMS[id], id]);
  const job = JOBS[S.job];
  $('loadout').innerHTML = `<h4>직업</h4><ul><li>${sprite(job.icon, 'sprite icon')}<div><strong>${job.name}</strong><span>${job.desc}</span></div></li></ul>` + group('무기', [[weapon(), gearKey(S.weapon)]], 1) + group('보조 무기', sidearm() ? [[sidearm(), S.sidearm]] : [], 1) +
    group('유물', items('relic'), equipLimit('relic')) + group('패시브', items('passive'), equipLimit('passive'));
}

const ALLY_ART = { sea: 'sea', spiderling: 'spiderling', twin: 'twin', zombie: 'zombie', turret: 'turret', clone: 'clone', barricade: 'barricade', skeleton: 'skeleton', larry: 'larry', king: 'king' };

function renderBoard() {
  const targeting = S.mode?.type;
  const steps = new Set(targeting ? [] : legalSteps());
  const hooks = new Set(targeting === 'hook' ? hookTargets() : []);
  const spots = new Set(targeting === 'trap' ? trapSpots() : targeting === 'dig' ? digSpots() : targeting === 'turret' ? turretSpots() : []);
  const aims = new Set(targeting === 'side' ? sideTargets() : targeting === 'skill' ? skillTargets() : []);
  const trail = new Set(S.path.slice(0, -1).map(p => p.pos));
  const danger = new Set(), blast = new Set();
  const ice = new Set(S.enemies.map(e => e.mark).filter(i => i !== null && i !== undefined));
  ice.forEach(i => danger.add(i));
  for (const e of S.enemies) {
    if (e.aim) e.aim.forEach(i => danger.add(i));
    if (e.charging) neighbors(e.pos).forEach(i => danger.add(i));
    for (const b of e.bombs || []) { boomCells(b.pos).forEach(i => danger.add(i)); blast.add(b.pos); }
  }
  S.bombs.forEach(b => blastCells(b.pos).forEach(i => blast.add(i)));
  if (S.fuseAt !== null) blastCells(S.fuseAt).forEach(i => blast.add(i));
  S.boom.forEach(c => boomCells(c).forEach(i => danger.add(i)));
  S.boom.forEach(c => blast.add(c));
  S.beam?.forEach(i => danger.add(i));
  S.orbs.forEach(o => { const j = offset(o.pos, ...o.dir); if (j >= 0 && !pillarAt(j)) danger.add(j); });
  const barrels = new Set(targeting ? [] : barrelTargets());
  const risk = beltRisk() ? beltNext(S.player) : -1;
  const back = new Set(S.returns.flatMap(r => returnPath(r.tip)));
  [...$('board').children].forEach((b, i) => {
    if (!lit(i)) { // 어둠 속은 보스의 예고와 열쇠의 빛만 보인다
      b.className = 'cell dark' + (targeting === 'supply' ? ' aimable' : '');
      b.innerHTML = (S.boom.some(c => boomCells(c).includes(i)) ? '<i class="danger"></i>' : '') + (S.key === i ? '<i class="glint"></i>' : '');
      b.setAttribute('aria-label', `${place(i)} ${describe(i)}`);
      return;
    }
    const t = S.tiles[i];
    const warned = S.warn.includes(i) && !lightFoot(i) && !holdFast(i) && !inSanct(i);
    const special = t > 0 ? S.special[i] : null;
    b.className = 'cell' + (t === 0 ? ' hole' : t === 1 ? ' cracked' : '') + (special ? ` sp-${special.type}` : '') +
      (S.beam?.includes(i) ? ' beamline' : '') + (warned ? ' warn' : '') + (inSanct(i) ? ' sanct' : '') + (inCloud(i) ? ' cloud' : '') + (inFoot(i) ? ' foot' : '') + (S.aegis && i === S.player ? ' aegis' : '') + (targeting === 'supply' ? ' aimable' : '');
    b.dataset.ag = S.aegis && i === S.player ? S.aegis.dir.join() : '';
    const e = enemyAt(i), a = allyAt(i), bomb = S.bombs.find(x => x.pos === i), thrown = S.enemies.flatMap(o => o.bombs || []).find(x => x.pos === i);
    let h = '';
    if (special?.type === 'belt') h += `<i class="mark belt" style="transform:rotate(${TURN[special.dir.join()]}deg)">${sprite('belt')}</i>`;
    if (special?.type === 'portal' || special?.type === 'spring') h += `<i class="mark">${sprite(special.type)}</i>`;
    if (special?.type === 'portal' && special.no) h += `<i class="pairno p${special.no}">${special.no}</i>`;
    if (special?.trap) h += `<i class="snared">${sprite('snare')}</i>`;
    if (i === risk) h += '<i class="risk"></i>';
    if (S.fire[i]) h += '<i class="flame"></i>';
    if (webAt(i)) h += `<i class="web">${sprite('web')}</i>`;
    if (trapAt(i)) h += `<i class="trapped">${sprite('trap')}</i>`;
    if (spots.has(i)) h += '<i class="hookspot"></i>';
    if (danger.has(i)) h += '<i class="danger"></i>';
    if (blast.has(i)) h += '<i class="blast"></i>';
    if (!S.attacked && !targeting && !pillarAt(i) && inReach(i)) h += '<i class="range"></i>';
    if (back.has(i)) h += '<i class="back"></i>';
    if (steps.has(i)) h += '<i class="step"></i>';
    if (hooks.has(i)) h += '<i class="hookspot"></i>';
    if (trail.has(i) && i !== S.player) h += '<i class="trail"></i>';
    const herb = herbAt(i);
    if (herb) h += `<i class="drop herb">${sprite(herb.kind)}</i>`;
    if (dropAt(i)) h += `<i class="drop">${sprite(SUPPLIES[dropAt(i).id].icon)}</i>`;
    if (chestAt(i)) h += `<i class="drop chest">${sprite('chest')}</i>`;
    if (ice.has(i)) h += `<i class="icicle">${sprite('icicle')}</i>`;
    if (i === S.player && flying()) h += sprite('wings', 'sprite wingsback', 'data-unit="player"');
    if (i === S.player) h += (S.guard ? '<i class="guard"></i>' : '') + sprite(morphed() ? 'beast' : isRobot() ? (S.suit ? 'robot' : 'player') : JOBS[S.job].icon, `sprite piece${S.slate ? ' stoned' : S.witch > 0 ? ' boosted' : ''}`, 'data-unit="player"');
    if (a && (!a.cells || a.pos === i)) {
      if (gearHas(a, 'wings')) h += sprite('wings', 'sprite wingsback', `data-unit="${a.id}"`);
      h += sprite(a.kind === 'minion' ? 'sm_' + a.form : ALLY_ART[a.kind], a.cells ? 'sprite piece big' : 'sprite piece', `data-unit="${a.id}"`) + `<i class="num ally">${a.pal ? a.turns : a.hp}</i>`;
      if (a.kind === 'clone') h += `<i class="tag">${a.n + 1}</i>`;
      if (a.kind === 'turret' && S.turretUp) h += '<i class="tag up">UP</i>';
    }
    if (special?.type === 'barrel') h += sprite('barrel', 'sprite piece') + (barrels.has(i) ? '<i class="target"></i>' : '') + (S.fuseAt === i ? '<i class="fusing"></i>' : '');
    if (pillarAt(i)) h += sprite('pillar', 'sprite piece');
    for (const o of enemyAt(i) ? [] : S.orbs.filter(o => o.pos === i)) h += `<i class="orb" data-at="${i}" style="--dx:${o.dir[1]};--dy:${o.dir[0]}"></i>`;
    if (e?.under) h += sprite('mound', 'sprite piece', `data-unit="${e.id}"`);
    else if (e) {
      h += sprite(e.type, `sprite piece${e.type === 'ghost' && !e.ready ? ' faded' : ''}${e.type === 'shadow' ? ' king' : ''}`, `data-unit="${e.id}"`);
      if (!S.attacked && !targeting && worthHitting(e)) h += '<i class="target"></i>';
      h += `<i class="num">${e.hp}</i>`;
      if (hasShield(e)) h += `<i class="face ${SIDE[e.face.join()]}"></i>`;
      if (e.rooted) h += `<i class="rooted">${e.rooted}</i>`;
      if (e.net > 0) h += `<i class="rooted">망${e.net}</i>`;
      if (e.poison) h += `<i class="poisoned">독${e.poison}</i>`;
      if (e.charm) h += `<i class="charmed">부적${e.charm.turns}</i>`;
      if (has('revenge') && e.grudge) h += '<i class="grudge">x2</i>';
      if (willStrike(e) || willCast(e)) h += `<i class="intent">${sprite('strike')}</i>`;
    }
    const cage = S.jails.find(j => j.pos === i);
    if (cage) h += `<i class="jail"><b>${cage.turns}</b></i>`;
    if (aims.has(i)) h += '<i class="target aim"></i>';
    if (i === S.key) h += sprite(has('keyfinder') ? 'keywing' : 'key', e || a || i === S.player ? 'sprite corner' : 'sprite piece');
    if (S.discs.some(d => d.pos === i)) h += sprite('disc', 'sprite corner hover');
    if (bomb) h += sprite('bomb', e || a || i === S.player ? 'sprite corner' : 'sprite piece') + `<i class="fuse">${bomb.fuse}</i>`;
    if (thrown) h += sprite('bomb', e || a || i === S.player ? 'sprite corner' : 'sprite piece') + `<i class="fuse">${thrown.turns}</i>`;
    b.innerHTML = h;
    b.setAttribute('aria-label', `${row(i) + 1}행 ${col(i) + 1}열 ${describe(i)}`);
  });
}

// 보급품을 겨눌 때 영향 범위를 미리 보여 준다
function preview(i) {
  const id = supplyMode(), cells = id ? new Set(supplyArea(id, i)) : null;
  [...$('board').children].forEach((b, j) => b.classList.toggle('preview', !!cells?.has(j)));
}

function overHint() {
  const { mult, cost } = CFG.overload[S.over], side = sidearm();
  const short = [!overWeapon(S.over) && '주 무기', side && !side.dig && !overSide(S.over) && side.name].filter(Boolean);
  return `과부하 ${S.over}단계: 다음 공격의 피해가 ${mult}배가 되고 내구도 ${cost}을 씁니다.${short.length ? ` 내구도가 모자란 무기: ${short.join(', ')}.` : ''}`;
}

function renderControls() {
  let faces = '<span class="die empty">?</span>'.repeat(2);
  if (S.rolled) faces = S.dice.map((v, k) => {
    if (S.picking) return `<button class="die pickable${S.picks.includes(k) ? ' on' : ''}" data-die="${k}">${v}</button>`;
    const unused = S.chosen && k < 2 + CFG.eyeDice && !S.chosen.includes(k);
    return `<span class="die${unused ? ' unused' : ''}">${v}</span>`;
  }).join('');
  if (flying()) faces = `<span class="wingmark">${sprite('wings', 'sprite icon')}날개 비행</span>`;
  if (stoneLocked()) faces = '<span class="wingmark">석화: 이동 불가</span>';
  if (iced()) faces = `<span class="wingmark">동결 ${S.chill}턴</span>`;
  const job = JOBS[S.job];
  if (job.steps && S.rolled && !flying() && !stoneLocked() && !iced()) faces += `<span class="mod">${job.name} ${job.steps}</span>`;
  $('dice').innerHTML = faces + `<span class="left">남은 걸음 ${S.steps}</span>`;

  $('roll').disabled = !(acting() && !S.rolled);
  $('bonus').disabled = !(acting() && S.bonus);
  $('undo').disabled = !canUndo();
  $('end').disabled = !canEnd();
  $('swap').disabled = !acting();

  const worth = (item, label, key, ready, cd = 0) =>
    [item, equipped(item) || innate(item), cd > 0 ? `${label} (${cd}턴 뒤)` : `${label} (${key})`, ready];
  const t = turret(), side = sidearm();
  const skills = [
    ['overload', !S.tutorial, S.over ? `과부하 ${S.over}단계: ${CFG.overload[S.over].mult}배 (O)` : '과부하 끔 (O)', able() && (canOver() || S.over > 0)],
    ['side', !!side, side && (S.cd[S.sidearm] > 0 ? `${side.name} (${S.cd[S.sidearm]}턴 뒤)` : S.sided ? `${side.name} (사용함)` : `${side.name} (J)`), sideTargets().length > 0],
    ['turret', (equipped('turret') || innate('turret')) && turrets().length < turretMax(), S.cd.turret > 0 ? `터렛 설치 (${S.cd.turret}턴 뒤)` : turretMax() > 1 ? `터렛 설치 ${turrets().length}/${turretMax()} (Q)` : '터렛 설치 (Q)', turretSpots().length > 0],
    ['mend', has('turret') && !!t, S.cd.mend > 0 ? `터렛 수리 (${S.cd.mend}턴 뒤)` : `터렛 수리 ${CFG.turretMendCost} ZIX$ (P)`, canMend()],
    ['upgrade', has('turret') && !S.turretUp, `터렛 업그레이드 ${CFG.turretUpCost} ZIX$ (U)`, canUpgradeTurret()],
    ['clone', equipped('clone') || innate('clone'), S.cd.clone > 0 ? `분신 (${S.cd.clone}턴 뒤)` : '분신 (N)', canClone()],
    ['soulheal', has('necromancer'), `영혼 회복 -${CFG.necro.heal.cost} (Y)`, canSoulHeal()],
    ['soulrevive', has('necromancer'), `부활권 만들기 -${CFG.necro.revive.cost}${S.revives ? ` (보유 ${S.revives})` : ''}`, canSoulRevive()],
    ['larry', has('necromancer'), larry() ? '래리 (불러 둠)' : `래리 부르기 -${CFG.necro.larry.cost}`, canLarry()],
    ['king', has('necromancer'), king() ? '해골왕 (불러 둠)' : S.kingRevive ? `해골왕 (${S.kingRevive.turns}턴 뒤)` : `해골왕 부르기 -${CFG.necro.king.cost}`, canKing()],
    ['mbarrier', isWizard(), `방어막 -${CFG.wizard.barrier.cost} (6)`, canSkill('barrier')],
    ['mwhip', isWizard(), `마력 채찍 -${CFG.wizard.whip.cost} (7)`, canSkill('whip')],
    ['mportal', isWizard(), `차원포탈 -${CFG.wizard.portal.cost} (8)`, canSkill('portal')],
    ['msolar', isWizard(), `솔라리스의 눈 -${CFG.wizard.solar.cost} (9)`, canSkill('solar')],
    ['rcall', isRobot() && !S.suit, S.suitIn > 0 ? `슈트 조립 중 (${S.suitIn}턴 뒤)` : '슈트 호출 (6)', canSkill('call')],
    ['rbeam', isRobot() && !!S.suit, cdLeft('beam') ? `빔 (${cdLeft('beam')}턴 뒤)` : '빔 발사 (7)', canSkill('beam')],
    ['rmissile', isRobot() && !!S.suit, cdLeft('missile') ? `미사일 폭격 (${cdLeft('missile')}턴 뒤)` : '미사일 폭격 (8)', canSkill('missile')],
    ['rblast', isRobot() && !!S.suit, `자폭 ${CFG.robot.blast.dmg}/-${CFG.robot.blast.self} (9)`, canSkill('blast')],
    ['rshield', isRobot() && !!S.suit, cdLeft('rshield') ? `방패 (${cdLeft('rshield')}턴 뒤)` : '방패 (0)', canSkill('shield')],
    ['hand', morphed(), S.handed ? '핸드 (사용함)' : '핸드: 적을 끌어오기 (L)', canHand()],
    ['dig', ...worth('shovel', '삽질', 'I', digSpots().length > 0, S.cd.shovel).slice(1)],
    ['rewind', ...worth('rewind', '되감기', '/', canRewind(), 0).slice(1)],
    ['cshield', isCreditor(), `보호막 ${CFG.creditor.shield.cost} ZIX$ (6)`, canSkill('cshield')],
    ['sbuya', isCreditor(), `A 사기 ${stock().A}`, canTrade('A', 'buy')],
    ['ssella', isCreditor(), `A 팔기 ${stock().A} (${stock().held.A}주)`, canTrade('A', 'sell')],
    ['sbuyb', isCreditor(), `B 사기 ${stock().B}`, canTrade('B', 'buy')],
    ['ssellb', isCreditor(), `B 팔기 ${stock().B} (${stock().held.B}주)`, canTrade('B', 'sell')],
    ['wnet', isSpiderman(), cdLeft('webnet') ? `거미줄 치기 (${cdLeft('webnet')}턴 뒤)` : '거미줄 치기 (6)', canSkill('webnet')],
    ['wshot', isSpiderman(), `거미줄 이동 ${Math.max(0, CFG.spiderman.moves - (S.webMoves || 0))}/${CFG.spiderman.moves} (7)`, canSkill('webshot')],
    ['sumsoldier', isSummoner(), cdLeft('sumsoldier') ? `${SUMMONS.soldier.name} (${cdLeft('sumsoldier')}턴 뒤)` : `${SUMMONS.soldier.name} 소환 (6)`, canSkill('sumsoldier')],
    ['sumarcher', isSummoner(), cdLeft('sumarcher') ? `${SUMMONS.archer.name} (${cdLeft('sumarcher')}턴 뒤)` : `${SUMMONS.archer.name} 소환 (7)`, canSkill('sumarcher')],
    ['sumguard', isSummoner(), cdLeft('sumguard') ? `${SUMMONS.guard.name} (${cdLeft('sumguard')}턴 뒤)` : `${SUMMONS.guard.name} 소환 (8)`, canSkill('sumguard')],
    ['sumbat', isSummoner(), cdLeft('sumbat') ? `${SUMMONS.bat.name} (${cdLeft('sumbat')}턴 뒤)` : `${SUMMONS.bat.name} 소환 (9)`, canSkill('sumbat')],
    ['sumbomber', isSummoner(), cdLeft('sumbomber') ? `${SUMMONS.bomber.name} (${cdLeft('sumbomber')}턴 뒤)` : `${SUMMONS.bomber.name} 소환 (0)`, canSkill('sumbomber')],
    ['sumspirit', isSummoner(), cdLeft('sumspirit') ? `${SUMMONS.spirit.name} (${cdLeft('sumspirit')}턴 뒤)` : `${SUMMONS.spirit.name} 소환 (-)`, canSkill('sumspirit')],
    ['sumgolem', isSummoner(), cdLeft('sumgolem') ? `${SUMMONS.golem.name} (${cdLeft('sumgolem')}턴 뒤)` : `${SUMMONS.golem.name} 소환 (=)`, canSkill('sumgolem')],
    ['abrew1', isAlchemist(), `연고 제조: 풀 2 (${S.bag.grass}) → 보급품`, canSkill('brewsalve')],
    ['abrew2', isAlchemist(), `꽃즙 제조: 꽃 2 (${S.bag.flower}) → ZIX$`, canSkill('brewjuice')],
    ['abrew3', isAlchemist(), `영약 제조: 약초 2 (${S.bag.herb}) → 사용권`, canSkill('brewelixir')],
    ['abrew4', isAlchemist(), '대제조: 풀+꽃+약초 → 장비 또는 Dark ZIX$', canSkill('brewgrand')],
    ['aab1', isAlchemist(), `방어막 (권 ${S.charges})`, canSkill('ashield')],
    ['aab2', isAlchemist(), S.invuln > 0 ? '무적 중' : `무적 1턴 (권 ${S.charges})`, canSkill('ainvuln')],
    ['aab3', isAlchemist(), S.power > 0 ? `힘 (${S.power}턴 남음)` : `힘 +3 (권 ${S.charges})`, canSkill('apower')],
    ['aab4', isAlchemist(), `기절 (권 ${S.charges})`, canSkill('astun')],
    ['mmiracle', isMessiah(), cdLeft('miracle') ? `기적 (${cdLeft('miracle')}턴 뒤)` : '기적: 회복 (6)', canSkill('miracle')],
    ['mjudgment', isMessiah(), cdLeft('judgment') ? `심판 (${cdLeft('judgment')}턴 뒤)` : '심판의 빛 (7)', canSkill('judgment')],
    ['msanct', isMessiah(), S.sanct ? `성역 (${S.sanct.turns}턴 남음)` : cdLeft('sanctuary') ? `성역 (${cdLeft('sanctuary')}턴 뒤)` : '성역 (8)', canSkill('sanctuary')],
    ['mnova', isMessiah(), cdLeft('nova') ? `성광 (${cdLeft('nova')}턴 뒤)` : '성광: 밀어내기 (9)', canSkill('nova')],
    ['trap', ...worth('trap', '덫 설치', 'X', trapSpots().length > 0, S.cd.trap).slice(1)],
    ['hook', ...worth('hook', '갈고리', 'H', hookTargets().length > 0, S.cd.hook).slice(1)],
    ['eye', ...worth('eye', '도박사의 눈', 'G', canEye(), S.cd.eye).slice(1)],
    ['witch', ...worth('witch', '음료 마시기', 'V', canDrink(), S.cd.witch).slice(1)],
    ['spiders', ...worth('spiders', '거미 소환', 'M', canSpiders(), S.cd.spiders).slice(1)],
    ['aim', !!S.aegis, S.mode?.type === 'aim' ? '방패 방향: 칸을 누르세요 (.)' : `방패 방향 돌리기 (체력 ${S.aegis?.hp}, .)`, true],
    ['hourglass', ...worth('hourglass', '모래시계', 'T', canGlass(), S.cd.hourglass).slice(1)],
    ['shield', ...worth('shield', '방패 패리', 'F', canShield(), S.cd.shield).slice(1)],
    ['burger', ...worth('burger', '치즈버거', 'C', canEat(), S.cd.burger).slice(1)]
  ];
  for (const [button, show, label, ready] of skills) {
    const el = $(button);
    el.hidden = !show;
    // 부서졌거나 수리 중인 장비의 버튼은 까닭을 적는다
    const key = button === 'side' ? S.sidearm : button, item = SIDEARMS[key] || ITEMS[key];
    el.textContent = show && item && !usable(key) ? `${item.name} (${wearInfo(key).text})` : label || '';
    el.disabled = !ready;
  }
  for (const id of ['side', 'turret', 'hook', 'trap', 'dig']) $(id).classList.toggle('on', S.mode?.type === id);
  for (const [id, skill] of Object.entries(SKILL_BUTTONS)) $(id).classList.toggle('on', S.mode?.type === 'skill' && S.mode.id === skill);
  $('overload').classList.toggle('on', S.over > 0);
  $('overload').setAttribute('aria-pressed', S.over > 0);
  $('skills').hidden = !skills.some(s => s[1]);

  $('supplies').innerHTML = Array.from({ length: supplySlots() }, (_, k) => {
    const item = SUPPLIES[S.supplies[k]];
    if (!item) return '<span class="slot empty">빈 칸</span>';
    const on = S.mode?.type === 'supply' && S.mode.index === k;
    return `<button class="slot${on ? ' on' : ''}" data-supply="${k}" title="${curse().noSupply ? `${curse().name}: 보급품을 쓸 수 없습니다.` : item.desc}" ${canSupply() ? '' : 'disabled'}>${sprite(item.icon, 'sprite icon')}<span>${item.name} (${k + 1})</span></button>`;
  }).join('');

  const hint = S.picking ? '주사위 2개를 고르세요.'
    : supplyMode() === 'healpotion' ? `${SUPPLIES.healpotion.desc} 내 칸을 누르세요. Esc로 취소합니다.`
    : supplyMode() === 'slate' ? `${SUPPLIES.slate.desc} 내 칸을 누르세요. Esc로 취소합니다.`
    : supplyMode() ? `${SUPPLIES[supplyMode()].desc} ${{ warp: '옮겨 갈', barricade: '세울', skeleton: '떨어뜨릴', jail: '감옥을 만들' }[supplyMode()] || '던질'} 칸을 누르세요. Esc로 취소합니다.`
    : S.mode?.type === 'turret' ? '터렛을 놓을 옆 칸을 누르세요. Esc로 취소합니다.'
    : S.mode?.type === 'side' ? '테두리가 켜진 칸을 누르세요. Esc로 취소합니다.'
    : S.mode?.type === 'skill' ? skillHint()
    : S.mode?.type === 'hook' ? '날아갈 칸을 누르세요. Esc로 취소합니다.'
    : S.mode?.type === 'dig' ? '파낼 빈 칸을 누르세요. 그 칸은 구멍이 됩니다. Esc로 취소합니다.'
    : S.mode?.type === 'trap' ? '덫을 놓을 칸을 누르세요. Esc로 취소합니다.'
    : acting() && beltRisk() ? (S.tiles[beltNext(S.player)] > 0 ? '이대로 턴을 끝내면 함정 컨베이어에 실려 갑니다.' : '이대로 턴을 끝내면 컨베이어에 밀려 구멍에 빠집니다.')
    : iced() ? '몸이 얼어붙었습니다. 보급품만 쓸 수 있습니다. 턴을 끝내세요.'
    : stoneLocked() ? '돌이 되어 이번 턴에는 움직일 수 없습니다. 공격하고 보급품을 쓸 수 있습니다.'
    : S.over ? overHint()
    : S.webbed ? '거미줄에 걸려 더 움직일 수 없습니다.'
    : flying() ? '날개로 구멍 위를 날 수 있습니다. 걸음이 남아도 턴을 끝낼 수 있습니다.'
    : !S.rolled ? '주사위를 굴리세요. 빨간 테두리의 적은 지금 공격할 수 있습니다.'
    : S.steps ? '초록 점을 눌러 이동하세요. 걸음이 남아도 턴을 끝낼 수 있습니다.' : '공격하거나 턴을 끝내세요.';
  $('info').textContent = S.notice || hint;
  $('log').innerHTML = S.log.map(t => `<li>${t}</li>`).join('');
}

// ───── 겹쳐 뜨는 화면: 보상, 버리기, 정비와 상점, 사망 ─────
function card(attr, icon, tag, name, desc, extra = '') {
  return `<button class="card ${extra}" ${attr}>${sprite(icon, 'sprite art')}<small>${tag}</small><strong>${name}</strong><span>${desc}</span></button>`;
}
// 유물 카드 아래에는 마스터리 진행을 적는다
const masteryLine = id => ITEMS[id].type !== 'relic' ? '' : Mastery.done(id)
  ? `<i class="mast done">마스터 달성: 내구도 +${CFG.mastery.durability}${CFG.cooldown[id] ? `, 쿨타임 -${CFG.mastery.cooldown}턴` : ''}</i>`
  : `<i class="mast">마스터리: 사용 ${Mastery.count('uses', id)}/${CFG.mastery.uses} 또는 처치 ${Mastery.count('kills', id)}/${CFG.mastery.kills}</i>`;
const itemCard = (attr, id, tag, extra) => card(attr, ITEMS[id].icon, tag || KIND[ITEMS[id].type], mastered(id) ? `${ITEMS[id].name} ★` : ITEMS[id].name, ITEMS[id].desc + masteryLine(id), extra);

function inventorySection(type) {
  const list = held(type), limit = { equip: equipLimit(type), hold: holdLimit(type) };
  const cards = list.map(id => itemCard(
    `data-equip="${id}" aria-pressed="${equipped(id)}" ${canToggle(id) ? '' : 'disabled'}`,
    id, wearTag(id, id === 'bloodsword' && equipped(id) && !canToggle(id) ? '공격한 턴에는 해제 불가' : id === 'wings' && S.phase === 'play' && !wingsFree() ? (equipped(id) ? '날기 전, 바닥 위에서만 해제' : '굴리기 전에만 장착') : equipped(id) ? '장착 중' : '보관 중'), equipped(id) ? 'on' : '')).join('');
  return `<h3>${KIND[type]} <em>장착 ${worn(type).length}/${limit.equip}, 소지 ${list.length}/${limit.hold}</em></h3>` +
    (cards ? `<div class="cards">${cards}</div>` : '<p class="none">아직 없습니다.</p>');
}

// 일일 도전으로 받은 업그레이드권: 쓸 수 있는 무기를 카드로 보여 준다
function ticketSection(kind) {
  const n = S.tickets?.[kind] || 0;
  if (!n) return '';
  const name = kind === 'master' ? '마스터 업그레이드권' : '주 무기 업그레이드권';
  const cards = Object.entries(WEAPONS).filter(([id]) => canTicket(kind, id)).map(([id, w]) => {
    const from = w.tiers[S.weapons[id]], to = w.tiers[S.weapons[id] + 1];
    return card(`data-ticket="${kind}:${id}"`, to.icon, `${name} 1장 사용`, `${from.name} → ${to.name}`, to.desc);
  }).join('');
  return `<h3>${name} <em>${n}장 보유</em></h3>` + (cards ? `<div class="cards">${cards}</div>` : `<p class="none">${kind === 'master' ? '상점 등급을 끝까지 올린 무기가 없습니다.' : '올릴 수 있는 무기가 없습니다.'}</p>`);
}

function shopSection() {
  const weapons = Object.entries(WEAPONS).map(([id, w]) => {
    const price = weaponPrice(id);
    if (price === null) return '';
    const owned = id in S.weapons, tier = w.tiers[owned ? S.weapons[id] + 1 : 0];
    const name = owned ? `${w.tiers[S.weapons[id]].name} → ${tier.name}` : tier.name;
    return card(`data-buy="${id}" ${S.zix < price ? 'disabled' : ''}`, tier.icon, `${owned ? '업그레이드' : '새 무기'} ${price} ZIX$`, name, tier.desc);
  }).join('');
  const full = S.supplies.length >= supplySlots();
  const supplies = Object.entries(SUPPLIES).map(([id, s]) =>
    card(`data-supplybuy="${id}" ${S.zix < s.price || full ? 'disabled' : ''}`, s.icon, `${s.price} ZIX$`, s.name, s.desc)).join('');
  const sides = Object.entries(SIDEARMS).filter(([id]) => !S.sidearms.includes(id)).map(([id, w]) =>
    card(`data-sidebuy="${id}" ${S.zix < w.price ? 'disabled' : ''}`, w.icon, `${w.price} ZIX$`, w.name, w.desc)).join('');
  const tickets = ticketSection('upgrade');
  return tickets + `<h3>상점: 무기</h3><div class="cards">${weapons || '<p class="none">모두 샀습니다.</p>'}</div>` +
    `<h3>상점: 보조 무기</h3><div class="cards">${sides || '<p class="none">모두 샀습니다.</p>'}</div>` +
    `<h3>상점: 보급품 <em>소지 ${S.supplies.length}/${supplySlots()}</em></h3><div class="cards">${supplies}</div>` +
    `<p class="darkentry"><button class="btn darkbtn" data-darkopen>${sprite('darkcoin', 'sprite icon')}Dark ZIX$ 상점</button></p>`;
}

function darkContent() {
  const cards = Object.entries(DARK).map(([id, d]) => {
    const price = darkPrice(id), n = S.perks[id];
    return card(`data-darkbuy="${id}" ${price === null || S.dark < price ? 'disabled' : ''}`, d.icon,
      price === null ? '모두 샀습니다' : `${price} Dark ZIX$`, `${d.name} (${n}/${d.prices.length})`, d.desc);
  }).join('');
  const masters = Object.entries(WEAPONS).map(([id, w]) => {
    const tier = w.tiers[w.tiers.length - 1], base = w.tiers[w.tiers.length - 2], done = S.weapons[id] === w.tiers.length - 1;
    const tag = done ? '보유 중' : masterReady(id) ? `${CFG.master.dark} Dark + ${CFG.master.zix} ZIX$` : `${base.name} 필요`;
    return card(`data-master="${id}" ${canMaster(id) ? '' : 'disabled'}`, tier.icon, tag, `${base.name} → ${tier.name}`, tier.desc, done ? 'on' : '');
  }).join('');
  return `<h2>Dark ZIX$ 상점</h2><p><b>${S.dark} Dark ZIX$</b>, <b>${S.zix} ZIX$</b>. Dark ZIX$는 주 무기로 직접 쓰러뜨린 적만 줍니다. 일반 적 ${CFG.dark.kill}, 보스 ${CFG.dark.boss}.</p>` +
    ticketSection('master') +
    `<h3>마스터 무기 <em>상점 등급을 끝까지 올려야 합니다</em></h3><div class="cards">${masters}</div>` +
    `<h3>한도와 체력</h3><div class="cards">${cards}</div><p class="go"><button class="btn primary" data-darkclose>정비로 돌아가기</button></p>`;
}

// 보조 무기: 누르면 장착, 장착한 것을 다시 누르면 해제
function sideSection() {
  if (!S.sidearms.length) return '';
  const cards = S.sidearms.map(id => {
    const w = SIDEARMS[id], on = S.sidearm === id;
    return card(`data-side="${id}" aria-pressed="${on}"`, w.icon, wearTag(id, on ? '장착 중' : '보관 중'), w.name, w.desc, on ? 'on' : '');
  }).join('');
  return `<h3>보조 무기 <em>1개 장착</em></h3><div class="cards">${cards}</div>`;
}

function cloneSection() {
  if (!has('clone')) return '';
  const option = (value, label, now, off) => `<option value="${value}"${value === now ? ' selected' : ''}${off ? ' disabled' : ''}>${label}</option>`;
  const box = (n, slot, title, options) => `<label>${title}<select data-clone="${n}:${slot}">${option('', '없음', S.cloneGear[n][slot] || '')}${options}</select></label>`;
  const rows = S.cloneGear.map((g, n) => {
    const gear = slot => held(slot).map(id => {
      const usable = CLONE_ITEMS.includes(id);
      return option(id, usable ? ITEMS[id].name : `${ITEMS[id].name} (분신 사용 불가)`, g[slot], !usable);
    }).join('');
    const bag = [...new Set([...(g.supply ? [g.supply] : []), ...S.supplies])]
      .map(id => ['slate', 'wrench', 'healpotion', 'smoke', 'aegis'].includes(id) ? option(id, `${SUPPLIES[id].name} (분신 사용 불가)`, g.supply, true) : option(id, SUPPLIES[id].name, g.supply)).join('');
    return `<div class="clonegear">${sprite('clone', 'sprite art')}<strong>분신 ${n + 1}</strong>` +
      box(n, 'relic', '유물', gear('relic')) + box(n, 'passive', '패시브', gear('passive')) + box(n, 'supply', '보급품', bag) + '</div>';
  }).join('');
  return `<h3>분신 장비 <em>본체와 같은 것도 장착 가능</em></h3><p class="none">보급품은 보급품 칸에서 꺼내 맡기며, 분신이 쓰면 없어집니다.</p>${rows}`;
}

const weaponSection = () => {
  const locked = S.phase === 'play' && shadowFight();
  const cards = Object.entries(S.weapons).map(([id, tier]) => {
    const w = WEAPONS[id].tiers[tier], on = S.weapon === id;
    return card(`data-weapon="${id}" aria-pressed="${on}" ${locked && !on ? 'disabled' : ''}`, w.icon, wearTag(gearKey(id), on ? '장착 중' : '보관 중'), w.name, w.desc, on ? 'on' : '');
  }).join('');
  return `<h3>무기 <em>${locked ? '그림자왕전에서는 검만 쓸 수 있습니다' : '1개 장착'}</em></h3><div class="cards">${cards}</div>`;
};

function overlayContent() {
  if (Tutorial.menuOpen()) return Tutorial.menuHtml();
  if (choosing()) {
    const cards = Object.entries(JOBS).map(([id, j]) => card(`data-job="${id}"`, j.icon, `체력 ${CFG.maxHp + j.hp}`, j.name, j.desc)).join('');
    const daily = Daily.current();
    return `<h2>직업 선택</h2><p>이번 판이 끝날 때까지 바꿀 수 없습니다.</p><p class="dailyline"><b>오늘의 도전</b> ${daily.text}, 보상 ${rewardName(daily.reward)} (${Daily.minutesLeft()}분 뒤 바뀜)</p><div class="cards jobs">${cards}</div>` +
      '<p class="choose"><button class="btn" data-tutopen>튜토리얼과 연습 모드</button><button class="btn" data-codex>도감 (I)</button></p>';
  }
  if (asking()) {
    const where = S.phase === 'play' ? `${S.floor}웨이브 ${S.turn}턴` : S.phase === 'ending' ? `${S.floor}웨이브 돌파, 엔딩` : `${S.floor}웨이브 돌파 후 정비`;
    return `<h2>이어하기</h2><p>저장된 게임이 있습니다. ${JOBS[S.job].name}, <b>${where}</b> (${zoneOf().name}), 체력 ${S.hp}/${S.maxHp}, ${S.zix} ZIX$, ${gearTitle(gearKey(S.weapon))}.</p>` +
      '<p class="choose"><button class="btn primary" data-resume>이어하기</button><button class="btn" data-restart>새 게임</button></p>' +
      '<p class="none">새 게임을 고르면 저장된 게임은 지워집니다.</p>';
  }
  if (S.phase === 'play' && supplyMode() === 'wrench') {
    const cards = repairTargets().map(key => card(`data-repairgear="${key}"`, gearArt(key),
      `내구도 ${durability(key)} → ${Math.min(gearMax(key), durability(key) + CFG.wrench.amount)}`, gearTitle(key), `수리하는 ${CFG.wrench.turns}턴 동안 쓸 수 없습니다.`)).join('');
    return `<h2>렌치</h2><p>고칠 장비를 고르세요. ${CFG.wrench.turns}턴 뒤 내구도를 ${CFG.wrench.amount}까지 회복합니다.</p>` +
      (cards ? `<div class="cards">${cards}</div>` : '<p class="none">닳은 장비가 없습니다.</p>') +
      '<p class="choose"><button class="btn" data-unrepair>취소 (Esc)</button></p>';
  }
  if (gearOpen && S.phase === 'play') {
    return `<h2>장비 바꾸기</h2><p>카드를 눌러 장착을 바꿉니다. 턴마다 몇 번이든 바꿀 수 있습니다.</p>` +
      weaponSection() + sideSection() + inventorySection('relic') + inventorySection('passive') + cloneSection() +
      (S.notice ? `<p class="bad">${S.notice}</p>` : '') +
      '<p class="go"><button class="btn primary" data-close>닫기 (B)</button></p>';
  }
  if (S.tutorial && S.phase !== 'play') return '';
  if (S.phase === 'reward') {
    const cards = S.choices.map(id => id === 'zix'
      ? card('data-reward="zix"', 'coin', '보상', `${CFG.zix.emptyReward} ZIX$`, '상점에서 쓸 수 있습니다.')
      : itemCard(`data-reward="${id}"`, id)).join('');
    return `<h2>${S.bonusRound ? '엘리트 보상' : `${S.floor}웨이브 돌파`}</h2><p>${S.bonusRound ? '엘리트를 쓰러뜨렸습니다. 하나 더 고르세요.' : '하나를 고르세요.'}</p><div class="cards">${cards}</div><p><button class="btn" data-skip>받지 않기</button></p>`;
  }
  if (S.phase === 'discard') {
    const item = ITEMS[S.pending], cards = held(item.type).map(id => itemCard(`data-discard="${id}"`, id, '버리기')).join('');
    return `<h2>${KIND[item.type]} 칸이 가득 찼습니다</h2><p>${item.name}을(를) 받으려면 하나를 버리세요.</p><div class="cards">${cards}</div><p><button class="btn" data-cancel>돌아가기</button></p>`;
  }
  if (S.phase === 'camp' && darkOpen && isShopOpen()) return darkContent();
  if (S.phase === 'camp') {
    const until = CFG.shopEvery - S.floor % CFG.shopEvery;
    return `<h2>정비</h2><p><b>${S.zix} ZIX$</b>, <b>${S.dark} Dark ZIX$</b>, 체력 ${S.hp}/${S.maxHp}. 카드를 눌러 장착을 바꿉니다. 내구도는 다음 웨이브가 시작될 때 가득 찹니다.</p>` +
      (isShopOpen() ? shopSection() : `<p class="none">상점은 ${until}웨이브를 더 넘기면 열립니다.</p>`) +
      weaponSection() + sideSection() +
      inventorySection('relic') + inventorySection('passive') + cloneSection() +
      (S.notice ? `<p class="bad">${S.notice}</p>` : '') +
      `<p class="go"><button class="btn primary" data-next>${S.floor + 1}웨이브 시작</button></p>`;
  }
  if (S.phase === 'dead') {
    return `<h2 class="bad">쓰러졌습니다</h2><p>${S.cause} ${JOBS[S.job].name}, 도달한 웨이브: ${S.floor}</p>` +
      '<p class="choose"><button class="btn primary" data-again>처음부터 다시</button><button class="btn" data-codex>도감 (I)</button></p>';
  }
  if (S.phase === 'ending') {
    return `<h2>그림자 종족을 봉인했습니다</h2><p>${JOBS[S.job].name}, ${S.floor}웨이브 돌파. 어떻게 할지 고르세요.</p>` +
      '<div class="cards ends">' +
      card('data-endless', 'dragonsword', `${S.floor + 1}웨이브부터`, '무한 모드', '지금의 장비 그대로, 쓰러질 때까지 계속합니다.') +
      card('data-finish', 'key', '여기까지', '끝내기', '이번 판을 마칩니다. 저장된 판은 지워집니다.') +
      '</div><p class="choose"><button class="btn" data-replay>엔딩 다시 보기</button></p>';
  }
  if (S.phase === 'done') {
    return `<h2>끝</h2><p>${JOBS[S.job].name}의 모험이 전설로 남았습니다. ${S.floor}웨이브 돌파, ${S.zix} ZIX$, ${gearTitle(gearKey(S.weapon))}.</p>` +
      '<p class="choose"><button class="btn primary" data-again>새 게임</button><button class="btn" data-replay>엔딩 다시 보기</button><button class="btn" data-codex>도감 (I)</button></p>';
  }
  return '';
}

// 지금 화면에 어울리는 곡. 직업을 고르거나 이어할지 묻는 동안은 본곡
function musicScene() {
  if (Intro.active()) return Intro.gated() ? 'none' : Intro.track();
  if (choosing() || asking() || S.tutorial) return 'main';
  if (gearOpen) return 'ready';
  if (isShopOpen()) return 'shop';
  if (S.phase === 'play') {
    if (shadowFight()) return 'boss';
    if (S.enemies.some(isBoss)) return 'fight';
    if (S.enemies.some(isElite)) return 'elite';
  }
  if (S.phase === 'ending' || S.phase === 'done') return 'main'; // 엔딩을 고르는 동안은 본곡
  return S.floor >= CFG.lateMusic ? 'late' : 'main';
}
function renderMusic() {
  const scene = musicScene();
  SFX.scene(scene);
  $('track').textContent = MUSIC[scene]?.title ?? '';
}

function renderOverlay() {
  renderMusic();
  const html = overlayContent();
  $('over').hidden = !html;
  if (html === overlayHtml) return;
  const view = Tutorial.menuOpen() ? 'tut' : choosing() ? 'job' : asking() ? 'resume' : S.phase === 'play' && supplyMode() === 'wrench' ? 'wrench' : gearOpen && S.phase === 'play' ? 'gear' : darkOpen && S.phase === 'camp' ? 'dark' : S.phase;
  const samePhase = $('dialog').dataset.phase === view;
  const scroll = $('over').scrollTop;
  overlayHtml = html;
  $('dialog').innerHTML = html;
  $('dialog').dataset.phase = view;
  $('over').scrollTop = samePhase ? scroll : 0;
}

function render() {
  for (const z of ZONES) $('stage').classList.toggle(`zone-${z.id}`, z === zoneOf()); // 구역마다 판의 색이 다르다
  renderHud(); renderLoadout(); renderBoard(); renderControls(); Tutorial.highlight();
  Codex.scan();
  saveRun();
}
function openGear() { if (acting()) { gearOpen = true; S.mode = null; emit('select'); } }
function closeGear() { if (gearOpen) { gearOpen = false; emit('select'); } }
const toggleGear = () => gearOpen ? closeGear() : openGear();

// ───── 자동 턴 종료 ─────
// 더 갈 수 없고 공격할 적도 없으면 턴을 넘긴다. 선택해서 쓰는 행동이 남아 있으면 더 오래 기다린다
const AUTO = { quick: 1500, slow: 3000 };
let autoOn = true, autoTimer = null, autoHeld = null;
try { autoOn = localStorage.getItem('auto-end') !== 'off'; } catch (_) {}

const mustChoose = () => Tutorial.menuOpen() || Intro.active() || Codex.active() || Tutorial.active() || choosing() || asking() || gearOpen || !canEnd() || S.mode || S.bonus || beltRisk() || legalSteps().length > 0 || (!S.attacked && S.enemies.some(worthHitting));
const hasOption = () => barrelTargets().length > 0 || canSupply() || canShield() || canEat() || canGlass() || canEye() || hookTargets().length > 0 || trapSpots().length > 0 || digSpots().length > 0 ||
  sideTargets().length > 0 || turretSpots().length > 0 || canMend() || canClone() || canUpgradeTurret();

function stopAuto() {
  clearTimeout(autoTimer);
  autoTimer = null;
  $('end').classList.remove('counting');
  $('end').textContent = '턴 종료 (Enter)';
  $('autohold').disabled = true;
}

// busy: 지금 재생 중인 연출 시간. 그 뒤부터 센다
function startAuto(busy = 0) {
  stopAuto();
  // S.warn은 턴마다 새로 만들어지므로 멈춘 턴을 가리키는 표시로 쓴다
  if (!autoOn || autoHeld === S.warn || S.phase !== 'play' || mustChoose()) return;
  const wait = hasOption() || iced() ? AUTO.slow : AUTO.quick;
  const end = $('end');
  end.style.setProperty('--wait', `${wait}ms`);
  end.style.setProperty('--busy', `${busy}ms`);
  void end.offsetWidth; // 채움 애니메이션을 처음부터
  end.classList.add('counting');
  end.textContent = '자동 종료 중 (Enter)';
  $('autohold').disabled = false;
  autoTimer = setTimeout(() => {
    autoTimer = null;
    if (!document.hidden) act(endTurn); // 화면을 보고 있지 않으면 넘기지 않는다
  }, busy + wait);
}

function holdAuto() { autoHeld = S.warn; stopAuto(); }
function renderAuto() {
  $('auto').textContent = autoOn ? '자동 턴 종료 켜짐 (E)' : '자동 턴 종료 꺼짐 (E)';
  $('auto').setAttribute('aria-pressed', autoOn);
}
function toggleAuto() {
  autoOn = !autoOn;
  autoHeld = null;
  try { localStorage.setItem('auto-end', autoOn ? 'on' : 'off'); } catch (_) {}
  SFX.play('select');
  renderAuto();
  startAuto();
}
$('auto').addEventListener('click', ev => { if (ev.detail > 0) $('auto').blur(); toggleAuto(); });
$('autohold').addEventListener('click', ev => { if (ev.detail > 0) $('autohold').blur(); holdAuto(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAuto(); else startAuto(); });

// 행동을 실행하고 화면을 갱신한 뒤 연출을 재생한다
function run(fn) {
  stopAuto();
  resetFx();
  const before = S.phase;
  fn();
  if (S.phase !== 'play') gearOpen = false;
  if (S.phase !== 'camp') darkOpen = false;
  render();
  if (S.phase === 'play' && before !== 'play') Effects.clear(); // 새 웨이브는 이전 연출을 지우고 시작
  const busy = Effects.play(FX);
  clearTimeout(overlayTimer);
  // 전투가 끝나는 순간에는 연출을 보여 준 뒤 화면을 덮는다
  if (before === 'play' && S.phase !== 'play') {
    $('over').hidden = true;
    overlayHtml = '';
    overlayTimer = setTimeout(S.phase === 'ending' ? playEnding : renderOverlay, busy + 750);
  } else renderOverlay();
  startAuto(busy);
  Tutorial.check(FX, busy);
}
function act(fn) { run(() => { S.notice = ''; fn(); }); }

for (let i = 0; i < CELLS; i++) {
  const b = document.createElement('button');
  b.className = 'cell';
  b.addEventListener('click', ev => {
    if (ev.detail > 0) b.blur();
    if (acting() && !Tutorial.menuOpen()) run(() => tapCell(i)); // 화면이 덮이기 전의 연출 중에는 무시
  });
  const look = () => {
    if (supplyMode()) preview(i);
    else if (acting() && !S.mode) $('info').textContent = describe(i);
  };
  b.addEventListener('mouseenter', look);
  b.addEventListener('focus', look);
  $('board').appendChild(b);
}

const SKILL_BUTTONS = { cshield: 'cshield', wnet: 'webnet', wshot: 'webshot', sumsoldier: 'sumsoldier', sumarcher: 'sumarcher', sumguard: 'sumguard', sumbat: 'sumbat', sumbomber: 'sumbomber', sumspirit: 'sumspirit', sumgolem: 'sumgolem', mbarrier: 'barrier', mwhip: 'whip', mportal: 'portal', msolar: 'solar', rcall: 'call', rbeam: 'beam', rmissile: 'missile', rblast: 'blast', rshield: 'shield', mmiracle: 'miracle', mjudgment: 'judgment', msanct: 'sanctuary', mnova: 'nova', abrew1: 'brewsalve', abrew2: 'brewjuice', abrew3: 'brewelixir', abrew4: 'brewgrand', aab1: 'ashield', aab2: 'ainvuln', aab3: 'apower', aab4: 'astun' };
const skillHint = () => ({
  whip: '같은 줄 4칸 안의 적을 누르세요. 때리고 내 앞으로 끌어옵니다.',
  portal: S.mode.first === null ? '포탈을 열 첫 칸을 누르세요.' : '이어질 두 번째 칸을 누르세요.',
  solar: S.mode.first === null ? '들어 올릴 적을 누르세요.' : '내려놓을 칸을 누르세요. 구멍에 놓으면 떨어집니다.',
  webnet: '거미줄을 칠 적을 누르세요. 그 적과 둘레 한 칸의 적이 6턴 동안 기절합니다.',
  webshot: '날아갈 칸이나 거미를 누르세요. 사선도 됩니다. 턴에 6번까지 쓸 수 있습니다.',
  astun: '기절시킬 적을 누르세요. 3턴 동안 움직이지 못합니다.',
  judgment: '빛을 내릴 방향의 칸을 누르세요. 그 줄의 모든 적을 꿰뚫습니다.',
  beam: '쏠 방향의 칸을 누르세요. 그 줄의 모든 적을 꿰뚫습니다.',
  missile: '폭격할 칸을 누르세요. 그 칸과 상하좌우에 떨어집니다.'
}[S.mode.id] + ' Esc로 취소합니다.');
const BUTTONS = {
  ...Object.fromEntries(Object.entries(SKILL_BUTTONS).map(([id, skill]) => [id, () => toggleSkill(skill)])), sbuya: () => tradeStock('A', 'buy'), ssella: () => tradeStock('A', 'sell'), sbuyb: () => tradeStock('B', 'buy'), ssellb: () => tradeStock('B', 'sell'), spiders: useSpiders, aim: toggleAim, overload: cycleOver, side: toggleSide, turret: toggleTurret, mend: mendTurret, upgrade: upgradeTurret, clone: summonClones, trap: toggleTrap, dig: toggleDig, rewind: useRewind, swap: openGear, roll, bonus: rollBonus, undo, end: endTurn, hook: toggleHook, hand: useHand, soulheal: soulHeal, soulrevive: soulRevive, larry: summonLarry, king: summonKing, eye: useEye, witch: drinkWitch, hourglass: useHourglass, shield: useShield, burger: eatBurger };
for (const [id, fn] of Object.entries(BUTTONS)) {
  $(id).addEventListener('click', ev => { if (ev.detail > 0) $(id).blur(); act(fn); });
}
$('dice').addEventListener('click', ev => {
  const el = ev.target.closest('[data-die]');
  if (el) act(() => pickDie(Number(el.dataset.die)));
});
$('supplies').addEventListener('click', ev => {
  const el = ev.target.closest('[data-supply]');
  if (el) act(() => selectSupply(Number(el.dataset.supply)));
});
// ───── 엔딩 ─────
// 엔딩을 넘기던 손길이 곧바로 선택을 누르지 않도록, 선택 화면이 뜬 직후의 누름은 받지 않는다
const CHOICE_WAIT = 500;
let choiceAt = 0;
const choose = fn => () => { if (Date.now() - choiceAt >= CHOICE_WAIT) fn(); };
function playEnding() {
  if (S.phase !== 'ending' && S.phase !== 'done') { renderOverlay(); return; } // 그사이 다른 판이 되었다
  Codex.close();
  Intro.ending(() => { choiceAt = Date.now(); backToGame(); }, S.phase === 'done' ? '닫기' : '선택하기');
}

const DIALOG = {
  reward: takeReward, discard, equip: toggleEquip, weapon: equipWeapon, buy: buyWeapon, supplybuy: buySupply,
  tutopen: () => Tutorial.open(), tut: v => Tutorial.pick(v), tutclose: () => Tutorial.close(), skip: skipReward, cancel: cancelDiscard, next: nextWave, again: newRun, close: closeGear, job: id => { newGame(id); emit('select'); },
  repairgear: repairGear, unrepair: () => { S.mode = null; emit('select'); },
  endless: choose(goEndless), finish: choose(finishRun),
  resume: () => { resumeFrom = null; emit('select'); if (S.phase === 'ending') setTimeout(playEnding); }, restart: () => { resumeFrom = null; newRun(); },
  sidebuy: buySide, side: equipSide, darkbuy: buyDark, master: buyMaster, ticket: v => useTicket(...v.split(':')),
  darkopen: () => { darkOpen = true; emit('select'); }, darkclose: () => { darkOpen = false; emit('select'); }
};
$('dialog').addEventListener('click', ev => {
  const el = ev.target.closest('button');
  if (!el) return;
  const key = Object.keys(el.dataset)[0];
  if (key === 'codex') Codex.open();
  else if (key === 'replay') playEnding();
  else if (DIALOG[key]) act(() => DIALOG[key](el.dataset[key]));
});
$('dialog').addEventListener('change', ev => {
  const el = ev.target.closest('[data-clone]');
  if (!el) return;
  const [n, slot] = el.dataset.clone.split(':'), value = el.value;
  overlayHtml = ''; // 거절된 선택도 화면에 되돌려 놓는다
  act(() => setCloneGear(Number(n), slot, value));
});

const MOVES = { ArrowUp:[-1,0], ArrowDown:[1,0], ArrowLeft:[0,-1], ArrowRight:[0,1], KeyW:[-1,0], KeyS:[1,0], KeyA:[0,-1], KeyD:[0,1] };
const HOTKEYS = {
  KeyX: toggleTrap, KeyI: toggleDig, Slash: useRewind, KeyR: rollBonus, KeyZ: undo, KeyH: toggleHook, KeyG: useEye, KeyV: drinkWitch, KeyT: useHourglass, KeyM: useSpiders, Period: toggleAim, KeyF: useShield, KeyC: eatBurger,
  KeyO: cycleOver, KeyJ: toggleSide, KeyQ: toggleTurret, KeyP: mendTurret, KeyU: upgradeTurret, KeyN: summonClones, KeyY: soulHeal, KeyL: useHand,
  Digit6: () => toggleSkill(jobSkills()[0]), Digit7: () => toggleSkill(jobSkills()[1]), Digit8: () => toggleSkill(jobSkills()[2]), Digit9: () => toggleSkill(jobSkills()[3]), Digit0: () => toggleSkill(jobSkills()[4]), Minus: () => toggleSkill(jobSkills()[5]), Equal: () => toggleSkill(jobSkills()[6]), Backslash: () => toggleSkill(jobSkills()[7]),
  Digit1: () => selectSupply(0), Digit2: () => selectSupply(1), Digit3: () => selectSupply(2), Digit4: () => selectSupply(3), Digit5: () => selectSupply(4)
};
// 효과음과 음악 설정
function renderSound() {
  $('music').textContent = SFX.prefs.music ? '음악 켜짐 (K)' : '음악 꺼짐 (K)';
  $('music').setAttribute('aria-pressed', SFX.prefs.music);
  $('musicVolume').value = Math.round(SFX.prefs.musicVolume * 100);
  $('mute').textContent = SFX.prefs.on ? '효과음 켜짐 (M)' : '효과음 꺼짐 (M)';
  $('mute').setAttribute('aria-pressed', SFX.prefs.on);
  $('volume').value = Math.round(SFX.prefs.volume * 100);
}
function toggleSound() { SFX.set({ on: !SFX.prefs.on }); SFX.play('select'); renderSound(); }
$('mute').addEventListener('click', ev => { if (ev.detail > 0) $('mute').blur(); toggleSound(); });
$('volume').addEventListener('input', () => SFX.set({ volume: $('volume').value / 100 }));
$('volume').addEventListener('change', () => { SFX.play('coin'); $('volume').blur(); });
function toggleMusic() { SFX.set({ music: !SFX.prefs.music }); SFX.play('select'); renderSound(); }
$('music').addEventListener('click', ev => { if (ev.detail > 0) $('music').blur(); toggleMusic(); });
$('musicVolume').addEventListener('input', () => SFX.set({ musicVolume: $('musicVolume').value / 100 }));
$('musicVolume').addEventListener('change', () => $('musicVolume').blur());
// 인트로를 닫으면 하던 화면으로 돌아온다
const backToGame = () => { renderOverlay(); startAuto(); };
$('dex').addEventListener('click', ev => { if (ev.detail > 0) $('dex').blur(); Codex.open(); });
$('story').addEventListener('click', ev => { if (ev.detail > 0) $('story').blur(); Intro.start(backToGame, '닫기'); });
['pointerdown', 'keydown'].forEach(type => document.addEventListener(type, SFX.unlock, { capture: true }));

document.addEventListener('keydown', ev => {
  if (ev.code === 'KeyM' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { toggleSound(); return; }
  if (ev.code === 'KeyK' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { if (!ev.repeat) toggleMusic(); return; }
  if (Intro.active()) { Intro.key(ev); return; }
  if (Codex.active()) { Codex.key(ev); return; }
  if (ev.code === 'KeyI' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { if (!ev.repeat) Codex.open(); return; }
  if (ev.code === 'KeyE' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { if (!ev.repeat) toggleAuto(); return; }
  if (ev.target.tagName === 'INPUT') return;
  if (Tutorial.menuOpen()) { if (ev.code === 'Escape') Tutorial.close(); return; }
  if (choosing() || asking() || S.phase !== 'play' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const code = ev.code; // 한글 입력 상태에서도 동작하도록 code를 쓴다
  if (supplyMode() === 'wrench') { if (code === 'Escape') act(() => { S.mode = null; }); return; }
  if (gearOpen) { if (code === 'KeyB' || code === 'Escape') act(closeGear); return; }
  if (code === 'KeyB') { act(openGear); return; }
  if ((code === 'Space' || code === 'Enter') && ev.target.closest('button, summary')) return;
  const move = MOVES[code];
  if (move) {
    ev.preventDefault();
    if (S.mode) return;
    const to = reachFrom(S.player, move), prev = S.path[S.path.length - 2];
    act(() => { if (canUndo() && prev && prev.pos === to) undo(); else step(to); });
  } else if (code === 'Space') { ev.preventDefault(); if (!ev.repeat) act(roll); }
  else if (code === 'Enter') { ev.preventDefault(); if (!ev.repeat) act(endTurn); }
  else if (code === 'Escape') { if (autoTimer) holdAuto(); else act(() => { S.mode = null; }); }
  else if (HOTKEYS[code]) act(HOTKEYS[code]);
});

function boot(data) {
  const hot = data && data.S && data.S.v === SAVE_VERSION ? data.S : null;
  const saved = hot ? null : loadRun();
  resetFx();
  renderSound();
  renderAuto();
  if (hot || saved) {
    S = hot || saved;
    fillDefaults(S);
    resumeFrom = saved;
    // 저장이 깨져 있으면 버리고 새로 시작한다
    try { render(); renderOverlay(); } catch (_) { resumeFrom = null; newRun(); render(); renderOverlay(); }
  } else { newRun(); render(); renderOverlay(); }
  stopAuto(); // 불러온 직후에는 첫 행동 뒤부터 센다
  const first = !saved && !Tutorial.seen(); // 처음 온 사람에게는 튜토리얼
  // 인트로는 처음 한 번만 저절로 나오고, 그 뒤에는 '인트로' 단추로 본다
  if (!hot && !Intro.seen()) Intro.start(first ? () => Tutorial.start() : backToGame, '시작', { gate: true });
  else if (first) Tutorial.start();
}
// 창을 닫기 직전에도 저장한다
window.addEventListener('pagehide', () => saveRun());
window.claude?.hot?.snapshot?.(() => ({ S: Tutorial.saved() || S }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
