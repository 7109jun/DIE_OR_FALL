// ───── 설정과 데이터 (수치 조정은 이 파일에서) ─────
const N = 7, CELLS = N * N;

const CFG = {
  maxHp: 10, clearHeal: 3, goal: 8,
  maxEnemies: 4, startEnemies: 3,
  bossEvery: 5, shopEvery: 2,
  // 붕괴: collapseStep 웨이브마다 1칸 늘고, 복구: refillStep 웨이브마다 간격이 1턴 늘어난다
  collapse: 3, collapseStep: 4, collapseMax: 5, refillStep: 5, refillMaxGap: 3,
  wingSteps: 5, poleGap: 2,
  bossFallDamage: 4,
  // 보급품: repairEvery 턴마다 복구 두루마리가 떨어지고, 바닥에는 maxDrops개까지 남는다
  repairEvery: 3, radioDrops: 2, maxDrops: 6,
  trapRange: 2, trapMax: 2, trapDamage: 3, trapTurns: 5,
  healAmount: 1, healRange: 2, sniperKeep: 4,
  webCount: 3, webMax: 8, webBurnDamage: 4, chargeFallDamage: 6,
  zombieHp: 6, zombieAtk: 1, maxZombies: 2,
  cooldown: { hook: 3, eye: 3, burger: 6, witch: 6, trap: 4, turret: 6, clone: 7 },
  turretHp: 8, turretRange: 3, turretDamage: 2, turretEvery: 2, turretUpEvery: 1,
  turretMend: 4, turretMendCost: 10, turretMendGap: 2, turretUpCost: 60,
  cloneCount: 2, cloneHp: 6, cloneDamage: 1, cloneMistake: 0.25, cloneGuardGap: 3,
  magnetEvery: 2, magnetPush: 2, magnetPull: 4,
  // 슬라임은 slimeMax마리까지 갈라진다. 전기톱의 기사는 chainsawEvery 웨이브마다, summonEvery 턴마다 용병을 부른다
  slimeMax: 4, chainsawEvery: 30, summonEvery: 2, mercMax: 4,
  // 특수 타일: from 웨이브부터 count곳, lateFrom부터 lateCount곳 (포탈 한 쌍은 한 곳)
  special: { from: 2, count: 4, lateFrom: 10, lateCount: 6, maxBarrels: 2 },
  barrelTiles: 2, barrelDamage: 3, rideMax: 6,
  barricadeHp: 20, barricadeDecay: 1,
  mageRange: 2, spirits: 2, spiritWait: 3,
  // 폭파달인: 매 턴 bombs곳을 예고한다. 자기 폭탄에는 selfDamage. 싸우는 동안 바닥은 폭탄으로만 부서지고 턴마다 refill칸 복구
  bomber: { bombs: 2, selfDamage: 10, refill: 2 },
  // 그림자왕: 빔 beamTurns턴, 구체 발사 volleys턴을 번갈아 한다
  shadow: { pillars: 8, beamTurns: 4, volleys: 4, orbDamage: 2 },
  // from 웨이브부터 Dark ZIX$를 얻는다 (30으로 올리면 후반 전용 재화가 된다)
  dark: { from: 1, kill: 1, boss: 10 },
  burgerRate: 0.7, vitalBonus: 5, eyeDice: 4,
  witchTurns: 3, witchPower: 2, witchRange: 1,
  limit: { relic: { equip: 4, hold: 5 }, passive: { equip: 3, hold: 5 } },
  zix: { kill: 10, boss: 100, magnet: 1.5, emptyReward: 50 },
  price: { weapon: 200, upgrade: [150, 250] },
  supplySlots: 3, dropChance: 0.12,
  bombDamage: 4, boltDamage: 5, fireDamage: 2, fireTurns: 2
};

