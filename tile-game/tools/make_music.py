#!/usr/bin/env python3
"""배경음악 "7109jun - Die of fall": 8비트, 120BPM, 50마디(100초), D단조.

python3 tools/make_music.py  ->  music/die-of-fall.mp3 (게임용), music/die-of-fall.wav
끝의 잔향은 곡 처음으로 넘겨 적어서 그대로 반복 재생할 수 있다.
MP3는 앞뒤에 HEAD초씩 곡의 끝과 처음을 덧붙인다. 게임은 그 안쪽 100초만 반복하므로
MP3를 풀 때 생기는 몇십 ms의 밀림이 있어도 틈이 없다. HEAD를 바꾸면 src/sound.js도 바꾼다.
numpy, scipy, ffmpeg가 필요하다.
"""
import pathlib
import subprocess

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
BPM = 120
STEP = SR * 60 / BPM / 4          # 16분음표 한 칸
BARS = 50
LENGTH = int(round(BARS * 16 * STEP))
OUT = pathlib.Path(__file__).resolve().parent.parent / 'music'
HEAD = 1.0
TITLE, ARTIST = 'Die of fall', '7109jun'
rng = np.random.default_rng(7)

buses = {name: np.zeros((LENGTH, 2)) for name in ('kick', 'drum', 'bass', 'lead', 'arp', 'chord', 'fx')}
kicks = []                        # 사이드체인에 쓸 킥의 위치
kick_hits = []


# ───── 파형 ─────
def at(bar, step=0):
    return int(round((bar * 16 + step) * STEP))


def seconds(n):
    return np.arange(n) / SR


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def phase(freq):
    return np.cumsum(freq / SR) % 1


def blep(ph, dt):
    """계단의 모서리를 다듬어 거슬리는 잡음(에일리어싱)을 줄인다."""
    out = np.zeros_like(ph)
    low, high = ph < dt, ph > 1 - dt
    x = ph[low] / dt[low]
    out[low] = x + x - x * x - 1
    x = (ph[high] - 1) / dt[high]
    out[high] = x * x + x + x + 1
    return out


def pulse(freq, duty=0.5):
    ph, dt = phase(freq), freq / SR
    wave = np.where(ph < duty, 1.0, -1.0) + blep(ph, dt) - blep((ph - duty) % 1, dt)
    return wave - (2 * duty - 1)


def triangle(freq):
    wave = 4 * np.abs(phase(freq) - 0.5) - 1
    return np.round(wave * 7.5) / 7.5          # 4비트 삼각파


def noise(n, rate):
    values = rng.choice([-1.0, 1.0], size=int(n * rate / SR) + 2)
    return values[(np.arange(n) * rate / SR).astype(int)]


def envelope(n, attack=0.002, decay=0.1, sustain=0.6, release=0.03):
    t = seconds(n)
    env = sustain + (1 - sustain) * np.exp(-np.maximum(t - attack, 0) / decay)
    env *= np.minimum(t / attack, 1)
    tail = min(n, int(release * SR))
    env[n - tail:] *= np.linspace(1, 0, tail)
    return env


def filtered(x, cutoff, kind='lowpass', order=2):
    return sosfilt(butter(order, cutoff, kind, fs=SR, output='sos'), x, axis=0)


def crush(x, bits):
    levels = 2 ** (bits - 1)
    return np.round(x * levels) / levels


def put(bus, start, wave, gain=1.0, pan=0.0):
    """곡의 끝을 넘는 부분은 처음에 더한다."""
    left, right = gain * min(1, 1 - pan), gain * min(1, 1 + pan)
    index = (start + np.arange(len(wave))) % LENGTH
    np.add.at(buses[bus][:, 0], index, wave * left)
    np.add.at(buses[bus][:, 1], index, wave * right)


# 부분별 음량과 마지막에 누르는 세기
LEVELS = {'kick': 0.45, 'drum': 0.58, 'bass': 0.42, 'lead': 0.30, 'arp': 0.42, 'chord': 0.42, 'fx': 0.34}
DRIVE = 0.75
PEAK_DB = -1.5

# ───── 악기 ─────
def kick(bar, step, hard=False, gain=1.0):
    n = int(SR * (0.42 if hard else 0.34))
    t = seconds(n)
    freq = 46 + 210 * np.exp(-t / 0.022) + 60 * np.exp(-t / 0.09)
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t / (0.21 if hard else 0.14))
    drive = 7.0 if hard else 3.8
    wave = np.tanh(body * drive) / np.tanh(drive)
    wave[:180] += noise(180, 9000) * np.linspace(0.5, 0, 180)
    wave = crush(np.clip(wave, -1, 1), 6 if hard else 7) * envelope(n, 0.001, 1, 1, 0.05)
    kicks.append(at(bar, step))
    kick_hits.append((at(bar, step), filtered(wave, 7000) * gain))


