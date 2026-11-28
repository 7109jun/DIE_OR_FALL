"""기본 효과음(sounds/*.wav)을 합성한다. 이미 있는 파일은 건드리지 않는다. --force로 다시 생성."""
import math
import random
import struct
import sys
import wave
from pathlib import Path

RATE = 22050
OUT = Path(__file__).parent.parent / 'sounds'


def tone(dur, f0, f1=None, shape='sine', vol=0.6, attack=0.004, power=2.0):
    """f0에서 f1로 미끄러지는 음"""
    f1 = f0 if f1 is None else f1
    n, phase, out = int(dur * RATE), 0.0, []
    for i in range(n):
        p = i / n
        phase = (phase + (f0 * (f1 / f0) ** p) / RATE) % 1.0
        if shape == 'sine':
            s = math.sin(2 * math.pi * phase)
        elif shape == 'square':
            s = 0.6 if phase < 0.5 else -0.6
        elif shape == 'saw':
            s = 2 * phase - 1
        else:  # triangle
            s = 4 * abs(phase - 0.5) - 1
        env = min(1.0, i / (attack * RATE)) * (1 - p) ** power
        out.append(s * env * vol)
    return out


def noise(dur, low0, low1=None, high=0.0, vol=0.6, attack=0.003, power=2.0, seed=1):
    """대역을 거른 잡음. low는 저역 통과, high는 고역 통과 주파수(Hz)"""
    low1 = low0 if low1 is None else low1
    rng = random.Random(seed)
    n, lp, hp_lp, out = int(dur * RATE), 0.0, 0.0, []
    for i in range(n):
        p = i / n
        cut = low0 * (low1 / low0) ** p
        lp += (1 - math.exp(-2 * math.pi * cut / RATE)) * (rng.uniform(-1, 1) - lp)
        s = lp
        if high:
            hp_lp += (1 - math.exp(-2 * math.pi * high / RATE)) * (lp - hp_lp)
            s = lp - hp_lp
        env = min(1.0, i / (attack * RATE)) * (1 - p) ** power
        out.append(s * env * vol)
    return out


def mix(*layers):
    """(시작 시각, 파형) 목록을 겹친다"""
    length = max(int(at * RATE) + len(w) for at, w in layers)
    out = [0.0] * length
    for at, w in layers:
        start = int(at * RATE)
        for i, s in enumerate(w):
            out[start + i] += s
    return out


def arpeggio(notes, gap, dur, shape='triangle', vol=0.45):
    return mix(*[(k * gap, tone(dur, f, shape=shape, vol=vol, power=1.5)) for k, f in enumerate(notes)])


