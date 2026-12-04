#!/usr/bin/env python3
"""인트로와 엔딩의 곡 "7109jun - intro music": 16비트 게임기풍 관현악, 100BPM, D단조에서 D장조로 끝난다.

python3 tools/make_intro_music.py  ->  music/intro-music.mp3 (게임용), music/intro-music.wav
인트로의 여섯 장면에 4마디씩 맞춘 24마디(57.6초)와 마지막 화음의 여운. 반복하지 않는다.
엔딩은 같은 곡을 둘째 장면의 자리(9.6초)부터 다섯 장면에 맞춰 튼다. 시각은 src/intro.js와 맞춰야 한다.
파형 몇 가지는 make_music.py의 것을 가져다 쓴다. numpy, scipy, ffmpeg가 필요하다.
"""
import pathlib
import subprocess
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import make_music as m  # noqa: E402

SR = m.SR
BPM = 100
BEAT = SR * 60 / BPM
STEP = BEAT / 4
BARS = 24
TAIL = 4.0
LENGTH = int(round(BARS * 16 * STEP + TAIL * SR))
TITLE, ARTIST = 'intro music', '7109jun'
rng = np.random.default_rng(11)

# 부분별: 음량, 공간 울림에 보내는 양
PARTS = {'strings': (0.30, 0.35), 'short': (0.30, 0.2), 'low': (0.34, 0.15), 'horn': (0.34, 0.3), 'flute': (0.28, 0.35),
         'harp': (0.30, 0.3), 'choir': (0.30, 0.45), 'bell': (0.22, 0.45), 'timpani': (0.42, 0.25), 'drum': (0.24, 0.2),
         'sfx': (0.30, 0.3)}
PEAK_DB = -1.5
buses = {name: np.zeros((LENGTH, 2)) for name in PARTS}


def at(bar, beat=0.0):
    return int(round((bar * 4 + beat) * BEAT))


def put(bus, start, wave, gain=1.0, pan=0.0):
    wave = wave[:max(0, LENGTH - start)]
    buses[bus][start:start + len(wave), 0] += wave * gain * min(1, 1 - pan)
    buses[bus][start:start + len(wave), 1] += wave * gain * min(1, 1 + pan)


def shape(n, attack, release, curve=1.0):
    env = np.ones(n)
    a, r = max(1, min(n, int(attack * SR))), max(1, min(n, int(release * SR)))
    env[:a] *= np.linspace(0, 1, a) ** curve
    env[n - r:] *= np.linspace(1, 0, r) ** 1.5
    return env


def saw(freq):
    ph = m.phase(freq)
    return 2 * ph - 1 - m.blep(ph, freq / SR)


def vibrato(t, f, depth=0.004, rate=5.3, delay=0.25):
    return f * (1 + depth * np.sin(2 * np.pi * rate * t) * np.clip((t - delay) / 0.3, 0, 1))


# ───── 악기 ─────
def strings(bar, beat, beats, midi, gain=1.0, pan=0.0, attack=0.25, bright=4000, tremolo=0.0):
    n = int((beats * BEAT) + 0.35 * SR)
    t = m.seconds(n)
    wave = sum(saw(vibrato(t, m.hz(midi) * d, 0.004, r)) for d, r in ((0.995, 5.0), (1.0, 5.6), (1.006, 4.6))) / 3
    wave = m.filtered(wave, bright)
    if tremolo:
        wave *= 1 - tremolo * (0.5 + 0.5 * np.sin(2 * np.pi * BPM / 60 * 8 * t))
    put('strings', at(bar, beat), wave * shape(n, attack, 0.4), gain, pan)


def staccato(bar, beat, midi, gain=1.0, pan=0.0):
    """짧게 끊어 켜는 현."""
    n = int(SR * 0.16)
    t = m.seconds(n)
    wave = (saw(np.full(n, m.hz(midi) * 0.996)) + saw(np.full(n, m.hz(midi) * 1.005))) / 2
    wave = m.filtered(wave, 4200) * np.exp(-t / 0.07) * shape(n, 0.008, 0.03)
    put('short', at(bar, beat), wave, gain, pan)


