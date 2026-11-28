// ───── 화면과 입력 ─────
const $ = id => document.getElementById(id);
const SIDE = { '-1,0':'up', '1,0':'down', '0,-1':'left', '0,1':'right' };
let best = 1, overlayHtml = '', overlayTimer = null, gearOpen = false;
try { best = Number(localStorage.getItem('best-floor')) || 1; } catch (_) {}

// 다음 적 차례에 옆에 있으면 때리는가
const MELEE = { chaser: () => true, ghost: e => e.ready, heavy: e => e.ready, golem: e => !e.charging, spider: () => true, knight: e => !e.aim && !e.rest };
const willStrike = e => !S.frozen && !!MELEE[e.type]?.(e);

const supplyMode = () => S.mode?.type === 'supply' ? S.supplies[S.mode.index] : null;

function describe(i) {
  const notes = [];
  const e = enemyAt(i), a = allyAt(i);
  if (e) notes.push(`${TYPES[e.type].name} (체력 ${e.hp}/${e.maxHp}${TYPES[e.type].atk ? `, 공격 ${TYPES[e.type].atk}` : ''}). ${TYPES[e.type].desc}${e.rooted ? ` 덫에 걸려 ${e.rooted}턴 동안 움직이지 못합니다.` : ''}`);
  else if (a) notes.push(`좀비 (체력 ${a.hp}). 적에게 피해 ${CFG.zombieAtk}을 줍니다. 밟으면 자리를 바꿉니다.`);
  else if (i === S.player) notes.push('플레이어.');
  if (i === S.key) notes.push('열쇠. 지나가면 얻습니다.');
  if (dropAt(i)) notes.push(`보급품: ${SUPPLIES[dropAt(i).id].name}. 지나가면 줍습니다.`);
  if (trapAt(i)) notes.push('설치한 덫. 적이 밟으면 발동합니다.');
  if (webAt(i)) notes.push('거미줄. 들어서면 이동이 끝납니다. 화염병으로 태울 수 있습니다.');
  const bomb = S.bombs.find(b => b.pos === i);
  if (bomb) notes.push(bomb.fuse > 1 ? '폭탄. 다음 턴이 끝날 때 터집니다.' : '폭탄. 이번 턴이 끝나면 터집니다.');
  if (S.fire[i]) notes.push('불타는 칸입니다.');
  if (!notes.length) notes.push(['구멍입니다.', '금이 간 타일입니다. 한 번 더 무너지면 사라집니다.', '단단한 타일입니다.'][S.tiles[i]]);
  if (S.warn.includes(i)) notes.push(has('feet') && i === S.player ? '가벼운 발 덕분에 여기서 턴을 끝내면 무너지지 않습니다.' : '이번 턴이 끝나면 타일이 한 단계 무너집니다.');
  return notes.join(' ');
}

// 칸을 눌렀을 때
function tapCell(i) {
  if (!acting()) return;
  const e = enemyAt(i), prev = S.path[S.path.length - 2];
  if (S.mode?.type === 'supply') { S.notice = ''; useSupply(i); return; }
  if (S.mode?.type === 'hook') { S.notice = ''; if (hookTargets().includes(i)) hook(i); else S.mode = null; return; }
  if (S.mode?.type === 'trap') { S.notice = ''; if (trapSpots().includes(i)) placeTrap(i); else S.mode = null; return; }
  S.notice = describe(i);
  if (e) {
    if (flying()) S.notice += ' 날개를 펼친 동안에는 공격할 수 없습니다.';
    else if (S.attacked) S.notice += ' 이번 턴의 공격은 이미 썼습니다.';
    else if (!canTarget(e)) S.notice += ' 지금 무기가 닿지 않습니다.';
    else { S.notice = ''; attack(e); }
  } else if (legalSteps().includes(i)) { S.notice = ''; step(i); }
  else if (canUndo() && prev && prev.pos === i) { S.notice = ''; undo(); }
}

