// ───── 설정과 데이터 (수치 조정은 이 파일에서) ─────
const N = 7, CELLS = N * N;

const CFG = {
  maxHp: 10, clearHeal: 3, goal: 8,
  maxEnemies: 4, startEnemies: 3,
  lateMusic: 40, // 이 웨이브부터 본곡 대신 후반부 곡
  bossEvery: 5, shopEvery: 2,
  // ending 웨이브를 넘기면 엔딩. 그 뒤는 무한 모드를 골랐을 때 이어진다
  ending: 50,
  // 붕괴: collapseStep 웨이브마다 1칸 늘고, 복구: refillStep 웨이브마다 간격이 1턴 늘어난다
  collapse: 3, collapseStep: 4, collapseMax: 5, refillStep: 5, refillMaxGap: 3,
  wingSteps: 5, poleGap: 2,
  bossFallDamage: 4,
  // 보급품: repairEvery 턴마다 복구 두루마리, wrenchEvery 턴마다 렌치가 떨어지고, 바닥에는 maxDrops개까지 남는다
  repairEvery: 3, wrenchEvery: 4, radioDrops: 2, maxDrops: 6,
  shovel: { range: 2, zix: [15, 30], supply: 0.4 }, balance: { perWave: 2 },
  rewind: { turns: 3, uses: 1 }, debtor: { cost: 100, hp: 5, interest: 0.2 },
  messiah: { miracle: { heal: 5, cd: 4 }, judgment: { dmg: 5, cd: 3 }, sanctuary: { turns: 3, cd: 5, cut: 1 }, nova: { dmg: 3, cd: 3 } },
  alchemist: { herbMax: 5, bagMax: 9, juice: [30, 60], salveSpare: 20, grand: { gear: 50, dark: 30, charges: 20 }, grandCharges: 2,
               shield: { hp: 5, turns: 3 }, power: { atk: 3, turns: 3 }, stun: { turns: 3, range: 6 } },
  tentacle: { streak: 3, lash: 4, bite: 6, range: 4, arms: 2 },
  smoke: { turns: 2 }, aegis: { hp: 4 }, bell: { range: 3, heal: 5, atkTurns: 3, atkUp: 1 },
  spiders: { count: 8, turns: 3, steps: 4, hits: 8, bonus: 2, bossDmg: 3 }, quintFloors: [35, 45],
  creditor: { mult: [1, 2], steal: 10, stealPct: 0.05, shield: { cost: 30, pct: 0.25, cap: 1, turns: 4 }, stock: { start: 20, min: 5, max: 80, hold: 10, wave: [0, 3, 6, 8, 6, 3, 0, -3, -6, -8, -6, -3], kill: 2, hit: -3, decay: 1, rand: [8, 40] } },
  spiderman: { minHp: 2, start: 4, grow: 2, max: 8, life: 5, moves: 6, net: { range: 5, turns: 6, bossTurns: 2, cd: 2 } },
  summoner: { max: 10 }, twin: { hp: 3, hurt: 2 }, potion: { heal: 4 },
  trapRange: 2, trapMax: 2, trapDamage: 3, trapTurns: 5,
  healAmount: 1, healRange: 2, sniperKeep: 4,
  webCount: 3, webMax: 8, webBurnDamage: 4, chargeFallDamage: 6,
  zombieHp: 6, zombieAtk: 1, maxZombies: 2,
  // 눌러 쓰는 장비는 모두 3턴마다 쓴다 (보조 무기는 SIDEARMS의 cooldown)
  cooldown: { hook: 3, eye: 3, burger: 3, witch: 3, trap: 3, shovel: 3, turret: 3, clone: 3, shield: 3, hourglass: 3, spiders: 3 },
  // 내구도: 웨이브가 시작될 때 가득 찬다. 장비가 일할 때마다 1씩 닳는다
  durability: { weapon: 10, side: 8, relic: 6, passive: 15 },
  wrench: { turns: 2, amount: 5 }, jail: { turns: 2 }, slate: { turns: 4, hp: 10 },
  // 과부하: 0은 평소. cost는 공격 한 번에 닳는 내구도(공격분 포함), mult는 피해 배수
  overload: [{ cost: 1, mult: 1 }, { cost: 3, mult: 1.5 }, { cost: 6, mult: 2 }, { cost: 8, mult: 2.5 }],
  // 도박사의 상자: 웨이브마다 max개까지. odds는 내용물의 비중, zix와 dark는 [최소, 최대], heal은 최대 체력 비율, spare는 줄 장비가 없을 때의 ZIX$
  chest: { max: 12, odds: { zix: 40, heal: 25, buff: 20, dark: 10, gear: 5 }, zix: [10, 30], dark: [1, 3], heal: 0.3, spare: 50 },
  // 피 섞인 검: 턴마다 attacks번, 처치할 때마다 perKill번 더 공격한다
  blood: { attacks: 4, perKill: 2 },
  turretHp: 8, turretRange: 3, turretDamage: 2, turretEvery: 2, turretUpEvery: 1,
  turretMend: 4, turretMendCost: 10, turretMendGap: 2, turretUpCost: 60,
  cloneCount: 2, cloneHp: 6, cloneDamage: 1, cloneMistake: 0.25, cloneGuardGap: 3,
  magnetEvery: 2, magnetPush: 2, magnetPull: 4,
  // 슬라임은 slimeMax마리까지 갈라진다. 전기톱의 기사는 chainsawEvery 웨이브마다, summonEvery 턴마다 용병을 부른다
  // 엘리트: from 웨이브부터 every 웨이브마다 하나가 나오고, 쓰러뜨려야 웨이브가 끝납니다. 처치하면 유물 보상이 한 번 더 나옵니다
  elite: { from: 3, every: 5, fragmentMax: 6, spikeMax: 6, spikeRange: 3, fuse: 3, bombMax: 3, bombSelf: 4, callEvery: 2, impMax: 4, impCall: 2, drain: 2, drainMax: 6, chronoSteps: 2, riftCracks: 2 },
  slimeMax: 4, chainsawEvery: 30, summonEvery: 2, mercMax: 4,
  // 구역 패시브: 얼음 동굴(limit턴 동안 처치가 없으면 turns턴 동결), 팩토리(every턴마다 화약통 폭발), 저주받은 곳(every턴마다 적 자리 섞기)
  frost: { limit: 10, turns: 3 }, factory: { every: 4 }, shuffle: { every: 2 },
  // 그림자 지대: 무너지는 칸 collapse개, 턴마다 refill칸 복구, 나와 분신 주변 sight칸만 보인다
  shade: { collapse: 7, refill: 2, sight: 2 },
  // 저주의 턴: from 웨이브부터, gap턴이 지날 때마다 turns턴 동안 저주 하나
  curse: { from: 6, gap: 10, turns: 4 },
  skeletons: 9, skeletonAtk: 1, keySpeed: 2,
  // 구역 전용 적. 고드름 피해 / 기술자: turn개의 방향을 바꾸고 every턴마다 함정을 max개까지 / 저주 인형: 반동 recoil, chance 확률로 다른 적에게 damage
  icicle: 2, engineer: { turn: 9, every: 3, max: 3, damage: 5 }, doll: { recoil: 2, chance: 1 / 3, damage: 4 },
  soldier: { every: 2, max: 4 }, bloodHurt: 3,
  // 셰이프시프터: every턴을 평소로 보낸 뒤 turns턴 동안 괴물. 괴물일 때 피해 +atk, 체력 +hp. 암살자의 붕괴 배수는 crumbleCap칸까지
  morph: { every: 4, turns: 3, atk: 5, hp: 30 }, crumbleCap: 12,
  // 마법사: 턴마다 마력이 차고, 마력으로 주문을 쓴다
  wizard: { start: 3, max: 10, gain: 1,
            barrier: { cost: 2, hp: 6, turns: 3 }, whip: { cost: 2, dmg: 3, range: 4 }, portal: { cost: 3, turns: 4 }, solar: { cost: 5, dmg: 2 } },
  // 웨어러블로봇: 슈트를 부르면 callTurns턴 뒤 도착해 입는다. 슈트의 체력이 먼저 닳고, 다 닳거나 자폭하면 벗겨진다
  robot: { callTurns: 5, suitHp: 14, atk: 3, steps: -1, beam: { dmg: 6, cd: 2 }, missile: { dmg: 4, cd: 4 }, blast: { dmg: 15, self: 5 }, shield: { cd: 3 } },
  // 네크로맨서: 영혼으로 회복(heal), 부활권(revive), 해골 래리(4x2칸), 해골왕을 쓴다
  necro: { skeletonEvery: 6, soulMax: 99, soulBoss: 5, heal: { cost: 2, hp: 2 }, revive: { cost: 8, max: 2 },
           larry: { cost: 14, hp: 20, w: 4, h: 2, every: 2, hitEvery: 3, hit: 1, cap: 8 }, king: { cost: 18, hp: 5, revive: 5, cap: 10 } },
  // 유물 마스터리: 한 유물을 uses번 쓰거나 그 유물로 kills명을 처치하면 달성. 내구도가 durability 늘고 눌러 쓰는 유물은 쿨타임이 cooldown턴 줄어든다
  mastery: { uses: 15, kills: 25, durability: 3, cooldown: 1 },
  // 일일 도전: ms마다 바뀌고, 깨면 바로 다음 도전이 나온다. 보상은 도전의 난이도(tier 1~3)에 따라 정해진다
  daily: { ms: 3600000 },
  master: { dark: 35, zix: 200 }, poison: { turns: 3, damage: 1 }, disc: { range: 3, hits: 2, turns: 2 },
  barrelTiles: 2, barrelDamage: 3, rideMax: 6,
  barricadeHp: 20, barricadeDecay: 1,
  mageRange: 2, spirits: 2, spiritWait: 3,
  // 폭파달인: 매 턴 bombs곳을 예고한다. 자기 폭탄에는 selfDamage. 싸우는 동안 바닥은 폭탄으로만 부서지고 턴마다 refill칸 복구
  bomber: { bombs: 2, selfDamage: 10, refill: 2 },
  // 그림자왕: 빔 beamTurns턴, 구체 발사 volleys턴을 번갈아 한다
  shadow: { pillars: 8, beamTurns: 4, volleys: 4, orbDamage: 2 },
  // from 웨이브부터 Dark ZIX$를 얻는다 (30으로 올리면 후반 전용 재화가 된다)
  dark: { from: 1, kill: 1, elite: 5, boss: 10 },
  burgerRate: 0.7, vitalBonus: 5, eyeDice: 4,
  witchTurns: 3, witchPower: 2, witchRange: 1,
  limit: { relic: { equip: 4, hold: 5 }, passive: { equip: 3, hold: 5 } },
  zix: { kill: 10, elite: 40, boss: 100, magnet: 1.5, emptyReward: 50 },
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
  shadow: { name:'그림자왕', boss:true, hp:40, hpGrow:0, atk:3, desc:'회전하는 빔(피해 3)과, 8자로 움직이며 쏘는 구체 6개(피해 2)를 번갈아 씁니다.' },
  // 엘리트: 5웨이브마다 하나 (보스 사이)
  rift:     { name:'균열 거인',   elite:true, hp:10, hpGrow:3, atk:4, desc:'걸어간 자리의 타일을 두 단계 부숴 구멍으로 만듭니다. 옆에 있으면 때립니다.' },
  splitter: { name:'분열체',     elite:true, hp:10, hpGrow:3, atk:3, desc:'맞고도 살아남으면 남은 체력의 절반을 떼어 분열 조각을 만듭니다. 본체가 쓰러지면 조각도 사라집니다.' },
  lord:     { name:'그림자 군주', elite:true, hp:10, hpGrow:3, atk:4, desc:'두 턴을 걷고 다음 턴에 예고한 칸으로 순간이동해 바로 벱니다. 예고된 칸은 붉게 표시됩니다.' },
  trapper:  { name:'함정술사',   elite:true, hp:10, hpGrow:3, atk:0, desc:'공격하지 않고 거리를 벌립니다. 매 턴 내 주변 3칸 안에 가시를 깝니다. 밟으면 피해 5. 적은 밟아도 멀쩡합니다.' },
  bulwark:  { name:'방패병장',   elite:true, hp:12, hpGrow:3, atk:4, desc:'정면의 무기 공격을 막습니다. 방패는 내가 있는 쪽을 향합니다. 옆이나 뒤에서 치거나 밀고 당기는 무기를 쓰세요.' },
  mad:      { name:'폭탄광',     elite:true, hp:10, hpGrow:3, atk:3, desc:'거리를 두고 폭탄을 던집니다. 3턴 뒤 십자로 터집니다. 자기 폭탄에 휘말리면 피해 4를 입습니다.' },
  caller:   { name:'소환사',     elite:true, hp:10, hpGrow:3, atk:0, desc:'공격하지 않고 거리를 벌립니다. 2턴마다 졸개 둘을 부릅니다. 졸개가 있는 동안에는 피해를 받지 않습니다.' },
  chrono:   { name:'시간도둑',   elite:true, hp:10, hpGrow:3, atk:2, desc:'한 턴에 두 칸을 움직입니다. 맞으면 다음 굴림의 걸음이 2 줄어듭니다. 겹치면 최대 6.' },
  fragment: { name:'분열 조각',   hp:1, hpGrow:0, atk:2, desc:'분열체에게서 떨어져 나왔습니다. 쓰러뜨려도 처치로 세지 않습니다.' },
  imp:      { name:'졸개',       hp:2, hpGrow:0, atk:2, desc:'소환사가 부른 졸개입니다. 모두 쓰러뜨려야 소환사에게 피해를 줄 수 있습니다.' },
  // 구역 전용 적
  icemaker: { name:'고드름 제작자', hp:3, hpGrow:1, atk:2, desc:'거리를 벌리며 턴마다 고드름 하나를 예고한 칸에 떨어뜨립니다. 다른 적도 맞습니다.' },
  engineer: { name:'기술자',       hp:3, hpGrow:1, atk:0, desc:'공격하지 않습니다. 턴마다 컨베이어 9개의 방향을 바꾸고, 3턴마다 함정 컨베이어(피해 5)를 놓습니다.' },
  doll:     { name:'저주 인형',     hp:4, hpGrow:1, atk:2, desc:'때리면 나도 피해 2를 받습니다. 때릴 때마다 1/3 확률로 다른 적 하나가 피해 4를 받습니다.' },
  mole:     { name:'두더지',       hp:3, hpGrow:1, atk:3, desc:'땅속에 숨었다가 예고한 칸에서 타일을 부수며 튀어나옵니다. 땅속에서는 맞지 않습니다.' },
  soldier:  { name:'그림자 병사',   hp:4, hpGrow:1, atk:6, desc:'2턴마다 분열 개체를 만듭니다. 본체가 쓰러지면 분열 개체도 모두 사라집니다.' },
  bellman:  { name:'종지기',       hp:3, hpGrow:1, atk:0, desc:'거리를 벌립니다. 매 턴 다른 연주를 합니다. 나팔은 3칸 안의 적을 빠르게, 드럼은 체력 5 회복, 기타는 3턴 동안 공격력 +1.' },
  quint:    { name:'다섯 형제',     boss:true, hp:30, hpGrow:0, atk:3, desc:'다섯이 함께 나옵니다. 각자 체력 30. 한 명이 쓰러질 때마다 남은 형제의 피해가 1 늘고, 둘이 쓰러지면 두 칸씩 움직입니다. 모두 쓰러뜨려야 열쇠가 나옵니다.' },
  umbra:    { name:'분열 개체',     hp:1, hpGrow:0, atk:1, desc:'그림자 병사에게서 갈라져 나왔습니다. 쓰러뜨려도 처치로 세지 않습니다.' }
};

