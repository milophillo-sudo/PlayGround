#!/usr/bin/env python3
"""Analyse Momentum.mp3 and write assets/charts/analysis.json.

The game is shipped with a baked analysis so it runs offline.  Re-run this
script (then generate_charts.py) when swapping in another song.

Usage: python3 tools/analyze_song.py [audio] [out]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import miniaudio
import numpy as np
from scipy.signal import find_peaks

BPM = 128.0
OFFSET = 0.036
SR = 22050
HOP = 256
WIN = 1024


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    audio_path = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "assets/audio/momentum.mp3"
    out_path = Path(sys.argv[2]) if len(sys.argv) > 2 else root / "assets/charts/analysis.json"

    decoded = miniaudio.decode_file(
        str(audio_path),
        output_format=miniaudio.SampleFormat.FLOAT32,
        nchannels=1,
        sample_rate=SR,
    )
    x = np.asarray(decoded.samples, dtype=np.float32)
    duration = len(x) / SR

    beat = 60.0 / BPM
    step = beat / 4.0
    frames = 1 + (len(x) - WIN) // HOP
    window = np.hanning(WIN).astype(np.float32)
    slices = np.lib.stride_tricks.sliding_window_view(x, WIN)[::HOP][:frames] * window
    spec = np.abs(np.fft.rfft(slices, axis=1))
    freqs = np.fft.rfftfreq(WIN, 1.0 / SR)

    def band(lo: float, hi: float) -> np.ndarray:
        return spec[:, (freqs >= lo) & (freqs < hi)].sum(axis=1)

    low, mid, high = band(30, 150), band(150, 2000), band(2000, 8000)
    total = spec.sum(axis=1)
    flux = np.maximum(0.0, np.diff(total))
    flux_n = (flux - flux.mean()) / (flux.std() + 1e-9)

    # Onset strength on every 16th-note step.
    n_steps = int((duration - OFFSET) / step) + 1
    strengths: list[float] = []
    rms: list[float] = []
    low_e: list[float] = []
    high_e: list[float] = []
    for i in range(n_steps):
        t = OFFSET + i * step
        a = max(0, int((t - 0.035) * SR / HOP))
        b = min(frames, int((t + 0.035) * SR / HOP) + 1)
        strengths.append(float(np.max(flux_n[a:b])) if b > a else 0.0)
        s = int(t * SR)
        rms.append(float(np.sqrt((x[s : s + int(step * SR)] ** 2).mean())))
        low_e.append(float(low[a:b].mean()) if b > a else 0.0)
        high_e.append(float(high[a:b].mean()) if b > a else 0.0)

    # Tempo estimate, purely as a sanity check shown in the tooling output.
    env = flux_n - flux_n.mean()
    ac = np.correlate(env, env, "full")[len(env) - 1 :]
    lags = np.arange(len(ac)) / (SR / HOP)
    mask = (lags > 0.3) & (lags < 1.2)
    estimated_bpm = float(60.0 / lags[mask][np.argmax(ac[mask])])
    if estimated_bpm < 90:
        estimated_bpm *= 2.0  # autocorrelation often locks to the half-time pulse

    # Downbeat phase search.
    peaks, _ = find_peaks(flux_n, distance=int(0.1 * SR / HOP), prominence=0.9)
    onset_times = peaks / (SR / HOP)
    best_offset, best_score = OFFSET, -1.0
    for cand in np.arange(0.0, beat, 0.005):
        err = np.abs(((onset_times - cand + beat / 2) % beat) - beat / 2)
        score = float(np.exp(-((err / 0.035) ** 2)).sum())
        if score > best_score:
            best_offset, best_score = float(cand), score

    # Waveform for the song-select UI.
    bins = 180
    edges = np.linspace(0, len(x), bins + 1).astype(int)
    waveform = []
    for i in range(bins):
        chunk = x[edges[i] : edges[i + 1]]
        waveform.append(round(float(np.sqrt((chunk**2).mean())), 4))

    bars = int((duration - OFFSET) / (beat * 4)) + 1
    sections = [
        {"bar": 0, "name": "INTRO", "energy": 0.20},
        {"bar": 6, "name": "VERSE", "energy": 0.72},
        {"bar": 24, "name": "BREAK", "energy": 0.48},
        {"bar": 34, "name": "DROP", "energy": 0.95},
        {"bar": 50, "name": "MID", "energy": 0.58},
        {"bar": 60, "name": "FINAL", "energy": 0.92},
        {"bar": 72, "name": "OUTRO", "energy": 0.22},
    ]

    data = {
        "song": {
            "title": "Momentum",
            "subtitle": "Astral Cut",
            "bpm": BPM,
            "offset": OFFSET,
            "duration": round(duration, 3),
            "audio": "assets/audio/momentum.mp3",
        },
        "analysis": {
            "estimatedBpm": round(estimated_bpm, 2),
            "phaseOffset": round(best_offset, 4),
            "bars": bars,
            "sections": sections,
            "waveform": waveform,
        },
        "steps": {
            "stepDuration": round(step, 6),
            "strengths": [round(v, 3) for v in strengths],
            "rms": [round(v, 4) for v in rms],
            "low": [round(v, 1) for v in low_e],
            "high": [round(v, 1) for v in high_e],
        },
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, separators=(",", ":")))
    print(
        f"Wrote {out_path} — {duration:.2f}s, {bars} bars, "
        f"estimated {estimated_bpm:.2f} BPM, phase {best_offset:.4f}s, "
        f"{n_steps} 16th steps"
    )


if __name__ == "__main__":
    main()
