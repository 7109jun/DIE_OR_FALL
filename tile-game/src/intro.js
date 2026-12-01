// ───── 인트로와 엔딩 ─────
// 이야기를 노랑과 검정 두 색의 도트 그림으로 보여 준다. 그림은 128x80 점 위에 코드로 그린다
// 곡이 나오면 장면은 곡의 4마디(SCENE_SEC초)마다 넘어가고, 소리를 끄면 글이 나온 뒤 잠시 있다가 넘어간다
const Intro = (() => {
  const W = 128, H = 80, FRAME = 100; // 한 장면 시간 단위(ms)
  const TYPE = 2;                     // 시간 단위마다 나타나는 글자 수
  const HOLD = 36;                    // 곡이 없을 때, 글이 다 나온 뒤 다음 장면까지
  const SCENE_SEC = 9.6;              // 곡의 4마디 (100BPM). tools/make_intro_music.py와 맞춘다
  const LOADING = 20;                 // 곡을 읽는 동안 기다리는 시간 단위
  const COLORS = [[255, 205, 26], [17, 15, 10]]; // 0 노랑, 1 검정
  const Y = 0, K = 1;
  const dots = new Uint8Array(W * H);
  let shift = 0; // 땅이 흔들릴 때의 어긋남

  // ── 점 그리기 ──
  function dot(x, y, c) {
    x = Math.round(x) + shift; y = Math.round(y);
    if (x >= 0 && x < W && y >= 0 && y < H) dots[y * W + x] = c;
  }
  function flip(x, y) { // 바탕과 반대 색
    x = Math.round(x) + shift; y = Math.round(y);
    if (x >= 0 && x < W && y >= 0 && y < H) dots[y * W + x] ^= 1;
  }
  function rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, c); }
  function disc(cx, cy, r, c) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * .6) dot(cx + x, cy + y, c); }
  function line(x0, y0, x1, y1, c, thick = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) rect(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), thick, thick, c);
  }
  function ring(cx, cy, rx, ry, put) {
    const n = Math.ceil((rx + ry) * 4) || 1, done = new Set();
    for (let k = 0; k < n; k++) {
      const x = Math.round(cx + rx * Math.cos(k / n * Math.PI * 2)), y = Math.round(cy + ry * Math.sin(k / n * Math.PI * 2));
      if (!done.has(x + ',' + y)) { done.add(x + ',' + y); put(x, y); }
    }
  }
  // 두 색으로 중간 밝기를 내는 체크무늬. gap이 클수록 옅다
  function dither(x, y, gap) {
    if (gap === 2) return (x + y) % 2 === 0;
    const half = gap >> 1;
    return y % half === 0 && (x + (y / half % 2) * half) % gap === 0;
  }
  const noise = (a, b = 0) => { const v = Math.sin(a * 91.7 + b * 47.3) * 4375.85; return v - Math.floor(v); };

  function sprite(rows, x, y, { scale = 1, mirror = false, outline = false, invert = false, clip = H } = {}) {
    const paint = (dx, dy, only) => rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '.') return;
      const px = x + (mirror ? row.length - 1 - i : i) * scale + dx, py = y + j * scale + dy;
      for (let b = 0; b < scale; b++) for (let a = 0; a < scale; a++) if (py + b < clip) dot(px + a, py + b, only ?? ((ch === 'K') !== invert ? K : Y));
    }));
    if (outline) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) paint(dx, dy, Y);
    paint(0, 0);
  }

  // ── 등장인물 ──
  const SHADOW = [ // 눈은 없고 ⊔ 모양 입만 있다
    '.....KKK.....', '...KKKKKKK...', '..KKKKKKKKK..', '..KKKKKKKKK..', '.KKKKKKKKKKK.', '.KKYKKKKKYKK.', '.KKYKKKKKYKK.',
    '.KKYYYYYYYKK.', 'KKKKKKKKKKKKK', 'KKKKKKKKKKKKK', '.KKKKKKKKKKK.', '.KKKKKKKKKKK.', '.KK.KKK.KKK..', '.K...K...K...'];
  const HUMAN = [
    '...KKK...', '..KKKKK..', '..KYKYK..', '..KYYYK..', '...KKK...', '..KKKKK..', '.KKKYKKK.', '.K.KYK.K.',
    '.K.KKK.K.', '...KKK...', '...K.K...', '...K.K...', '..KK.KK..'];
  const WARRIOR = [
    '............K.', '.....KKK....K.', '....KKKKK..K..', '....KKYKY..K..', '....KKYYY.K...', '.....KKK..K...', '...KKKKKKKK...',
    '.KKKKKKKK.....', 'KKKKKYKKK.....', 'KKKK.KKK......', '.....KKKK.....', '....KK..KK....', '....K....K....', '...KK....KK...'];
  const HERO = [
    '........KKKK......', '.......KKKKKK.....', '.......KKKYKY.....', '.......KKKYYY.....', '........KKKK......', '......KKKKKKK.....',
    '....KKKKKKKKKKK...', '...KKKKKYKKKKKKKK.', '..KKKKKKYKKK...KK.', '..KKKKKKYKKK......', '.KKKKKKYYYKK......', '.KKKKKKKKKKK......',
    'KKKKKKKKKKKK......', 'KKKKK.KKKKKK......', 'KKK...KK..KK......', '......KK..KK......', '.....KK....KK.....', '.....KK....KK.....',
    '....KKK....KKK....'];
  const CAPE = ['..................', '..................', '..................', '..................', '..................', '..................',
    '..................', '..................', '..................', '..................', '..................', '..................',
    '..................', 'K.................', 'KKK...............', 'KK................'];
  const HOUSE = [
    '........KK........', '......KKKKKK......', '....KKKKKKKKKK....', '..KKKKKKKKKKKKKK..', 'KKKKKKKKKKKKKKKKKK', '..KKKKKKKKKKKKKK..',
    '..KYYYYYYYYYYYYK..', '..KYKKKYYYYKKKYK..', '..KYKYKYYYYKYKYK..', '..KYKKKYKKYKKKYK..', '..KYYYYYKKYYYYYK..', '..KYYYYYKKYYYYYK..',
    '..KKKKKKKKKKKKKK..'];

  function ground(top, c = K) {
    rect(-2, top, W + 4, H - top, c);
    for (let k = 0; k < 50; k++) dot(noise(k, 1) * W, top + 3 + noise(k, 2) * (H - top - 4), c ^ 1);
  }

  // ── 장면. t는 장면이 시작된 뒤의 시간 ──
  function peace(t) {
    disc(64, 15, 9, K); disc(64, 15, 7, Y); disc(64, 15, 3, K);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + (Math.floor(t / 6) % 2) * Math.PI / 8;
      line(64 + 12 * Math.cos(a), 15 + 12 * Math.sin(a), 64 + 15 * Math.cos(a), 15 + 15 * Math.sin(a), K);
    }
    for (const [peak, top, gap] of [[22, 30, 4], [104, 26, 4], [66, 40, 2]])
      for (let y = top; y < 62; y++) for (let x = peak - (y - top) * 1.4; x <= peak + (y - top) * 1.4; x++) if (dither(Math.round(x), y, gap)) dot(x, y, K);
    ground(62);
    const near = { outline: true }; // 뒤의 산과 구분되도록 테두리를 두른다
    sprite(HOUSE, 3, 49, near); sprite(HOUSE, 23, 49, near);
    for (let k = 0; k < 3; k++) { const rise = Math.round((t / 2 + k * 7) % 21), size = rise > 11 ? 2 : 3; rect(33 + Math.round(rise / 3), 47 - rise, size, size, K); }
    sprite(HUMAN, 43, 49 - (Math.floor(t / 5) % 2), near); sprite(HUMAN, 55, 49 - (Math.floor(t / 5 + 1) % 2), near);
    [[75, 0], [92, 2], [109, 4]].forEach(([x, phase]) => sprite(SHADOW, x, 47 + Math.round(Math.sin(t / 4 + phase) * 1.4), near));
  }

  function battle(t) {
    for (let y = 0; y < 26; y++) for (let x = 0; x < W; x++) if (dither(x, y, y < 9 ? 2 : y < 18 ? 4 : 8)) dot(x, y, K);
    ground(63);
    const charge = Math.min(t, 24) * .5, step = k => Math.floor(t / 3 + k) % 2, big = { scale: 2 };
    [-14, 12].forEach((x, k) => sprite(WARRIOR, Math.round(x + charge), 36 - step(k), big));
    [116, 90].forEach((x, k) => sprite(SHADOW, Math.round(x - charge), 36 - step(k + 1), big));
    for (let k = 0; k < 5; k++) { // 날아다니는 화살
      const way = k % 2 ? -1 : 1, x = Math.round((noise(k) * 160 + t * 5 * way + 1600) % 160 - 16), y = 18 + Math.round(noise(k, 3) * 12);
      rect(x - 4, y, 9, 1, K);
      for (const [dx, dy] of [[3, -1], [3, 1], [2, -2], [2, 2], [-4, -1], [-4, 1]]) dot(x + dx * way, y + dy, K);
    }
    if (t > 14) { // 맞부딪히는 칼과 불꽃
      const spark = Math.floor(t / 2) % 2;
      for (const way of [1, -1]) {
        line(64 - 11 * way, 54, 64 + 7 * way, 36, K, 2);
        line(64 - 9 * way, 46, 64 - 4 * way, 51, K, 2);
      }
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + Math.PI / 8, from = 4 + spark, to = 7 + spark * 3;
        if (Math.sin(a) < .5) line(64 + from * Math.cos(a), 39 + from * Math.sin(a), 64 + to * Math.cos(a), 39 + to * Math.sin(a), K);
      }
    }
  }

  function seal(t) {
    rect(-2, 24, W + 4, H - 24, K);
    for (let k = 0; k < 110; k++) rect(noise(k, 5) * W, 28 + noise(k, 6) * 50, noise(k, 7) > .8 ? 3 : 1, 1, Y);
    sprite(WARRIOR, 55, 10);
    line(82, 23, 82, 5, K);
    for (let x = 0; x < 14; x++) rect(83 + x, 6 + Math.round(Math.sin((x - t / 2) / 2) * 1.2), 1, 8 - (x >> 2), K);
    sprite(HUMAN, 36, 11); sprite(HUMAN, 22, 11);

    const cx = 64, cy = 54;
    disc(cx, cy, 24, K); disc(cx, cy, 19, Y);
    ring(cx, cy, 22, 22, (x, y) => dot(x, y, Y));
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + t / 18; rect(cx - 1 + 25.5 * Math.cos(a), cy - 1 + 25.5 * Math.sin(a), 2, 2, Y); }
    sprite(SHADOW, cx - 13, cy - 14 + Math.round(Math.sin(t / 8)), { scale: 2 });
    const reach = Math.min(1, Math.max(0, (t - 16) / 18)); // 사슬이 감긴다
    for (const [x0, y0, x1, y1] of [[33, 34, 51, 49], [95, 34, 77, 49], [33, 75, 51, 62], [95, 75, 77, 62]]) {
      for (let k = 0; k <= 5 * reach; k++) {
        const x = Math.round(x0 + (x1 - x0) * k / 5), y = Math.round(y0 + (y1 - y0) * k / 5);
        rect(x - 2, y - 2, 5, 5, k % 2 ? K : Y); rect(x - 1, y - 1, 3, 3, k % 2 ? Y : K);
      }
    }
    if (t < 26) for (let k = 0; k < 5; k++) { // 땅속으로 끌려가는 그림자들
      const p = Math.min(1, Math.max(0, (t - k * 3) / 16));
      if (p > 0 && p < 1) { const x = 14 + k * 25 + (cx - 14 - k * 25) * p, y = 28 + (cy - 28) * p; disc(x, y, 3, Y); disc(x, y, 2, K); }
    }
  }

  function quake(t, still) {
    rect(0, 0, W, H, K);
    shift = !still && (t < 34 || t % 30 < 6) ? [1, 0, -1, 0][t % 4] : 0;
    for (let k = 0; k < 16; k++) { // 먹구름
      const x = (k * 19 + t * (k % 3 ? .35 : .6)) % 150 - 11, y = 3 + noise(k, 9) * 11, r = 6 + Math.round(noise(k, 8) * 5);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && dither(Math.round(x + i), Math.round(y + j), j < 0 ? 2 : 4)) dot(x + i, y + j, Y);
    }
    const beat = still ? 0 : t % 24;
    if (beat < 3 || (beat >= 6 && beat < 8)) { // 번개
      const which = Math.floor(t / 24);
      for (const from of [22 + noise(which, 1) * 24, 84 + noise(which, 2) * 28]) {
        let x = from;
        for (let y = 12; y < 60; y += 8) { const next = x + (noise(which + y, from) - .5) * 18; line(x, y, next, y + 8, Y, 2); x = next; }
      }
    }
    ground(60, Y);
    const grown = Math.min(1, t / 30);
    for (const [dx, dy, jag] of [[-60, 17, 1], [-28, 20, 2], [4, 20, 3], [34, 19, 4], [62, 14, 5]]) { // 갈라지는 땅
      let x = 64, y = 60;
      for (let k = 1; k <= 8 * grown; k++) {
        const nx = 64 + dx * k / 8 + (noise(k, jag) - .5) * 8, ny = 60 + dy * k / 8;
        line(x, y, nx, ny, K, k < 4 ? 3 : 2); x = nx; y = ny;
      }
    }
    for (const [x, w, h] of [[8, 9, 15], [21, 6, 7], [101, 8, 19], [114, 7, 9]]) // 무너진 기둥
      for (let i = 0; i < w; i++) {
        const tall = h - Math.round(noise(x + i, 11) * 5);
        rect(x + i, 60 - tall, 1, tall, Y);
        if (i > 1 && i < w - 2) for (let j = 4; j < tall - 1; j += 5) rect(x + i, 60 - j, 1, 2, K);
      }
    if (t > 14) [[40, 0], [58, 7], [74, 3]].forEach(([x, wait]) => {
      const up = Math.max(0, Math.min(22, t - 14 - wait));
      if (up) sprite(SHADOW, x, 61 - up + (up === 22 ? Math.round(Math.sin((t + wait) / 3)) : 0), { outline: true, clip: 61 });
    });
    shift = 0;
  }

  function hero(t) {
    const cx = 64, cy = 36;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - cx, y - cy), ray = Math.floor((Math.atan2(y - cy, x - cx) + Math.PI + t / 90) / (Math.PI / 12)) % 2;
      if (d > 29 && ray && (d > 48 || dither(x, y, 2))) dot(x, y, K);
    }
    ring(cx, cy, 28, 28, (x, y) => dot(x, y, K));
    for (let y = 60; y < H; y++) { const half = 20 + (y - 60) * 2.6 + noise(y, 4) * 5; rect(cx - half, y, half * 2, 1, K); }
    const top = 23;
    sprite(CAPE, 46 - (Math.floor(t / 3) % 2) * 2, top, { scale: 2 });
    sprite(HERO, 46, top, { scale: 2 });
    line(77, 38, 88, 10, K, 3); line(73, 34, 85, 39, K, 2);
    if (t % 20 < 6) { const s = t % 20 < 3 ? 4 : 2; line(89 - s, 9, 89 + s, 9, K); line(89, 9 - s, 89, 9 + s, K); }
  }

  function reseal(t, still) {
    const sunk = Math.max(0, Math.min(46, (t - 12) * 1.2));
    shift = !still && t > 10 && t < 48 ? [1, 0, -1, 0][t % 4] : 0;
    for (let y = 0; y < 20; y++) for (let x = 0; x < W; x++) if (dither(x, y, y < 8 ? 4 : 8)) dot(x, y, K);
    if (sunk < 46) {
      for (const [x, y] of [[88, 16], [98, 11], [108, 16]]) for (let r = 0; r < 7; r++) rect(x - (r >> 1), y + r + sunk, r + 1, 1, y + r + sunk < 62 ? K : Y); // 왕관
      sprite(SHADOW, 79, 17 + Math.round(sunk), { scale: 3, clip: 61 });
    }
    ground(61);
    if (t > 8) for (let k = 0; k < 4; k++) { // 칼끝에서 퍼지는 봉인
      const r = ((t - 8) * 2.4 + k * 24) % 96;
      if (r > 3) ring(47, 62, r, r / 6, flip);
    }
    sprite(HERO, 14, 25, { scale: 2, outline: true });
    rect(45, 36, 5, 25, Y); rect(46, 36, 3, 25, K); rect(41, 38, 13, 3, K); rect(47, 61, 1, 5, Y);
    if (t > 46) { // 닫힌 봉인
      ring(100, 70, 17, 6, (x, y) => dot(x, y, Y)); ring(100, 70, 12, 4, (x, y) => dot(x, y, Y));
      line(88, 66, 112, 74, Y); line(88, 74, 112, 66, Y);
    }
    shift = 0;
  }

  const SCENES = [
    { art: peace,  text: '옛날 옛적, 그림자 종족과 인간이 살고 있었다.' },
    { art: battle, text: '그러던 중, 인간과 그림자 종족의 전투가 발발하였고', sounds: { 15: 'swing', 18: 'hit' } },
    { art: seal,   text: '인간이 승리해, 그림자 종족을 땅 깊숙이 봉인하였다.', sounds: { 16: 'slam' }, pace: 34 / 84 },
    { art: quake,  text: '1000년이 지난 후, 대지가 흔들리고 하늘이 울부짖는 순간,', sounds: { 1: 'collapse', 14: 'crack', 24: 'collapse' } },
    { art: hero,   text: '한 명의 용사가 나타나서' },
    { art: reseal, text: '모든 것을 다시 봉인하리.', sounds: { 9: 'slam', 24: 'collapse' }, pace: 47 / 72 }
  ];

  // ── 엔딩의 장면 ──
  const BACK = [ // 두건을 쓴 용사의 뒷모습. 얼굴은 보이지 않는다
    '.......KK.......', '......KKKK......', '.....KKKKKK..KK.', '.....KKKKKK.KKKK', '.....KKKKKK..KK.', '......KKKK..K...', '.......KK..K....',
    '...KKKKKKKKKK...', '..KKKKKKKKYKKK..', '..KKKKKKKYKKKK..', '.KK.KKKKYKKK.KK.', '.KK.KKKYKKKK.KK.', '.KK.KKYKKKKK.KK.', '....KYKKKKKK....',
    '...KKKKKKKKKK...', '...KKKKKKKKKK...', '..KKKKKKKKKKKK..', '..KK.KKKKKK.KK..', '.....KK..KK.....', '.....KK..KK.....', '....KKK..KKK....'];
  const spark = (x, y, s, c) => { line(x - s, y, x + s, y, c); line(x, y - s, x, y + s, c); };
  function sun(cx, cy, r, t, floor) {
    for (let y = 0; y < floor; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - cx, y - cy), ray = Math.floor((Math.atan2(y - cy, x - cx) + Math.PI + t / 110) / (Math.PI / 14)) % 2;
      if (d > r + 5 && ray && dither(x, y, d > r + 30 ? 2 : 4)) dot(x, y, K);
    }
    ring(cx, cy, r, r, (x, y) => { if (y < floor) dot(x, y, K); });
  }
  // 땅에 꽂힌 검. cx는 검의 가운데, top은 손잡이 끝, bottom은 땅에 묻히는 곳. 어느 바탕에서도 보이게 노란 테두리를 두른다
  function planted(cx, top, bottom) {
    const guard = top + 11;
    for (const [grow, c] of [[1, Y], [0, K]]) {
      disc(cx, top + 2, 2 + grow, c);
      rect(cx - 1 - grow, top + 3, 3 + grow * 2, 8, c);
      rect(cx - 9 - grow, guard - grow, 19 + grow * 2, 3 + grow * 2, c);
      for (const way of [-1, 1]) rect(cx + way * 10 - 1 - grow, guard - 2 - grow, 3 + grow * 2, 4 + grow * 2, c);
      for (let y = guard + 3; y < bottom; y++) { const half = y > bottom - 4 ? 2 : 3; rect(cx - half - grow, y, half * 2 + 1 + grow * 2, 1, c); }
    }
    rect(cx, guard + 5, 1, bottom - guard - 7, Y);
    for (let y = top + 6; y < guard; y += 2) rect(cx - 1, y, 3, 1, Y);
    dot(cx, top + 2, Y);
  }

  function war(t) {
    for (let y = 0; y < 30; y++) for (let x = 0; x < W; x++) if (dither(x, y, y < 10 ? 2 : y < 20 ? 4 : 8)) dot(x, y, K);
    ground(64);
    const near = Math.min(10, t * .5), bob = Math.floor(t / 4) % 2;
    for (const [x, y, p] of [[56, 6, 0], [112, 12, 2]]) sprite(SHADOW, x, y + Math.round(Math.sin(t / 3 + p) * 2), { outline: true });
    sprite(SHADOW, Math.round(88 - near), 22 + bob, { scale: 3, outline: true });
    for (const [x, y] of [[98, 18], [107, 13], [116, 18]]) for (let r = 0; r < 24 - y + 2; r++) rect(Math.round(x - near) - (r >> 1), y + r + bob, r + 1, 1, K); // 왕관
    sprite(CAPE, Math.round(2 + near) - bob * 2, 26, { scale: 2 });
    sprite(HERO, Math.round(2 + near), 26, { scale: 2, outline: true });
    line(33 + near, 41, 50 + near, 19, K, 3); line(31 + near, 36, 42 + near, 43, K, 2);
    if (t > 18) { // 칼끝이 만든 빛줄기가 왕을 가른다
      const cx = 70, cy = 38, grow = Math.min(1, (t - 18) / 8);
      line(cx - 20 * grow, cy + 22 * grow, cx + 20 * grow, cy - 22 * grow, K, 4);
      line(cx - 20 * grow + 1, cy + 22 * grow + 1, cx + 20 * grow + 1, cy - 22 * grow + 1, Y, 2);
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, from = 6 + Math.floor(t / 2) % 2, to = 11 + Math.floor(t / 2) % 2 * 3; line(cx + from * Math.cos(a), cy + from * Math.sin(a), cx + to * Math.cos(a), cy + to * Math.sin(a), K); }
    }
  }

  function sealed(t) {
    ground(52);
    sun(78, 48, 24, t, 52);
    const cx = 78, cy = 67, glow = Math.min(1, t / 20);
    for (const [rx, ry] of [[43, 10], [27, 6]]) ring(cx, cy, rx * glow, ry * glow, (x, y) => dot(x, y, Y));
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + t / 30; rect(cx - 1 + 35 * glow * Math.cos(a), cy - 1 + 8 * glow * Math.sin(a), 3, 2, Y); }
    if (t > 20) ring(cx, cy, 44 + (t * 1.2) % 16, 10 + (t * .27) % 3.6, flip);
    planted(cx, 12, 68);
    sprite(CAPE, 6 - (Math.floor(t / 3) % 2) * 2, 25, { scale: 2 });
    sprite(HERO, 6, 25, { scale: 2, outline: true });
    if (t % 18 < 6) spark(92, 20, t % 18 < 3 ? 4 : 2, K);
  }

  function unknown(t) {
    sun(64, 44, 18, t, 45);
    rect(-2, 45, W + 4, 1, K);
    for (let y = 46; y < H; y++) { const half = 4 + (y - 46) * 1.25; for (let x = 0; x < W; x++) if (Math.abs(x - 64) > half && dither(x, y, y < 56 ? 4 : 2)) dot(x, y, K); }
    const away = Math.min(14, t * .35), top = Math.round(33 - away * .6), step = away < 14 ? Math.floor(t / 4) % 2 : 0;
    for (let k = 0; k < Math.floor(away / 2.5); k++) rect(k % 2 ? 59 : 67, 77 - k * 3, 3, 2, K); // 발자국
    sprite(BACK, 48, top - step, { scale: 2, outline: true });
    for (let k = 0; k < 6; k++) { // 바람에 날리는 낙엽
      const x = (noise(k, 12) * 150 + t * (1 + noise(k, 13))) % 150 - 10, y = 14 + noise(k, 14) * 26 + Math.sin(t / 4 + k) * 3;
      rect(x, y, 2, 1, K); dot(x + 1, y + 1, K);
    }
  }

  function legend(t) {
    rect(0, 0, W, H, K);
    for (let k = 0; k < 44; k++) {
      const x = noise(k, 21) * W, y = noise(k, 22) * 50, on = (t + k * 5) % 28;
      if (on < 4 && k % 3 === 0) spark(Math.round(x), Math.round(y), 2, Y); else if (on > 6) dot(x, y, Y);
    }
    ring(64, 28, 30, 30, (x, y) => { if (dither(x, y, 2)) dot(x, y, Y); });
    ground(66, Y);
    // 받침대 위의 석상
    rect(45, 52, 38, 4, Y); rect(49, 56, 30, 10, Y); rect(50, 57, 28, 8, K); rect(57, 59, 14, 1, Y); rect(59, 62, 10, 1, Y); rect(42, 66, 44, 3, Y);
    sprite(HERO, 46, 14, { scale: 2, invert: true });
    line(77, 27, 88, 3, Y, 3); line(73, 23, 85, 28, Y, 2);
    if (t % 22 < 6) spark(89, 4, t % 22 < 3 ? 4 : 2, Y);
    [[6, 0], [20, 3], [99, 1], [113, 4]].forEach(([x, p]) => sprite(HUMAN, x, 53 - (Math.floor((t + p * 3) / 9) % 2), { invert: true }));
  }

  function fin(t) {
    ground(60);
    sun(64, 40, 21, t, 60);
    for (let y = 52; y < 62; y++) { const half = 10 + (y - 52) * 3.4; rect(64 - half, y, half * 2, 1, K); }
    planted(64, 13, 55);
    sprite(HOUSE, 6, 48, { outline: true }); sprite(HOUSE, 103, 48, { outline: true });
    if (t % 16 < 6) spark(78, 18, t % 16 < 3 ? 4 : 2, K);
  }

  const ENDING = [
    { art: war,     text: '그렇게 용사와 그림자 종족의 전쟁으로', sounds: { 18: 'swing', 21: 'slam' } },
    { art: sealed,  text: '용사가 승리해 그림자 종족은 봉인되었다.', sounds: { 2: 'collapse', 20: 'slam' }, pace: 20 / 84 },
    { art: unknown, text: '그리고 그 용사의 정체는 밝혀지지 않았지만', pace: 40 / 85 },
    { art: legend,  text: '전설로 남았다.' },
    { art: fin,     text: '끝', sounds: { 1: 'clear' } }
  ];

  // track은 흐르는 곡, from은 첫 장면이 곡의 몇째 4마디에서 시작하는가. 두 곡 모두 장면마다 4마디
  const INTRO_STORY = { name: '인트로', scenes: SCENES, track: 'story', from: 0 };
  const END_STORY = { name: '엔딩', scenes: ENDING, track: 'ending', from: 0 };

  const el = id => document.getElementById(id);
  const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // pace가 있는 장면의 그림은 곡에 맞출 때 느리게 흘러, 곡의 큰 소리와 그림의 마무리가 겹친다
  let on = false, gated = false, synced = false, index = 0, time = 0, shown = 0, full = 0, waited = 0, timer = null, done = null, closing = '', story = INTRO_STORY;
  const cueOf = i => (story.from + i) * SCENE_SEC;

  function draw() {
    const canvas = el('introArt'), ctx = canvas.getContext('2d'), image = ctx.createImageData(W, H), still = calm();
    dots.fill(Y);
    shift = 0;
    if (gated) hero(still ? 60 : time);
    else {
      const { art, pace } = story.scenes[index];
      art(still ? 60 : synced && pace ? Math.floor(time * pace) : time, still);
    }
    for (let i = 0; i < dots.length; i++) image.data.set([...COLORS[dots[i]], 255], i * 4);
    ctx.putImageData(image, 0, 0);
  }

  function write() {
    const text = gated ? 'Die or Fall' : story.scenes[index].text;
    el('introTyped').textContent = text.slice(0, shown);
    el('introRest').textContent = text.slice(shown); // 자리를 미리 잡아 글이 밀리지 않게 한다
  }

  function enter(i) {
    index = i;
    time = 0;
    full = 0;
    waited = 0;
    const list = story.scenes;
    shown = calm() ? list[i].text.length : 0;
    el('introPage').textContent = `${i + 1} / ${list.length}`;
    el('introNext').textContent = i === list.length - 1 ? `${closing} (Space)` : '다음 (Space)';
    el('intro').classList.toggle('fin', list[i].text === '끝');
    write();
    draw();
  }
  // 장면을 넘기며 곡도 그 자리로 옮긴다
  function skipTo(i) {
    SFX.cue(cueOf(i), true);
    synced = false;
    enter(i);
  }

  function tick() {
    if (document.hidden) return;
    if (gated) { time++; if (!calm()) draw(); return; }
    const list = story.scenes, at = SFX.position();
    synced = at !== null;
    if (!synced && SFX.expects() && waited < LOADING) { waited++; return; }
    if (synced) {
      waited = 0;
      if (index < list.length - 1 && at >= cueOf(index + 1)) { enter(index + 1); return; } // 곡은 그대로 흐른다
      time = Math.max(0, Math.round((at - cueOf(index)) * 1000 / FRAME));
    } else {
      time++;
      // 도중에 소리를 켜면 지금 장면의 자리부터 나온다
      SFX.cue(cueOf(index) + Math.min(SCENE_SEC - .2, time * FRAME / 1000));
    }
    const { text, sounds } = list[index];
    if (shown < text.length) { shown = Math.min(text.length, shown + TYPE); write(); } else full++;
    if (!synced && sounds?.[time]) SFX.play(sounds[time]); // 곡에는 그 대목의 소리가 이미 들어 있다
    if (!calm()) draw();
    // 곡이 없으면 가만히 둘 때 다음 장면으로 넘어간다. 마지막 장면은 누를 때까지 머문다
    if (!synced && full >= (calm() ? HOLD * 2 : HOLD) && index < list.length - 1) skipTo(index + 1);
  }

  // gate: 브라우저는 첫 입력 전에는 소리를 낼 수 없어, 처음 방문에서는 시작 화면을 먼저 보여 준다
  function start(then, label = '시작', { gate = false, which = INTRO_STORY } = {}) {
    clearInterval(timer);
    on = true;
    gated = gate;
    synced = false;
    done = then;
    closing = label;
    story = which;
    el('intro').setAttribute('aria-label', story.name);
    el('intro').classList.toggle('gate', gate);
    el('intro').hidden = false;
    document.documentElement.classList.add('introing');
    stopAuto();
    if (gate) {
      index = 0;
      time = 0;
      shown = 'Die or Fall'.length;
      el('introPage').textContent = '무너지는 던전';
      el('introNext').textContent = '시작 (Space)';
      el('intro').classList.remove('fin');
      write();
      draw();
      renderMusic();
    } else begin();
    timer = setInterval(tick, FRAME);
    el('introNext').focus({ preventScroll: true });
  }
  function begin() {
    gated = false;
    el('intro').classList.remove('gate');
    SFX.cue(cueOf(0), true);
    renderMusic();
    enter(0);
  }

  function finish() {
    if (!on) return;
    on = false;
    gated = false;
    clearInterval(timer);
    el('intro').hidden = true;
    document.documentElement.classList.remove('introing');
    document.activeElement?.blur();
    if (story === INTRO_STORY) try { localStorage.setItem('intro-seen', '1'); } catch (_) {}
    renderMusic();
    done?.();
  }

  // 시작 화면이면 시작하고, 글이 나오는 중이면 마저 보여 주고, 다 나왔으면 다음 장면으로
  function next() {
    if (!on) return;
    if (gated) { begin(); return; }
    const list = story.scenes, { text } = list[index];
    if (shown < text.length) { shown = text.length; write(); } else if (index < list.length - 1) skipTo(index + 1); else finish();
  }

  function key(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.code === 'Escape') { ev.preventDefault(); finish(); return; }
    if (!['Space', 'Enter', 'ArrowRight'].includes(ev.code)) return;
    if (ev.code !== 'ArrowRight' && ev.target.closest?.('button')) return; // 단추는 스스로 눌린다
    ev.preventDefault();
    if (!ev.repeat) next();
  }

  el('introNext').addEventListener('click', ev => { ev.stopPropagation(); next(); });
  el('introSkip').addEventListener('click', ev => { ev.stopPropagation(); finish(); });
  el('intro').addEventListener('click', next);

  return {
    start, next, skip: finish, key,
    ending: (then, label = '선택하기') => start(then, label, { which: END_STORY }),
    active: () => on,
    gated: () => on && gated,
    track: () => story.track,
    seen: () => { try { return localStorage.getItem('intro-seen') === '1'; } catch (_) { return false; } },
    // 확인용: i번째 장면을 시간 t의 모습으로 멈춰 그린다
    show: (i, t) => { clearInterval(timer); gated = false; synced = false; el('intro').classList.remove('gate'); enter(i); time = t; shown = story.scenes[i].text.length; write(); draw(); },
    count: SCENES.length, endingCount: ENDING.length
  };
})();