// hp는 1~5웨이브 기준이며 5웨이브를 넘길 때마다 hpGrow만큼 늘어난다
const TYPES = {
  chaser: { name:'추적자', hp:2,  hpGrow:1, atk:3, desc:'매 턴 한 칸 다가오고, 옆에 있으면 공격합니다.' },
  archer: { name:'궁수',   hp:2,  hpGrow:1, atk:3, desc:'3칸 안의 일직선에 들어오면 조준하고 다음 차례에 쏩니다. 화살은 다른 적도 맞힙니다.' },
  ghost:  { name:'유령',   hp:2,  hpGrow:1, atk:3, desc:'구멍 위를 지나다닙니다. 흐릿한 턴에는 공격하지 못합니다.' },
  heavy:  { name:'중갑병', hp:5,  hpGrow:1, atk:3, desc:'두 턴에 한 번 움직입니다. 파란 방패가 있는 정면의 무기 공격을 막습니다.' },
  sniper: { name:'저격수', hp:2,  hpGrow:1, atk:4, desc:'거리를 벌립니다. 3턴에 한 번 십자 5칸을 조준하고 다음 차례에 쏩니다.' },
  shaman: { name:'주술사', hp:3,  hpGrow:1, atk:0, desc:'공격하지 않습니다. 매 턴 2칸 안의 다른 적을 체력 1씩 회복시킵니다.' },
  golem:  { name:'골렘',          boss:true, hp:12, hpGrow:3, atk:4, desc:'두 턴에 한 번 상하좌우 타일을 무너뜨립니다. 발밑이 무너지면 피해 4를 입고 옮겨 갑니다.' },
  spider: { name:'거대 거미',     boss:true, hp:12, hpGrow:3, atk:3, desc:'두 턴에 한 번 내 주변에 거미줄을 칩니다. 밟으면 이동이 끝납니다. 화염병으로 거미줄을 태우면 피해 4를 줍니다.' },
  knight: { name:'할로윈의 기사', boss:true, hp:14, hpGrow:3, atk:4, desc:'일직선에 서면 돌진을 예고합니다. 돌진하다 구멍에 빠지면 피해 6을 입습니다. 정면 방패는 무기 공격을 막습니다.' },
  slime:  { name:'슬라임', hp:2,  hpGrow:1, atk:2, desc:'쓰러뜨려도 갈라지거나 되살아납니다. 구멍에 떨어뜨려야 죽습니다.' },
  merc:   { name:'전기톱 용병', hp:4, hpGrow:0, atk:3, desc:'한 칸 다가온 뒤 옆에 있으면 바로 벱니다.' },
  saw:    { name:'전기톱의 기사', boss:true, hp:70, hpGrow:0, atk:5, desc:'돌진으로만 공격합니다. 2턴마다 전기톱 용병을 부릅니다. 돌진하다 구멍에 빠지면 피해 6을 입습니다.' },
  mage:   { name:'마법사', hp:1,  hpGrow:0, atk:2, desc:'2칸 안의 상대에게 마법을 씁니다. 정령 2명을 부립니다. 쓰러지면 정령도 사라집니다.' },
  spirit: { name:'정령',   hp:2,  hpGrow:0, atk:3, desc:'구멍 위를 떠다니며, 다가온 턴에 바로 때립니다.' },
  flamer: { name:'화염방사기', hp:3, hpGrow:1, atk:2, desc:'3칸 안의 일직선에 서면 조준하고 다음 차례에 불을 뿜습니다. 불길이 남습니다. 불에 타지 않습니다.' },
  bomber: { name:'폭파달인', boss:true, hp:150, hpGrow:0, atk:3, desc:'매 턴 십자 모양의 폭탄을 2곳에 예고합니다. 자기 폭탄에 휘말리면 피해 10을 입습니다. 싸우는 동안 바닥은 폭탄으로만 부서집니다.' },
  shadow: { name:'그림자왕', boss:true, hp:40, hpGrow:0, atk:3, desc:'회전하는 빔(피해 3)과, 8자로 움직이며 쏘는 구체 6개(피해 2)를 번갈아 씁니다.' }
};

// 보스가 나오는 순서
const BOSSES = ['golem', 'spider', 'knight', 'bomber', 'shadow'];