def snare(bar, step, gain=1.0, pan=0.0):
    n = int(SR * 0.2)
    t = seconds(n)
    hiss = filtered(noise(n, 14000), 900, 'highpass') * np.exp(-t / 0.06)
    tone = pulse(170 + 110 * np.exp(-t / 0.02)) * np.exp(-t / 0.035)
    put('drum', at(bar, step), (hiss * 0.8 + tone * 0.45) * envelope(n, 0.001, 1, 1, 0.02), gain, pan)


def clap(bar, step, gain=1.0):
    n = int(SR * 0.22)
    t = seconds(n)
    env = sum(np.where(t >= d, np.exp(-(t - d) / 0.008), 0) for d in (0, 0.011, 0.022)) * 0.6
    env = env + np.where(t >= 0.03, np.exp(-(t - 0.03) / 0.07), 0)
    wave = filtered(noise(n, 11000), (800, 6000), 'bandpass') * env * envelope(n, 0.001, 1, 1, 0.02)
    put('drum', at(bar, step), wave, gain * 0.9)


def hat(bar, step, open_=False, gain=1.0, pan=0.25):
    n = int(SR * (0.16 if open_ else 0.05))
    wave = filtered(noise(n, SR), 7000, 'highpass') * np.exp(-seconds(n) / (0.055 if open_ else 0.012))
    put('drum', at(bar, step), wave * envelope(n, 0.001, 1, 1, 0.01), gain, pan)


def tick(bar, step, high, gain=1.0):
    """바닥이 무너질 시간을 재는 째깍 소리."""
    n = int(SR * 0.022)
    wave = pulse(np.full(n, 1760.0 if high else 1320.0)) * np.exp(-seconds(n) / 0.005)
    put('fx', at(bar, step), wave * envelope(n, 0.001, 1, 1, 0.003), gain, 0.35 if high else -0.35)


def bass(bar, step, length, midi, cutoff=1400, gain=1.0):
    n = int(length * STEP)
    f = np.full(n, hz(midi))
    wave = pulse(f, 0.5) * 0.6 + pulse(f * 1.006, 0.25) * 0.35
    wave = np.tanh(filtered(wave, cutoff) * 2.2)
    wave = wave * 0.7 + triangle(f / 2 if midi >= 38 else f) * 0.55
    put('bass', at(bar, step), wave * envelope(n, 0.003, 0.09, 0.65, 0.025), gain)


def lead(bar, step, length, midi, gain=1.0, duty=0.25, octave=False):
    n = int(length * STEP)
    t = seconds(n)
    vibrato = 1 + 0.006 * np.sin(2 * np.pi * 6.5 * t) * np.clip((t - 0.12) / 0.1, 0, 1)
    slide = 2 ** (-0.6 * np.exp(-t / 0.012) / 12)
    f = hz(midi) * vibrato * slide
    wave = pulse(f, duty) * 0.7 + pulse(f * 1.008, 0.5) * 0.25
    if octave:
        wave += pulse(f / 2, 0.125) * 0.45
    put('lead', at(bar, step), wave * envelope(n, 0.003, 0.12, 0.55, 0.035), gain)


def arp(bar, chord, gain=1.0, steps=range(16), cutoff=9000):
    root, third, fifth = CHORDS[chord]
    order = [root, third, fifth, root + 12, third + 12, fifth + 12, root + 12, fifth]
    for step in steps:
        n = int(STEP * 0.9)
        wave = pulse(np.full(n, hz(order[step % 8] + 12)), 0.125) * envelope(n, 0.001, 0.035, 0.15, 0.01)
        put('arp', at(bar, step), filtered(wave, cutoff), gain, 0.55 if step % 2 else -0.55)


def stab(bar, step, chord, length=1.6, gain=1.0):
    n = int(length * STEP)
    for side, detune in ((-0.7, 0.993), (0.7, 1.007)):
        wave = sum(pulse(np.full(n, hz(m + 12) * detune), 0.3) for m in CHORDS[chord]) / 3
        put('chord', at(bar, step), wave * envelope(n, 0.002, 0.06, 0.3, 0.03), gain, side)


