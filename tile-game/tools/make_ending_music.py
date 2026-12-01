#!/usr/bin/env python3
"""엔딩의 곡 "7109jun - ending music": 16비트 게임기풍 관현악, 100BPM, D단조의 회상에서 D장조로 끝난다.

python3 tools/make_ending_music.py  ->  music/ending-music.mp3 (게임용), music/ending-music.wav
엔딩의 다섯 장면에 4마디씩 맞춘 20마디(48초)와 마지막 화음의 여운. 반복하지 않는다. 시각은 src/intro.js와 맞춰야 한다.
악기와 믹스는 make_intro_music.py의 것을 가져다 쓴다. numpy, scipy, ffmpeg가 필요하다.

장면별 맞춤: 1 (0-3마디) 전쟁의 회상, 1.8초에 칼이 휘둘리고 2.1초에 가른다 / 2 (4-7) 봉인, 8.4초(7마디 3박)에 봉인이 닫힌다
3 (8-11) 정체를 알 수 없는 용사가 걸어 떠난다 / 4 (12-15) 전설, 영웅 주제가 장조로 / 5 (16-19) 끝, 첫 장면의 플루트로 돌아와 닫는다
"""
import pathlib
import subprocess
import sys

import numpy as np
from scipy.io import wavfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import make_intro_music as I  # noqa: E402
import make_music as m  # noqa: E402

SR = I.SR
BARS = 20
TAIL = 6.0
LENGTH = int(round(BARS * 16 * I.STEP + TAIL * SR))
TITLE, ARTIST = 'ending music', '7109jun'
I.CHORD.update({'G': (43, (62, 67, 71)), 'Bm': (35, (62, 66, 71))})
CHORD = I.CHORD


def whoosh(bar, beat, gain=1.0):
    """칼이 허공을 가르는 소리."""
    n = int(SR * 0.4)
    x = np.linspace(0, 1, n)
    wave = m.filtered(m.noise(n, 20000), (900, 7000), 'bandpass') * np.sin(np.pi * x) ** 2
    I.put('sfx', I.at(bar, beat), wave * 0.9, gain, 0.2)