const TILES = {
  ice:    { name:'얼음',     desc:'들어서면 가던 방향으로 한 칸 더 갑니다. 나는 구멍 앞에서 멈추지만, 밀려난 적은 빠집니다.' },
  portal: { name:'포탈',     desc:'들어서면 짝이 되는 포탈로 옮겨 갑니다.' },
  glass:  { name:'유리',     desc:'한 번만 무너져도 구멍이 됩니다.' },
  barrel: { name:'화약통',   desc:'때리면 터져 주변 8칸 중 2칸의 타일을 한 단계 부수고, 그 위에 피해 3을 줍니다.' },
  spring: { name:'도약판',   desc:'들어서면 가던 방향으로 2칸 앞에 뛰어내립니다.' },
  belt:   { name:'컨베이어', desc:'턴이 끝나면 화살표 방향으로 한 칸 밀립니다. 구멍으로도 밀립니다.' }
};

// shape: diamond(마름모) 또는 line(직선). min~max는 닿는 거리
const WEAPONS = {
  sword: { label:'검', tiers: [
    { icon:'dagger',    name:'단검',        shape:'diamond', max:2, dmg:2, desc:'피해 2. 마름모 2칸.' },
    { icon:'longsword', name:'긴 검',       shape:'diamond', max:2, dmg:3, splash:2, desc:'피해 3. 대상의 상하좌우 적에게 피해 2.' },
    { icon:'firesword', name:'파이어 소드', shape:'diamond', max:2, dmg:3, splash:2, crack:'target', desc:'긴 검의 효과에 더해 대상의 타일에 금을 냅니다.' }
  ]},
  bow: { label:'활', tiers: [
    { icon:'bow',  name:'활',        shape:'line', min:2, max:4, dmg:2, desc:'피해 2. 직선 2~4칸의 첫 번째 적.' },
    { icon:'ubow', name:'유니티 활', shape:'line', min:2, max:4, dmg:2, pierce:true, desc:'피해 2. 직선 4칸 안의 적을 모두 관통합니다.' },
    { icon:'gun',  name:'총',        shape:'line', min:2, max:6, dmg:4, pierce:true, ignoreShield:true, desc:'피해 4. 직선 끝까지 관통하고 방패도 뚫습니다. 바로 옆은 조준 불가.' }
  ]},
  fist: { label:'주먹', tiers: [
    { icon:'fist',    name:'주먹', shape:'line', max:1, dmg:2, push:1, desc:'피해 2. 옆의 적을 1칸 밀칩니다. 방패에 막혀도 밀립니다.' },
    { icon:'knuckle', name:'너클', shape:'line', max:1, dmg:3, push:2, desc:'피해 3. 옆의 적을 2칸 밀칩니다. 방패에 막혀도 밀립니다.' }
  ]},
  spear: { label:'창', tiers: [
    { icon:'spear',       name:'창',   shape:'line', max:2, dmg:2, pierce:true, desc:'피해 2. 직선 2칸을 동시에 찌릅니다.' },
    { icon:'longspear',   name:'장창', shape:'line', max:3, dmg:3, pierce:true, desc:'피해 3. 직선 3칸을 동시에 찌릅니다.' },
    { icon:'dragonspear', name:'용창', shape:'line', max:3, dmg:4, pierce:true, dash:true, desc:'피해 4. 직선 3칸을 찌르고 맞은 적 너머로 돌진합니다.' }
  ]},
  hammer: { label:'망치', tiers: [
    { icon:'hammer',      name:'망치',      shape:'line', max:1, dmg:3, crack:'target', desc:'피해 3. 옆의 적을 내리치고 타일에 금을 냅니다.' },
    { icon:'earthhammer', name:'대지 망치', shape:'line', max:1, dmg:4, crack:'cross',  desc:'피해 4. 대상과 상하좌우 타일에 금을 냅니다. 내 타일은 제외.' }
  ]},
  whip: { label:'채찍', tiers: [
    { icon:'whip',      name:'채찍',      shape:'line', max:3, dmg:2, pull:1, desc:'피해 2. 직선 3칸의 적을 1칸 끌어당깁니다.' },
    { icon:'thornwhip', name:'가시 채찍', shape:'line', max:3, dmg:3, pull:2, desc:'피해 3. 직선 3칸의 적을 2칸 끌어당깁니다.' }
  ]},
  boomerang: { label:'부메랑', tiers: [
    { icon:'boomerang', name:'부메랑',   shape:'line', max:3, dmg:2, pierce:true, returns:true, desc:'피해 2. 직선 3칸을 타격하고, 턴이 끝나면 내 위치로 돌아오며 다시 타격합니다.' },
    { icon:'twinboom',  name:'쌍부메랑', shape:'line', max:3, dmg:3, pierce:true, returns:true, both:true, desc:'피해 3. 앞뒤 두 방향으로 던지고 둘 다 돌아옵니다.' }
  ]}
};