def cello(bar, beat, beats, midi, gain=1.0):
    """낮은 현: 첼로와 베이스."""
    n = int(beats * BEAT + 0.15 * SR)
    t = m.seconds(n)
    f = vibrato(t, m.hz(midi), 0.003)
    wave = m.filtered(saw(f * 1.003), 900) * 0.8 + np.sin(2 * np.pi * np.cumsum(f / 2) / SR) * 0.5
    put('low', at(bar, beat), wave * shape(n, 0.06, 0.18), gain)


def horn(bar, beat, beats, midi, gain=1.0, pan=-0.15, bright=1.0):
    """금관: 불기 시작할 때 소리가 열린다."""
    n = int(beats * BEAT * 0.97 + 0.08 * SR)
    t = m.seconds(n)
    f = vibrato(t, m.hz(midi), 0.005, 5.0, 0.35) * (1 - 0.012 * np.exp(-t / 0.03))
    angle = 2 * np.pi * np.cumsum(f) / SR
    opening = (1 - np.exp(-t / 0.06)) * (0.8 + 0.2 * np.exp(-t / 0.5))
    wave = np.zeros(n)
    for k in range(1, 13):
        if m.hz(midi) * k > 9000:
            break
        wave += np.sin(angle * k) * np.exp(-(k - 1) / (0.4 + 3.4 * opening * bright)) / k ** 0.35
    put('horn', at(bar, beat), wave / 3 * shape(n, 0.035, 0.09), gain, pan)


def flute(bar, beat, beats, midi, gain=1.0, pan=0.3):
    n = int(beats * BEAT * 0.98 + 0.1 * SR)
    t = m.seconds(n)
    angle = 2 * np.pi * np.cumsum(vibrato(t, m.hz(midi), 0.007, 5.4, 0.2)) / SR
    breath = m.filtered(m.noise(n, 18000), (1800, 6000), 'bandpass') * (0.05 + 0.1 * np.exp(-t / 0.05))
    wave = np.sin(angle) + 0.18 * np.sin(2 * angle) + 0.06 * np.sin(3 * angle) + breath
    put('flute', at(bar, beat), wave * shape(n, 0.06, 0.12), gain, pan)


def harp(bar, beat, midi, gain=1.0, pan=-0.4):
    n = int(SR * 1.5)
    t = m.seconds(n)
    f = m.hz(midi)
    wave = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * k / 0.75) / k ** 1.3 for k in range(1, 8) if f * k < 12000)
    put('harp', at(bar, beat), wave * shape(n, 0.003, 0.3), gain, pan)


def choir(bar, beat, beats, midi, gain=1.0, pan=0.0, attack=0.5):
    n = int(beats * BEAT + 0.4 * SR)
    t = m.seconds(n)
    wave = sum(saw(vibrato(t, m.hz(midi) * d, 0.008, r, 0.1)) for d, r in ((0.993, 4.7), (1.007, 5.5))) / 2
    voice = m.filtered(wave, (600, 900), 'bandpass') + 0.6 * m.filtered(wave, (1000, 1300), 'bandpass') \
        + 0.2 * m.filtered(wave, (2600, 3200), 'bandpass') + 0.25 * m.filtered(wave, 450)
    put('choir', at(bar, beat), voice * 1.3 * shape(n, attack, 0.5), gain, pan)


def bell(bar, beat, midi, gain=1.0, pan=0.2, ring=1.6):
    n = int(SR * ring * 2)
    t = m.seconds(n)
    wave = sum(a * np.sin(2 * np.pi * m.hz(midi) * r * t) * np.exp(-t / (ring * d))
               for r, a, d in ((1.0, 1.0, 1.0), (2.0, 0.5, 0.7), (2.76, 0.35, 0.45), (4.07, 0.2, 0.3), (5.4, 0.12, 0.18))
               if m.hz(midi) * r < 12000)
    put('bell', at(bar, beat), wave / 1.8 * shape(n, 0.002, 0.4), gain, pan)


def timpani(bar, beat, midi, gain=1.0):
    n = int(SR * 1.2)
    t = m.seconds(n)
    angle = 2 * np.pi * np.cumsum(m.hz(midi) * (1 + 0.12 * np.exp(-t / 0.05))) / SR
    body = np.sin(angle) * np.exp(-t / 0.42) + 0.45 * np.sin(angle * 1.5) * np.exp(-t / 0.22) \
        + 0.25 * np.sin(angle * 1.99) * np.exp(-t / 0.14)
    skin = m.filtered(m.noise(n, 5000), 900) * np.exp(-t / 0.025)
    put('timpani', at(bar, beat), (body + skin * 0.7) / 1.4 * shape(n, 0.002, 0.2), gain)


