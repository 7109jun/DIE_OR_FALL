"""src/를 합쳐 index.html(단독 실행)과 page.html(게시용)을 만든다."""
import base64
import json
from pathlib import Path

root = Path(__file__).parent
read = lambda name: (root / 'src' / name).read_text(encoding='utf-8')

head = ('<title>Die or Fall</title>\n'
        '<meta name="claude:viewport-fit-sides" content="cover">\n'
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Gowun+Dodum&display=swap">\n')
# sounds/ 폴더의 파일 이름이 효과음 이름이 된다. wav, mp3, ogg 순서로 뒤의 것이 우선한다
MIME = {'.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg'}
sounds = {}
for ext, mime in MIME.items():
    for path in sorted((root / 'sounds').glob('*' + ext)):
        sounds[path.stem] = f'data:{mime};base64,' + base64.b64encode(path.read_bytes()).decode()
sound_data = f'const SOUND_DATA = {json.dumps(sounds)};'
# 배경음악은 tools/make_*music.py가 만든다. 왼쪽 이름은 src/sound.js의 MUSIC과 같아야 한다
TRACKS = {'main': 'die-of-fall', 'shop': 'shop-with', 'boss': 'dark-boss-fight', 'story': 'intro-music', 'ending': 'ending-music',
          'elite': 'elite-hunt', 'fight': 'boss-fight', 'late': 'last-shadows', 'ready': 'combat-ready'}
music = {name: 'data:audio/mpeg;base64,' + base64.b64encode((root / 'music' / f'{file}.mp3').read_bytes()).decode() for name, file in TRACKS.items()}
music_data = f'const MUSIC_DATA = {json.dumps(music)};'
script = '\n'.join([sound_data, music_data] + [read(n) for n in ['data.js', 'art.js', 'game.js', 'sound.js', 'fx.js', 'tutorial.js', 'intro.js', 'codex.js', 'ui.js']])
page = f"{head}<style>\n{read('style.css')}</style>\n\n{read('body.html')}\n<script>\n'use strict';\n{script}</script>\n"

(root / 'page.html').write_text(page, encoding='utf-8')
(root / 'index.html').write_text(
    '<!doctype html>\n<html lang="ko">\n<meta charset="utf-8">\n'
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n' + page, encoding='utf-8')
print('built', len(page), 'chars')