function renderHud() {
  if (S.floor > best && !S.tutorial) { best = S.floor; try { localStorage.setItem('best-floor', best); } catch (_) {} }
  const ratio = Math.round(S.hp / S.maxHp * 100);
  $('hud').innerHTML =
    `<span>웨이브<b>${S.floor}${isBossFloor() ? ' 보스' : ''}</b></span>` +
    `<span class="life">${sprite('heart', 'sprite icon')}<span class="bar"><span style="width:${ratio}%"></span></span><b>${S.hp}/${S.maxHp}</b></span>` +
    `<span class="money">${sprite('coin', 'sprite icon')}<b>${S.zix} ZIX$</b></span>` +
    `<span>처치<b>${S.kills}/${CFG.goal}</b></span>` +
    `<span>열쇠<b>${S.hasKey ? '보유' : '없음'}</b></span>` +
    `<span>턴<b>${S.turn}</b></span><span>최고<b>${best}</b></span>` +
    `<span>붕괴<b>${collapseCount()}칸</b></span>` +
    `<span>복구<b>${refillGap() === 1 ? '매 턴' : `${refillGap()}턴마다`}</b></span>`;
  const gear = [weapon(), ...S.equipped.map(id => ITEMS[id])];
  let chips = gear.map(g => `<li title="${g.desc}">${sprite(g.icon, 'sprite icon')}${g.name}</li>`).join('');
  if (S.witch > 0) chips += `<li class="status">음료 효과 ${S.witch}턴</li>`;
  if (S.frozen) chips += '<li class="status">시간 정지</li>';
  if (S.webbed) chips += '<li class="status">거미줄에 걸림</li>';
  $('gear').innerHTML = chips;
}

// 판 옆의 장비 목록
function renderLoadout() {
  const group = (title, list, limit) => `<h4>${title} <em>${list.length}/${limit}</em></h4>` +
    (list.length ? `<ul>${list.map(g => `<li>${sprite(g.icon, 'sprite icon')}<div><strong>${g.name}</strong><span>${g.desc}</span></div></li>`).join('')}</ul>` : '<p class="none">없음</p>');
  const items = type => worn(type).map(id => id === 'stone' && S.stoneUsed ? { ...ITEMS[id], name: `${ITEMS[id].name} (이번 웨이브에 사용함)` } : ITEMS[id]);
  $('loadout').innerHTML = group('무기', [weapon()], 1) +
    group('유물', items('relic'), CFG.limit.relic.equip) + group('패시브', items('passive'), CFG.limit.passive.equip);
}