def timpani_roll(bar, beat, beats, midi, low=0.15, high=0.85):
    count = int(beats * 8)
    for k in range(count):
        timpani(bar, beat + k / 8, midi, low + (high - low) * (k / count) ** 1.5)


def snare(bar, beat, gain=1.0):
    n = int(SR * 0.17)
    t = m.seconds(n)
    wave = m.filtered(m.noise(n, 20000), (700, 7500), 'bandpass') * np.exp(-t / 0.045) \
        + np.sin(2 * np.pi * 195 * t) * np.exp(-t / 0.025) * 0.6
    put('drum', at(bar, beat), wave * shape(n, 0.001, 0.03), gain, 0.1)


def cymbal(bar, beat, gain=1.0, ring=0.9):
    n = int(SR * ring * 2.5)
    t = m.seconds(n)
    for side in (-0.5, 0.5):
        wave = m.filtered(m.noise(n, 26000), 3800, 'highpass') * np.exp(-t / ring)
        put('drum', at(bar, beat), wave * shape(n, 0.002, 0.5), gain * 0.45, side)


def swell(bar, beat, beats, gain=1.0):
    """점점 커지는 심벌."""
    n = int(beats * BEAT)
    x = np.linspace(0, 1, n)
    wave = m.filtered(m.noise(n, 26000), 3200, 'highpass') * x ** 3
    put('drum', at(bar, beat), wave * shape(n, 0.01, 0.01), gain * 0.7)


def thunder(bar, beat, gain=1.0, pan=0.0):
    n = int(SR * 2.6)
    t = m.seconds(n)
    rumble = m.filtered(m.noise(n, 1400), 420) * np.exp(-t / 0.8) * (0.7 + 0.3 * np.sin(2 * np.pi * 7 * t + 3 * np.sin(t * 11)))
    snap = m.filtered(m.noise(n, 22000), 1500, 'highpass') * np.exp(-t / 0.05)
    put('sfx', at(bar, beat), (rumble * 1.4 + snap * 0.6) * shape(n, 0.004, 0.5), gain, pan)


# ───── 곡 ─────
# 화음: (낮은 현의 근음, 위의 화음)
CHORD = {
    'Dm': (38, (62, 65, 69)), 'Bb': (34, (62, 65, 70)), 'F': (41, (60, 65, 69)), 'C': (36, (60, 64, 67)),
    'A': (33, (61, 64, 69)), 'Gm': (43, (62, 67, 70)), 'Eb': (39, (63, 67, 70)), 'D': (38, (62, 66, 69)),
}


def pad(bar, name, beats=4, gain=1.0, **options):
    for k, midi in enumerate(CHORD[name][1]):
        strings(bar, 0, beats, midi, gain / 1.7, (k - 1) * 0.55, **options)


def melody(instrument, bar, notes, **options):
    """notes: (박, 길이, 음)"""
    for beat, length, midi in notes:
        instrument(bar, beat, length, midi, **options)


def march(bar, strength=1.0, busy=False):
    """16분음표로 몰아가는 작은북."""
    pattern = [1.0, 0, 0.35, 0.35, 0.8, 0, 0.35, 0, 1.0, 0, 0.35, 0.35, 0.8, 0.35, 0.55, 0.4]
    for k, level in enumerate(pattern):
        if busy and not level:
            level = 0.22
        if level:
            snare(bar, k / 4, level * strength)