def pad(bar, chord, bars=1, gain=1.0):
    n = int(bars * 16 * STEP)
    t = seconds(n)
    for k, m in enumerate(CHORDS[chord]):
        f = hz(m + 12) * (1 + 0.004 * np.sin(2 * np.pi * (4.2 + k * 0.7) * t))
        wave = filtered(pulse(f, 0.5) * 0.5 + triangle(f * 0.5) * 0.5, 2200)
        put('chord', at(bar), wave * envelope(n, 0.25, 1.0, 0.75, 0.3), gain / 2, (k - 1) * 0.6)


def crash(bar, gain=1.0):
    n = int(SR * 1.8)
    wave = filtered(noise(n, 30000), 3500, 'highpass') * np.exp(-seconds(n) / 0.45)
    put('fx', at(bar), wave * envelope(n, 0.001, 1, 1, 0.2), gain)


def impact(bar, gain=1.0):
    """무너지는 소리: 낮게 떨어지는 음과 부서지는 잡음."""
    n = int(SR * 1.6)
    t = seconds(n)
    drop = triangle(30 + 130 * np.exp(-t / 0.25)) * np.exp(-t / 0.5)
    rubble = filtered(noise(n, 2600), 1500) * np.exp(-t / 0.35)
    put('fx', at(bar), (drop + rubble * 0.8) * envelope(n, 0.002, 1, 1, 0.2), gain)


def riser(bar, bars, gain=1.0):
    n = int(bars * 16 * STEP) - int(2 * STEP)
    x = np.linspace(0, 1, n)
    sweep = pulse(180 * 2 ** (x * 3.4), 0.125) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * np.cumsum(4 + 20 * x) / SR)))
    hiss = filtered(noise(n, 16000), 1800, 'highpass')
    put('fx', at(bar), (sweep * 0.35 + hiss * 0.65) * x ** 2 * envelope(n, 0.01, 1, 1, 0.02), gain)


def roll(bar):
    """마지막 마디의 스네어 몰아치기. 끝의 두 칸은 비운다."""
    for step in range(0, 8, 2):
        snare(bar, step, 0.45 + step * 0.03)
    for step in range(8, 12):
        snare(bar, step, 0.65 + (step - 8) * 0.05)
    for k in range(4):
        snare(bar, 12 + k * 0.5, 0.8 + k * 0.05, 0.3 if k % 2 else -0.3)


# ───── 곡 ─────
# 화음 (MIDI 번호)
CHORDS = {'Dm': (50, 53, 57), 'Bb': (46, 50, 53), 'C': (48, 52, 55), 'Gm': (43, 46, 50), 'A': (45, 49, 52)}
ROOT = {'Dm': 38, 'Bb': 34, 'C': 36, 'Gm': 31, 'A': 33}
FIRST = ['Dm', 'Dm', 'Bb', 'C']
SECOND = ['Dm', 'Bb', 'Gm', 'A']

# 선율: 마디마다 (시작 칸, 길이, 음)
HOOK = [
    [(0, 2, 74), (3, 2, 74), (6, 2, 77), (8, 3, 81), (12, 2, 79), (14, 2, 77)],
    [(0, 2, 76), (3, 2, 77), (6, 4, 74), (12, 2, 69), (14, 2, 72)],
    [(0, 2, 70), (3, 2, 74), (6, 2, 77), (8, 3, 82), (12, 2, 81), (14, 2, 77)],
    [(0, 3, 79), (3, 3, 76), (6, 2, 72), (8, 2, 76), (10, 2, 79), (12, 4, 81)],
]
CLIMAX = [
    [(0, 1, 86), (2, 1, 86), (3, 1, 86), (4, 2, 84), (6, 2, 81), (8, 2, 86), (10, 2, 89), (12, 2, 88), (14, 2, 86)],
    [(0, 2, 82), (2, 2, 86), (4, 2, 89), (6, 2, 86), (8, 3, 82), (11, 3, 81), (14, 2, 77)],
    [(0, 1, 79), (2, 1, 79), (3, 1, 79), (4, 2, 82), (6, 2, 86), (8, 2, 91), (10, 2, 89), (12, 4, 86)],
    [(0, 2, 85), (2, 2, 88), (4, 2, 85), (6, 2, 81), (8, 2, 85), (10, 2, 88), (12, 4, 93)],
]


def melody(bar, notes, **options):
    for step, length, midi in notes:
        lead(bar, step, length, midi, **options)


def offbeat_bass(bar, chord, cutoff=1400, gain=1.0):
    for step in (2, 6, 10, 14):
        bass(bar, step, 1.9, ROOT[chord] + (12 if step == 14 else 0), cutoff, gain)


