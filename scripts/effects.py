"""Assemble the original Sound UI takes into one mono sprite with silent guards.
Run from the project root with the source WAV path. Requires numpy and soundfile.
"""
from pathlib import Path
import json
import sys
import numpy as np
import soundfile as sf

source, rate = sf.read(sys.argv[1], always_2d=True)
source = source.mean(axis=1)
assert rate == 48000 and len(source) == 6 * rate
out_rate = 24000


def sample(start, end, speed):
    raw = source[round(start * rate):round(end * rate)]
    raw = raw - np.mean(raw)
    clip = np.interp(np.arange(0, len(raw), speed * rate / out_rate), np.arange(len(raw)), raw)
    clip[:24] *= np.linspace(0, 1, 24)
    tail = min(len(clip) // 3, 650)
    clip[-tail:] *= np.linspace(1, 0, tail)
    return clip / np.max(abs(clip))


tap = sample(0, .034, .82)
pop = sample(1.003, 1.069, .76)
click = sample(2, 2.026, .75)
# Drop the high-frequency transient into a softer band for small speakers.
swish = sample(2.321, 2.382, .265)
glint = sample(4.076, 4.316, .35)
sprites = []
timing = {}


def mix(name, peak, *parts):
    end = max(int(delay*out_rate) + len(clip) for delay, clip, _ in parts)
    result = np.zeros(end)
    for delay, clip, gain in parts:
        pos = int(delay*out_rate)
        result[pos:pos+len(clip)] += clip * gain
    result *= peak / np.max(abs(result))
    timing[name] = [sum(map(len,sprites))/out_rate, len(result)/out_rate]
    sprites.extend([result, np.zeros(480)])


mix('tap', .30, (0,tap,1), (.005,click,.45))
mix('select', .22, (0,pop,1), (0,click,.4))
mix('page', .26, (0,click,1), (.004,swish[::-1],.52))
mix('open', .22, (0,pop,.85), (.012,swish[::-1],.3), (.041,sample(1.003,1.069,.98),.52))
mix('close', .24, (0,tap,1), (.005,sample(1.003,1.069,.56),.64))
mix('save', .25, (0,click,.8), (.006,pop,1), (.066,sample(1.003,1.069,1.08),.65))
mix('award', .25, (0,click,.8), (0,pop,.6), (.028,glint,.53), (.10,sample(4.076,4.35,.44),.32))
mix('error', .23, (0,tap,1), (.065,tap,.85))
# The rising charge breaks at 560 ms, together with the wings in victory.css.
hit, hz = sf.read(Path(__file__).resolve().parents[1] / 'design/originals/ascend.wav', always_2d=True)
assert hz == 48000 and len(hit) == 120000
hit = hit.mean(axis=1).reshape(-1, 2).mean(axis=1)
hit /= np.max(abs(hit))
mix('ascend', .23, (0,glint[::-1],.19), (.34,hit,1), (.56,click,.36), (.6,glint,.42))
sf.write('public/interface.wav',np.concatenate(sprites),out_rate,subtype='PCM_16')
Path('src/cues.json').write_text(json.dumps(timing,indent=2)+'\n',encoding='utf-8')
