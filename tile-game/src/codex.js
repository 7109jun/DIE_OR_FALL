// ───── 도감 ─────
// 만난 적과 지나온 지형, 얻은 장비를 이 브라우저에 모은다. 판이 바뀌어도 남는다
const Codex = (() => {
  const KEY = 'die-or-fall-codex';
  const found = new Set();
  try { for (const k of JSON.parse(localStorage.getItem(KEY)) || []) found.add(k); } catch (_) {}

  // 항목: key, 그림(art 또는 swatch), 꼬리표, 이름, 설명
  const foes = kind => Object.entries(TYPES).filter(([, t]) => (t.boss ? 'boss' : t.elite ? 'elite' : 'normal') === kind).map(([id, t]) => {
    const home = ZONES.find(z => z.enemy === id);
    const hp = `체력 ${t.hp}${t.hpGrow ? ` (${CFG.bossEvery}웨이브마다 +${t.hpGrow})` : ''}`;
    return { key: `enemy:${id}`, art: id, name: t.name, tag: `${home ? `${home.name} 전용, ` : ''}${hp}, 공격 ${t.atk || '없음'}`, desc: t.desc };
  });
  const gearOf = type => Object.entries(ITEMS).filter(([, g]) => g.type === type)
    .map(([id, g]) => ({ key: `item:${id}`, art: g.icon, name: g.name, tag: `${KIND[type]}, 내구도 ${CFG.durability[type]}`, desc: g.desc }));
  const weapons = [
    ...Object.values(WEAPONS).flatMap(w => w.tiers.map((t, k) => ({ key: `weapon:${t.icon}`, art: t.icon, name: t.name, tag: `${w.label} 계열, ${t.master ? '마스터' : `${k + 1}단계`}`, desc: t.desc }))),
    ...Object.entries(SIDEARMS).map(([id, w]) => ({ key: `side:${id}`, art: w.icon, name: w.name, tag: `보조 무기, ${w.price} ZIX$`, desc: w.desc }))
  ];
  const drawn = ['portal', 'spring', 'belt', 'barrel']; // 나머지 타일은 판의 칸 모양으로 보여 준다
  const land = [
    ...Object.entries(TILES).map(([id, t]) => ({ key: `tile:${id}`, ...(drawn.includes(id) ? { art: id } : { swatch: `cell swatch sp-${id}` }), name: t.name, tag: '특수 타일', desc: t.desc })),
    ...ZONES.map((z, k) => ({ key: `zone:${z.id}`, swatch: `stage swatch zone-${z.id}`, name: z.name, tag: ZONES[k + 1] ? `${z.from}~${ZONES[k + 1].from - 1}웨이브` : `${z.from}웨이브부터`, desc: z.desc }))
  ];
  const TABS = [
    { name: '적', list: foes('normal'), note: '만나면 기록됩니다.' },
    { name: '엘리트', list: foes('elite'), note: '5웨이브마다 하나씩 나옵니다. 만나면 기록됩니다.' },
    { name: '보스', list: foes('boss'), note: '만나면 기록됩니다.' },
    { name: '무기', list: weapons, note: '손에 넣으면 기록됩니다.' },
    { name: '유물', list: gearOf('relic'), note: '손에 넣으면 기록됩니다.' },
    { name: '패시브', list: gearOf('passive'), note: '손에 넣으면 기록됩니다.' },
    { name: '보급품', list: Object.entries(SUPPLIES).map(([id, s]) => ({ key: `supply:${id}`, art: s.icon, name: s.name, tag: `${s.price} ZIX$`, desc: s.desc })), note: '손에 넣으면 기록됩니다.' },
    { name: '지형', list: land, note: '지나온 구역과 판에 깔린 타일이 기록됩니다.' }
  ];
  const keys = new Set(TABS.flatMap(t => t.list.map(e => e.key)));
  const count = list => list.filter(e => found.has(e.key)).length;

  // 지금 판에서 보이는 것과 가진 것
  function seen() {
    const list = [...S.items.map(id => `item:${id}`), ...JOBS[S.job].innate.map(id => `item:${id}`),
      ...S.sidearms.map(id => `side:${id}`), ...S.supplies.map(id => `supply:${id}`),
      ...Object.entries(S.weapons).flatMap(([family, tier]) => WEAPONS[family].tiers.slice(0, tier + 1).map(t => `weapon:${t.icon}`))];
    if (S.phase !== 'play') return list;
    list.push(`zone:${zoneOf().id}`);
    for (const e of S.enemies) if (lit(e.pos)) list.push(`enemy:${e.type}`);
    for (const [i, special] of Object.entries(S.special)) if (S.tiles[i] > 0 && lit(Number(i))) list.push(`tile:${special.type}`);
    return list;
  }
  // 화면을 그릴 때마다 부른다. 튜토리얼과 직업을 고르기 전의 판은 기록하지 않는다
  function scan() {
    if (S.tutorial || S.fresh) return;
    const fresh = seen().filter(k => keys.has(k) && !found.has(k));
    if (!fresh.length) return;
    fresh.forEach(k => found.add(k));
    try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch (_) {} // 저장할 수 없으면 이번 방문 동안만 남는다
  }

  const el = id => document.getElementById(id);
  let on = false, tab = 0;

  function entry(e) {
    const known = found.has(e.key);
    const art = e.art ? sprite(e.art, 'sprite art') : `<span class="${e.swatch}" aria-hidden="true"><i></i></span>`;
    return `<li data-entry="${e.key}"${known ? '' : ' class="locked"'}>${art}<div>` +
      (known ? `<small>${e.tag}</small><strong>${e.name}</strong><p>${e.desc}</p>` : '<strong>???</strong><p>아직 기록이 없습니다.</p>') + '</div></li>';
  }
  function draw() {
    el('codexCount').textContent = `${TABS.reduce((n, t) => n + count(t.list), 0)}/${keys.size}`;
    el('codexTabs').innerHTML = TABS.map((t, k) => `<button type="button" class="btn" role="tab" data-tab="${k}" aria-selected="${k === tab}">${t.name}<small>${count(t.list)}/${t.list.length}</small></button>`).join('');
    el('codexNote').textContent = TABS[tab].note;
    el('codexList').innerHTML = TABS[tab].list.map(entry).join('');
  }
  function open() {
    if (on || Intro.active()) return;
    on = true;
    stopAuto();
    draw();
    el('codex').hidden = false;
    el('codex').scrollTop = 0;
    document.documentElement.classList.add('codexing');
    el('codex').focus({ preventScroll: true });
  }
  function close() {
    if (!on) return;
    on = false;
    el('codex').hidden = true;
    document.documentElement.classList.remove('codexing');
    document.activeElement?.blur();
    startAuto();
  }
  function select(k) {
    tab = (k + TABS.length) % TABS.length;
    draw();
    el('codex').scrollTop = 0;
  }
  function key(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.code === 'Escape' || ev.code === 'KeyI') { ev.preventDefault(); if (!ev.repeat) close(); return; }
    const move = { ArrowLeft: -1, ArrowRight: 1 }[ev.code];
    if (move) { ev.preventDefault(); select(tab + move); el('codexTabs').children[tab].focus({ preventScroll: true }); }
  }

  el('codexClose').addEventListener('click', close);
  el('codexTabs').addEventListener('click', ev => {
    const b = ev.target.closest('[data-tab]');
    if (!b) return;
    select(Number(b.dataset.tab));
    el('codexTabs').children[tab].focus({ preventScroll: true });
  });

  return { scan, open, close, key, active: () => on, found: () => [...found], tabs: TABS.map(t => t.name), total: keys.size };
})();
