"""Step 3 of the trust test: a real speech recogniser (Whisper) writes down what it hears on a noisy phone line.

Usage: python trust/listen.py lines.json <folder> heard.json [part] [parts]
With a part, only every so-many-th line is done, so a few of these can run next to each other. "node trust/join.ts" puts them together.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile
from faster_whisper import WhisperModel

lines = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
model = WhisperModel("base.en", device="cpu", compute_type="int8", cpu_threads=3, local_files_only=True)
part, parts = (int(x) for x in sys.argv[4:6]) if len(sys.argv) > 4 else (0, 1)
mine = [(i, line) for i, line in enumerate(lines) if i % parts == part]
for i, line in mine:
    noise = np.random.default_rng(i)
    sound, rate = soundfile.read(Path(sys.argv[2]) / f"{i}.wav", dtype="float32")
    sound = np.interp(np.arange(0, len(sound), rate / 16000), np.arange(len(sound)), sound)
    # Hiss, then the cut above 3400 Hz comes from the 8000 samples a second.
    sound = np.pad(sound + noise.normal(0, line["noise"], len(sound)), 4000).astype("float32")
    parts, _ = model.transcribe(sound, language="en", beam_size=1, without_timestamps=True, condition_on_previous_text=False)
    line["heard"] = " ".join(p.text.strip() for p in parts)
Path(sys.argv[3]).write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for _, x in mine) + "\n]\n", encoding="utf8")
print("Listened to", len(mine), "lines.")
