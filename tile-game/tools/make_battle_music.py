#!/usr/bin/env python3
"""전투곡 세 곡: 엘리트전, 일반 보스곡, 후반부 곡. 모두 8비트 음색, 32마디를 반복한다.

python3 tools/make_battle_music.py          세 곡 모두
python3 tools/make_battle_music.py elite    한 곡만 (elite, boss, late, ready)

  elite  "7109jun - Elite Hunt"   140BPM, A단조(프리지안 느낌), 쫓기는 8분음표 베이스
  boss   "7109jun - Boss fight"   130BPM, E단조, 묵직한 하프타임 킥과 갤럽
  late   "7109jun - Last Shadows" 132BPM, D단조(b2), 본곡을 어둡게 변주, 4분 킥과 떨리는 아르페지오
  ready  "7109jun - combat ready" 120BPM, C단조, 장비를 살피는 동안 나오는 곡. 행진하는 스네어와 또렷한 아르페지오

MP3는 본곡처럼 앞뒤에 HEAD초씩 곡의 끝과 처음을 덧붙이고, 게임은 그 안쪽만 반복한다.
용량 때문에 96kbps로 만든다. 악기의 바탕은 make_music.py의 것을 쓴다. numpy, scipy, ffmpeg가 필요하다.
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
BARS = 32
ARTIST = '7109jun'
PEAK_DB = -2.5
state = {}


def at(bar, step):
    return m.at(bar, step)


def put(bus, bar, step, wave, gain=1.0, pan=0.0, delay=0.0):
    m.put(bus, at(bar, step) + int(delay * SR), wave, gain, pan)


# ───── 악기 ─────
def lead(bar, step, length, midi, gain=1.0, duty=0.25, bus='lead', pan=0.0, cutoff=4500):
    n = int(length * m.STEP * 0.94)
    t = m.seconds(n)
    vibrato = 1 + 0.004 * np.sin(2 * np.pi * 6 * t) * np.clip((t - 0.15) / 0.2, 0, 1)
    f = m.hz(midi) * vibrato
    wave = m.filtered(m.pulse(f, duty), cutoff) * 0.8 + m.triangle(f) * 0.35
    put(bus, bar, step, wave * m.envelope(n, 0.004, 0.2, 0.62, 0.05), gain, pan)


def bass(bar, step, length, midi, gain=1.0, cutoff=1100):
    n = int(length * m.STEP * 0.9)
    f = np.full(n, m.hz(midi))
    wave = m.filtered(m.pulse(f, 0.5), cutoff) * 0.6 + m.triangle(f) * 0.6
    put('bass', bar, step, np.tanh(wave * 1.6) * m.envelope(n, 0.004, 0.18, 0.6, 0.03), gain)


def arp(bar, step, midi, gain=1.0, pan=0.0, length=1.6, duty=0.125):
    n = int(m.STEP * length)
    wave = m.filtered(m.pulse(np.full(n, m.hz(midi)), duty), 3600) * m.envelope(n, 0.003, 0.07, 0.1, 0.03)
    put('arp', bar, step, wave, gain, pan)


def pad(bar, bars, chord, gain=1.0):
    n = int(bars * 16 * m.STEP)
    t = m.seconds(n)
    swell = np.minimum(t / 1.2, 1) * np.minimum((n / SR - t) / 0.8, 1)
    for k, midi in enumerate(chord):
        wave = m.triangle(np.full(n, m.hz(midi))) * 0.6 + m.filtered(m.pulse(np.full(n, m.hz(midi) * 1.004), 0.5), 1200) * 0.25
        put('pad', bar, 0, wave * swell, gain, (k - 1) * 0.45)


def kick(bar, step, gain=1.0, deep=False):
    n = int(SR * (0.3 if deep else 0.2))
    t = m.seconds(n)
    freq = 42 + 160 * np.exp(-t / 0.02) + 40 * np.exp(-t / 0.08)
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t / (0.16 if deep else 0.09))
    wave = np.tanh(body * 3.6) / np.tanh(3.6)
    wave[:120] += m.noise(120, 9000) * np.linspace(0.4, 0, 120)
    put('kick', bar, step, m.crush(wave, 7) * m.envelope(n, 0.001, 1, 1, 0.04), gain)
    state['kicks'].append(at(bar, step))


def snare(bar, step, gain=1.0, pan=0.0):
    n = int(SR * 0.2)
    t = m.seconds(n)
    hiss = m.filtered(m.noise(n, 14000), 900, 'highpass') * np.exp(-t / 0.07)
    tone = m.pulse(180 + 120 * np.exp(-t / 0.02)) * np.exp(-t / 0.04)
    put('drum', bar, step, (hiss * 0.85 + tone * 0.4) * m.envelope(n, 0.001, 1, 1, 0.02), gain, pan)


def hat(bar, step, gain=1.0, open_=False, pan=0.25):
    n = int(SR * (0.15 if open_ else 0.045))
    wave = m.filtered(m.noise(n, SR), 7000, 'highpass') * np.exp(-m.seconds(n) / (0.05 if open_ else 0.011))
    put('drum', bar, step, wave * m.envelope(n, 0.001, 1, 1, 0.01), gain * 0.55, pan)


def crash(bar, gain=1.0):
    n = int(SR * 1.3)
    t = m.seconds(n)
    wave = m.filtered(m.noise(n, SR), 3500, 'highpass') * np.exp(-t / 0.45)
    put('drum', bar, 0, wave * m.envelope(n, 0.002, 1, 1, 0.2), gain * 0.5, -0.1)


def tom(bar, step, midi, gain=1.0, pan=0.0):
    n = int(SR * 0.24)
    t = m.seconds(n)
    wave = np.sin(2 * np.pi * np.cumsum(m.hz(midi) * (1 + 0.6 * np.exp(-t / 0.04))) / SR) * np.exp(-t / 0.12)
    put('drum', bar, step, wave * m.envelope(n, 0.001, 1, 1, 0.03), gain * 0.7, pan)


def riser(bar, bars, gain=1.0):
    n = int(bars * 16 * m.STEP)
    t = m.seconds(n)
    sweep = m.filtered(m.noise(n, SR), 2500, 'highpass') * (t / t[-1]) ** 2
    put('fx', bar, 0, sweep * 0.5, gain)


def fill(bar, notes=(62, 60, 57, 55)):
    for i, midi in enumerate(notes):
        tom(bar, 12 + i, midi, 0.9, -0.4 + i * 0.26)


# ───── 공통 ─────
def note(root, interval):
    return root + interval


def build_track(spec):
    """spec: 곡 정보와 compose 함수. 반환: 믹스된 스테레오 배열."""
    m.STEP = SR * 60 / spec['bpm'] / 4
    m.LENGTH = int(round(BARS * 16 * m.STEP))
    m.buses = {name: np.zeros((m.LENGTH, 2)) for name in spec['levels']}
    state['kicks'] = []
    m.rng = np.random.default_rng(spec['seed'])
    spec['compose']()
    for name, (steps, fb) in spec.get('echo', {}).items():
        m.buses[name] = m.echo(m.buses[name], steps, fb)
    out = sum(m.buses[name] * level for name, level in spec['levels'].items())
    out = m.circular(out, lambda x: m.filtered(x, 40, 'highpass'))
    out = m.circular(out, lambda x: m.filtered(x, 10000))
    # 킥에 맞춰 다른 소리를 살짝 눌러 준다
    duck = np.ones(m.LENGTH)
    shape = 1 - spec.get('duck', 0.25) * np.exp(-m.seconds(int(SR * 0.3)) / 0.09)
    for k in state['kicks']:
        idx = (k + np.arange(len(shape))) % m.LENGTH
        duck[idx] = np.minimum(duck[idx], shape)
    out = out * duck[:, None]
    out = np.tanh(out * spec.get('drive', 0.85))
    return out / np.abs(out).max() * 10 ** (PEAK_DB / 20)


def write(spec, result):
    wav, mp3 = m.OUT / f"{spec['file']}.wav", m.OUT / f"{spec['file']}.mp3"
    pcm = (result * 32767).astype(np.int16)
    wavfile.write(wav, SR, pcm)
    pad_n = int(m.HEAD * SR)
    looped = np.concatenate([pcm[-pad_n:], pcm, pcm[:pad_n]])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0',
                    '-b:a', '96k', '-id3v2_version', '3', '-metadata', f"title={spec['title']}", '-metadata', f'artist={ARTIST}',
                    str(mp3)], input=looped.tobytes(), check=True)
    print(f"{wav.name} {len(result) / SR:.2f}초 (loop {m.HEAD:.0f}~{m.HEAD + len(result) / SR:.4f}), {mp3.name} {mp3.stat().st_size // 1024}KB")


# ───── 1. 엘리트전: A단조, 140BPM ─────
# 4마디 진행: Am - F - G - E(도미넌트)  / 후반은 Am - Bb - G - E
ELITE_CHORDS = [('Am', 33, (57, 60, 64)), ('F', 29, (53, 57, 60)), ('G', 31, (55, 59, 62)), ('E', 40, (56, 59, 64))]
ELITE_ALT = [('Am', 33, (57, 60, 64)), ('Bb', 34, (58, 62, 65)), ('G', 31, (55, 59, 62)), ('E', 40, (56, 59, 64))]
ELITE_RIFF = [  # 4마디 선율: (칸, 길이, 음)
    [(0, 2, 81), (2, 2, 81), (4, 2, 84), (6, 2, 83), (8, 4, 81), (12, 2, 79), (14, 2, 81)],
    [(0, 2, 77), (2, 2, 77), (4, 2, 81), (6, 2, 79), (8, 4, 77), (12, 4, 76)],
    [(0, 2, 79), (2, 2, 79), (4, 2, 83), (6, 2, 81), (8, 4, 79), (12, 2, 78), (14, 2, 79)],
    [(0, 4, 80), (4, 2, 83), (6, 2, 80), (8, 4, 76), (12, 2, 80), (14, 2, 83)],
]


def compose_elite():
    for bar in range(BARS):
        sec, k = divmod(bar, 4)              # 8섹션: 0 도입, 1~2 리프, 3 간주, 4~5 리프(화음), 6 절정, 7 마무리
        prog = ELITE_ALT if sec in (3, 7) else ELITE_CHORDS
        name, root, chord = prog[k]
        busy = sec >= 1
        # 베이스: 쫓기는 8분음표
        for s in range(0, 16, 2):
            bass(bar, s, 2, root + (12 if s in (6, 14) and busy else 0), 0.9 if s % 4 == 0 else 0.6)
        # 드럼
        for s in (0, 4, 8, 12):
            kick(bar, s, 1.0 if s % 8 == 0 else 0.7)
        if busy and k % 2 == 1:
            kick(bar, 10, 0.6)
        for s in (4, 12):
            snare(bar, s, 0.9)
        for s in range(0, 16, 2):
            hat(bar, s, 0.8 if s % 4 == 2 else 0.45, open_=(busy and s == 14))
        if sec >= 2:
            for s in (1, 3, 5, 7, 9, 11, 13, 15):
                hat(bar, s, 0.25)
        # 선율
        if sec in (1, 2, 4, 5, 6):
            for s, length, midi in ELITE_RIFF[k]:
                lead(bar, s, length, midi, 1.0, 0.25)
                if sec >= 4:
                    lead(bar, s, length, midi - 4 if k != 3 else midi - 3, 0.7, 0.125, 'harmony', 0.4)
        if sec == 3:                         # 간주: 아르페지오만
            pass
        if sec in (0, 3, 7) or sec >= 4:
            tones = list(chord) + [chord[0] + 12]
            for i in range(16):
                arp(bar, i, tones[[0, 1, 2, 3, 2, 1, 2, 3][i % 8] if sec != 7 else [0, 2, 1, 3][i % 4]] + 12, 0.7 if i % 4 == 0 else 0.45, 0.5 if i % 2 else -0.5, 1.2)
        if sec in (0, 3, 7):
            pad(bar, 1, chord, 0.7)
        if k == 0 and sec > 0:
            crash(bar, 0.9)
        if k == 3 and sec in (0, 2, 5, 6):
            fill(bar, (69, 67, 64, 62))
        if sec == 7 and k == 3:
            riser(bar - 3, 4, 0.8)


# ───── 2. 일반 보스곡: E단조, 130BPM ─────
BOSS_CHORDS = [('Em', 40, (52, 55, 59)), ('C', 36, (52, 55, 60)), ('D', 38, (54, 57, 62)), ('B', 35, (51, 54, 59))]
BOSS_ALT = [('Em', 40, (52, 55, 59)), ('Am', 33, (52, 57, 60)), ('Bb', 34, (53, 58, 62)), ('B', 35, (51, 54, 59))]
BOSS_THEME = [
    [(0, 6, 76), (6, 2, 79), (8, 4, 83), (12, 4, 81)],
    [(0, 6, 79), (6, 2, 76), (8, 4, 84), (12, 4, 83)],
    [(0, 6, 78), (6, 2, 81), (8, 4, 86), (12, 4, 85)],
    [(0, 4, 83), (4, 4, 82), (8, 4, 80), (12, 4, 83)],
]


def compose_boss():
    for bar in range(BARS):
        sec, k = divmod(bar, 4)              # 0 도입(드론), 1~2 주제, 3 브레이크, 4~5 주제(갤럽), 6 절정, 7 되풀이
        prog = BOSS_ALT if sec in (3, 7) else BOSS_CHORDS
        name, root, chord = prog[k]
        heavy = sec >= 1 and sec != 3
        # 베이스: 긴 근음 + 갤럽
        if sec in (0, 3):
            bass(bar, 0, 16, root, 0.9, 700)
        else:
            gallop = sec >= 4
            for s in (0, 3, 4, 8, 11, 12) if gallop else (0, 6, 8, 14):
                bass(bar, s, 2 if gallop else 4, root + (12 if s in (6, 14) else 0), 0.9, 900)
        # 드럼: 하프타임
        if heavy:
            kick(bar, 0, 1.0, deep=True)
            kick(bar, 6, 0.8)
            kick(bar, 10, 0.9, deep=True)
            if sec >= 4:
                kick(bar, 3, 0.6)
                kick(bar, 14, 0.7)
            snare(bar, 8, 1.0)
            for s in range(0, 16, 2):
                hat(bar, s, 0.55 if s % 4 == 0 else 0.3)
        elif sec == 3:
            for s in (0, 8):
                tom(bar, s, 45, 1.0)
        # 주제
        if sec in (1, 2, 4, 5, 6):
            for s, length, midi in BOSS_THEME[k]:
                lead(bar, s, length, midi, 1.0, 0.5 if sec < 4 else 0.25, cutoff=3800)
                if sec >= 5:
                    lead(bar, s, length, midi - 12, 0.8, 0.25, 'harmony', -0.35)
        if sec in (0, 3, 7):
            pad(bar, 1, chord, 0.9)
            for i, midi in enumerate((chord[2] + 12, chord[1] + 12, chord[0] + 24, chord[1] + 12)):
                arp(bar, 4 * i, midi, 0.55, -0.4 + i * 0.27, 3.5, 0.25)
        if sec in (2, 5, 6) and k % 2 == 0:
            for i, midi in enumerate((chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[1] + 12)):
                for j in range(2):
                    arp(bar, 8 + i * 2 + j, midi, 0.4, 0.4 if j else -0.4, 1.2)
        if k == 0 and sec > 0:
            crash(bar, 1.0)
        if k == 3 and sec in (2, 5, 6):
            fill(bar, (62, 59, 55, 52))
        if sec == 3 and k == 3:
            riser(bar - 3, 4, 1.0)


# ───── 3. 후반부 곡: D단조(b2), 132BPM ─────
LATE_CHORDS = [('Dm', 38, (50, 57, 62)), ('Eb', 39, (51, 58, 63)), ('Bb', 34, (53, 58, 62)), ('A', 33, (49, 56, 61))]
LATE_ALT = [('Dm', 38, (50, 57, 62)), ('Gm', 43, (50, 55, 62)), ('Eb', 39, (51, 58, 63)), ('A', 33, (49, 56, 61))]
LATE_THEME = [
    [(0, 4, 74), (4, 2, 77), (6, 2, 76), (8, 8, 74)],
    [(0, 4, 75), (4, 2, 79), (6, 2, 77), (8, 8, 75)],
    [(0, 4, 77), (4, 2, 82), (6, 2, 81), (8, 4, 79), (12, 4, 77)],
    [(0, 4, 76), (4, 4, 73), (8, 4, 76), (12, 4, 80)],
]


def compose_late():
    for bar in range(BARS):
        sec, k = divmod(bar, 4)              # 0 도입, 1~2 주제, 3 브레이크, 4~5 주제, 6 절정, 7 잔향
        prog = LATE_ALT if sec in (3, 7) else LATE_CHORDS
        name, root, chord = prog[k]
        driving = sec >= 1 and sec != 3
        # 베이스: 16분음표 펄스
        for s in range(16):
            if sec in (0, 3, 7) and s % 4:
                continue
            bass(bar, s, 1, root + (12 if s % 8 == 6 else 0), 0.75 if s % 4 == 0 else 0.45, 800)
        # 드럼: 4분 킥
        if driving or sec == 7:
            for s in (0, 4, 8, 12):
                kick(bar, s, 1.0 if s % 8 == 0 else 0.8)
            for s in (4, 12):
                snare(bar, s, 0.85)
            for s in range(2, 16, 4):
                hat(bar, s, 0.7, open_=True)
            if sec >= 4:
                for s in range(1, 16, 2):
                    hat(bar, s, 0.28)
        # 떨리는 아르페지오 (프리지안의 b2가 드러나게)
        pattern = [0, 1, 2, 1] if sec % 2 == 0 else [2, 1, 0, 1]
        for i in range(16):
            tone = chord[pattern[i % 4]] + (24 if i % 8 >= 4 else 12)
            arp(bar, i, tone, 0.55 if i % 4 == 0 else 0.34, 0.6 if i % 2 else -0.6, 1.3)
        # 주제
        if sec in (1, 2, 4, 5, 6):
            for s, length, midi in LATE_THEME[k]:
                lead(bar, s, length, midi, 1.0, 0.25, cutoff=4200)
                if sec >= 5:
                    lead(bar, s, length, midi + 7, 0.55, 0.125, 'harmony', 0.4)
        pad(bar, 1, chord, 1.0 if sec in (0, 3, 7) else 0.6)
        if k == 0 and sec > 0:
            crash(bar, 0.9)
        if k == 3 and sec in (2, 5, 6):
            fill(bar, (62, 61, 57, 55))
        if sec == 6 and k == 3:
            riser(bar - 3, 4, 0.9)


# ───── 4. 장비 곡 "combat ready": C단조, 120BPM ─────
READY_CHORDS = [('Cm', 36, (51, 55, 60)), ('Ab', 32, (51, 56, 60)), ('Eb', 39, (51, 55, 58)), ('Bb', 34, (50, 53, 58))]
READY_ALT = [('Cm', 36, (51, 55, 60)), ('Fm', 29, (53, 56, 60)), ('Gm', 31, (55, 58, 62)), ('G', 31, (55, 59, 62))]
READY_THEME = [
    [(0, 2, 72), (2, 2, 75), (4, 4, 79), (8, 2, 77), (10, 2, 75), (12, 4, 72)],
    [(0, 2, 72), (2, 2, 75), (4, 4, 80), (8, 2, 79), (10, 2, 75), (12, 4, 72)],
    [(0, 2, 70), (2, 2, 74), (4, 4, 79), (8, 2, 77), (10, 2, 74), (12, 4, 70)],
    [(0, 4, 74), (4, 2, 72), (6, 2, 70), (8, 4, 74), (12, 4, 77)],
]


def compose_ready(bar_range=range(BARS)):
    for bar in bar_range:
        sec, k = divmod(bar, 4)              # 0 도입(행진 스네어), 1~2 주제, 3 브레이크, 4~5 주제(화음), 6 절정, 7 마무리
        prog = READY_ALT if sec in (3, 7) else READY_CHORDS
        name, root, chord = prog[k]
        busy = sec in (1, 2, 4, 5, 6)
        # 베이스: 8분음표 근음, 절정에서는 옥타브 도약
        for s in range(0, 16, 2):
            if sec in (0, 3) and s % 4:
                continue
            bass(bar, s, 2, root + (12 if sec >= 4 and s in (6, 14) else 0), 0.85 if s % 4 == 0 else 0.55, 950)
        # 드럼
        if busy or sec == 7:
            for s in (0, 8):
                kick(bar, s, 1.0)
            if sec >= 4:
                kick(bar, 6, 0.6)
                kick(bar, 14, 0.7)
            for s in (4, 12):
                snare(bar, s, 0.85)
            for s in range(0, 16, 2):
                hat(bar, s, 0.6 if s % 4 == 0 else 0.35, open_=(s == 14 and k % 2 == 1))
        elif sec == 0:                       # 행진하는 스네어
            for s in (0, 3, 4, 8, 10, 12, 14):
                snare(bar, s, 0.45 if s % 4 else 0.6)
            kick(bar, 0, 0.8)
            kick(bar, 8, 0.7)
        elif sec == 3:                       # 브레이크: 톰만
            for s, midi in ((0, 50), (6, 48), (8, 50), (14, 53)):
                tom(bar, s, midi, 0.8, -0.3 + 0.1 * s % 0.6)
        # 주제
        if busy:
            for s, length, midi in READY_THEME[k]:
                lead(bar, s, length, midi, 1.0, 0.25 if sec < 4 else 0.125, cutoff=4200)
                if sec >= 4:
                    lead(bar, s, length, midi - 4 if name not in ('Cm', 'G') else midi - 3, 0.6, 0.5, 'harmony', 0.4)
        # 아르페지오: 또렷한 위로 솟는 모양
        if sec in (0, 3, 7) or sec >= 2:
            tones = list(chord) + [chord[0] + 12]
            for i in range(16):
                tone = tones[[0, 1, 2, 3, 2, 1, 2, 1][i % 8]] + 12
                arp(bar, i, tone, 0.6 if i % 4 == 0 else 0.34, 0.5 if i % 2 else -0.5, 1.2)
        if sec in (0, 3, 7):
            pad(bar, 1, chord, 0.8)
        if k == 0 and sec > 0:
            crash(bar, 0.8)
        if k == 3 and sec in (2, 5, 6):
            fill(bar, (65, 63, 60, 58))
        if sec == 3 and k == 3:
            riser(bar - 3, 4, 0.9)


TRACKS = {
    'elite': dict(file='elite-hunt', title='Elite Hunt', bpm=140, seed=11, compose=compose_elite,
                  levels={'lead': 0.34, 'harmony': 0.22, 'arp': 0.30, 'pad': 0.22, 'bass': 0.46, 'kick': 0.50, 'drum': 0.48, 'fx': 0.30},
                  echo={'lead': (3, 0.25), 'harmony': (3, 0.2)}, duck=0.3, drive=0.9),
    'boss': dict(file='boss-fight', title='Boss fight', bpm=130, seed=12, compose=compose_boss,
                 levels={'lead': 0.34, 'harmony': 0.24, 'arp': 0.30, 'pad': 0.30, 'bass': 0.50, 'kick': 0.58, 'drum': 0.48, 'fx': 0.34},
                 echo={'lead': (3, 0.22), 'harmony': (3, 0.2)}, duck=0.28, drive=0.95),
    'late': dict(file='last-shadows', title='Last Shadows', bpm=132, seed=13, compose=compose_late,
                 levels={'lead': 0.34, 'harmony': 0.20, 'arp': 0.34, 'pad': 0.34, 'bass': 0.44, 'kick': 0.50, 'drum': 0.44, 'fx': 0.30},
                 echo={'lead': (3, 0.26), 'harmony': (3, 0.22)}, duck=0.3, drive=0.9),
    'ready': dict(file='combat-ready', title='combat ready', bpm=120, seed=14, compose=compose_ready,
                  levels={'lead': 0.34, 'harmony': 0.20, 'arp': 0.30, 'pad': 0.26, 'bass': 0.46, 'kick': 0.50, 'drum': 0.44, 'fx': 0.28},
                  echo={'lead': (3, 0.24), 'harmony': (3, 0.2)}, duck=0.28, drive=0.88),
}

if __name__ == '__main__':
    m.OUT.mkdir(exist_ok=True)
    for key in (sys.argv[1:] or TRACKS):
        spec = TRACKS[key]
        write(spec, build_track(spec))
