# Die or Fall

무너지는 던전. v1.3

- 실행: `index.html`을 브라우저로 엽니다.
- 빌드: `python3 build.py` (src/ + sounds/ → index.html, page.html)
- 검사: `node test/rules.js` (규칙), `node test/ui.js` (화면), `node test/fx.js` (연출과 효과음), `node test/auto.js` (자동 턴 종료), `node test/tutorial.js` (튜토리얼). 화면 검사는 Playwright가 필요합니다.

| 파일 | 내용 |
|---|---|
| src/data.js | 수치, 적, 무기, 유물, 패시브, 보급품 |
| src/game.js | 게임 규칙 (DOM 없음). 연출용 이벤트를 `FX`에 남깁니다 |
| src/art.js | 도트 그래픽 |
| src/fx.js | 타격 연출 (이벤트를 화면과 소리로 재생) |
| src/sound.js | 효과음 재생, 켜기/끄기, 음량 |
| src/ui.js | 화면과 입력 |
| src/tutorial.js | 튜토리얼 (단계는 `STEPS`에서 수정) |
| src/style.css, src/body.html | 레이아웃 |
| sounds/ | 효과음 파일 |
| tools/make_sounds.py | 기본 효과음 합성 |

## 효과음 바꾸기

1. `sounds/`에 같은 이름의 파일을 넣습니다. wav, mp3, ogg를 쓸 수 있고, 이름이 같으면 ogg > mp3 > wav 순으로 우선합니다.
2. `python3 build.py`를 실행합니다. 소리는 HTML 안에 함께 담깁니다.

`python3 tools/make_sounds.py`는 없는 파일만 만들고, `--force`를 붙이면 직접 넣은 wav까지 덮어씁니다.

| 상황 | 파일 이름 |
|---|---|
| 무기 | swing(검), bow, gun, punch, thrust(창), smash(망치), whip, boomerang |
| 전투 | hit, block, kill, hurt, parry, death, revive, slam |
| 보급품 | place, explode, bolt, fire, repair |
| 판 | dice, step, hook, crack, collapse, drop, pickup, key |
| 그 밖 | heal, skill, freeze, coin, buy, select, clear |

연출 속도는 `src/fx.js`의 `BEAT`(ms)로 조절합니다.

자동 턴 종료의 대기 시간은 `src/ui.js`의 `AUTO`(ms)로 조절합니다.
## 업데이트 로그
### v1.3

- 특수 타일 6종: 얼음, 포탈, 유리, 화약통, 도약판, 컨베이어 (2웨이브부터 4곳, 10웨이브부터 6곳)
- 적: 화염방사기(5웨이브부터), 마법사(7웨이브부터)와 정령 2명
- 보스: 폭파달인, 그림자왕. 순서는 골렘, 거대 거미, 할로윈의 기사, 폭파달인, 그림자왕
- 보급품: 바리케이드
- 진행 중이던 이전 버전의 판은 새로 시작합니다

### v1.2

- 유물: 터렛, 분신 / 패시브: 자석 / 보급품: 순간이동 두루마리
- 보조 무기: 표창, 곡괭이, 권총
- 적: 슬라임(4웨이브부터), 전기톱 용병 / 보스: 전기톱의 기사(30의 배수 웨이브)
- Dark ZIX$와 Dark ZIX$ 상점. 얻기 시작하는 웨이브는 `src/data.js`의 `CFG.dark.from`
- 30웨이브부터 판의 색이 바뀝니다
- 진행 중이던 이전 버전의 판은 새로 시작합니다

| 새 단축키 | 동작 |
|---|---|
| J | 보조 무기 |
| Q / P / U | 터렛 설치 / 수리 / 업그레이드 |
| N | 분신 |
| 4, 5 | 늘린 보급품 칸 |

### v1.1

- 적: 저격수(2웨이브부터), 주술사(3웨이브부터)
- 유물: 부유석, 덫 / 패시브: 가벼운 발, 무전기
- 보스: 골렘, 거대 거미, 할로윈의 기사가 5웨이브마다 순서대로 나옵니다
- 상점은 2웨이브마다, 장비 교체는 전투 중에도 가능
- 복구 두루마리가 3턴마다 떨어집니다
- 튜토리얼 추가. 진행 중이던 이전 버전의 판은 새로 시작합니다
