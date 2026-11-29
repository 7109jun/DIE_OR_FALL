// ───── 도트 그래픽 (12x12, '.'은 투명) ─────
const PALETTE = { k:'#0b0c12', w:'#f2efe4', g:'#aab2c5', d:'#626b82', r:'#ff5d5d', y:'#ffd257', o:'#c47a2c', b:'#4f8fe0', n:'#2f4f8a', s:'#e9b98f', m:'#8a6a58', p:'#c9a6ff', t:'#9aa08a', e:'#767c68', z:'#78b86a' };
const ART = {
  slime: ['............','............','....kkkk....','..kkzzzzkk..','.kzwwzzzzzk.','.kzwzzzzzzk.','kzzkkzzkkzzk','kzzkkzzkkzzk','kzzzzzzzzzzk','kzzzkkkkzzzk','.kzzzzzzzzk.','..kkkkkkkk..'],
  merc: ['...kkkk.....','..kddddk....','..kdrrdk....','..kssssk.kk.','...kssk.kwgk','..kmmmmkkgwk','.kmmmmmmkwgk','.kskmmmkokgk','..kkddkoooyk','...kddkkkkk.','...kdkdk....','..kkk.kkk...'],
  saw: ['..k....k..kk','..kkkkkk.kwk','.kddddddkkgk','.kdrrdrrdkwk','.kddddddkkgk','..kdkkdk.kwk','.kkddddkkkgk','kddrddrddoyk','kdkrrrrkoook','.k.dddd.kkk.','..kd..dk....','.kkk..kkk...'],
  turret: ['............','.....kkkkkkk','.....kgggggk','...kkkkkkkk.','..kdddddk...','..kdryddk...','..kdddddk...','...kkkkk....','....kok.....','...ko.ok....','..ko.k.ok...','.kk..k..kk..'],
  lodestone: ['.....kk.....','....kppk....','...kk..kk...','..k.kkkk.k..','.kkkppppkkk.','kp.kpwwpk.pk','kp.kpwwpk.pk','.kkkppppkkk.','..k.kkkk.k..','...kk..kk...','....kppk....','.....kk.....'],
  warp: ['............','.kkkkkkkkkk.','kwwwwwwwwwwk','.kkkkkkkkkk.','..kwwpppwk..','..kwpwwwpk..','..kwpwppwk..','..kwpwwpwk..','..kwwppwwk..','.kkkkkkkkkk.','kwwwwwwwwwwk','.kkkkkkkkkk.'],
  shuriken: ['.....kk.....','.....kgk....','.....kgk....','....kkggk...','kk.kggggk...','kggggkkggkk.','.kkggkkggggk','...kggggk.kk','...kggkk....','....kgk.....','....kgk.....','.....kk.....'],
  pickaxe: ['...kkkkk....','..kgggggkk..','...kkkkgggk.','.......kggk.','......kokgk.','.....kok.kk.','....kok.....','...kok......','..kok.......','.kok........','kok.........','kk..........'],
  pistol: ['............','............','kkkkkkkkkkk.','kgggggggggdk','kdddddddddk.','.kkkddkkkk..','...kmmk.k...','..kmmk..k...','..kmmkkk....','.kmmk.......','.kmmk.......','..kk........'],
  shaman: ['....pppp....','...kppppk.y.','..kppppppkyk','..kpkkkkpkyk','..kpkykykk.k','..kppkkppk.o','..kppwwppkso','.kpppppppppo','.kpnppppnk.o','.kpppppppk.o','.kppnppnpk.o','..kkkkkkk..k'],
  sniper: ['....kkkk....','...kzzzzk...','..kzzzzzzk..','..kzsssszk..','..kzskrrkk..','...kzsszk...','kkkkkzzkkkkk','kmmddddddddk','kmmkzzzzk...','.kk.kzzzk...','....kdkdk...','...kkk.kkk..'],
  spider: ['k....kk....k','dk..kppk..kd','.dk.kppk.kd.','..dkkddkkd..','kk.kddddk.kk','.ddkdrdrkdd.','...kddddk...','.ddkdrrdkdd.','dk..kwwk..kd','k..dk..kd..k','..dk....kd..','.k........k.'],
  knight: ['.....zz.....','....kkzkk...','..kkooooookk','.kooooooooko','.kokkookkook','.koyyooyyook','.koookkoooko','..kkykykyok.','.wkddddddkdk','.wkddrrddkdk','.w.kddddk.k.','.k.kk..kk...'],
  stone: ['.....kk.....','....kwbk....','...kwbbbk...','..kwbbbbnk..','..kbbbbbnk..','..kbbbbnnk..','...kbbbnk...','....kbnk....','.....kk.....','..ww....ww..','....wwww....','............'],
  trap: ['............','............','.k.k.k.k.k..','kwkwkwkwkwk.','kgkgkgkgkgk.','kggggggggggk','kddddyyddddk','kggggggggggk','kgkgkgkgkgk.','kwkwkwkwkwk.','.k.k.k.k.k..','............'],
  boot: ['............','...kkkk.....','...kmmk.....','...kmmk..ww.','...kmmk.wwww','...kmmkkwww.','...kmmmmk.w.','..kmmmmmmkk.','.kmmmmmmmmmk','.koooooooook','..kkkkkkkkk.','............'],
  radio: ['...k........','...k....y...','...k...y..y.','..kkkkkk.y.y','..kddddk..y.','..kdggdk....','..kdggdk....','..kddddk....','..kdrdyk....','..kddddk....','..kdddkk....','..kkkkk.....'],
  web: ['d....d.....d','.d...d....d.','..ddddddddd.','..dd.d...dd.','..d.dd..d.d.','dddddddddddd','..d...dd..d.','..d..d.dd.d.','..dd.d...dd.','..ddddddddd.','.d....d...d.','d.....d....d'],
  die: ['.kkkkkkkkkk.','kwwwwwwwwwwk','kwkkwwwwwwwk','kwkkwwwwwwwk','kwwwwwwwwwwk','kwwwwkkwwwwk','kwwwwkkwwwwk','kwwwwwwwwwwk','kwwwwwwwkkwk','kwwwwwwwkkwk','kwwwwwwwwwwk','.kkkkkkkkkk.'],
  wings: ['............','kk........kk','kwkk....kkwk','kwwwk..kwwwk','kgwwwkkwwwgk','.kwwgwwgwwk.','.kgwwkkwwgk.','..kwgkkgwk..','..kgwkkwgk..','...kk..kk...','............','............'],
  pole: ['.........kk.','..www...krrk','.w...w..krk.','w......kok..','......kok...','.....kbk....','....kbk.....','...kok......','..kok.......','.krk........','krrk........','.kk.........'],
  arrow: ['.........kkk','........kwwk','.......kkwwk','.......kokkk','......kok...','.....kok....','....kok.....','...kok......','.kkok.......','krrkk.......','.krrk.......','..kk........'],
  spear: ['.........kkk','........kwwk','.......kwgk.','.......kgk..','......kokk..','.....kok....','....kok.....','...kok......','..kok.......','.kok........','kok.........','kk..........'],
  longspear: ['.......kkkkk','.......kwwwk','......kkwwgk','......kywgk.','.....kyokk..','.....kok....','....kok.....','...kok......','..kok.......','.kok........','kok.........','kk..........'],
  dragonspear: ['........kkkk','.....k.krrwk','.....krrrwrk','......krwrk.','.....krwrrk.','....kyyrkk..','....kok.k...','...kok......','..kyk.......','.kok........','kyk.........','kk..........'],
  hammer: ['....kkkk....','...kggggk...','..kggggggk..','.kggggggdk..','kwggggddk...','.kggkddk....','..kk.kok....','....kok.....','...kok......','..kok.......','.kok........','.kk.........'],
  earthhammer: ['...kkkkkk...','..kttttttk..','.kttyttttek.','kttttttteek.','ktttttteeek.','.ktteekeek..','..kek.koyk..','...k.koyk...','....kok.....','...kok......','..kok.......','..kk........'],
  whip: ['...kkkkk....','..koooook...','.kok...kok..','.kok....kok.','.kok....kok.','..koo..kok..','...kkokk....','.....kok....','....kok.....','...kmmk.....','..kmmk......','..kkk.......'],
  thornwhip: ['...kkkkk.k..','.rkzzzzzkr..','.kzk...kzk..','.kzkr...kzkr','rkzk....kzk.','..kzz..kzk..','..rkkzkk.r..','....rkzk....','....kzkr....','...kmmk.....','..kmmk......','..kkk.......'],
  boomerang: ['............','.kkkkkkk....','kyooooookk..','kooooooooyk.','.kkkkkkoook.','.......kook.','.......kook.','........kok.','........kok.','........kyk.','.........k..','............'],
  twinboom: ['kkkkk.......','kyoook......','.kkkook.....','....kok.....','....kok.....','.....k..k...','.....kok....','.....kok....','.....kookkk.','......koooyk','.......kkkkk','............'],
  hourglass: ['.kkkkkkkkkk.','.kooooooook.','..kwwwwwwk..','..kwyyyywk..','...kyyyyk...','....kyyk....','....kwyk....','...kwyywk...','..kwyyyywk..','..kyyyyyyk..','.kooooooook.','.kkkkkkkkkk.'],
  magnet: ['............','..kkkkkkkk..','.krrrrrrrrk.','krrrrrrrrrrk','krrrkkkkrrrk','krrk....krrk','krrk....krrk','krrk....krrk','kggk....kggk','kwwk....kwwk','kkkk....kkkk','............'],
  potion: ['.....kk.....','....kook....','....kkkk....','....kwwk....','...kwwwwk...','..kwppppwk..','.kwpppppppk.','.kpwppzpppk.','.kpppppzppk.','.kppzpppppk.','..kppppppk..','...kkkkkk...'],
  chain: ['..........kk','.....kk..kwk','....kwk.kwk.','...kwk.kwk..','..kwk.kwk...','.kwk.kwk....','kwk.kwk.....','.k.kwk......','..kwk.......','.kyyk.......','koyk........','kk..........'],
  rage: ['.....kk.....','....krrk....','....krrk.k..','..kkrrrkkrk.','.krkrrrrrrk.','.krrrryrrrk.','krrryyyrrrrk','krryyyyyrrrk','krryywyyrrk.','.krywwwyrk..','..krywyrk...','...kkkkk....'],
  bomb: ['.........yr.','........o.y.','.......o....','....kkok....','...kddddk...','..kddddddk..','.kdwwdddddk.','.kdwddddddk.','.kddddddddk.','..kddddddk..','...kddddk...','....kkkk....'],
  bolt: ['.....kkkkk..','....kyyyyk..','...kyyyyk...','..kyyyyk....','.kyyyykkkk..','.kkkyyyyyk..','...kyyyyk...','..kyyyk.....','..kyyk......','.kyyk.......','.kyk........','.kk.........'],
  molotov: ['.......r....','......ryr...','.....ryyr...','......kwk...','.....kwk....','....kkwkk...','...kzzzzzk..','..kzwzzzzzk.','..kzwroorzk.','..kzzooozzk.','...kzzzzzk..','....kkkkk...'],
  repair: ['............','.kkkkkkkkk..','kwwwwwwwwwk.','.kkwwwwwwkk.','..kwwzzwwk..','..kwwzzwwk..','..kzzzzzzk..','..kwwzzwwk..','..kwwzzwwk..','.kkwwwwwwkk.','kwwwwwwwwwk.','.kkkkkkkkk..'],
  coin: ['....kkkk....','..kkyyyykk..','.kyyyyyyyyk.','.kyokkkkoyk.','kyyyyyyokyyk','kyyyyyokyyyk','kyyyyokyyyyk','kyyyokyyyyyk','.kyokkkkoyk.','.kyyyyyyyyk.','..kkyyyykk..','....kkkk....'],
  zombie: ['....kkkk....','...kzzzzk...','..kzzzzzzk..','..kzkzzrzk..','..kzzzzzzk..','...kzkkzk...','kkkkttttkk..','kzzzttttzzk.','.kk.ttttkk..','...kddddk...','...kzkkzk...','..kkk..kkk..'],
  dagger: ['............','.........kk.','........kwk.','.......kwgk.','......kwgk..','.....kwgk...','..kkkwgk....','...kygk.....','...koyk.....','..kokkyk....','.kokk.kk....','.kk.........'],
  longsword: ['..........kk','.........kwk','........kwgk','.......kwgk.','......kwgk..','.....kwgk...','....kwgk....','.kkkwgk.....','..kygk......','..koyyk.....','.kokkk......','kk..........'],
  firesword: ['.....r...rkk','.........ryk','....r...ryrk','.......ryrk.','...r..ryrk..','.....ryrk.r.','....ryrk....','.kkkyrk..r..','..kygk......','..koyyk.....','.kokkk......','kk..........'],
  bow: ['..kkk.......','..kookk.....','..kw.kook...','..k.w..kok..','..k..w..kok.','kkkkkkwkkook','kwwwwwwwwook','kkkkkkwkkook','..k..w..kok.','..k.w..kok..','..kw.kook...','..kookk.....'],
  ubow: ['..kkk.......','..kpbkk.....','..kw.kpbk...','..k.w..kbk..','..k..w..kpk.','kkkkkkwkkpbk','kyyyyyyyykbk','kkkkkkwkkpbk','..k..w..kpk.','..k.w..kbk..','..kw.kpbk...','..kpbkk.....'],
  gun: ['............','............','.kkkkkkkkkk.','kgggggggggwk','kddddddddddk','.kkkddkkkkk.','..koodk.k...','..koodkk....','..kook......','.kook.......','.kook.......','.kkkk.......'],
  fist: ['............','..kk.kk.kk..','.ksskssksskk','.ksskssksssk','.ksskssksssk','.kssssssssk.','kkssssssssk.','ksskssssssk.','.kssssssssk.','..ksssssk...','..kbbbbbk...','..kkkkkkk...'],
  knuckle: ['............','..yy.yy.yy..','.kyykyykyykk','.kddkddkddgk','.kssksskssgk','.kssssssssk.','kkssssssssk.','ksskssssssk.','.kssssssssk.','..ksssssk...','..kdddddk...','..kkkkkkk...'],
  fang: ['.o........o.','..o......o..','...oo..oo...','.....oo.....','....kkkk....','...kyyyyk...','..kwwrrwwk..','..kwwrrwwk..','..kwk..kwk..','...kwk.kwk..','...kk...kk..','............'],
  hook: ['.......kkk..','......kgggk.','.....kgk.kgk','.....kk..kgk','........kgk.','.......kgk..','......kgk...','....ookk....','...o........','..o.........','.o..........','o...........'],
  eye: ['............','............','....kkkk....','..kkwwwwkk..','.kwwkbbkwwk.','kwwkbkkbkwwk','kwwkbkkbkwwk','.kwwkbbkwwk.','..kkwwwwkk..','....kkkk....','............','............'],
  staff: ['.......kkk..','......kpppk.','......kpwpk.','......kpppk.','.....kokkk..','....kok.....','....ko......','...kok......','...ko.......','..kok.......','..ko........','.kk.........'],
  shield: ['............','.kkkkkkkkkk.','kbbbbyybbbbk','kbbbbyybbbbk','kbyyyyyyyybk','kbyyyyyyyybk','kbbbbyybbbbk','.kbbbyybbbk.','.kbbbyybbbk.','..kbbyybbk..','...kbbbbk...','....kkkk....'],
  plus: ['............','....kkkk....','....krrk....','....krrk....','.kkkkrrkkkk.','.krrrrrrrrk.','.krrrrrrrrk.','.kkkkrrkkkk.','....krrk....','....krrk....','....kkkk....','............'],
  burger: ['............','...kkkkkk...','..koowoook..','.kowooowook.','.kooooooook.','kzzzzzzzzzzk','kyyyyyyyyyyk','.kmmmmmmmmk.','.kyymmmmyyk.','.kooooooook.','..kkkkkkkk..','............'],
  player: ['....kkkk....','...kbbbbk...','..kbbbbbbk..','..kbsssbbk..','..kbkskbbk..','..kbsssbk.w.','...kbbbk..w.','..kbbbbbk.w.','.kbnbbbnbsy.','..kbnnnbk.o.','..kdk.kdk...','..kk...kk...'],
  chaser: ['............','.kk.....kk..','kssk...kssk.','kssmkkkmssk.','.kmmmmmmmk..','.kmrmmmrmk..','.kmmmmmmmk..','..kmmsmmk...','..kmmmmmkss.','.kmmmmmmmk.s','.kk.kk.kk.ss','............'],
  archer: ['...kkkk..o..','..kwwwwk..o.','..kwkwkk..wo','..kwwwwk..wo','...kwwk...wo','..kkttkkwwwo','.kwtttttk.wo','.k.tttt...wo','...kttk...o.','...kwkwk.o..','...kw.wk....','..kkk.kkk...'],
  ghost:  ['....kkkk....','..kkwwwwkk..','.kwwwwwwwwk.','.kwkkwwkkwk.','kwwkbwwkbwwk','kwwwwwwwwwwk','kwwwwkkwwwwk','kwwwwkkwwwwk','kwwwwwwwwwwk','kwpwwwpwwwpk','kpkpwpkpwpkp','.k.kkk.kkk..'],
  heavy:  ['....rr......','...kkkkk....','..kgggggk...','..kgkkkgk...','..kggggk.kk.','.kddddddkggk','kgkggggkgyyg','kgkggggkgyyg','.kkddddkkggk','..kdkkdk.kk.','..kgk.kgk...','..kkk.kkk...'],
  golem:  ['...kkkkkk...','..kttttttk..','..ktyttytk..','.kkttttttkk.','ktekeeeekett','ktteettteett','ktktteettktk','ktkttttttktk','kek.teet.kek','kk.kttttk.kk','..kteekteek.','..kkkk.kkkk.'],
  key:    ['............','..kkkk......','.kyyyyk.....','kyyk.yyk....','kyk...ykkkkk','kyyk.yyyyyyk','.kyyyyokykyk','..kkkk..o.o.','............','............','............','............'],
  heart:  ['............','..kk...kk...','.krrk.krrk..','krwrrkrrrrk.','krrrrrrrrrk.','krrrrrrrrrk.','.krrrrrrrk..','..krrrrrk...','...krrrk....','....krk.....','.....k......','............'],
  strike: ['.........kkk','........kwwk','.......kwwk.','......kwwk..','.....kwwk...','.kk.kwwk....','.kykwwk.....','..kywk......','..koyk......','.kokkyk.....','kok..kk.....','kk..........']
};
// 색만 바꿔 만드는 그림
ART.clone = ART.player.map(line => line.replace(/b/g, 'p').replace(/n/g, 'd'));
ART.darkcoin = ART.coin.map(line => line.replace(/y/g, 'p').replace(/o/g, 'n').replace(/w/g, 'g'));

const cache = {};
function sprite(name, cls = 'sprite', attrs = '') {
  if (!cache[name]) {
    let rects = '';
    ART[name].forEach((line, y) => [...line].forEach((c, x) => {
      if (c !== '.') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PALETTE[c]}"/>`;
    }));
    cache[name] = rects;
  }
  return `<svg ${attrs} class="${cls}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${cache[name]}</svg>`;
}