def rolling_bass(bar, chord):
    for beat in range(4):
        for k, jump in ((1, 0), (2, 12), (3, 0)):
            bass(bar, beat * 4 + k, 0.95, ROOT[chord] + jump, 2200)


def compose():
    # 0-3 도입: 째깍과 먹먹한 베이스
    for bar in range(4):
        chord = FIRST[bar]
        for step in range(0, 16, 4):
            tick(bar, step, step % 8 == 0, 1.8)
        offbeat_bass(bar, chord, 300 + bar * 120, 1.2)
        if bar >= 2:
            arp(bar, chord, 0.6 + (bar - 2) * 0.25, cutoff=1800 + (bar - 2) * 1700)

    # 4-7 쌓기: 킥이 들어오고 베이스가 열린다
    for bar in range(4, 8):
        chord = FIRST[bar - 4]
        for step in range(0, 16 if bar < 7 else 12, 4):
            kick(bar, step, gain=0.85)
        for step in (2, 6, 10, 14)[:4 if bar < 7 else 3]:
            hat(bar, step, True, 0.7)
        offbeat_bass(bar, chord, 500 + (bar - 4) * 300) if bar < 7 else None
        arp(bar, chord, 0.7, range(16 if bar < 7 else 14), 5000)
        tick(bar, 0, True, 0.7)
    riser(6, 2, 0.7)
    roll(7)

    # 8-23 첫 번째 드롭 (뒤 8마디는 아르페지오와 옥타브를 더한다)
    crash(8)
    crash(16, 0.7)
    for bar in range(8, 24):
        chord = FIRST[(bar - 8) % 4]
        fuller = bar >= 16
        for step in (0, 4, 8, 12):
            kick(bar, step)
        if bar % 4 == 3:
            kick(bar, 14, gain=0.8)
        for step in (4, 12):
            clap(bar, step)
        for step in range(16):
            if step % 4 == 2:
                hat(bar, step, True, 0.85)
            elif step % 2 or fuller:
                hat(bar, step, False, 0.45)
        offbeat_bass(bar, chord)
        if bar != 23:
            melody(bar, HOOK[(bar - 8) % 4], octave=fuller)
        else:
            melody(bar, HOOK[3][:3])
            for step in (8, 10, 12, 13, 14, 15):
                snare(bar, step, 0.7)
        if fuller:
            arp(bar, chord, 0.6)
            for step in (0, 6, 10):
                stab(bar, step, chord, gain=0.65)

    # 24-29 숨 고르기: 킥 없이 화음과 아르페지오
    impact(24)
    crash(24, 0.5)
    for k, chord in enumerate(SECOND + ['Dm', 'A']):
        bar = 24 + k
        pad(bar, chord)
        arp(bar, chord, 0.45 + k * 0.05, cutoff=1800 + k * 900)
        for step in range(0, 16, 4):
            tick(bar, step, step % 8 == 0, 0.9)
        bass(bar, 0, 7, ROOT[chord], 400, 0.6)
        bass(bar, 8, 7, ROOT[chord], 400, 0.6)
    for k, notes in enumerate([[(0, 8, 74), (8, 8, 77)], [(0, 8, 82), (8, 8, 81)], [(0, 8, 79), (8, 8, 74)], [(0, 6, 73), (6, 10, 76)]]):
        melody(26 + k, notes, gain=0.55, duty=0.5)

    # 30-31 다시 쌓기
    for step in range(0, 16, 2):
        snare(30, step, 0.3 + step * 0.015)
    roll(31)
    riser(30, 2, 0.9)
    for bar in (30, 31):
        arp(bar, 'A', 0.6, range(16 if bar == 30 else 14))
        for step in range(0, 16 if bar == 30 else 8, 4):
            kick(bar, step, gain=0.7)

    # 32-43 두 번째 드롭: 가장 센 구간
    for bar in range(32, 44):
        k = bar - 32
        chord = SECOND[k % 4]
        if k % 4 == 0:
            crash(bar, 1.0 if k == 0 else 0.7)
        for step in (0, 4, 8, 12):
            kick(bar, step, hard=True)
        if k % 2 == 1:
            kick(bar, 15, hard=True, gain=0.65)
        if k % 4 == 3:
            kick(bar, 10, hard=True, gain=0.75)
            kick(bar, 14, hard=True, gain=0.75)
        for step in (4, 12):
            clap(bar, step, 1.1)
            snare(bar, step, 0.45)
        for step in range(16):
            hat(bar, step, step % 4 == 2, 0.9 if step % 4 == 2 else 0.4, 0.3 if step % 2 else -0.15)
        rolling_bass(bar, chord)
        melody(bar, CLIMAX[k % 4], gain=1.05, octave=True)
        for step in (0, 3, 6, 10, 12):
            stab(bar, step, chord, gain=0.8)
        if k >= 8:
            arp(bar, chord, 0.65)
    impact(32, 0.6)

    # 44-49 내려오기: 처음의 모습으로 돌아가 이어진다
    crash(44, 0.8)
    for k, chord in enumerate(['Dm', 'Dm', 'Bb', 'C', 'Gm', 'A']):
        bar = 44 + k
        if k < 2:
            for step in (0, 4, 8, 12):
                kick(bar, step)
            for step in (4, 12):
                clap(bar, step, 0.8)
            for step in (2, 6, 10, 14):
                hat(bar, step, True, 0.7)
            melody(bar, HOOK[k], gain=0.85)
            offbeat_bass(bar, chord)
        elif k < 4:
            for step in (0, 8):
                kick(bar, step, gain=0.7)
            offbeat_bass(bar, chord, 900 - (k - 2) * 200)
            arp(bar, chord, 0.6 - (k - 2) * 0.1, cutoff=4500 - (k - 2) * 1500)
        else:
            offbeat_bass(bar, chord, 360 - (k - 4) * 80, 0.9)
            arp(bar, chord, 0.3 - (k - 4) * 0.1, cutoff=1400)
        for step in range(0, 16, 4):
            tick(bar, step, step % 8 == 0, 0.5 if k < 2 else 0.95)