def compose():
    # 장면 1 (0-3): 평화. 하프와 플루트, 잔잔한 현
    for bar, name in enumerate(['Dm', 'Bb', 'F', 'C']):
        low, upper = CHORD[name]
        pad(bar, name, gain=0.4 + bar * 0.07, attack=0.9, bright=2600)
        cello(bar, 0, 4, low + 12, 0.28)
        order = [low + 12, upper[0], upper[1], upper[2], upper[0] + 12, upper[2], upper[1], upper[0]]
        for k, midi in enumerate(order):
            harp(bar, k / 2, midi, 0.58, -0.55 + k * 0.08)
    bell(0, 0, 86, 0.6)
    melody(flute, 0, [(1, 1, 69), (2, 1.5, 74), (3.5, 0.5, 76)], gain=0.45)
    melody(flute, 1, [(0, 2, 77), (2, 1, 74), (3, 1, 70)], gain=0.45)
    melody(flute, 2, [(0, 1.5, 72), (1.5, 0.5, 74), (2, 2, 77)], gain=0.45)
    melody(flute, 3, [(0, 1, 76), (1, 1, 74), (2, 2, 72)], gain=0.45)
    swell(3, 2, 2, 0.5)
    timpani_roll(3, 3, 1, 45, 0.1, 0.6)

    # 장면 2 (4-7): 전투. 16분음표의 현, 행진 북, 금관의 외침
    cymbal(4, 0, 0.8)
    for bar, name in zip(range(4, 8), ['Dm', 'Dm', 'Bb', 'A']):
        low, upper = CHORD[name]
        march(bar, 1.2, busy=bar >= 6)
        for beat in (0, 1.5, 2):
            timpani(bar, beat, low + 12 if low < 40 else low, 0.9 if beat == 0 else 0.55)
        for k in range(16):
            midi = (upper[0], upper[0], upper[1], upper[0], upper[2], upper[0], upper[1], upper[0])[k % 8] - 12
            staccato(bar, k / 4, midi, 1.6 if k % 4 == 0 else 1.05, -0.45)
            staccato(bar, k / 4, midi + 12, 1.15 if k % 4 == 0 else 0.7, 0.45)
        for beat, length in ((0, 0.75), (0.75, 0.25), (1, 0.5)):
            cello(bar, beat, length, low, 0.9)
        cello(bar, 2, 0.75, low, 0.9)
        cello(bar, 3, 1, low + 7, 0.8)
    melody(horn, 4, [(0, 0.75, 62), (0.75, 0.25, 62), (1, 1.5, 69), (2.5, 0.5, 67), (3, 1, 65)], gain=1.4)
    melody(horn, 5, [(0, 1, 64), (1, 0.5, 65), (1.5, 2.5, 62)], gain=1.4)
    melody(horn, 6, [(0, 0.75, 65), (0.75, 0.25, 65), (1, 1.5, 70), (2.5, 0.5, 69), (3, 1, 65)], gain=1.4)
    melody(horn, 7, [(0, 1, 64), (1, 1, 69), (2, 2, 73)], gain=1.4)
    swell(7, 2, 2, 0.9)
    timpani_roll(7, 2, 2, 45)

    # 장면 3 (8-11): 봉인. 합창과 종, 느리고 무겁게
    cymbal(8, 0, 1.0, 1.4)
    for bar, name in zip(range(8, 12), ['Gm', 'Dm', 'Eb', 'A']):
        low, upper = CHORD[name]
        pad(bar, name, gain=0.7, attack=0.15)
        for k, midi in enumerate(upper):
            choir(bar, 0, 4, midi, 0.65, (k - 1) * 0.6, 0.25)
        cello(bar, 0, 4, low, 1.0)
        timpani(bar, 0, low + 12 if low < 40 else low, 1.0)
        bell(bar, 0, upper[0], 0.9, 0.15 if bar % 2 else -0.15)
    melody(horn, 8, [(0, 2, 70), (2, 1, 69), (3, 1, 67)], bright=0.7)
    melody(horn, 9, [(0, 3, 69), (3, 1, 65)], bright=0.7)
    melody(horn, 10, [(0, 2, 67), (2, 2, 70)], bright=0.8)
    melody(horn, 11, [(0, 2, 69)], bright=0.9)
    timpani(11, 2, 45, 1.0)            # 봉인이 닫힌다. 그 뒤는 고요
    cymbal(11, 2, 0.7, 0.5)
    bell(11, 2, 57, 1.0, 0.0, 2.2)

    # 장면 4 (12-15): 천 년 뒤. 떨리는 현, 천둥, 반음씩 차오르는 불안
    for bar, low, chord in ((12, 38, (62, 65, 69)), (13, 39, (63, 67, 70)), (14, 41, (65, 68, 72)), (15, 45, (64, 70, 73))):
        for k, midi in enumerate(chord):
            strings(bar, 0, 4, midi - 12, 0.35 + (bar - 12) * 0.14, (k - 1) * 0.6, 0.8 if bar == 12 else 0.2, 1800 + (bar - 12) * 900, 0.65)
        cello(bar, 0, 4, low, 0.55 + (bar - 12) * 0.15)
        if bar >= 13:
            for k, midi in enumerate(chord):
                choir(bar, 0, 4, midi, 0.2 + (bar - 13) * 0.25, (k - 1) * 0.6, 1.4)
    thunder(12, 1, 0.8, -0.4)
    thunder(13, 2.5, 0.9, 0.5)
    thunder(14, 3, 0.8, -0.2)
    for beat in (0, 2):
        timpani(13, beat, 39, 0.5)
    for beat in (0, 1, 2, 3):
        timpani(14, beat, 41, 0.55 + beat * 0.08)
    timpani_roll(15, 0, 4, 45, 0.2, 1.0)
    for k in range(24):                  # 현이 반음씩 기어오른다
        staccato(14 + k // 16, (k % 16) / 4 if k < 16 else (k - 16) / 2, 57 + k // 2, 0.4 + k * 0.025, 0.4 if k % 2 else -0.4)
    for k in range(16):
        snare(15, k / 4, 0.15 + k * 0.05)
    swell(14, 2, 6, 1.0)

    # 장면 5 (16-19): 용사. 본곡의 선율을 넓게 펼친 금관의 영웅 주제
    thunder(16, 0, 0.5)
    theme = [
        [(0, 0.75, 62), (0.75, 0.25, 62), (1, 0.5, 65), (1.5, 1.5, 69), (3, 0.5, 67), (3.5, 0.5, 65)],
        [(0, 0.75, 70), (0.75, 0.25, 69), (1, 1, 65), (2, 1, 70), (3, 1, 74)],
        [(0, 1.5, 72), (1.5, 0.5, 67), (2, 1, 72), (3, 0.5, 74), (3.5, 0.5, 76)],
        [(0, 2.5, 74), (2.5, 0.5, 69), (3, 1, 74)],
    ]
    # 장면 6 (20-23): 다시 봉인. 가장 크게, 마지막은 D장조
    finale = [
        [(0, 1.5, 77), (1.5, 0.5, 76), (2, 1, 74), (3, 1, 77)],
        [(0, 1.5, 79), (1.5, 0.5, 76), (2, 1, 72), (3, 1, 79)],
        [(0, 1, 81), (1, 1, 76), (2, 1, 73), (3, 1, 76)],
    ]
    names = ['Dm', 'Bb', 'C', 'Dm', 'Bb', 'C', 'A']
    for i, (name, notes) in enumerate(zip(names, theme + finale)):
        bar = 16 + i
        big = i >= 4
        low, upper = CHORD[name]
        if i % 4 == 0:
            cymbal(bar, 0, 1.0, 1.2)
        melody(horn, bar, notes, gain=1.35 if big else 1.2)
        melody(horn, bar, [(b, n, p - 12) for b, n, p in notes], gain=0.85, pan=0.25, bright=0.8)
        pad(bar, name, gain=1.2 if big else 1.0, attack=0.1, bright=5200)
        march(bar, 1.1 if big else 0.8, busy=big)
        for beat in (0, 2, 3.5) if big else (0, 2):
            timpani(bar, beat, low + 12 if low < 40 else low, 1.0 if beat == 0 else 0.7)
        for beat in range(4):
            cello(bar, beat, 0.9, low + (12 if beat == 2 else 0), 0.9)
        for k in range(16):             # 16분음표로 오르내리는 현
            midi = (upper[0], upper[1], upper[2], upper[1])[k % 4] + (12 if k % 8 >= 4 else 0)
            staccato(bar, k / 4, midi, 1.0 if big else 0.7, 0.5 if k % 2 else -0.5)
        if big:
            melody(flute, bar, [(b, n, p + 12 if p < 79 else p) for b, n, p in notes], gain=0.7)
            for k, midi in enumerate(upper):
                choir(bar, 0, 4, midi, 0.7, (k - 1) * 0.6, 0.15)
    for k in range(16):                 # 마지막 화음으로 올라가는 하프
        harp(22, 3 + k / 16, (57, 61, 64, 67, 69, 73, 76, 79, 81, 85, 88, 91, 93, 97, 100, 103)[k], 0.65, -0.6 + k * 0.08)
    swell(22, 2, 2, 1.0)
    timpani_roll(22, 2, 2, 45, 0.3, 1.0)

    # 마지막 마디: D장조로 크게 닫고 여운
    bar = 23
    cymbal(bar, 0, 1.2, 1.8)
    timpani(bar, 0, 38, 1.0)
    timpani_roll(bar, 1, 2.5, 38, 0.2, 0.6)
    timpani(bar, 3.5, 38, 1.0)
    cello(bar, 0, 4, 38, 1.0)
    cello(bar, 0, 4, 45, 0.7)
    for k, midi in enumerate((62, 66, 69)):
        strings(bar, 0, 4, midi + 12, 0.6, (k - 1) * 0.6, 0.05, 4500)
        strings(bar, 0, 4, midi, 0.6, (1 - k) * 0.5, 0.05)
        choir(bar, 0, 4, midi, 0.8, (k - 1) * 0.7, 0.1)
    for midi, pan in ((74, -0.2), (66, 0.25), (62, 0.0)):
        horn(bar, 0, 4, midi, 0.8, pan)
    flute(bar, 0, 4, 86, 0.6)
    bell(bar, 0, 74, 1.0, 0.0, 2.2)
    for k, midi in enumerate((86, 90, 93, 98)):
        bell(bar, 0.5 + k * 0.5, midi, 0.45, -0.5 + k * 0.33, 1.2)


# ───── 믹스 ─────
def echo(x, delay, feedback, repeats=4):
    """16비트 게임기풍 메아리: 돌아올수록 어두워진다."""
    out = x.copy()
    tap = x
    for _ in range(repeats):
        tap = m.filtered(np.roll(tap, delay, axis=0), 3800) * feedback
        tap[:delay] = 0
        out += tap[:, ::-1]
        tap = tap
    return out


def hall():
    """넓은 공간의 울림(좌우가 다른 잔향)."""
    n = int(SR * 2.2)
    t = m.seconds(n)
    ir = rng.standard_normal((n, 2)) * np.exp(-t / 0.55)[:, None]
    ir = m.filtered(m.filtered(ir, 5200), 220, 'highpass')
    ir[:int(SR * 0.018)] = 0
    return ir / np.sqrt((ir ** 2).sum(axis=0))


def mix():
    compose()
    for name, delay in (('flute', BEAT * 0.75), ('harp', BEAT * 0.75), ('bell', BEAT)):
        buses[name] = echo(buses[name], int(delay), 0.32)
    dry = sum(buses[name] * level for name, (level, _) in PARTS.items())
    send = sum(buses[name] * level * wet for name, (level, wet) in PARTS.items())
    ir = hall()
    wet = np.stack([fftconvolve(send[:, c], ir[:, c])[:LENGTH] for c in range(2)], axis=1)
    out = dry + wet * 0.8
    out = out + 0.5 * m.filtered(out, 3500, 'highpass')                  # 윗소리를 살짝 살린다
    out = m.filtered(m.filtered(out, 30, 'highpass'), 13500, order=4)   # 32kHz 게임기처럼 가장 높은 소리는 덜어낸다
    out[-int(SR * 1.5):] *= np.linspace(1, 0, int(SR * 1.5))[:, None] ** 2
    out = np.tanh(out * 0.7)
    return out / np.abs(out).max() * 10 ** (PEAK_DB / 20)


if __name__ == '__main__':
    result = mix()
    m.OUT.mkdir(exist_ok=True)
    wav, mp3 = m.OUT / 'intro-music.wav', m.OUT / 'intro-music.mp3'
    wavfile.write(wav, SR, (result * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-b:a', '112k', '-id3v2_version', '3',
                    '-metadata', f'title={TITLE}', '-metadata', f'artist={ARTIST}', str(mp3)], check=True)
    print(f'{wav.name} {len(result) / SR:.2f}초, {mp3.name} {mp3.stat().st_size // 1024}KB')
