#!/usr/bin/env python3
"""상점곡 "7109jun - SHOP with": 8비트, 90BPM, F장조, 24마디(64초).

python3 tools/make_shop_music.py  ->  music/shop-with.mp3 (게임용), music/shop-with.wav
8마디 선율을 세 번 반복하며 반주만 조금씩 달라진다. 끝의 잔향은 처음으로 넘겨 적는다.
MP3는 본곡처럼 앞뒤에 HEAD초씩 곡의 끝과 처음을 덧붙이고, 게임은 그 안쪽만 반복한다.
파형과 필터는 make_music.py의 것을 가져다 쓴다. numpy, scipy, ffmpeg가 필요하다.
"""
import pathlib
import subprocess
import sys

import numpy as np
from scipy.io import wavfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import make_music as m  # noqa: E402

SR = m.SR
BPM = 90
STEP = SR * 60 / BPM / 4
BARS = 24
LENGTH = int(round(BARS * 16 * STEP))
SWING = 0.34                     # 뒷박(8분음표)을 16분음표의 이만큼 늦춘다
TITLE, ARTIST = 'SHOP with', '7109jun'
LEVELS = {'lead': 0.40, 'harmony': 0.20, 'bell': 0.27, 'comp': 0.22, 'arp': 0.20, 'bass': 0.40, 'drum': 0.42}
PEAK_DB = -4.8

# F장조: 화음과 베이스의 근음 (MIDI)
PROGRESSION = ['Fmaj7', 'Dm7', 'Gm7', 'C7', 'Fmaj7', 'Am7', 'Bbmaj7', 'C7']
CHORDS = {'Fmaj7': (57, 60, 64), 'Dm7': (57, 60, 65), 'Gm7': (58, 62, 65), 'C7': (58, 60, 64),
          'Am7': (55, 60, 64), 'Bbmaj7': (57, 62, 65)}
ROOT = {'Fmaj7': 41, 'Dm7': 38, 'Gm7': 43, 'C7': 36, 'Am7': 45, 'Bbmaj7': 46}

# 선율: 마디마다 (시작 칸, 길이, 음). 첫 마디의 모양이 계속 돌아온다
MELODY = [
    [(0, 2, 69), (2, 2, 72), (4, 5, 77), (10, 2, 76), (12, 4, 72)],
    [(0, 6, 74), (6, 2, 72), (8, 7, 69)],
    [(0, 2, 70), (2, 2, 74), (4, 5, 79), (10, 2, 77), (12, 4, 74)],
    [(0, 6, 76), (6, 2, 74), (8, 4, 72), (12, 3, 67)],
    [(0, 2, 69), (2, 2, 72), (4, 5, 77), (10, 2, 76), (12, 4, 72)],
    [(0, 6, 76), (6, 2, 72), (8, 7, 69)],
    [(0, 2, 74), (2, 2, 77), (4, 5, 81), (10, 2, 79), (12, 4, 77)],
    [(0, 4, 79), (4, 4, 76), (8, 5, 72), (14, 2, 67)],
]
SCALE = [pc for pc in (5, 7, 9, 10, 0, 2, 4)]      # F G A Bb C D E


def third_below(midi):
    """F장조 음계에서 세 음 아래(3도 화음)."""
    degree = SCALE.index(midi % 12)
    target = SCALE[(degree - 2) % 7]
    return midi - ((midi % 12 - target) % 12)


def swung(step):
    return step + SWING if step % 4 == 2 else step


def put(bus, bar, step, wave, gain=1.0, pan=0.0, delay=0.0):
    m.put(bus, m.at(bar, swung(step)) + int(delay * SR), wave, gain, pan)


# ───── 악기 ─────
def lead(bar, step, length, midi, gain=1.0, bus='lead', pan=0.0):
    """둥근 소리: 4비트 삼각파에 얇은 사각파를 살짝 섞는다."""
    n = int((swung(step + length) - swung(step)) * STEP * 0.96)
    t = m.seconds(n)
    vibrato = 1 + 0.005 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.22) / 0.25, 0, 1)
    f = m.hz(midi) * vibrato
    wave = m.triangle(f) * 0.8 + m.filtered(m.pulse(f, 0.25), 2600) * 0.32
    put(bus, bar, step, wave * m.envelope(n, 0.008, 0.25, 0.6, 0.09), gain, pan)


def bell(bar, step, midi, gain=1.0, pan=0.0):
    n = int(SR * 1.2)
    t = m.seconds(n)
    f = m.hz(midi)
    wave = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.35) + 0.25 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t / 0.08)
    put('bell', bar, step, m.crush(wave / 1.25, 7) * m.envelope(n, 0.002, 1, 1, 0.2), gain, pan)


def bass(bar, step, length, midi, gain=1.0):
    n = int((swung(step + length) - swung(step)) * STEP * 0.92)
    wave = m.triangle(np.full(n, m.hz(midi)))
    put('bass', bar, step, m.filtered(wave, 1800) * m.envelope(n, 0.006, 0.3, 0.55, 0.05), gain)


def comp(bar, step, chord, gain=1.0):
    """2, 4박에 가볍게 훑는 화음."""
    for k, midi in enumerate(CHORDS[chord]):
        n = int(STEP * 3)
        wave = m.filtered(m.pulse(np.full(n, m.hz(midi)), 0.5), 1700) * m.envelope(n, 0.004, 0.09, 0.12, 0.06)
        put('comp', bar, step, wave, gain, (k - 1) * 0.5, delay=k * 0.016)