const ITEMS = {
  vamp:      { type:'relic', icon:'fang',   name:'뱀파이어의 장식', desc:'무기로 피해를 준 적 하나당 체력 1 회복.' },
  hook:      { type:'relic', icon:'hook',   name:'모험가의 갈고리', desc:'상하좌우 원하는 칸으로 직선 이동. 구멍은 넘고 적은 못 넘습니다. 쿨타임 3턴.' },
  eye:       { type:'relic', icon:'eye',    name:'도박사의 눈',     desc:'굴린 뒤 이동 전에 4개를 더 굴려 6개 중 2개를 고릅니다. 쿨타임 3턴.' },
  hourglass: { type:'relic', icon:'hourglass', name:'시간의 모래시계', desc:'웨이브당 1회, 이어지는 적 차례를 건너뜁니다.' },
  wings:     { type:'relic', icon:'wings', name:'날개',            desc:'주사위 없이 매 턴 최대 5칸을 날고 구멍을 무시합니다. 장착한 동안 무기 공격 불가.' },
  stone:     { type:'relic', icon:'stone',  name:'부유석',          desc:'웨이브당 1회, 발밑이 무너지면 가까운 바닥으로 올라옵니다.' },
  trap:      { type:'relic', icon:'trap',   name:'덫',              desc:'2칸 안의 빈 바닥에 설치합니다. 밟은 적은 피해 3을 입고 5턴 동안 못 움직입니다. 최대 2개, 쿨타임 4턴.' },
  turret:    { type:'relic', icon:'turret', name:'터렛',           desc:'옆 칸에 설치합니다. 2턴마다 3칸 안의 적에게 피해 2. 10 ZIX$로 수리, 60 ZIX$로 한 번 업그레이드(매 턴 발사). 부서지면 쿨타임 6턴.' },
  clone:     { type:'relic', icon:'clone',  name:'분신',            desc:'체력 6의 분신 2명을 만듭니다. 장비 창에서 분신의 장비를 따로 정합니다. 쿨타임 7턴.' },
  magnet:    { type:'relic', icon:'magnet', name:'ZIX$ 자석',       desc:'처치로 얻는 ZIX$가 50% 늘어납니다.' },
  witch:     { type:'relic', icon:'potion', name:'마녀의 음료수',   desc:'굴리기 전에 마시면 3턴 동안 걸음이 절반(올림), 피해 2배, 사거리 +1. 쿨타임 6턴.' },
  necro:     { type:'passive', icon:'staff',  name:'네크로맨서 지팡이', desc:'쓰러뜨린 적이 약한 좀비로 일어납니다. 최대 2마리. 보스와 낙사는 제외.' },
  shield:    { type:'passive', icon:'shield', name:'용사의 방패',   desc:'무기 공격 대신 사용해 이어지는 적 차례의 첫 공격을 패리합니다.' },
  pole:      { type:'passive', icon:'pole',   name:'장대',          desc:'일직선의 구멍을 최대 2칸까지 뛰어넘습니다. 한 번 넘는 데 걸음 1을 씁니다.' },
  feet:      { type:'passive', icon:'boot',   name:'가벼운 발',     desc:'턴을 끝낸 발밑 칸은 턴 끝 붕괴를 받지 않습니다.' },
  lodestone: { type:'passive', icon:'lodestone', name:'자석',      desc:'2턴마다 2칸 이내의 적은 1칸 밀고, 3~4칸의 적은 1칸 당깁니다. 구멍에 빠지면 낙사. 보스 제외.' },
  radio:     { type:'passive', icon:'radio',  name:'무전기',        desc:'턴마다 보급품 2개가 바닥에 떨어집니다. 바닥에는 6개까지 남습니다.' },
  vital:     { type:'passive', icon:'plus',   name:'체력 +5',       desc:'장착한 동안 최대 체력과 현재 체력이 5 늘어납니다.' },
  burger:    { type:'passive', icon:'burger', name:'치즈버거',      desc:'최대 체력의 70%를 회복합니다. 쿨타임 6턴.' },
  chain:     { type:'passive', icon:'chain',  name:'연속 베기',     desc:'공격으로 적을 처치하면 공격 기회를 한 번 더 얻습니다. 턴당 1회.' },
  berserk:   { type:'passive', icon:'rage',   name:'광전사',        desc:'체력이 절반 이하이면 무기 피해가 1 늘어납니다.' }
};