# ───── 믹스 ─────
def circular(x, effect):
    """곡이 반복될 때 이음매가 없도록 앞에 끝부분을 붙여서 거른다."""
    head = SR * 2
    return effect(np.concatenate([x[-head:], x]))[head:]


def echo(x, steps, feedback, repeats=3):
    out = x.copy()
    for k in range(1, repeats + 1):
        tap = np.roll(x, int(round(k * steps * STEP)), axis=0) * feedback ** k
        out += tap[:, ::-1] if k % 2 else tap          # 좌우로 오가는 메아리
    return out


def sidechain(depth, recover):
    duck = np.ones(LENGTH)
    n = int(SR * 0.45)
    shape = 1 - depth * np.exp(-seconds(n) / recover)
    shape[:90] = np.linspace(1, shape[90], 90)
    for start in kicks:
        index = (start - 20 + np.arange(n)) % LENGTH
        duck[index] = np.minimum(duck[index], shape)
    return duck[:, None]


def render_kicks():
    """킥은 한 번에 하나만 울린다. 겹치면 소리가 뭉치고 튄다."""
    hits = sorted(kick_hits, key=lambda hit: hit[0])
    for i, (start, wave) in enumerate(hits):
        gap = (hits[(i + 1) % len(hits)][0] - start) % LENGTH
        if 0 < gap < len(wave):
            wave = wave[:gap].copy()
            wave[-150:] *= np.linspace(1, 0, 150)
        put('kick', start, wave)


def mix():
    render_kicks()
    buses['lead'] = echo(buses['lead'], 3, 0.28)
    buses['arp'] = echo(buses['arp'], 3, 0.35)
    pump, soft = sidechain(0.8, 0.11), sidechain(0.4, 0.1)
    for name in ('bass', 'chord', 'arp'):
        buses[name] *= pump
    for name in ('lead', 'fx'):
        buses[name] *= soft
    buses['lead'] = circular(buses['lead'], lambda x: filtered(x, 10500))
    out = sum(buses[name] * level for name, level in LEVELS.items())
    out = circular(out, lambda x: filtered(x, 32, 'highpass'))
    out = np.tanh(out * DRIVE)                           # 튀는 소리만 부드럽게 누른다
    return out / np.abs(out).max() * 10 ** (PEAK_DB / 20)


def export(result):
    OUT.mkdir(exist_ok=True)
    wav, mp3 = OUT / 'die-of-fall.wav', OUT / 'die-of-fall.mp3'
    pcm = (result * 32767).astype(np.int16)
    wavfile.write(wav, SR, pcm)
    pad = int(HEAD * SR)
    looped = np.concatenate([pcm[-pad:], pcm, pcm[:pad]])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0',
                    '-b:a', '160k', '-id3v2_version', '3', '-metadata', f'title={TITLE}', '-metadata', f'artist={ARTIST}',
                    str(mp3)], input=looped.tobytes(), check=True)
    print(f'{wav.name} {len(result) / SR:.2f}초, {mp3.name} {mp3.stat().st_size // 1024}KB')


if __name__ == '__main__':
    compose()
    export(mix())