const DIR_NAMES = { '-1,0':'위', '1,0':'아래', '0,-1':'왼쪽', '0,1':'오른쪽', '-1,1':'오른쪽 위', '1,1':'오른쪽 아래', '-1,-1':'왼쪽 위', '1,-1':'왼쪽 아래' };
// 보스가 나오는 순서
const BOSSES = ['golem', 'spider', 'knight', 'bomber', 'shadow'];
// 엘리트가 나오는 순서
const ELITES = ['rift', 'splitter', 'lord', 'trapper', 'bulwark', 'mad', 'caller', 'chrono'];

const TILES = {
  ice:    { name:'얼음',     desc:'들어서면 가던 방향으로 한 칸 더 갑니다. 나는 구멍 앞에서 멈추지만, 밀려난 적은 빠집니다.' },
  portal: { name:'포탈',     desc:'들어서면 짝이 되는 포탈로 옮겨 갑니다.' },
  glass:  { name:'유리',     desc:'한 번만 무너져도 구멍이 됩니다.' },
  barrel: { name:'화약통',   desc:'때리면 터져 주변 8칸 중 2칸의 타일을 한 단계 부수고, 그 위에 피해 3을 줍니다.' },
  spring: { name:'도약판',   desc:'들어서면 가던 방향으로 2칸 앞에 뛰어내립니다.' },
  spike:  { name:'가시 함정', desc:'함정술사가 깐 가시입니다. 밟으면 피해 5, 한 번 터지면 사라집니다. 적은 밟아도 멀쩡합니다.' },
  belt:   { name:'컨베이어', desc:'턴이 끝나면 화살표 방향으로 한 칸 밀립니다. 구멍으로도 밀립니다.' }
};