function renderBoard() {
  const targeting = S.mode?.type;
  const steps = new Set(targeting ? [] : legalSteps());
  const hooks = new Set(targeting === 'hook' ? hookTargets() : []);
  const spots = new Set(targeting === 'trap' ? trapSpots() : []);
  const trail = new Set(S.path.slice(0, -1).map(p => p.pos));
  const danger = new Set(), blast = new Set();
  for (const e of S.enemies) {
    if (e.aim) e.aim.forEach(i => danger.add(i));
    if (e.charging) neighbors(e.pos).forEach(i => danger.add(i));
  }
  S.bombs.forEach(b => blastCells(b.pos).forEach(i => blast.add(i)));
  const back = new Set(S.returns.flatMap(r => returnPath(r.tip)));
  [...$('board').children].forEach((b, i) => {
    const t = S.tiles[i];
    const warned = S.warn.includes(i) && !(has('feet') && i === S.player);
    b.className = 'cell' + (t === 0 ? ' hole' : t === 1 ? ' cracked' : '') + (warned ? ' warn' : '') + (targeting === 'supply' ? ' aimable' : '');
    const e = enemyAt(i), a = allyAt(i), bomb = S.bombs.find(x => x.pos === i);
    let h = '';
    if (S.fire[i]) h += '<i class="flame"></i>';
    if (webAt(i)) h += `<i class="web">${sprite('web')}</i>`;
    if (trapAt(i)) h += `<i class="trapped">${sprite('trap')}</i>`;
    if (spots.has(i)) h += '<i class="hookspot"></i>';
    if (danger.has(i)) h += '<i class="danger"></i>';
    if (blast.has(i)) h += '<i class="blast"></i>';
    if (!S.attacked && !targeting && inReach(i)) h += '<i class="range"></i>';
    if (back.has(i)) h += '<i class="back"></i>';
    if (steps.has(i)) h += '<i class="step"></i>';
    if (hooks.has(i)) h += '<i class="hookspot"></i>';
    if (trail.has(i) && i !== S.player) h += '<i class="trail"></i>';
    if (dropAt(i)) h += `<i class="drop">${sprite(SUPPLIES[dropAt(i).id].icon)}</i>`;
    if (i === S.player && flying()) h += sprite('wings', 'sprite wingsback', 'data-unit="player"');
    if (i === S.player) h += (S.guard ? '<i class="guard"></i>' : '') + sprite('player', `sprite piece${S.witch > 0 ? ' boosted' : ''}`, 'data-unit="player"');
    if (a) h += sprite('zombie', 'sprite piece', `data-unit="${a.id}"`) + `<i class="num ally">${a.hp}</i>`;
    if (e) {
      h += sprite(e.type, `sprite piece${e.type === 'ghost' && !e.ready ? ' faded' : ''}`, `data-unit="${e.id}"`);
      if (!S.attacked && !targeting && worthHitting(e)) h += '<i class="target"></i>';
      h += `<i class="num">${e.hp}</i>`;
      if (hasShield(e)) h += `<i class="face ${SIDE[e.face.join()]}"></i>`;
      if (e.rooted) h += `<i class="rooted">${e.rooted}</i>`;
      if (willStrike(e)) h += `<i class="intent">${sprite('strike')}</i>`;
    }
    if (i === S.key) h += sprite('key', e || a ? 'sprite corner' : 'sprite piece');
    if (bomb) h += sprite('bomb', e || a || i === S.player ? 'sprite corner' : 'sprite piece') + `<i class="fuse">${bomb.fuse}</i>`;
    b.innerHTML = h;
    b.setAttribute('aria-label', `${row(i) + 1}행 ${col(i) + 1}열 ${describe(i)}`);
  });
}

// 보급품을 겨눌 때 영향 범위를 미리 보여 준다
function preview(i) {
  const id = supplyMode(), cells = id ? new Set(supplyArea(id, i)) : null;
  [...$('board').children].forEach((b, j) => b.classList.toggle('preview', !!cells?.has(j)));
}

