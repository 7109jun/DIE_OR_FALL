#!/usr/bin/env python3
"""그림자왕 보스곡 "7109jun - Dark Boss fight": 8비트, 145BPM, D단조에 반음계 진행.

python3 tools/make_boss_music.py  ->  music/dark-boss-fight.mp3 (게임용), music/dark-boss-fight.wav
도입 8마디(봉인이 풀린다, 처음 한 번) + 반복 40마디. 반복 부분은 잔향까지 처음으로 넘겨 적는다.
MP3 끝에는 반복 부분의 처음 TAIL초를 덧붙인다. 게임에서는 처음부터 틀고, 반복 구간을
[도입 + 1초, 도입 + 반복 길이 + 1초]로 잡으면 MP3를 풀 때 몇십 ms가 밀려도 틈이 없다.
악기와 본곡 선율은 make_music.py의 것을 가져다 쓴다. numpy, scipy, ffmpeg가 필요하다.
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
BPM = 145
STEP = SR * 60 / BPM / 4
INTRO_BARS, LOOP_BARS = 8, 40
INTRO = int(round(INTRO_BARS * 16 * STEP))
LOOP = int(round(LOOP_BARS * 16 * STEP))
m.STEP = STEP

LEVELS = {'kick': 0.46, 'drum': 0.55, 'bass': 0.40, 'lead': 0.30, 'arp': 0.34, 'chord': 0.36, 'fx': 0.32,
          'choir': 0.60, 'bell': 0.45, 'box': 0.42, 'drone': 0.34, 'horror': 0.42}
DRIVE = 0.75
PEAK_DB = -1.5
TAIL = 2.0
TITLE, ARTIST = 'Dark Boss fight', '7109jun'

# ───── 화음: D단조 위에서 베이스가 반음씩 내려간다 ─────
m.CHORDS.update({
    'Dm/C#': (49, 53, 57), 'Dm/C': (48, 53, 57), 'Bo': (47, 50, 53), 'Bbmaj': (46, 50, 57),
    'A7b9': (49, 55, 58), 'Eb': (51, 55, 58), 'Ebm': (51, 54, 58), 'B': (47, 51, 54), 'Db': (49, 53, 56),
})
m.ROOT.update({
    'Dm/C#': 37, 'Dm/C': 36, 'Bo': 35, 'Bbmaj': 34, 'A7b9': 33, 'Eb': 39, 'Ebm': 39, 'B': 35, 'Db': 37,
})
LAMENT = ['Dm', 'Dm/C#', 'Dm/C', 'Bo', 'Bbmaj', 'A7b9', 'Eb', 'A7b9']
# 본곡 선율의 화음을 그대로 쓰고, 다음 네 마디는 통째로 반음 올린다
QUOTE = ['Dm', 'Dm', 'Bb', 'C', 'Ebm', 'Ebm', 'B', 'A7b9']

# ───── 선율: 본곡의 리듬과 윤곽을 낮추고 반음을 섞은 그림자왕의 주제 ─────
THEME = [
    [(0, 2, 62), (3, 2, 62), (6, 2, 65), (8, 4, 69), (12, 4, 68)],
    [(0, 2, 67), (3, 2, 65), (6, 6, 61), (12, 4, 62)],
    [(0, 2, 60), (3, 2, 65), (6, 2, 69), (8, 4, 72), (12, 4, 71)],
    [(0, 3, 65), (3, 3, 64), (6, 2, 62), (8, 8, 59)],
    [(0, 2, 58), (3, 2, 62), (6, 2, 65), (8, 4, 70), (12, 2, 69), (14, 2, 65)],
    [(0, 4, 70), (4, 4, 69), (8, 2, 67), (10, 2, 64), (12, 4, 61)],
    [(0, 2, 63), (3, 2, 67), (6, 2, 70), (8, 8, 75)],
    [(0, 2, 76), (2, 2, 75), (4, 2, 74), (6, 2, 73), (8, 4, 70), (12, 4, 69)],
]


def shifted(notes, semitones):
    return [(step, length, midi + semitones) for step, length, midi in notes]


# ───── 소름 담당 악기 ─────
def play(bus, start, wave, gain=1.0, pan=0.0):
    m.put(bus, int(start), wave, gain, pan)


def swell(n, attack, release):
    env = np.ones(n)
    a, r = min(n, int(attack * SR)), min(n, int(release * SR))
    env[:a] *= np.linspace(0, 1, a) ** 1.5
    env[n - r:] *= np.linspace(1, 0, r)
    return env


def heartbeat(bar, step, gain=1.0):
    """두 번 뛰는 낮은 심장 소리."""
    for delay, strength in ((0.0, 1.0), (0.2, 0.7)):
        n = int(SR * 0.3)
        t = m.seconds(n)
        body = np.sin(2 * np.pi * np.cumsum(46 + 50 * np.exp(-t / 0.03)) / SR) * np.exp(-t / 0.08)
        wave = np.tanh(body * 2.5) * m.envelope(n, 0.004, 1, 1, 0.05)
        play('horror', m.at(bar, step) + delay * SR, wave, gain * strength)


def drone(bar, bars, midi, gain=1.0, glide=0.0, attack=1.0, release=0.5):
    """살짝 어긋난 두 낮은 음이 울렁인다. glide는 끝까지 올라가는 반음 수."""
    n = int(bars * 16 * STEP)
    t = m.seconds(n)
    bend = 2 ** (glide * (t / t[-1]) ** 2 / 12)
    for side, detune in ((-0.6, 0.994), (0.6, 1.007)):
        f = m.hz(midi) * detune * bend
        wave = m.pulse(f, 0.5) * 0.45 + m.triangle(f * 0.5) * 0.7
        wave = m.filtered(wave, 420) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.9 * t + side))
        play('drone', m.at(bar), wave * swell(n, attack, release), gain, side)


def music_box(bar, step, midi, gain=1.0, cents=0.0, pan=0.0):
    """조율이 어긋난 오르골."""
    n = int(SR * 1.3)
    t = m.seconds(n)
    f = m.hz(midi) * 2 ** (cents / 1200) * (1 + 0.003 * np.sin(2 * np.pi * 3.1 * t))
    angle = 2 * np.pi * np.cumsum(f) / SR
    wave = np.sin(angle) * np.exp(-t / 0.42) + 0.35 * np.sin(angle * 3.01) * np.exp(-t / 0.14) \
        + 0.18 * np.sin(angle * 5.43) * np.exp(-t / 0.05)
    play('box', m.at(bar, step), m.crush(wave / 1.5, 7) * m.envelope(n, 0.001, 1, 1, 0.1), gain, pan)


def bell(bar, step, midi, gain=1.0, pan=0.0):
    """불길한 종: 단3도 배음이 섞인 큰 종."""
    n = int(SR * 2.4)
    t = m.seconds(n)
    wave = sum(a * np.sin(2 * np.pi * m.hz(midi) * r * t) * np.exp(-t / d)
               for r, a, d in ((0.5, 0.5, 1.2), (1.0, 1.0, 0.8), (1.19, 0.6, 0.6), (1.5, 0.3, 0.4),
                               (2.0, 0.45, 0.35), (2.74, 0.3, 0.2), (4.07, 0.18, 0.1)))
    play('bell', m.at(bar, step), m.crush(wave / 2.4, 7) * m.envelope(n, 0.001, 1, 1, 0.3), gain, pan)


def chain(bar, step, gain=1.0, pan=0.0):
    """쇠사슬이 끌리며 부딪힌다."""
    offset = 0.0
    for _ in range(int(m.rng.integers(5, 9))):
        n = int(SR * 0.16)
        t = m.seconds(n)
        base = m.rng.uniform(620, 1500)
        ring = sum(np.sin(2 * np.pi * base * r * t) for r in (1.0, 1.47, 2.09, 2.86, 4.18)) / 5
        grit = m.filtered(m.noise(n, 19000), 2500, 'highpass') * np.exp(-t / 0.006)
        wave = (ring * np.exp(-t / 0.035) + grit * 0.7) * m.envelope(n, 0.001, 1, 1, 0.02)
        play('horror', m.at(bar, step) + offset * SR, wave, gain * m.rng.uniform(0.4, 1.0),
             float(np.clip(pan + m.rng.uniform(-0.3, 0.3), -0.9, 0.9)))
        offset += m.rng.uniform(0.035, 0.11)


def crack(bar, step, gain=1.0):
    """봉인에 금이 가는 소리."""
    offset = 0.0
    for k in range(14):
        n = int(SR * 0.05)
        t = m.seconds(n)
        wave = m.filtered(m.noise(n, m.rng.uniform(5000, 20000)), 1200, 'highpass') * np.exp(-t / 0.007)
        play('horror', m.at(bar, step) + offset * SR, wave * m.envelope(n, 0.001, 1, 1, 0.01),
             gain * (0.4 + k / 20), float(m.rng.uniform(-0.8, 0.8)))
        offset += 0.09 * 0.86 ** k + m.rng.uniform(0, 0.012)


def roar(bar, step, length, gain=1.0):
    """깨어난 존재의 울부짖음: 으르렁거리는 낮은 파형을 입 모양 필터에 통과시킨다."""
    n = int(length * STEP)
    t = m.seconds(n)
    x = t / t[-1]
    for side, base in ((-0.45, 52.0), (0.45, 55.6)):
        f = base * (1 + 0.55 * np.sin(np.pi * np.clip(x * 1.15, 0, 1)) ** 2) * (1 + 0.05 * np.sin(2 * np.pi * 7.3 * t))
        saw = 2 * m.phase(f) - 1
        grit = m.noise(n, 3200)
        growl = 0.65 + 0.35 * np.sign(np.sin(2 * np.pi * np.cumsum(27 + 14 * x) / SR))
        source = (saw + grit * 0.6) * growl
        mouth = m.filtered(source, (280, 750), 'bandpass') * 1.4 + m.filtered(source, (900, 1500), 'bandpass') \
            + m.filtered(source, 220) * 0.9
        wave = m.crush(np.tanh(mouth * 2.6), 6)
        play('horror', m.at(bar, step), wave * swell(n, 0.25, 0.35), gain, side)


def whisper(bar, step, length, gain=1.0, pan=0.0):
    """알아들을 수 없는 속삭임."""
    n = int(length * STEP)
    syllables = m.rng.uniform(0, 1, int(n / SR * 9) + 3) ** 2
    shape = np.interp(m.seconds(n) * 9, np.arange(len(syllables)), syllables)
    air = m.noise(n, 15000)
    wave = m.filtered(air, (1700, 2600), 'bandpass') + m.filtered(air, (3600, 5200), 'bandpass') * 0.6
    wave *= shape * swell(n, 0.3, 0.3)
    index = np.linspace(0, 1, n)
    start = m.at(bar, step)
    m.put('horror', start, wave * (1 - index), gain, pan - 0.6)          # 귓가를 지나간다
    m.put('horror', start, wave * index, gain, pan + 0.6)


def reverse(bar, step, length, gain=1.0):
    """거꾸로 감긴 심벌: 빨려 들어가다 뚝 끊긴다."""
    n = int(length * STEP)
    x = np.linspace(0, 1, n)
    wave = m.filtered(m.noise(n, 24000), 2200, 'highpass') * x ** 3
    play('horror', m.at(bar, step), wave * m.envelope(n, 0.01, 1, 1, 0.004), gain)


def choir(bar, chord, bars=1, gain=1.0):
    """낮게 깔리는 성가대 흉내."""
    n = int(bars * 16 * STEP)
    t = m.seconds(n)
    for k, midi in enumerate(m.CHORDS[chord]):
        f = m.hz(midi + 12) * (1 + 0.007 * np.sin(2 * np.pi * (5.1 + k * 0.4) * t + k))
        saw = (2 * m.phase(f * 0.996) - 1) + (2 * m.phase(f * 1.005) - 1)
        voice = m.filtered(saw, (480, 880), 'bandpass') + m.filtered(saw, (950, 1350), 'bandpass') * 0.55
        play('choir', m.at(bar), voice * swell(n, 0.18, 0.2), gain / 2.2, (k - 1) * 0.65)


def whistle(bar, bars, midi, gain=1.0):
    """반음 부딪히는 높은 두 음. 신경을 긁는다."""
    n = int(bars * 16 * STEP)
    t = m.seconds(n)
    for side, note in ((-0.7, midi), (0.7, midi + 1)):
        f = m.hz(note) * (1 + 0.004 * np.sin(2 * np.pi * 4.4 * t + side * 3))
        wave = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.7 * t + side))
        play('horror', m.at(bar), wave * swell(n, 1.2, 0.6), gain * 0.28, side)


# ───── 연주 부품 ─────
def bass(bar, step, length, midi, cutoff=1500, gain=1.0):
    """본곡의 베이스와 같은 음색. 반음으로 내려갈 때 옥타브가 튀지 않게 한다."""
    n = int(length * STEP)
    f = np.full(n, m.hz(midi))
    wave = m.pulse(f, 0.5) * 0.6 + m.pulse(f * 1.008, 0.25) * 0.4
    wave = np.tanh(m.filtered(wave, cutoff) * 2.4)
    wave = wave * 0.7 + m.triangle(f) * 0.55
    m.put('bass', m.at(bar, step), wave * m.envelope(n, 0.003, 0.09, 0.65, 0.02), gain)


def driving_bass(bar, chord, gain=1.0):
    root = m.ROOT[chord]
    for step, octave in ((1, 0), (2, 0), (3, 12), (5, 0), (6, 12), (7, 0), (9, 0), (10, 0), (11, 12), (13, 0), (14, 12), (15, 1)):
        bass(bar, step, 0.95, root + octave, 2000, gain)          # 마지막 칸은 반음 위에서 끌어내린다


def ostinato(bar, chord, gain=1.0, cutoff=7000):
    """근음 주위를 반음으로 맴도는 16분음표."""
    root, third, fifth = m.CHORDS[chord]
    top = root + 24
    order = [top, top - 1, top, fifth + 12, top, top + 1, top, third + 12]
    for step in range(16):
        n = int(STEP * 0.85)
        wave = m.pulse(np.full(n, m.hz(order[step % 8])), 0.125) * m.envelope(n, 0.001, 0.03, 0.2, 0.008)
        m.put('arp', m.at(bar, step), m.filtered(wave, cutoff), gain, 0.6 if step % 2 else -0.6)


def tom(bar, step, midi, gain=1.0, pan=0.0):
    n = int(SR * 0.24)
    t = m.seconds(n)
    f = m.hz(midi) * (1 + 0.8 * np.exp(-t / 0.025))
    wave = m.triangle(f) * np.exp(-t / 0.09) + m.noise(n, 5000) * np.exp(-t / 0.012) * 0.4
    m.put('drum', m.at(bar, step), wave * m.envelope(n, 0.001, 1, 1, 0.03), gain, pan)


def fill(bar):
    for k, midi in enumerate([57, 56, 53, 52, 50, 49, 45, 44]):        # 반음으로 굴러떨어지는 탐
        tom(bar, 8 + k, midi, 0.8, 0.6 - k * 0.17)
    m.snare(bar, 12, 0.7)
    m.snare(bar, 14, 0.8)


def heavy_half(bar, busy=False):
    """반 박자로 내리찍는 드럼."""
    for step, gain in ((0, 1.0), (3, 0.7), (10, 0.85)):
        m.kick(bar, step, hard=True, gain=gain)
    if busy:
        m.kick(bar, 11, hard=True, gain=0.65)
    m.snare(bar, 8, 1.15)
    m.clap(bar, 8, 1.2)
    tom(bar, 8, 38, 0.9)
    for step in range(0, 16, 1 if busy else 2):
        m.hat(bar, step, step in (6, 14), 0.75 if step % 4 == 2 else 0.4, 0.35 if step % 4 else -0.2)
    if busy and bar % 2:
        m.snare(bar, 15, 0.35, -0.3)


def double_drive(bar, gallop=False):
    for step in (0, 4, 8, 12):
        m.kick(bar, step, hard=True)
    if gallop:
        for step in (7, 14, 15):
            m.kick(bar, step, hard=True, gain=0.65)
    for step in (4, 12):
        m.clap(bar, step, 1.15)
        m.snare(bar, step, 0.7)
    for step in range(16):
        m.hat(bar, step, step % 4 == 2, 0.9 if step % 4 == 2 else 0.4, 0.3 if step % 2 else -0.15)


# ───── 도입: 봉인이 풀린다 (처음 한 번) ─────
def compose_intro():
    drone(0, 4, 26 + 12, 0.8, attack=3.0)
    whistle(1, 3, 86, 0.6)
    # 시계가 점점 느려지다 멎는다
    for k, step in enumerate([0, 4, 8, 13, 19, 27, 38]):
        m.tick(0, step, k % 2 == 0, 1.9 - k * 0.12)
    # 오르골이 본곡의 선율을 느리게, 점점 더 어긋나게 연주한다
    for k, (step, _, midi) in enumerate(m.HOOK[0] + m.HOOK[1]):
        part = 0 if k < len(m.HOOK[0]) else 1
        music_box(1 + part * 2, step * 2, midi if k < 9 else midi - 1, 0.95, -k * 7, 0.35 if k % 2 else -0.35)
    for bar, steps in ((2, (0,)), (3, (0,)), (4, (0, 8)), (5, (0, 8)), (6, (0, 4, 8, 12))):
        for step in steps:
            heartbeat(bar, step, 0.7 + bar * 0.07)
    whisper(3, 4, 20, 0.5)
    # 쇠사슬, 금 가는 소리, 반음씩 쌓이는 저음
    chain(4, 0, 0.8, -0.5)
    chain(5, 2, 0.9, 0.5)
    chain(5, 10, 1.0, -0.2)
    crack(4, 10, 0.8)
    crack(5, 8, 1.0)
    for k, midi in enumerate([38, 39, 40, 41]):
        drone(4 + k * 0.5, 4 - k * 0.5 - 0.25, midi, 0.45, glide=1.0, attack=0.4, release=0.05)
    reverse(5, 0, 16, 0.7)
    # 깨어난다
    roar(6, 0, 27, 1.0)
    m.impact(6, 0.8)
    for k in range(16):
        m.snare(6, k, 0.2 + k * 0.025)
    for k in range(20):
        m.snare(7, k * 0.5, 0.55 + k * 0.02, 0.3 if k % 2 else -0.3)
    reverse(7, 6, 6, 0.9)          # 마지막 네 칸은 숨을 멈춘 듯 비운다


# ───── 반복 40마디 ─────
def compose_loop():
    # 0-7 깨어남: 반 박자의 무거운 드럼, 반음씩 내려가는 베이스, 낮은 주제
    # 8-15 다가옴: 반음을 맴도는 아르페지오, 종, 성가대
    m.impact(0, 1.0)
    for bar in range(16):
        k = bar % 8
        chord = LAMENT[k]
        later = bar >= 8
        if k == 0:
            m.crash(bar, 0.9)
        heavy_half(bar, busy=later)
        bass(bar, 0, 5.5, m.ROOT[chord], 900)
        bass(bar, 6, 1.8, m.ROOT[chord], 900, 0.9)
        bass(bar, 10, 3.8, m.ROOT[chord] + 12, 1300, 0.8)
        bass(bar, 14, 1.8, m.ROOT[chord] + 1, 1300, 0.8)
        m.melody(bar, THEME[k], gain=1.0, duty=0.5, octave=True)
        choir(bar, chord, gain=0.75 if later else 0.45)
        if later:
            ostinato(bar, chord, 0.7, 4500)
            if k % 2 == 0:
                bell(bar, 0, m.ROOT[chord] + 36, 0.8, 0.3 if k % 4 else -0.3)
        if k == 7:
            fill(bar)
    whistle(4, 4, 85, 0.5)
    chain(7, 12, 0.6, 0.6)
    roar(15, 8, 8, 0.45)

    # 16-23 추격: 박자가 두 배로, 본곡의 선율. 뒤 네 마디는 반음 위로 밀려 올라간다
    m.impact(16, 0.7)
    for bar in range(16, 24):
        k = bar - 16
        chord = QUOTE[k]
        if k % 4 == 0:
            m.crash(bar, 0.85)
        double_drive(bar)
        driving_bass(bar, chord)
        if k < 7:
            m.melody(bar, shifted(m.HOOK[k % 4], 1 if k >= 4 else 0), gain=1.05, octave=True)
        else:
            m.melody(bar, THEME[7], gain=1.05, octave=True)
            fill(bar)
        for step in (0, 6, 10):
            m.stab(bar, step, chord, gain=0.75)
        if k >= 4:
            choir(bar, chord, gain=0.55)

    # 24-27 정적: 심장 소리와 오르골. 그가 보고 있다
    m.impact(24, 0.9)
    drone(24, 4, 38, 0.8, attack=0.05)
    drone(26, 2, 39, 0.5, attack=1.5)
    whistle(24, 4, 87, 0.8)
    for bar in range(24, 28):
        heartbeat(bar, 0, 1.0)
        if bar >= 26:
            heartbeat(bar, 8, 1.0)
    for part, bar in enumerate((24, 26)):
        for k, (step, _, midi) in enumerate(m.HOOK[part]):
            music_box(bar, step * 2, midi - (1 if part and k >= 2 else 0), 1.0, -18 * part - k * 4, 0.4 if k % 2 else -0.4)
    choir(26, 'Eb', 1, 0.5)
    choir(27, 'A7b9', 1, 0.7)
    whisper(24, 8, 24, 0.75, 0.2)
    whisper(26, 0, 20, 0.6, -0.2)
    chain(25, 8, 0.6, -0.6)
    crack(27, 0, 0.7)
    reverse(27, 8, 8, 0.8)

    # 28-31 조여 옴: 베이스가 A에서 E까지 반음씩 올라간다
    climb = [33, 34, 35, 36, 37, 38, 39, 40]
    for i, root in enumerate(climb):
        bar, half = 28 + i // 2, (i % 2) * 8
        every = 2 if i < 4 else 1
        for step in range(0, 8, every):
            bass(bar, half + step, every * 0.9, root + (12 if step % 4 == 2 else 0), 500 + i * 220, 0.9)
        for step in range(8):
            note = root + 36 + (0, 1, 0, 7)[step % 4]
            n = int(STEP * 0.85)
            wave = m.pulse(np.full(n, m.hz(note)), 0.125) * m.envelope(n, 0.001, 0.03, 0.25, 0.008)
            m.put('arp', m.at(bar, half + step), wave, 0.45 + i * 0.06, 0.5 if step % 2 else -0.5)
        for step in (0, 4):
            if not (bar == 31 and half == 8):
                m.kick(bar, half + step, gain=0.75)
    for step in range(0, 16, 4):
        m.snare(29, step + 2, 0.4)
    for step in range(0, 16, 2):
        m.snare(30, step, 0.35 + step * 0.02)
    m.roll(31)
    m.riser(28, 4, 0.9)

    # 32-39 그림자왕: 처음의 진행을 두 배의 박자와 본곡의 몰아치는 리듬으로
    m.impact(32, 1.0)
    roar(32, 0, 20, 0.6)
    for bar in range(32, 40):
        k = bar - 32
        chord = LAMENT[k]
        if k % 4 == 0:
            m.crash(bar, 1.0)
        double_drive(bar, gallop=True)
        driving_bass(bar, chord, 1.05)
        m.melody(bar, shifted(THEME[k], 12), gain=1.1, octave=True)
        ostinato(bar, chord, 0.75)
        choir(bar, chord, gain=0.8)
        for step in (0, 3, 6, 10, 12):          # 본곡의 가장 센 구간과 같은 리듬
            m.stab(bar, step, chord, gain=0.7)
        if k % 2 == 0:
            bell(bar, 0, m.ROOT[chord] + 36, 0.7)
        if k == 7:
            fill(bar)
    for step in range(0, 16, 4):          # 끝에서 다시 시계 소리가 스친다
        m.tick(39, step, step % 8 == 0, 0.9)
    reverse(39, 8, 8, 0.7)


# ───── 믹스 ─────
def render(length, compose):
    m.LENGTH = length
    m.buses = {name: np.zeros((length, 2)) for name in LEVELS}
    m.kicks, m.kick_hits = [], []
    compose()
    m.render_kicks()
    m.buses['lead'] = m.echo(m.buses['lead'], 3, 0.26)
    m.buses['arp'] = m.echo(m.buses['arp'], 3, 0.3)
    m.buses['box'] = m.echo(m.buses['box'], 6, 0.45, 5)
    m.buses['bell'] = m.echo(m.buses['bell'], 6, 0.3)
    pump, soft = m.sidechain(0.75, 0.09), m.sidechain(0.4, 0.09)
    for name in ('bass', 'chord', 'arp', 'choir', 'drone'):
        m.buses[name] *= pump
    for name in ('lead', 'fx', 'bell', 'horror'):
        m.buses[name] *= soft
    m.buses['lead'] = m.circular(m.buses['lead'], lambda x: m.filtered(x, 10500))
    out = sum(m.buses[name] * level for name, level in LEVELS.items())
    return m.circular(out, lambda x: m.filtered(x, 32, 'highpass'))


def build():
    tail = SR * 6
    intro = render(INTRO + tail, compose_intro)[:INTRO]
    intro[-400:] *= np.linspace(1, 0, 400)[:, None]
    loop = render(LOOP, compose_loop)
    intro, loop = np.tanh(intro * DRIVE), np.tanh(loop * DRIVE)
    intro[-100:] += np.linspace(0, 1, 100)[:, None] ** 2 * loop[0]      # 처음 넘어갈 때 튀지 않게 잇는다
    gain = 10 ** (PEAK_DB / 20) / np.abs(loop).max()
    return np.concatenate([intro, loop]) * gain


if __name__ == '__main__':
    result = build()
    assert np.abs(result).max() < 1, '도입이 반복 부분보다 크다'
    m.OUT.mkdir(exist_ok=True)
    wav, mp3 = m.OUT / 'dark-boss-fight.wav', m.OUT / 'dark-boss-fight.mp3'
    pcm = (result * 32767).astype(np.int16)
    wavfile.write(wav, SR, pcm)
    extended = np.concatenate([pcm, pcm[INTRO:INTRO + int(TAIL * SR)]])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0',
                    '-b:a', '160k', '-id3v2_version', '3', '-metadata', f'title={TITLE}', '-metadata', f'artist={ARTIST}',
                    str(mp3)], input=extended.tobytes(), check=True)
    print(f'{wav.name} {len(result) / SR:.2f}초 (도입 {INTRO / SR:.4f} + 반복 {LOOP / SR:.4f}), {mp3.name} {mp3.stat().st_size // 1024}KB')