// 구역: from 웨이브부터 적용. tiles는 깔리는 특수 타일 수(포탈은 쌍 수), belts는 남은 칸을 모두 컨베이어로 만든다
const ZONES = [
  { id:'basic',   from:1,  name:'기본 구역',   tiles:{}, desc:'특수 타일이 없습니다.' },
  { id:'ice', enemy:'icemaker',     from:6,  name:'얼음 동굴',   tiles:{ ice:14 }, desc:'얼음이 아주 많습니다. 10턴 동안 아무도 처치하지 못하면 3턴 동안 동결됩니다.' },
  { id:'factory', enemy:'engineer', from:11, name:'팩토리',     tiles:{ barrel:4 }, belts:true, desc:'화약통을 뺀 모든 타일이 컨베이어입니다. 4턴마다 화약통 하나가 저절로 터집니다.' },
  { id:'cursed', enemy:'doll',  from:16, name:'저주받은 곳', tiles:{ portal:3, spring:6 }, desc:'포탈과 도약판이 아주 많습니다. 2턴마다 적들의 자리가 서로 뒤바뀝니다.' },
  { id:'under', enemy:'mole',   from:26, name:'지하',       tiles:{ ice:2, portal:1, glass:2, barrel:2, spring:2, belt:2 }, desc:'모든 특수 타일이 골고루 있습니다.' },
  { id:'shade', enemy:'soldier',   from:41, name:'그림자 지대', tiles:{}, desc:'바닥이 아주 빨리 무너집니다. 어둠 속에서 나와 분신의 주변만 보입니다.' }
];

// 저주의 턴: 좋은 효과와 나쁜 효과가 함께 온다
const CURSES = {
  haste:  { name:'질주의 저주', desc:'걸음 +3, 공격 -1', steps:3, atk:-1 },
  frenzy: { name:'광폭의 저주', desc:'공격 +2, 받는 피해 +1', atk:2, hurt:1 },
  iron:   { name:'철갑의 저주', desc:'받는 피해 -1, 걸음 -3', hurt:-1, steps:-3 },
  greed:  { name:'탐욕의 저주', desc:'ZIX$ 2배, 무너지는 칸 +2', zix:2, collapse:2 },
  blood:  { name:'흡혈의 저주', desc:'처치하면 체력 +2, 보급품 사용 불가', killHeal:2, noSupply:true }
};