def sounds():
    return {
        'dice': mix(*[(t, noise(0.035, 5000, 2500, 800, 0.9, seed=k)) for k, t in enumerate([0, .05, .11, .19])],
                    *[(t, tone(0.03, f, shape='triangle', vol=0.3)) for t, f in [(0, 900), (.11, 700), (.19, 520)]]),
        'step': mix((0, noise(0.07, 900, 300, 80, 0.9)), (0, tone(0.06, 150, 90, vol=0.25))),
        'swing': noise(0.22, 700, 5000, 400, 0.9, attack=0.08, power=1.5),
        'bow': mix((0, tone(0.16, 340, 150, 'triangle', 0.5)), (0.02, noise(0.2, 6000, 1500, 1200, 0.6, attack=0.04))),
        'gun': mix((0, noise(0.28, 7000, 600, 0, 1.0, power=3)), (0, tone(0.2, 160, 45, 'square', 0.5, power=3))),
        'thrust': mix((0, noise(0.12, 1500, 6000, 900, 0.8, attack=0.03)), (0.05, tone(0.08, 900, 500, 'triangle', 0.25))),
        'smash': mix((0, tone(0.35, 120, 35, vol=0.9, power=2.5)), (0, noise(0.25, 1800, 200, 0, 0.8, power=3))),
        'whip': mix((0, noise(0.14, 500, 4000, 300, 0.5, attack=0.1, power=1)), (0.13, noise(0.07, 9000, 4000, 2000, 1.0, power=4))),
        'punch': mix((0, tone(0.13, 190, 60, vol=0.8)), (0, noise(0.08, 2200, 500, 100, 0.7, power=3))),
        'boomerang': mix(*[(k * 0.07, noise(0.09, 1200, 2600, 500, 0.55, attack=0.035, seed=k)) for k in range(4)]),
        'hit': mix((0, noise(0.1, 4500, 800, 300, 0.9, power=3)), (0, tone(0.14, 220, 70, 'square', 0.35))),
        'block': mix((0, tone(0.3, 1850, vol=0.35, power=3)), (0, tone(0.25, 2760, vol=0.25, power=3)), (0, noise(0.04, 8000, 5000, 2000, 0.7))),
        'kill': mix((0, tone(0.28, 420, 80, 'square', 0.35)), (0.02, noise(0.25, 3000, 200, 0, 0.5))),
        'hurt': mix((0, tone(0.3, 260, 90, 'saw', 0.5, power=1.5)), (0, noise(0.12, 1500, 400, 0, 0.6))),
        'death': arpeggio([392, 330, 262, 196, 131], 0.16, 0.4, 'saw', 0.35),
        'heal': arpeggio([523, 659, 784], 0.07, 0.22, 'sine', 0.45),
        'coin': mix((0, tone(0.07, 988, shape='square', vol=0.25, power=1)), (0.06, tone(0.2, 1319, shape='square', vol=0.25))),
        'key': arpeggio([784, 1047, 1319, 1568], 0.06, 0.2),
        'pickup': arpeggio([440, 660], 0.06, 0.16, 'square', 0.25),
        'drop': mix((0, tone(0.25, 1200, 400, vol=0.35)), (0.22, noise(0.12, 1200, 300, 0, 0.8))),
        'crack': mix((0, noise(0.06, 6000, 2000, 700, 0.8, power=4)), (0.04, noise(0.09, 3500, 900, 300, 0.6, seed=7))),
        'collapse': mix((0, noise(0.55, 900, 90, 0, 1.0, power=1.5, seed=3)), (0, tone(0.4, 90, 35, vol=0.5)),
                        (0.08, noise(0.1, 4000, 1500, 600, 0.45, seed=9))),
        'explode': mix((0, noise(0.9, 5000, 80, 0, 1.0, power=2.2, seed=4)), (0, tone(0.6, 100, 28, vol=0.9, power=2))),
        'bolt': mix((0, noise(0.07, 9000, 7000, 2500, 1.0)), (0.03, tone(0.35, 1800, 70, 'saw', 0.4)), (0.05, noise(0.3, 3000, 200, 0, 0.7, seed=5))),
        'fire': mix((0, noise(0.6, 600, 2200, 150, 0.7, attack=0.12, power=1.2)),
                    *[(0.05 + k * 0.07, noise(0.025, 7000, 4000, 2000, 0.5, seed=20 + k)) for k in range(7)]),
        'repair': arpeggio([330, 440, 554, 659, 880], 0.055, 0.18, 'sine', 0.4),
        'place': mix((0, tone(0.12, 240, 130, vol=0.6)), (0.1, noise(0.18, 7000, 6000, 3000, 0.35, power=1))),
        'parry': mix((0, tone(0.45, 1320, vol=0.4, power=2.5)), (0, tone(0.4, 1976, vol=0.3, power=2.5)), (0, noise(0.06, 9000, 5000, 2500, 0.8))),
        'skill': arpeggio([392, 587, 784, 1175], 0.045, 0.18, 'sine', 0.35),
        'hook': mix((0, noise(0.25, 800, 4500, 400, 0.6, attack=0.12, power=1)), (0.2, tone(0.12, 700, 420, 'square', 0.25))),
        'freeze': mix((0, tone(0.8, 880, 220, vol=0.35, power=1)), (0, tone(0.8, 1320, 330, 'triangle', 0.25, power=1))),
        'slam': mix((0, tone(0.5, 75, 28, vol=1.0, power=2)), (0, noise(0.4, 700, 80, 0, 0.9, seed=11))),
        'revive': arpeggio([147, 175, 208, 294], 0.08, 0.25, 'saw', 0.25),
        'clear': arpeggio([523, 659, 784, 1047, 784, 1047], 0.1, 0.3, 'square', 0.25),
        'buy': mix((0, tone(0.08, 1047, shape='square', vol=0.25)), (0.07, tone(0.08, 1319, shape='square', vol=0.25)),
                   (0.14, tone(0.25, 2093, shape='square', vol=0.22))),
        'select': tone(0.06, 660, 880, 'triangle', 0.35),
    }


def save(path, data):
    peak = max(abs(s) for s in data) or 1.0
    scale = 0.85 / peak
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(b''.join(struct.pack('<h', int(s * scale * 32767)) for s in data))


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    force = '--force' in sys.argv
    made = 0
    for name, data in sounds().items():
        path = OUT / f'{name}.wav'
        if force or not path.exists():
            save(path, data)
            made += 1
    print('generated', made)