function renderControls() {
  let faces = '<span class="die empty">?</span>'.repeat(2);
  if (S.rolled) faces = S.dice.map((v, k) => {
    if (S.picking) return `<button class="die pickable${S.picks.includes(k) ? ' on' : ''}" data-die="${k}">${v}</button>`;
    const unused = S.chosen && k < 2 + CFG.eyeDice && !S.chosen.includes(k);
    return `<span class="die${unused ? ' unused' : ''}">${v}</span>`;
  }).join('');
  if (flying()) faces = `<span class="wingmark">${sprite('wings', 'sprite icon')}날개 비행</span>`;
  $('dice').innerHTML = faces + `<span class="left">남은 걸음 ${S.steps}</span>`;

  $('roll').disabled = !(acting() && !S.rolled);
  $('bonus').disabled = !(acting() && S.bonus);
  $('undo').disabled = !canUndo();
  $('end').disabled = !canEnd();
  $('swap').disabled = !acting();

  const skills = [
    ['trap', 'trap', '덫 설치', 'X', trapSpots().length > 0, S.cd.trap],
    ['hook', 'hook', '갈고리', 'H', hookTargets().length > 0, S.cd.hook],
    ['eye', 'eye', '도박사의 눈', 'G', canEye(), S.cd.eye],
    ['witch', 'witch', '음료 마시기', 'V', canDrink(), S.cd.witch],
    ['hourglass', 'hourglass', '모래시계', 'T', canGlass(), 0],
    ['shield', 'shield', '방패 패리', 'F', canShield(), 0],
    ['burger', 'burger', '치즈버거', 'C', canEat(), S.cd.burger]
  ];
  for (const [button, item, label, key, ready, cd] of skills) {
    const el = $(button);
    el.hidden = !has(item);
    el.textContent = cd > 0 ? `${label} (${cd}턴 뒤)` : item === 'hourglass' && S.glassUsed ? `${label} (사용함)` : `${label} (${key})`;
    el.disabled = !ready;
  }
  $('hook').classList.toggle('on', S.mode?.type === 'hook');
  $('trap').classList.toggle('on', S.mode?.type === 'trap');
  $('skills').hidden = !skills.some(s => has(s[1]));

  $('supplies').innerHTML = Array.from({ length: CFG.supplySlots }, (_, k) => {
    const item = SUPPLIES[S.supplies[k]];
    if (!item) return '<span class="slot empty">빈 칸</span>';
    const on = S.mode?.type === 'supply' && S.mode.index === k;
    return `<button class="slot${on ? ' on' : ''}" data-supply="${k}" title="${item.desc}" ${canSupply() ? '' : 'disabled'}>${sprite(item.icon, 'sprite icon')}<span>${item.name} (${k + 1})</span></button>`;
  }).join('');

  const hint = S.picking ? '주사위 2개를 고르세요.'
    : supplyMode() ? `${SUPPLIES[supplyMode()].desc} 던질 칸을 누르세요. Esc로 취소합니다.`
    : S.mode?.type === 'hook' ? '날아갈 칸을 누르세요. Esc로 취소합니다.'
    : S.mode?.type === 'trap' ? '덫을 놓을 칸을 누르세요. Esc로 취소합니다.'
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
const itemCard = (attr, id, tag, extra) => card(attr, ITEMS[id].icon, tag || KIND[ITEMS[id].type], ITEMS[id].name, ITEMS[id].desc, extra);

function inventorySection(type) {
  const list = held(type), limit = CFG.limit[type];
  const cards = list.map(id => itemCard(
    `data-equip="${id}" aria-pressed="${has(id)}" ${canToggle(id) ? '' : 'disabled'}`,
    id, id === 'wings' && S.phase === 'play' && !wingsFree() ? (has(id) ? '날기 전, 바닥 위에서만 해제' : '굴리기 전에만 장착') : has(id) ? '장착 중' : '보관 중', has(id) ? 'on' : '')).join('');
  return `<h3>${KIND[type]} <em>장착 ${worn(type).length}/${limit.equip}, 소지 ${list.length}/${limit.hold}</em></h3>` +
    (cards ? `<div class="cards">${cards}</div>` : '<p class="none">아직 없습니다.</p>');
}

function shopSection() {
  const weapons = Object.entries(WEAPONS).map(([id, w]) => {
    const price = weaponPrice(id);
    if (price === null) return '';
    const owned = id in S.weapons, tier = w.tiers[owned ? S.weapons[id] + 1 : 0];
    const name = owned ? `${w.tiers[S.weapons[id]].name} → ${tier.name}` : tier.name;
    return card(`data-buy="${id}" ${S.zix < price ? 'disabled' : ''}`, tier.icon, `${owned ? '업그레이드' : '새 무기'} ${price} ZIX$`, name, tier.desc);
  }).join('');
  const full = S.supplies.length >= CFG.supplySlots;
  const supplies = Object.entries(SUPPLIES).map(([id, s]) =>
    card(`data-supplybuy="${id}" ${S.zix < s.price || full ? 'disabled' : ''}`, s.icon, `${s.price} ZIX$`, s.name, s.desc)).join('');
  return `<h3>상점: 무기</h3><div class="cards">${weapons || '<p class="none">모두 샀습니다.</p>'}</div>` +
    `<h3>상점: 보급품 <em>소지 ${S.supplies.length}/${CFG.supplySlots}</em></h3><div class="cards">${supplies}</div>`;
}

const weaponSection = () => `<h3>무기 <em>1개 장착</em></h3><div class="cards">${Object.entries(S.weapons).map(([id, tier]) => {
  const w = WEAPONS[id].tiers[tier], on = S.weapon === id;
  return card(`data-weapon="${id}" aria-pressed="${on}"`, w.icon, on ? '장착 중' : '보관 중', w.name, w.desc, on ? 'on' : '');
}).join('')}</div>`;

function overlayContent() {
  if (gearOpen && S.phase === 'play') {
    return `<h2>장비 바꾸기</h2><p>카드를 눌러 장착을 바꿉니다. 턴마다 몇 번이든 바꿀 수 있습니다.</p>` +
      weaponSection() + inventorySection('relic') + inventorySection('passive') +
      '<p class="go"><button class="btn primary" data-close>닫기 (B)</button></p>';
  }
  if (S.tutorial && S.phase !== 'play') return '';
  if (S.phase === 'reward') {
    const cards = S.choices.map(id => id === 'zix'
      ? card('data-reward="zix"', 'coin', '보상', `${CFG.zix.emptyReward} ZIX$`, '상점에서 쓸 수 있습니다.')
      : itemCard(`data-reward="${id}"`, id)).join('');
    return `<h2>${S.floor}웨이브 돌파</h2><p>하나를 고르세요.</p><div class="cards">${cards}</div><p><button class="btn" data-skip>받지 않기</button></p>`;
  }
  if (S.phase === 'discard') {
    const item = ITEMS[S.pending], cards = held(item.type).map(id => itemCard(`data-discard="${id}"`, id, '버리기')).join('');
    return `<h2>${KIND[item.type]} 칸이 가득 찼습니다</h2><p>${item.name}을(를) 받으려면 하나를 버리세요.</p><div class="cards">${cards}</div><p><button class="btn" data-cancel>돌아가기</button></p>`;
  }
  if (S.phase === 'camp') {
    const until = CFG.shopEvery - S.floor % CFG.shopEvery;
    return `<h2>정비</h2><p><b>${S.zix} ZIX$</b>, 체력 ${S.hp}/${S.maxHp}. 카드를 눌러 장착을 바꿉니다.</p>` +
      (isShopOpen() ? shopSection() : `<p class="none">상점은 ${until}웨이브를 더 넘기면 열립니다.</p>`) +
      weaponSection() +
      inventorySection('relic') + inventorySection('passive') +
      `<p class="go"><button class="btn primary" data-next>${S.floor + 1}웨이브 시작</button></p>`;
  }
  if (S.phase === 'dead') {
    return `<h2 class="bad">쓰러졌습니다</h2><p>${S.cause} 도달한 웨이브: ${S.floor}</p><button class="btn primary" data-again>처음부터 다시</button>`;
  }
  return '';
}

function renderOverlay() {
  const html = overlayContent();
  $('over').hidden = !html;
  if (html === overlayHtml) return;
  const view = gearOpen && S.phase === 'play' ? 'gear' : S.phase;
  const samePhase = $('dialog').dataset.phase === view;
  const scroll = $('over').scrollTop;
  overlayHtml = html;
  $('dialog').innerHTML = html;
  $('dialog').dataset.phase = view;
  $('over').scrollTop = samePhase ? scroll : 0;
}

function render() { renderHud(); renderLoadout(); renderBoard(); renderControls(); Tutorial.highlight(); }
function openGear() { if (acting()) { gearOpen = true; S.mode = null; emit('select'); } }
function closeGear() { if (gearOpen) { gearOpen = false; emit('select'); } }
const toggleGear = () => gearOpen ? closeGear() : openGear();

// ───── 자동 턴 종료 ─────
// 더 갈 수 없고 공격할 적도 없으면 턴을 넘긴다. 선택해서 쓰는 행동이 남아 있으면 더 오래 기다린다
const AUTO = { quick: 1500, slow: 3000 };
let autoOn = true, autoTimer = null, autoHeld = null;
try { autoOn = localStorage.getItem('auto-end') !== 'off'; } catch (_) {}

const mustChoose = () => Tutorial.active() || gearOpen || !canEnd() || S.mode || S.bonus || legalSteps().length > 0 || (!S.attacked && S.enemies.some(worthHitting));
const hasOption = () => canSupply() || canShield() || canEat() || canGlass() || canEye() || hookTargets().length > 0 || trapSpots().length > 0;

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
  const wait = hasOption() ? AUTO.slow : AUTO.quick;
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
  render();
  if (S.phase === 'play' && before !== 'play') Effects.clear(); // 새 웨이브는 이전 연출을 지우고 시작
  const busy = Effects.play(FX);
  clearTimeout(overlayTimer);
  // 전투가 끝나는 순간에는 연출을 보여 준 뒤 화면을 덮는다
  if (before === 'play' && S.phase !== 'play') {
    $('over').hidden = true;
    overlayHtml = '';
    overlayTimer = setTimeout(renderOverlay, busy + 750);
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
    if (acting()) run(() => tapCell(i)); // 화면이 덮이기 전의 연출 중에는 무시
  });
  const look = () => {
    if (supplyMode()) preview(i);
    else if (acting() && !S.mode) $('info').textContent = describe(i);
  };
  b.addEventListener('mouseenter', look);
  b.addEventListener('focus', look);
  $('board').appendChild(b);
}