// shape: diamond(마름모) 또는 line(직선). min~max는 닿는 거리. master는 Dark ZIX$ 상점에서만 올린다
const WEAPONS = {
  sword: { label:'검', tiers: [
    { icon:'dagger',    name:'단검',        shape:'diamond', max:2, dmg:2, desc:'피해 2. 마름모 2칸.' },
    { icon:'longsword', name:'긴 검',       shape:'diamond', max:2, dmg:3, splash:2, desc:'피해 3. 대상의 상하좌우 적에게 피해 2.' },
    { icon:'firesword', name:'파이어 소드', shape:'diamond', max:2, dmg:3, splash:2, crack:'target', desc:'긴 검의 효과에 더해 대상의 타일에 금을 냅니다.' },
    { icon:'dragonsword', name:'드래곤 소드', master:true, shape:'diamond', max:2, dmg:3, splash:2, crack:'target', echo:true, desc:'파이어 소드의 효과에 더해 검기를 날려 대상을 한 번 더 때립니다.' }
  ]},
  bow: { label:'활', tiers: [
    { icon:'bow',  name:'활',        shape:'line', min:2, max:4, dmg:2, desc:'피해 2. 직선 2~4칸의 첫 번째 적.' },
    { icon:'ubow', name:'유니티 활', shape:'line', min:2, max:4, dmg:2, pierce:true, desc:'피해 2. 직선 4칸 안의 적을 모두 관통합니다.' },
    { icon:'gun',  name:'총',        shape:'line', min:2, max:6, dmg:4, pierce:true, ignoreShield:true, desc:'피해 4. 직선 끝까지 관통하고 방패도 뚫습니다. 바로 옆은 조준 불가.' },
    { icon:'sniperbow', name:'저격 활', master:true, shape:'line', min:2, max:6, dmg:3, ignoreShield:true, shots:3, desc:'피해 3. 한 턴에 3번 저격합니다. 직선의 첫 적을 맞히고 방패를 뚫습니다. 바로 옆은 조준 불가.' }
  ]},
  fist: { label:'주먹', tiers: [
    { icon:'fist',    name:'주먹', shape:'line', max:1, dmg:2, push:1, desc:'피해 2. 옆의 적을 1칸 밀칩니다. 방패에 막혀도 밀립니다.' },
    { icon:'knuckle', name:'너클', shape:'line', max:1, dmg:3, push:2, desc:'피해 3. 옆의 적을 2칸 밀칩니다. 방패에 막혀도 밀립니다.' },
    { icon:'prosthetic', name:'의수', master:true, shape:'line', max:1, dmg:4, push:4, stun:1, desc:'피해 4. 옆의 적을 4칸 밀치고, 맞은 적은 다음 차례에 움직이지 못합니다. 보스는 밀리지 않습니다.' }
  ]},
  spear: { label:'창', tiers: [
    { icon:'spear',       name:'창',   shape:'line', max:2, dmg:2, pierce:true, desc:'피해 2. 직선 2칸을 동시에 찌릅니다.' },
    { icon:'longspear',   name:'장창', shape:'line', max:3, dmg:3, pierce:true, desc:'피해 3. 직선 3칸을 동시에 찌릅니다.' },
    { icon:'dragonspear', name:'용창', shape:'line', max:3, dmg:4, pierce:true, dash:true, desc:'피해 4. 직선 3칸을 찌르고 맞은 적 너머로 돌진합니다.' },
    { icon:'venomspear', name:'독창', master:true, shape:'line', max:3, dmg:3, pierce:true, poison:true, desc:'피해 3. 직선 3칸을 찌릅니다. 맞은 적은 3턴 동안 턴이 끝날 때마다 피해 1을 더 받습니다.' }
  ]},
  hammer: { label:'망치', tiers: [
    { icon:'hammer',      name:'망치',      shape:'line', max:1, dmg:3, crack:'target', desc:'피해 3. 옆의 적을 내리치고 타일에 금을 냅니다.' },
    { icon:'earthhammer', name:'대지 망치', shape:'line', max:1, dmg:4, crack:'cross',  desc:'피해 4. 대상과 상하좌우 타일에 금을 냅니다. 내 타일은 제외.' },
    { icon:'titanium', name:'티타늄 합금 망치', master:true, shape:'line', max:1, dmg:5, crack:'foes', desc:'피해 5. 대상과 상하좌우 중 적이 있는 타일에만 금을 냅니다.' }
  ]},
  whip: { label:'채찍', tiers: [
    { icon:'whip',      name:'채찍',      shape:'line', max:3, dmg:2, pull:1, desc:'피해 2. 직선 3칸의 적을 1칸 끌어당깁니다.' },
    { icon:'thornwhip', name:'가시 채찍', shape:'line', max:3, dmg:3, pull:2, desc:'피해 3. 직선 3칸의 적을 2칸 끌어당깁니다.' },
    { icon:'abysswhip', name:'심연의 채찍', master:true, shape:'line', max:6, dmg:4, pull:4, desc:'피해 4. 직선 끝까지 닿고 적을 4칸 끌어당깁니다.' }
  ]},
  rifle: { label:'돌격소총', tiers: [
    { icon:'arifle',  name:'돌격소총',     shape:'line', max:4, dmg:2, shots:2, desc:'피해 2. 직선 4칸의 첫 적을 한 턴에 2번 쏩니다.' },
    { icon:'arifle2', name:'개조 돌격소총', shape:'line', max:5, dmg:2, shots:3, desc:'피해 2. 직선 5칸의 첫 적을 한 턴에 3번 쏩니다.' },
    { icon:'mrifle',  name:'기관소총',     master:true, shape:'line', max:5, dmg:2, shots:5, ignoreShield:true, desc:'피해 2. 직선 5칸의 첫 적을 한 턴에 5번 쏘고 방패를 뚫습니다.' }
  ]},
  timesword: { label:'시간의 검', tiers: [
    { icon:'tsword',  name:'시간의 검',     shape:'diamond', max:2, dmg:2, daze:1, freeze:1, desc:'피해 2. 맞은 적은 다음 차례에 기절하고, 대상 둘레 1칸의 적도 움직이지 못합니다. 보스는 기절하지 않습니다.' },
    { icon:'tsword2', name:'시간을 가르는 검', shape:'diamond', max:2, dmg:3, daze:2, freeze:1, desc:'피해 3. 맞은 적은 2차례 기절하고, 대상 둘레 1칸의 적은 1차례 움직이지 못합니다.' },
    { icon:'tsword3', name:'영겁의 검',     master:true, shape:'diamond', max:3, dmg:4, daze:2, freeze:2, dazeBig:true, desc:'피해 4. 마름모 3칸. 맞은 적은 2차례 기절하고, 대상 둘레 2칸의 적은 1차례 움직이지 못합니다. 보스도 기절합니다.' }
  ]},
  seabow: { label:'바다의 석궁', tiers: [
    { icon:'seabow',  name:'바다의 석궁', shape:'line', min:2, max:4, dmg:2, sea:{ hp:3, atk:2, n:1 }, desc:'피해 2. 직선 2~4칸의 첫 적. 맞히면 대상 곁에 물의 괴물(체력 3, 피해 2)이 나옵니다. 괴물은 2턴에 한 번만 나옵니다.' },
    { icon:'deepbow', name:'심해 석궁',   shape:'line', min:2, max:5, dmg:3, sea:{ hp:4, atk:3, n:1 }, desc:'피해 3. 직선 2~5칸. 물의 괴물은 체력 4, 피해 3입니다.' },
    { icon:'krakenbow', name:'크라켄 석궁', master:true, shape:'line', min:2, max:5, dmg:3, pierce:true, sea:{ hp:5, atk:3, n:2 }, desc:'피해 3. 직선 5칸을 관통합니다. 물의 괴물 2마리(체력 5, 피해 3)가 나옵니다.' }
  ]},
  sniper: { label:'저격소총', tiers: [
    { icon:'sniper',  name:'저격소총',     shape:'star', min:2, max:7, maxDiag:6, dmg:2, far:2, desc:'피해 2. 직선 7칸, 사선 6칸까지 닿습니다. 멀리 있는 적일수록 아프고, 2칸 멀 때마다 피해 +1.' },
    { icon:'sniper2', name:'대물 저격소총', shape:'star', min:2, max:7, maxDiag:6, dmg:3, far:2, ignoreShield:true, desc:'피해 3. 방패를 뚫습니다. 2칸 멀 때마다 피해 +1.' },
    { icon:'sniper3', name:'레일 저격소총', master:true, shape:'star', min:2, max:7, maxDiag:6, dmg:3, far:1, pierce:true, ignoreShield:true, desc:'피해 3. 줄에 선 적을 모두 관통합니다. 1칸 멀 때마다 피해 +1.' }
  ]},
  scythe: { label:'낫', tiers: [
    { icon:'scythe',     name:'낫',       shape:'line', max:3, dmg:2, pull:2, desc:'피해 2. 직선 3칸의 적을 2칸 끌어당깁니다.' },
    { icon:'spinscythe', name:'회전낫',   shape:'line', max:3, dmg:2, pull:3, spin:2, desc:'피해 2. 직선 3칸의 적을 3칸 끌어당긴 다음 몸을 돌려, 내 둘레 8칸의 적 모두에게 피해 2를 더 줍니다.' },
    { icon:'deadside',   name:'데드사이드', master:true, shape:'line', max:4, dmg:3, pull:4, spin:3, spinR:2, desc:'피해 3. 직선 4칸의 적을 4칸 끌어당긴 다음 크게 돌아, 내 둘레 2칸 안의 적 모두에게 피해 3을 더 줍니다.' }
  ]},
  mace: { label:'철퇴', tiers: [
    { icon:'mace',      name:'쇠사슬 철퇴', shape:'line', max:3, dmg:2, pierce:true, push:1, desc:'피해 2. 직선 3칸의 적을 모두 때리고 1칸 밀어냅니다. 구멍 쪽으로 밀면 떨어집니다.' },
    { icon:'ironmace',  name:'강철 철퇴',   shape:'line', max:3, dmg:3, pierce:true, push:2, desc:'피해 3. 직선 3칸의 적을 모두 때리고 2칸 밀어냅니다.' },
    { icon:'wreckmace', name:'파쇄 철퇴',   master:true, shape:'line', max:4, dmg:4, pierce:true, push:3, desc:'피해 4. 직선 4칸의 적을 모두 때리고 3칸 밀어냅니다.' }
  ]},
  cannon: { label:'대포', tiers: [
    { icon:'cannon',      name:'대포',            shape:'line', min:2, max:6, dmg:5, splash:2, boom:true, ignoreShield:true, reload:3, desc:'피해 5. 직선 2~6칸의 첫 적을 맞히고 상하좌우 적에게 피해 2. 쏘고 나면 3턴 동안 장전합니다. 방패를 무시합니다.' },
    { icon:'fastcannon',  name:'재장전 빠른 대포', shape:'line', min:2, max:6, dmg:5, splash:2, boom:true, ignoreShield:true, reload:2, desc:'대포와 같지만 장전이 2턴으로 줄어듭니다.' },
    { icon:'multicannon', name:'멀티 대포',       shape:'line', min:2, max:6, dmg:4, splash:2, boom:true, ignoreShield:true, reload:2, multi:2, desc:'피해 4. 대상 말고도 사거리 안의 가까운 적 2명에게 포탄이 따로 날아갑니다. 장전 2턴.' },
    { icon:'missilepod',  name:'미사일 발사기',   master:true, shape:'line', min:2, max:7, dmg:5, splash:3, boom:true, ignoreShield:true, reload:1, multi:3, desc:'피해 5, 상하좌우 피해 3. 사거리 안의 가까운 적 3명에게 미사일이 더 날아갑니다. 장전 1턴.' }
  ]},
  boomerang: { label:'부메랑', tiers: [
    { icon:'boomerang', name:'부메랑',   shape:'line', max:3, dmg:2, pierce:true, returns:true, desc:'피해 2. 직선 3칸을 타격하고, 턴이 끝나면 내 위치로 돌아오며 다시 타격합니다.' },
    { icon:'twinboom',  name:'쌍부메랑', shape:'line', max:3, dmg:3, pierce:true, returns:true, both:true, desc:'피해 3. 앞뒤 두 방향으로 던지고 둘 다 돌아옵니다.' },
    { icon:'disc', name:'비행 방패', master:true, shape:'diamond', max:5, dmg:3, disc:2, desc:'피해 3. 마름모 5칸. 던진 방패가 2턴 동안 대상 3칸 안의 다른 적을 2명까지 치고, 대상을 다시 때린 뒤 돌아옵니다. 방패는 2개입니다.' }
  ]}
};

