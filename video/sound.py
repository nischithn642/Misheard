"""Mixes the sound of the launch video, and saves how loud the voices are so the picture can move with them.

Usage: python video/sound.py <customer.wav> <agent.wav> <"Rising Game".mp3>
The two voices are computer voices (Kokoro). The music is "Rising Game" by Kevin MacLeod, CC BY 4.0.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile
from faster_whisper import WhisperModel

RATE, LONG, BAR = 48000, 32.28, 2.152
ASSETS = Path(__file__).parent / "assets"
HIT, LIFT = 1.5 * BAR, 5 * BAR
CUSTOMER, AGENT = 0.62, HIT + 0.72
rng = np.random.default_rng(3)
out = np.zeros((int(LONG * RATE), 2))
time = np.arange(len(out)) / RATE


def read(path, start=0.0, seconds=None):
    cut = ["-ss", str(start)] + (["-t", str(seconds)] if seconds else [])
    raw = subprocess.run(["ffmpeg", "-v", "error", *cut, "-i", path, "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def band(x, low, high):
    f = np.fft.rfft(x, axis=0)
    hz = np.fft.rfftfreq(len(x), 1 / RATE)
    keep = 1 / (1 + (low / np.maximum(hz, 1)) ** 6) / (1 + (hz / high) ** 6)
    return np.fft.irfft(f * keep.reshape(-1, *[1] * (x.ndim - 1)), len(x), axis=0)


def add(x, at, gain=1.0):
    i = int(at * RATE)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    if i < 0:
        x, i = x[-i:], 0
    x = x[: len(out) - i]
    out[i : i + len(x)] += x * gain


def ramp(points):
    return np.interp(time, [p[0] for p in points], [p[1] for p in points])


# Bar 4 of the track starts at 6.678 s. From there, its big lift falls exactly on the logo.
music = read(sys.argv[3], 6.678, LONG)
music = np.pad(music, ((0, max(0, len(out) - len(music))), (0, 0)))[: len(out)]
clear = ramp([(0, 0), (HIT - 0.01, 0), (HIT, 0.55), (AGENT - 0.1, 0.25), (AGENT + 1.6, 0.3), (3 * BAR - 0.05, 0.4), (3 * BAR, 1), (LONG, 1)])[:, None]
loud = ramp([(0, 0), (0.4, 0.5), (HIT - 0.02, 0.5), (HIT, 0.8), (AGENT - 0.15, 0.42), (AGENT + 1.5, 0.42), (3 * BAR, 0.85), (LIFT - 0.35, 0.8), (LIFT - 0.12, 0.25), (LIFT, 1), (LONG - 1.6, 1), (LONG - 0.05, 0)])[:, None]
out += (band(music, 20, 320) * 1.3 * (1 - clear) + music * clear) * loud * 0.8

# The voices, as they sound on a phone.
voice = np.zeros(len(out))
for path, start in ((sys.argv[1], CUSTOMER), (sys.argv[2], AGENT)):
    x = band(read(path)[:, 0], 330, 3300)
    x = np.tanh(x / np.abs(x).max() * 1.6) * 0.8
    add(x, start, 0.95)
    voice[int(start * RATE) : int(start * RATE) + len(x)] += x


def whoosh(seconds, peak):
    n = int(seconds * RATE)
    p = np.linspace(0, 1, n)
    x = rng.normal(0, 1, (n, 2))
    low, high = band(x, 150, 700), band(x, 900, 5000)
    shape = np.where(p < peak, (p / peak) ** 2.4, ((1 - p) / (1 - peak)) ** 2)[:, None]
    x = (low * (1 - p[:, None]) + high * p[:, None]) * shape
    return x / np.abs(x).max()


def hit(seconds=1.1, top=120, bottom=38):
    t = np.arange(int(seconds * RATE)) / RATE
    x = np.sin(2 * np.pi * np.cumsum(bottom + (top - bottom) * np.exp(-t * 22)) / RATE) * np.exp(-t * 4.2)
    x[: int(0.012 * RATE)] += rng.normal(0, 0.35, int(0.012 * RATE))
    return x


def tick(hz=1500, seconds=0.05):
    t = np.arange(int(seconds * RATE)) / RATE
    return np.sin(2 * np.pi * hz * t) * np.exp(-t * 90)


for bar, gain in ((3, 0.16), (3.5, 0.13), (4, 0.2), (5, 0.3), (7, 0.2), (8, 0.13), (9, 0.24), (10, 0.13), (11, 0.24), (13, 0.24)):
    add(whoosh(0.62, 0.72), bar * BAR - 0.45, gain)
for at, gain in ((HIT, 0.75), (3 * BAR, 0.35), (3.5 * BAR, 0.35), (LIFT, 0.95), (8.25 * BAR, 0.4), (10 * BAR, 0.55), (13 * BAR, 0.6)):
    add(hit(), at, gain)
for n in range(18):
    add(tick(1300 + 14 * n), 10.25 * BAR + n * 0.64 / 18, 0.07)
for n in range(5):
    add(tick(760, 0.09), 11.5 * BAR + n * BAR / 4 * 0.75, 0.2)

out *= ramp([(0, 1), (LONG - 0.03, 1), (LONG, 0)])[:, None]
soundfile.write(ASSETS / "mix.wav", out / np.abs(out).max() * 0.8, RATE)
# Bring it to the usual loudness for the web, without clipping.
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", ASSETS / "mix.wav", "-af", "loudnorm=print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
gain = -14.5 - float(json.loads(log[log.rindex("{") : log.rindex("}") + 1])["input_i"])
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", ASSETS / "mix.wav", "-af", f"volume={gain:.2f}dB,alimiter=limit=0.72:level=false:attack=2:release=60", "-c:a", "aac", "-b:a", "192k", ASSETS / "sound.m4a"], check=True)
(ASSETS / "mix.wav").unlink()

# When each word starts, and how loud the voices are 60 times a second.
sound = read(sys.argv[1])[:, 0]
near = np.interp(np.arange(0, len(sound), RATE / 16000), np.arange(len(sound)), sound).astype("float32")
model = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=6, local_files_only=True)
heard = [w for part in model.transcribe(near, word_timestamps=True, initial_prompt="Kandivali")[0] for w in part.words]
hop = RATE // 60
size = np.sqrt(np.add.reduceat(voice**2, np.arange(0, int(3 * BAR * RATE), hop)) / hop)
levels = {"rate": 60, "agent": round(AGENT, 3), "words": [[round(CUSTOMER + float(w.start), 2)] for w in heard], "voice": [round(float(v), 3) for v in np.minimum(1, size / np.quantile(size[size > 0.01], 0.95))]}
(ASSETS / "levels.js").write_text("// Made by sound.py.\nwindow.LEVELS = " + json.dumps(levels) + ";\n")
print([(w.word, levels["words"][i]) for i, w in enumerate(heard)], "gain", round(gain, 1))