const KIND = { relic:'유물', passive:'패시브' };

const SUPPLIES = {
  bomb:    { icon:'bomb',    name:'폭탄',          price:60, desc:'던진 다음 턴이 끝날 때 3x3 폭발. 피해 4와 타일에 금. 나도 맞습니다.' },
  bolt:    { icon:'bolt',    name:'번개 두루마리', price:50, desc:'적 하나에게 즉시 피해 5. 방패를 무시합니다.' },
  molotov: { icon:'molotov', name:'화염병',        price:50, desc:'십자 5칸에 2턴간 불. 불이 붙을 때와 들어설 때 피해 2. 나도 맞습니다.' },
  repair:  { icon:'repair',  name:'복구 두루마리', price:30, desc:'2x2 타일을 완전히 복구합니다.' },
  warp:    { icon:'warp',    name:'순간이동 두루마리', price:50, desc:'원하는 빈 바닥으로 이동합니다.' },
  barricade: { icon:'barricade', name:'바리케이드', price:60, desc:'빈 바닥에 세워 길을 막습니다. 체력 20, 턴마다 1씩 줄어듭니다.' }
};

// 보조 무기: 주 무기와 별개로 1개를 장착하고 턴당 한 번 쓴다
const SIDEARMS = {
  shuriken: { icon:'shuriken', name:'표창',   price:100, cooldown:2,  dmg:2, range:3, desc:'직선 3칸의 첫 적에게 피해 2. 쿨타임 2턴.' },
  pickaxe:  { icon:'pickaxe',  name:'곡괭이', price:100, cooldown:4,  range:3, dig:true, desc:'3칸 안의 타일을 한 단계 부숩니다. 쿨타임 4턴.' },
  pistol:   { icon:'pistol',   name:'권총',   price:200, cooldown:15, dmg:5, range:N, ignoreShield:true, desc:'직선 끝까지의 첫 적에게 피해 5. 방패 무시. 쿨타임 15턴.' }
};

// 분신이 장착하면 효과가 있는 장비. ZIX$ 자석과 무전기는 여럿이 장착해도 한 번만 적용된다
const CLONE_ITEMS = ['vamp', 'wings', 'stone', 'trap', 'magnet', 'witch', 'vital', 'shield', 'feet', 'necro', 'chain', 'berserk', 'burger', 'pole', 'radio'];

// Dark ZIX$ 상점. prices의 개수만큼 살 수 있다
const DARK = {
  relic:   { icon:'plus',     name:'유물 장착 한도 +1',   prices:[15, 25],     desc:'장착할 수 있는 유물이 늘어납니다.' },
  passive: { icon:'plus',     name:'패시브 장착 한도 +1', prices:[15, 25],     desc:'장착할 수 있는 패시브가 늘어납니다.' },
  hold:    { icon:'darkcoin', name:'보관함 한도 +1',      prices:[8, 12, 16],  desc:'유물과 패시브의 소지 한도가 각각 늘어납니다.' },
  supply:  { icon:'repair',   name:'보급품 칸 +1',        prices:[10, 20],     desc:'들고 다닐 수 있는 보급품이 늘어납니다.' },
  hp:      { icon:'heart',    name:'최대 체력 +2',        prices:[10, 15, 20], desc:'최대 체력과 현재 체력이 2 늘어납니다.' }
};