const ITEMS = {
  vamp:      { type:'relic', icon:'fang',   name:'뱀파이어의 장식', desc:'무기로 피해를 준 적 하나당 체력 1 회복.' },
  hook:      { type:'relic', icon:'hook',   name:'모험가의 갈고리', desc:'상하좌우 원하는 칸으로 직선 이동. 구멍은 넘고 적은 못 넘습니다. 쿨타임 3턴.' },
  eye:       { type:'relic', icon:'eye',    name:'도박사의 눈',     desc:'굴린 뒤 이동 전에 4개를 더 굴려 6개 중 2개를 고릅니다. 쿨타임 3턴.' },
  hourglass: { type:'relic', icon:'hourglass', name:'시간의 모래시계', desc:'이어지는 적 차례를 건너뜁니다. 쿨타임 3턴.' },
  shovel:    { type:'relic', icon:'shovel', name:'도굴꾼의 삽', desc:'2칸 안의 빈 바닥을 파서 보급품이나 ZIX$를 얻습니다. 판 칸은 구멍이 됩니다. 쿨타임 3턴.' },
  rewind:    { type:'relic', icon:'rewind', name:'되감기 시계', desc:'쓰면 3턴 전의 상태로 돌아갑니다. 그 사이 얻은 ZIX$와 Dark ZIX$는 가져옵니다. 판당 1번.' },
  spiders:   { type:'relic', icon:'spiderling', name:'거미', desc:'쓰면 거미 8마리가 나타나 3턴 동안 싸웁니다. 체력이 없고 아주 빠르며 한 턴에 몇 번이든 공격합니다. 내가 적을 쓰러뜨리면 거미가 다른 적 둘을 더 쓰러뜨립니다(보스는 피해 3). 쿨타임 3턴.' },
  shadowtwin: { type:'relic', icon:'shadowtwin', name:'그림자 쌍둥이', desc:'웨이브마다 그림자 쌍둥이가 곁에 나타납니다. 쌍둥이는 내가 지난 턴에 한 행동(걸음과 공격)을 한 턴 늦게 그대로 따라 합니다. 공격 피해는 절반(올림). 체력 3. 쌍둥이가 움직일 때마다 내구도가 닳습니다.' },
  tentacle:  { type:'relic', icon:'tentacle', name:'촉수', desc:'내구도가 없습니다. 3턴 연속으로 매 턴 적을 처치하면 내 몸에서 검은 촉수가 뻗어 나와 그 웨이브 동안 곁에서 돕습니다. 턴이 끝날 때 직선과 사선 4칸 안의 적 둘까지 촉수로 때리고(피해 4), 바로 옆의 적은 입을 벌려 물어뜯습니다(피해 6).' },
  wings:     { type:'relic', icon:'wings', name:'날개',            desc:'주사위 없이 매 턴 최대 5칸을 날고 구멍을 무시합니다. 장착한 동안 무기 공격 불가.' },
  stone:     { type:'relic', icon:'stone',  name:'부유석',          desc:'웨이브당 1회, 발밑이 무너지면 가까운 바닥으로 올라옵니다.' },
  trap:      { type:'relic', icon:'trap',   name:'덫',              desc:'2칸 안의 빈 바닥에 설치합니다. 밟은 적은 피해 3을 입고 5턴 동안 못 움직입니다. 최대 2개, 쿨타임 3턴.' },
  turret:    { type:'relic', icon:'turret', name:'터렛',           desc:'옆 칸에 설치합니다. 2턴마다 3칸 안의 적에게 피해 2. 10 ZIX$로 수리, 60 ZIX$로 한 번 업그레이드(매 턴 발사). 부서지면 쿨타임 3턴.' },
  clone:     { type:'relic', icon:'clone',  name:'분신',            desc:'체력 6의 분신 2명을 만듭니다. 장비 창에서 분신의 장비를 따로 정합니다. 쿨타임 3턴.' },
  magnet:    { type:'relic', icon:'magnet', name:'ZIX$ 자석',       desc:'처치로 얻는 ZIX$가 50% 늘어납니다.' },
  witch:     { type:'relic', icon:'potion', name:'마녀의 음료수',   desc:'굴리기 전에 마시면 3턴 동안 걸음이 절반(올림), 피해 2배, 사거리 +1. 쿨타임 3턴.' },
  bloodsword: { type:'relic', icon:'bloodsword', name:'피 섞인 검', desc:'무기 공격을 턴마다 4번 하고, 처치할 때마다 2번 더 합니다. 대신 받는 모든 피해가 3배입니다. 이번 턴에 공격했으면 벗을 수 없습니다.' },
  revenge:   { type:'relic', icon:'revenge', name:'복수',           desc:'지난 적 차례에 나를 공격한 적에게는 무기와 보조 무기의 피해가 2배입니다.' },
  necromancer: { type:'relic', icon:'soul', job:'necro', name:'네크로맨서', desc:'네크로맨서만 지닙니다. 적이 쓰러질 때마다 영혼을 얻고, 영혼으로 체력 회복, 부활권, 해골 래리, 해골왕을 씁니다.' },
  necro:     { type:'passive', icon:'staff',  name:'네크로맨서 지팡이', desc:'쓰러뜨린 적이 약한 좀비로 일어납니다. 최대 2마리. 보스와 낙사는 제외.' },
  shield:    { type:'passive', icon:'shield', name:'용사의 방패',   desc:'무기 공격 대신 사용해 이어지는 적 차례의 첫 공격을 패리합니다. 쿨타임 3턴.' },
  pole:      { type:'passive', icon:'pole',   name:'장대',          desc:'일직선의 구멍을 최대 2칸까지 뛰어넘습니다. 한 번 넘는 데 걸음 1을 씁니다.' },
  balance:   { type:'passive', icon:'balance', name:'균형 감각', desc:'웨이브마다 2번, 붕괴 예고 칸 위에서 턴을 끝내도 내 발밑은 무너지지 않습니다.' },
  debtor:    { type:'passive', icon:'debt', name:'빚쟁이', desc:'체력이 0이 되거나 떨어질 때 웨이브당 한 번 ZIX$ 100을 내고 살아납니다(체력 5). 모자라면 빚으로 남고, 다음 웨이브에 갚으며 이자가 붙습니다. 빚이 있으면 쓸 수 없습니다.' },
  footprint: { type:'passive', icon:'footprint', name:'발자국', desc:'내가 지나간 칸은 그 턴과 다음 턴 동안 단단해져 무너지지 않습니다.' },
  feet:      { type:'passive', icon:'boot',   name:'가벼운 발',     desc:'턴을 끝낸 발밑 칸은 턴 끝 붕괴를 받지 않습니다.' },
  lodestone: { type:'passive', icon:'lodestone', name:'자석',      desc:'2턴마다 2칸 이내의 적은 1칸 밀고, 3~4칸의 적은 1칸 당깁니다. 구멍에 빠지면 낙사. 보스 제외.' },
  radio:     { type:'passive', icon:'radio',  name:'무전기',        desc:'턴마다 보급품 2개가 바닥에 떨어집니다. 바닥에는 6개까지 남습니다.' },
  vital:     { type:'passive', icon:'plus',   name:'체력 +5',       desc:'장착한 동안 최대 체력과 현재 체력이 5 늘어납니다.' },
  burger:    { type:'passive', icon:'burger', name:'치즈버거',      desc:'최대 체력의 70%를 회복합니다. 쿨타임 3턴.' },
  chain:     { type:'passive', icon:'chain',  name:'연속 베기',     desc:'공격으로 적을 처치하면 공격 기회를 한 번 더 얻습니다. 턴당 1회.' },
  lastshot:  { type:'passive', icon:'lastshot', name:'마지막 한 발', desc:'체력이 1일 때 주 무기와 보조 무기가 두 번씩 들어갑니다(피해 2배).' },
  berserk:   { type:'passive', icon:'rage',   name:'광전사',        desc:'체력이 절반 이하이면 무기 피해가 1 늘어납니다.' },
  keyfinder: { type:'passive', icon:'keywing', name:'열쇠찾기',     desc:'열쇠에 날개가 돋아 턴이 끝날 때마다 2칸씩 나를 따라옵니다. 구멍도 넘고, 닿으면 얻습니다.' }
};