def arpeggio(bar, chord, gain=1.0):
    low, mid, high = CHORDS[chord]
    order = [low, mid, high, low + 12, high, mid, high, mid]
    for k, midi in enumerate(order):
        n = int(STEP * 1.7)
        wave = m.pulse(np.full(n, m.hz(midi + 12)), 0.125) * m.envelope(n, 0.004, 0.08, 0.1, 0.04)
        put('arp', bar, k * 2, m.filtered(wave, 3200), gain, 0.55 if k % 2 else -0.55)


def kick(bar, step, gain=1.0):
    n = int(SR * 0.18)
    t = m.seconds(n)
    wave = m.triangle(48 + 80 * np.exp(-t / 0.03)) * np.exp(-t / 0.07)
    put('drum', bar, step, wave * m.envelope(n, 0.002, 1, 1, 0.04), gain)


def rim(bar, step, gain=1.0):
    n = int(SR * 0.06)
    t = m.seconds(n)
    wave = m.pulse(np.full(n, 880.0), 0.25) * np.exp(-t / 0.008) * 0.5 \
        + m.filtered(m.noise(n, 9000), (1500, 5000), 'bandpass') * np.exp(-t / 0.014)
    put('drum', bar, step, wave * m.envelope(n, 0.001, 1, 1, 0.01), gain, -0.15)


def shaker(bar, step, gain=1.0):
    n = int(SR * 0.07)
    t = m.seconds(n)
    wave = m.filtered(m.noise(n, SR), 6000, 'highpass') * np.exp(-t / 0.018)
    put('drum', bar, step, wave * m.envelope(n, 0.006, 1, 1, 0.02), gain, 0.35)


# ───── 곡 ─────
def compose():
    for bar in range(BARS):
        part, k = divmod(bar, 8)          # 0: 선율, 1: 아르페지오와 종, 2: 3도 화음
        chord = PROGRESSION[k]
        root = ROOT[chord]
        following = ROOT[PROGRESSION[(k + 1) % 8]]

        for step, length, midi in MELODY[k]:
            lead(bar, step, length, midi)
            if part == 2:
                lead(bar, step, length, third_below(midi), 0.9, 'harmony', 0.35)
                if length >= 4:
                    bell(bar, step, midi + 12, 0.55, -0.35)

        fifth = root + 7 if root + 7 <= 50 else root - 5
        bass(bar, 0, 6, root)
        bass(bar, 6, 2, root + 12, 0.6)
        bass(bar, 8, 6, fifth, 0.85)
        bass(bar, 14, 2, following + (1 if following < root else -1), 0.6)     # 다음 근음으로 반음 다가간다

        for step in (4, 12):
            comp(bar, step, chord)
        if part >= 1:
            arpeggio(bar, chord, 1.0 if part == 1 else 0.7)

        for step in range(0, 16, 2):
            shaker(bar, step, 0.7 if step % 4 == 2 else 0.35)
        kick(bar, 0)
        kick(bar, 8, 0.75)
        if part >= 1 and k % 2:
            kick(bar, 10, 0.5)
        if bar >= 4:
            for step in (4, 12):
                rim(bar, step, 0.65 if part == 0 else 0.8)

        if k == 0:                         # 여덟 마디가 새로 시작할 때의 맑은 종
            bell(bar, 0, 89, 0.8, 0.4)
        if k == 7:                         # 선율의 처음으로 이끄는 짧은 계단
            for i, midi in enumerate((72, 76, 79, 82)):
                bell(bar, 12 + i, midi, 0.45 + i * 0.08, -0.4 + i * 0.25)


def mix():
    m.STEP, m.LENGTH = STEP, LENGTH
    m.buses = {name: np.zeros((LENGTH, 2)) for name in LEVELS}
    compose()
    m.buses['lead'] = m.echo(m.buses['lead'], 3, 0.22)
    m.buses['harmony'] = m.echo(m.buses['harmony'], 3, 0.22)
    m.buses['bell'] = m.echo(m.buses['bell'], 6, 0.32)
    out = sum(m.buses[name] * level for name, level in LEVELS.items())
    out = m.circular(out, lambda x: m.filtered(x, 40, 'highpass'))
    out = m.circular(out, lambda x: m.filtered(x, 9500))          # 날카로운 소리를 덜어낸다
    out = np.tanh(out * 0.8)
    return out / np.abs(out).max() * 10 ** (PEAK_DB / 20)


if __name__ == '__main__':
    result = mix()
    m.OUT.mkdir(exist_ok=True)
    wav, mp3 = m.OUT / 'shop-with.wav', m.OUT / 'shop-with.mp3'
    pcm = (result * 32767).astype(np.int16)
    wavfile.write(wav, SR, pcm)
    pad = int(m.HEAD * SR)
    looped = np.concatenate([pcm[-pad:], pcm, pcm[:pad]])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0',
                    '-b:a', '160k', '-id3v2_version', '3', '-metadata', f'title={TITLE}', '-metadata', f'artist={ARTIST}',
                    str(mp3)], input=looped.tobytes(), check=True)
    print(f'{wav.name} {len(result) / SR:.2f}초, {mp3.name} {mp3.stat().st_size // 1024}KB')