const BUTTONS = { trap: toggleTrap, swap: openGear, roll, bonus: rollBonus, undo, end: endTurn, hook: toggleHook, eye: useEye, witch: drinkWitch, hourglass: useHourglass, shield: useShield, burger: eatBurger };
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
const DIALOG = {
  reward: takeReward, discard, equip: toggleEquip, weapon: equipWeapon, buy: buyWeapon, supplybuy: buySupply,
  skip: skipReward, cancel: cancelDiscard, next: nextWave, again: newGame, close: closeGear
};
$('dialog').addEventListener('click', ev => {
  const el = ev.target.closest('button');
  if (!el) return;
  const key = Object.keys(el.dataset)[0];
  if (DIALOG[key]) act(() => DIALOG[key](el.dataset[key]));
});

const MOVES = { ArrowUp:[-1,0], ArrowDown:[1,0], ArrowLeft:[0,-1], ArrowRight:[0,1], KeyW:[-1,0], KeyS:[1,0], KeyA:[0,-1], KeyD:[0,1] };
const HOTKEYS = {
  KeyX: toggleTrap, KeyR: rollBonus, KeyZ: undo, KeyH: toggleHook, KeyG: useEye, KeyV: drinkWitch, KeyT: useHourglass, KeyF: useShield, KeyC: eatBurger,
  Digit1: () => selectSupply(0), Digit2: () => selectSupply(1), Digit3: () => selectSupply(2)
};
// 효과음 설정
function renderSound() {
  $('mute').textContent = SFX.prefs.on ? '효과음 켜짐 (M)' : '효과음 꺼짐 (M)';
  $('mute').setAttribute('aria-pressed', SFX.prefs.on);
  $('volume').value = Math.round(SFX.prefs.volume * 100);
}
function toggleSound() { SFX.set({ on: !SFX.prefs.on }); SFX.play('select'); renderSound(); }
$('mute').addEventListener('click', ev => { if (ev.detail > 0) $('mute').blur(); toggleSound(); });
$('volume').addEventListener('input', () => SFX.set({ volume: $('volume').value / 100 }));
$('volume').addEventListener('change', () => { SFX.play('coin'); $('volume').blur(); });
['pointerdown', 'keydown'].forEach(type => document.addEventListener(type, SFX.unlock, { capture: true }));

document.addEventListener('keydown', ev => {
  if (ev.code === 'KeyM' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { toggleSound(); return; }
  if (ev.code === 'KeyE' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { if (!ev.repeat) toggleAuto(); return; }
  if (ev.target.tagName === 'INPUT') return;
  if (S.phase !== 'play' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const code = ev.code; // 한글 입력 상태에서도 동작하도록 code를 쓴다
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
  if (data && data.S && data.S.v === 4) S = data.S; else newGame();
  resetFx();
  renderSound();
  renderAuto();
  render();
  stopAuto(); // 불러온 직후에는 첫 행동 뒤부터 센다
  renderOverlay();
  if (!Tutorial.seen()) Tutorial.start(); // 처음 온 사람에게는 튜토리얼부터
}
window.claude?.hot?.snapshot?.(() => ({ S: Tutorial.saved() || S }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