const KIND = { relic:'유물', passive:'패시브' };

// 직업: hp는 시작 체력에, steps는 주사위 걸음에 더한다. innate는 칸과 내구도 없이 늘 가진 능력
const JOBS = {
  adventurer: { icon:'player',  name:'모험가', hp:0,  steps:0,  innate:[], desc:'특별한 장점도 단점도 없습니다.' },
  giant:      { icon:'giant',   name:'거인',   hp:10, steps:-3, innate:[], desc:'체력 +10으로 시작합니다. 주사위 걸음에서 3을 뺍니다(최소 1걸음).' },
  gambler:    { icon:'gambler', name:'도박사', hp:0,  steps:0,  innate:['eye'], chests:true, desc:'도박사의 눈을 타고납니다(칸과 내구도 없음). 적을 처치하면 상자가 떨어집니다.' },
  // atk는 내 모든 공격 피해에 더하고, crumble은 턴마다 무너지는 칸 수에 곱한다(CFG.crumbleCap까지)
  assassin:   { icon:'assassin', name:'암살자', hp:0, steps:2, atk:1, crumble:3, innate:['bloodsword'], desc:'공격 피해 +1, 주사위 걸음 +2. 피 섞인 검을 타고나며 받는 피해가 늘지 않습니다(칸과 내구도 없음). 대신 바닥이 3배 빨리 무너집니다.' },
  shifter:    { icon:'shifter', name:'셰이프시프터', hp:-4, steps:0, innate:[], morph:true, desc:'체력이 매우 약합니다. 4턴마다 빨간 괴물로 변해 3턴 동안 피해 +5, 체력 +30을 얻고 핸드를 씁니다. 핸드는 모든 적을 내 앞으로 끌어옵니다(턴에 한 번).' },
  necro:      { icon:'necro', name:'네크로맨서', hp:-4, steps:-2, crumble:2, innate:['necromancer'], summoner:true, desc:'체력 6, 주사위 걸음 -2, 바닥이 2배 빨리 무너집니다. 6턴마다 해골 병사를 받고, 적이 쓰러질 때마다 영혼을 얻습니다. 영혼으로 회복, 부활권, 래리, 해골왕을 씁니다.' },
  wizard:     { icon:'wizard', name:'마법사', hp:-2, steps:0, innate:[], mana:true, desc:'체력 8. 마력이 턴마다 1씩 차고(처음 3, 최대 10) 주문에 씁니다. 방어막(2), 마력 채찍(2), 차원포탈(3), 솔라리스의 눈(5).' },
  alchemist:  { icon:'alchemist', name:'연금술사', hp:-2, steps:0, innate:[], alchemy:true, desc:'체력 8. 땅에 자라는 풀, 꽃, 약초를 모아 제조합니다. 보급품, ZIX$, 능력 사용권, 장비를 얻습니다. 능력은 방어막, 무적, 힘, 기절.' },
  messiah:    { icon:'messiah', name:'메시아', hp:0, steps:0, innate:[], rise:true, desc:'웨이브마다 한 번, 쓰러지거나 떨어져도 체력 절반으로 부활합니다. 기적(회복), 심판(줄 관통), 성역(보호 구역), 성광(주변 밀어내기)을 씁니다.' },
  robot:      { icon:'robot', name:'웨어러블로봇', hp:0, steps:0, innate:[], suit:true, desc:'슈트를 입기 전에는 모험가와 같습니다. 슈트를 부르면 5턴 뒤 도착해, 피해 +3과 슈트 체력 14를 얻고 걸음 -1. 빔, 미사일 폭격, 자폭, 방패를 씁니다.' },
  creditor:   { icon:'creditor', name:'채권자', hp:0, steps:0, innate:['debtor'], stocks:true, desc:'빚쟁이를 타고납니다. 적을 처치하면 ZIX$를 1~2배로 받지만, 적에게 맞으면 돈을 뺏기고 그 적을 처치하면 절반을 돌려받습니다. 주식 A(정해진 흐름과 내 행동으로 변함)와 B(무작위)를 사고팔며, 30 ZIX$로 최대 체력 25%의 보호막을 칩니다.' },
  spiderman:  { icon:'spiderman', name:'거미인간', hp:-4, steps:0, innate:[], web:true, desc:'체력 6에서 시작합니다. 거미가 한 마리 있을 때마다 최대 체력이 늘어납니다(없으면 2, 8마리면 10). 거미는 매 턴 2마리씩 나타나 5턴 동안 싸웁니다. 거미줄 치기로 적을 6턴 동안 기절시키고, 거미줄 이동은 턴에 6번까지 사선으로도 날아가며 거미가 있는 칸으로는 순간이동합니다. 거미줄에 걸린 적은 거미에게 2배 피해를 입습니다.' },
  summoner:   { icon:'summoner', name:'소환사', hp:-1, steps:0, innate:[], summon:true, desc:'체력 9. 하수인 7종(병정, 궁수, 방패병, 박쥐, 폭탄병, 치유 정령, 거인)을 불러냅니다. 하수인은 각자 쿨타임이 있고, 동시에 10명까지 둡니다. 소환은 턴을 쓰지 않습니다.' },
  scientist:  { icon:'scientist', name:'과학자', hp:-5, steps:0, innate:['clone', 'turret'], clones:8, turrets:6, desc:'분신과 터렛을 타고납니다(칸과 내구도 없음). 분신은 8명, 터렛은 6개까지 둡니다. 본체는 매우 약합니다.' }
};

