# 무너지는 던전

- 실행: `index.html`을 브라우저로 엽니다.
- 빌드: `python3 build.py` (src/ + sounds/ → index.html, page.html)
- 검사: `node test/rules.js` (규칙), `node test/ui.js` (화면), `node test/fx.js` (연출과 효과음), `node test/auto.js` (자동 턴 종료). 화면 검사는 Playwright가 필요합니다.

| 파일 | 내용 |
|---|---|
| src/data.js | 수치, 적, 무기, 유물, 패시브, 보급품 |
| src/game.js | 게임 규칙 (DOM 없음). 연출용 이벤트를 `FX`에 남깁니다 |
| src/art.js | 도트 그래픽 |
| src/fx.js | 타격 연출 (이벤트를 화면과 소리로 재생) |
| src/sound.js | 효과음 재생, 켜기/끄기, 음량 |
| src/ui.js | 화면과 입력 |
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