def compose():
    P = I
    # 장면 1 (0-3): 전쟁의 회상. 여덟 음씩 몰아가는 현과 금관. 1.8초(3박)에 휘두르고 2.1초(3.5박)에 가른다
    for bar, name in zip(range(0, 4), ['Dm', 'Dm', 'Bb', 'A']):
        low, upper = CHORD[name]
        P.pad(bar, name, gain=0.75, attack=0.3, bright=3600)
        P.march(bar, 0.6)
        for beat in (0, 2):
            P.timpani(bar, beat, low + 12 if low < 40 else low, 0.8 if beat == 0 else 0.5)
        for k in range(8):
            midi = (upper[0], upper[1], upper[2], upper[1])[k % 4] - 12
            P.staccato(bar, k / 2, midi, 0.95 if k % 2 == 0 else 0.6, -0.4 if k % 2 else 0.4)
        for beat in (0, 1.5, 2, 3):
            P.cello(bar, beat, 0.9 if beat != 1.5 else 0.4, low if beat != 3 else low + 7, 0.9)
    P.melody(P.horn, 0, [(0, 0.75, 62), (0.75, 0.25, 62), (1, 1.5, 69), (2.5, 0.5, 67), (3, 1, 65)], gain=1.15)
    P.melody(P.horn, 1, [(0, 1, 64), (1, 0.5, 65), (1.5, 2.5, 62)], gain=1.15)
    P.melody(P.horn, 2, [(0, 0.75, 65), (0.75, 0.25, 65), (1, 1.5, 70), (2.5, 0.5, 69), (3, 1, 65)], gain=1.15)
    P.melody(P.horn, 3, [(0, 1, 64), (1, 1, 69), (2, 2, 73)], gain=1.15)
    whoosh(0, 3, 1.0)
    P.cymbal(0, 3.5, 0.9, 0.9)
    P.timpani(0, 3.5, 38, 1.0)
    P.swell(3, 2, 2, 0.7)
    P.timpani_roll(3, 2.5, 1.5, 45, 0.2, 0.8)

    # 장면 2 (4-7): 봉인. 합창과 종. 0.84초에 땅이 무너지고 8.4초(7마디 3박)에 봉인이 닫힌다
    P.cymbal(4, 0, 0.8, 1.2)
    P.thunder(4, 1.4, 0.7, -0.2)
    for bar, name in zip(range(4, 8), ['Gm', 'Dm', 'Eb', 'A']):
        low, upper = CHORD[name]
        beats = 2 if bar == 7 else 4
        P.pad(bar, name, beats=beats, gain=0.7, attack=0.15)
        for k, midi in enumerate(upper):
            P.choir(bar, 0, beats, midi, 0.65, (k - 1) * 0.6, 0.25)
        P.cello(bar, 0, beats, low, 1.0)
        P.timpani(bar, 0, low + 12 if low < 40 else low, 0.9)
        P.bell(bar, 0, upper[0], 0.8, 0.15 if bar % 2 else -0.15)
    P.melody(P.horn, 4, [(0, 2, 70), (2, 1, 69), (3, 1, 67)], bright=0.7)
    P.melody(P.horn, 5, [(0, 3, 69), (3, 1, 65)], bright=0.7)
    P.melody(P.horn, 6, [(0, 2, 67), (2, 2, 70)], bright=0.8)
    P.melody(P.horn, 7, [(0, 2, 69)], bright=0.9)
    P.timpani(7, 2, 38, 1.0)
    P.timpani(7, 2, 45, 1.0)
    P.cymbal(7, 2, 0.9, 0.7)
    P.bell(7, 2, 57, 1.0, 0.0, 2.4)
    P.bell(7, 2, 81, 0.5, 0.3, 2.0)

    # 장면 3 (8-11): 이름 없는 용사가 걸어 떠난다. 플루트 독주, 느린 하프, 멀어지는 발소리
    for bar, name in zip(range(8, 12), ['Dm', 'Bb', 'Gm', 'A']):
        low, upper = CHORD[name]
        P.pad(bar, name, gain=0.38 + (bar - 8) * 0.04, attack=1.0, bright=2300)
        P.cello(bar, 0, 4, low + 12, 0.3)
        order = [low + 12, upper[0], upper[1], upper[2], upper[1], upper[0], upper[1], upper[2]]
        for k, midi in enumerate(order):
            P.harp(bar, k / 2, midi, 0.42 - k * 0.012, -0.5 + k * 0.1)
        for beat in (0, 1, 2, 3):
            P.timpani(bar, beat, 38, 0.1 * (1 - (bar - 8) / 6))
    P.melody(P.flute, 8, [(0, 2, 74), (2, 1, 72), (3, 1, 69)], gain=0.65)
    P.melody(P.flute, 9, [(0, 1.5, 70), (1.5, 0.5, 72), (2, 2, 74)], gain=0.65)
    P.melody(P.flute, 10, [(0, 2, 70), (2, 1, 69), (3, 1, 67)], gain=0.65)
    P.melody(P.flute, 11, [(0, 3, 69), (3, 1, 73)], gain=0.65)
    P.bell(8, 0, 86, 0.5)

    # 장면 4 (12-15): 전설. 영웅의 주제가 D장조로 활짝 열린다
    theme = [
        [(0, 0.75, 74), (0.75, 0.25, 74), (1, 0.5, 78), (1.5, 1.5, 81), (3, 0.5, 79), (3.5, 0.5, 78)],
        [(0, 1, 81), (1, 0.5, 79), (1.5, 0.5, 78), (2, 1, 76), (3, 1, 73)],
        [(0, 1.5, 79), (1.5, 0.5, 78), (2, 1, 74), (3, 1, 79)],
        [(0, 2.5, 81), (2.5, 0.5, 79), (3, 1, 76)],
    ]
    for i, (name, notes) in enumerate(zip(['D', 'A', 'G', 'A'], theme)):
        bar = 12 + i
        low, upper = CHORD[name]
        P.melody(P.horn, bar, notes, gain=1.25)
        P.melody(P.horn, bar, [(b, n, p - 12) for b, n, p in notes], gain=0.8, pan=0.25, bright=0.8)
        P.pad(bar, name, gain=1.0 + i * 0.08, attack=0.1, bright=5000)
        if i == 0:
            P.cymbal(bar, 0, 1.0, 1.4)
        P.march(bar, 0.6 + i * 0.12, busy=i >= 2)
        for beat in (0, 2):
            P.timpani(bar, beat, low + 12 if low < 40 else low, 0.9 if beat == 0 else 0.6)
        for beat in range(4):
            P.cello(bar, beat, 0.9, low + (12 if beat == 2 else 0), 0.85)
        for k in range(16 if i >= 2 else 8):
            step = k / 4 if i >= 2 else k / 2
            midi = (upper[0], upper[1], upper[2], upper[1])[k % 4] + (12 if k % 8 >= 4 else 0)
            P.staccato(bar, step, midi, 0.8, 0.5 if k % 2 else -0.5)
        for k, midi in enumerate(upper):
            P.choir(bar, 0, 4, midi, 0.25 + i * 0.2, (k - 1) * 0.6, 0.4)
        P.bell(bar, 0, upper[2] + 12, 0.5, 0.3 if i % 2 else -0.3)
    P.melody(P.flute, 14, [(b, n, p + 12) for b, n, p in theme[2]], gain=0.5)
    P.melody(P.flute, 15, [(b, n, p + 12) for b, n, p in theme[3]], gain=0.6)
    P.swell(15, 2, 2, 1.0)
    P.timpani_roll(15, 2, 2, 45, 0.2, 1.0)

    # 장면 5 (16-19): 끝. 첫 장면의 플루트로 돌아와 평화롭게 닫는다 (D - Bm - G - D)
    P.bell(16, 0, 74, 1.0, 0.0, 2.2)
    P.bell(16, 0, 86, 0.6, 0.3, 2.0)
    P.cymbal(16, 0, 0.7, 1.4)
    P.timpani(16, 0, 38, 0.9)
    for bar, name in zip(range(16, 20), ['D', 'Bm', 'G', 'D']):
        low, upper = CHORD[name]
        final = bar == 19
        P.pad(bar, name, gain=0.85 if not final else 1.0, attack=0.6, bright=3600)
        P.cello(bar, 0, 4, low + (12 if low < 38 else 0), 0.7)
        order = [low + 12, upper[0], upper[1], upper[2], upper[0] + 12, upper[2], upper[1], upper[0]]
        for k, midi in enumerate(order):
            if not final or k < 2:
                P.harp(bar, k / 2, midi, 0.5, -0.55 + k * 0.08)
        for k, midi in enumerate(upper):
            P.choir(bar, 0, 4, midi, 0.45 + (0.25 if final else 0), (k - 1) * 0.6, 0.5)
    P.melody(P.flute, 16, [(1, 1, 69), (2, 1.5, 74), (3.5, 0.5, 76)], gain=0.65)
    P.melody(P.flute, 17, [(0, 2, 78), (2, 1, 76), (3, 1, 74)], gain=0.65)
    P.melody(P.flute, 18, [(0, 1.5, 79), (1.5, 0.5, 78), (2, 2, 76)], gain=0.65)
    P.melody(P.horn, 17, [(0, 2, 66), (2, 2, 69)], gain=0.7, bright=0.6)
    P.melody(P.horn, 18, [(0, 2, 67), (2, 2, 71)], gain=0.7, bright=0.6)
    bar = 19
    P.cymbal(bar, 0, 1.0, 2.0)
    P.timpani(bar, 0, 38, 1.0)
    P.cello(bar, 0, 4, 45, 0.6)
    for k, midi in enumerate((62, 66, 69)):
        P.strings(bar, 0, 4, midi + 12, 0.55, (k - 1) * 0.6, 0.05, 4500)
    for midi, pan in ((74, -0.2), (66, 0.25), (62, 0.0)):
        P.horn(bar, 0, 4, midi, 0.7, pan, bright=0.8)
    P.flute(bar, 0, 4, 86, 0.6)
    P.bell(bar, 0, 74, 1.0, 0.0, 2.4)
    for k, midi in enumerate((86, 90, 93, 98)):
        P.bell(bar, 1 + k * 0.75, midi, 0.4, -0.5 + k * 0.33, 1.4)
    P.harp(19, 2, 50, 0.6, -0.3)
    for k, midi in enumerate((62, 66, 69, 74, 78, 81, 86)):
        P.harp(19, 2.5 + k * 0.3, midi, 0.45, -0.5 + k * 0.15)


if __name__ == '__main__':
    I.LENGTH = LENGTH
    I.buses = {name: np.zeros((LENGTH, 2)) for name in I.PARTS}
    I.compose = compose
    result = I.mix()
    m.OUT.mkdir(exist_ok=True)
    wav, mp3 = m.OUT / 'ending-music.wav', m.OUT / 'ending-music.mp3'
    wavfile.write(wav, SR, (result * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-b:a', '192k', '-id3v2_version', '3',
                    '-metadata', f'title={TITLE}', '-metadata', f'artist={ARTIST}', str(mp3)], check=True)
    print(f'{wav.name} {len(result) / SR:.2f}초, {mp3.name} {mp3.stat().st_size // 1024}KB')