// 상자에서 나오는 버프. turns는 얻은 턴을 포함해 이어지는 턴 수
// 소환사의 하수인. cd는 같은 하수인을 다시 부르기까지의 턴
const SUMMONS = {
  soldier: { name:'병정',      hp:2, atk:1, cd:1, desc:'옆의 적을 때립니다. 체력 2, 피해 1.' },
  archer:  { name:'궁수',      hp:1, atk:1, cd:2, range:3, desc:'같은 줄 3칸 안의 적을 쏩니다. 체력 1, 피해 1.' },
  guard:   { name:'방패병',    hp:4, atk:1, cd:2, desc:'튼튼한 하수인. 체력 4, 피해 1.' },
  bat:     { name:'박쥐',      hp:1, atk:1, cd:2, desc:'날아다니며 한 턴에 두 칸 움직입니다. 구멍에도 떨어지지 않습니다. 체력 1, 피해 1.' },
  bomber:  { name:'폭탄병',    hp:1, atk:3, cd:3, desc:'적에게 달려가 3x3으로 터집니다. 피해 3. 나는 맞지 않습니다.' },
  spirit:  { name:'치유 정령', hp:2, cd:3, heal:1, every:2, desc:'싸우지 않고 내 곁을 따릅니다. 2턴마다 내 체력을 1 회복합니다.' },
  golem:   { name:'거인',      hp:6, atk:2, cd:5, desc:'두 턴에 한 번 움직이고 때립니다. 체력 6, 피해 2.' }
};

const BUFFS = {
  power: { name:'힘',     amount:1, turns:3, desc:'무기와 보조 무기의 피해 +1.' },
  speed: { name:'신속',   amount:2, turns:3, desc:'걸음 +2.' },
  guard: { name:'단단함', amount:1, turns:3, desc:'받는 피해 -1 (최소 1).' }
};

const SUPPLIES = {
  bomb:    { icon:'bomb',    name:'폭탄',          price:60, desc:'던진 다음 턴이 끝날 때 3x3 폭발. 피해 4와 타일에 금. 나도 맞습니다.' },
  bolt:    { icon:'bolt',    name:'번개 두루마리', price:50, desc:'적 하나에게 즉시 피해 5. 방패를 무시합니다.' },
  molotov: { icon:'molotov', name:'화염병',        price:50, desc:'십자 5칸에 2턴간 불. 불이 붙을 때와 들어설 때 피해 2. 나도 맞습니다.' },
  repair:  { icon:'repair',  name:'복구 두루마리', price:30, desc:'2x2 타일을 완전히 복구합니다.' },
  warp:    { icon:'warp',    name:'순간이동 두루마리', price:50, desc:'원하는 빈 바닥으로 이동합니다.' },
  barricade: { icon:'barricade', name:'바리케이드', price:60, desc:'빈 바닥에 세워 길을 막습니다. 체력 20, 턴마다 1씩 줄어듭니다.' },
  skeleton:  { icon:'skeleton', name:'해골 병사', price:100, desc:'3x3에 해골 병사 9명이 떨어져 싸웁니다. 체력 1, 피해 1. 자리가 모자라면 가까운 칸에 섭니다.' },
  jail:      { icon:'jail',     name:'감옥',          price:70, desc:'바닥 한 칸에 2턴 동안 감옥을 만듭니다. 갇힌 적은 움직이지도 공격하지도 못합니다. 감옥 칸은 무너지지 않습니다. 보스는 가둘 수 없습니다.' },
  slate:     { icon:'slate',    name:'슬레이트 포션', price:80, desc:'내 칸에 씁니다. 4턴 동안 돌이 되어 추가 체력 10을 얻고, 2턴에 한 번만 움직입니다.' },
  smoke:      { icon:'smoke', name:'연막탄', price:60, desc:'아무 칸이나 누르세요. 2턴 동안 모든 적이 나를 보지 못해 공격하지 않고 어슬렁거립니다. 준비한 공격도 사라집니다.' },
  aegis:      { icon:'aegis', name:'방패', price:70, desc:'누른 쪽을 막는 방패를 듭니다(체력 4). 공격이 오는 방향과 방패의 방향이 같을 때만 막습니다. 방향은 턴을 쓰지 않고 바꿀 수 있습니다.' },
  healpotion: { icon:'healpotion', name:'체력 회복 물약', price:40, desc:'내 칸에 씁니다. 체력 4를 회복합니다.' },
  wrench:    { icon:'wrench',   name:'렌치',          price:60, desc:'장비 하나를 고쳐 내구도 5를 회복합니다. 2턴이 걸리고 그동안 그 장비는 쓸 수 없습니다.' }
};

// 보조 무기: 주 무기와 별개로 1개를 장착하고 턴당 한 번 쓴다
const SIDEARMS = {
  shuriken: { icon:'shuriken', name:'표창',   price:100, cooldown:3,  dmg:2, range:3, desc:'직선 3칸의 첫 적에게 피해 2. 쿨타임 3턴.' },
  pickaxe:  { icon:'pickaxe',  name:'곡괭이', price:100, cooldown:3,  range:3, dig:true, desc:'3칸 안의 타일을 한 단계 부숩니다. 쿨타임 3턴.' },
  talisman: { icon:'talisman', name:'부적',   price:150, cooldown:3,  dmg:4, range:4, charm:true, fuse:3, ignoreShield:true, desc:'직선 4칸의 첫 적에게 붙입니다. 3턴 뒤 그 적을 중심으로 3x3이 폭발해 피해 4. 나는 맞지 않습니다. 쿨타임 3턴.' },
  grapnel:  { icon:'grapnel', name:'갈고리', price:120, cooldown:3, range:4, fetch:true, ignoreShield:true, desc:'바닥의 보급품과 상자를 거리에 상관없이 끌어옵니다. 직선 4칸의 적은 2칸 끌어당깁니다. 쿨타임 3턴.' },
  stormcloud: { icon:'cloud', name:'먹구름', price:150, cooldown:3, range:6, cloud:true, dmg:3, turns:3, ignoreShield:true, desc:'칸 하나를 골라 먹구름을 띄웁니다. 그 칸과 상하좌우에 3턴 동안 머무는 적에게 매 턴 번개가 내려 피해 3. 쿨타임 3턴.' },
  clonestar: { icon:'clonestar', name:'분신 표창', price:130, cooldown:3, dmg:2, range:3, split:2, desc:'직선 3칸의 첫 적에게 피해 2. 표창의 분신 2개가 대상 근처(3칸)의 다른 적에게 날아가 피해 1씩. 쿨타임 3턴.' },
  pistol:   { icon:'pistol',   name:'권총',   price:200, cooldown:3,  dmg:5, range:N, ignoreShield:true, desc:'직선 끝까지의 첫 적에게 피해 5. 방패 무시. 쿨타임 3턴.' }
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

// 일일 도전. id는 판 안에서 세는 기록, min~max는 목표 수(step 간격)
const MISSIONS = [
  { id:'kill',     text: n => `적 ${n}명 처치`,               min:12, max:40, step:4 },
  { id:'weapon',   text: n => `주 무기로 ${n}명 처치`,        min:8,  max:30, step:2 },
  { id:'side',     text: n => `보조 무기로 ${n}명 처치`,      min:3,  max:12, step:1 },
  { id:'supply',   text: n => `보급품으로 ${n}명 처치`,       min:3,  max:10, step:1 },
  { id:'fall',     text: n => `낙사로 ${n}명 처치`,           min:3,  max:10, step:1 },
  { id:'boss',     text: n => `보스 ${n}명 처치`,             min:1,  max:3,  step:1 },
  { id:'burst',    text: n => `한 턴에 ${n}명 처치`,          min:2,  max:4,  step:1 },
  { id:'wave',     text: n => `${n}웨이브 도달`,              min:6,  max:20, step:2 },
  { id:'flawless', text: n => `피해 없이 ${n}웨이브 돌파`,    min:2,  max:6,  step:1 },
  { id:'relic',    text: n => `유물 ${n}번 사용`,             min:6,  max:20, step:2 }
];
// 난이도별 보상의 비중
const MISSION_REWARDS = [
  { zix: 50, dark: 35, passive: 15 },
  { dark: 30, zix: 20, relic: 15, passive: 15, sidearm: 10, upgrade: 10 },
  { relic: 20, passive: 15, sidearm: 15, upgrade: 25, master: 25 }
];
