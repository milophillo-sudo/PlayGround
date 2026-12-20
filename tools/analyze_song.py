#!/usr/bin/env python3
"""Analyse Momentum.mp3 and write assets/charts/analysis.json.

Besides the original per-16th onset strengths this extracts:
  * kick / snare / hat transient envelopes (for drum-driven chords and jacks)
  * a melody salience + estimated MIDI pitch for every 16th-note step
  * sustained melody phrases (start, length, pitch, strength) used by the
    chart generator to size long notes to the actual melody sounds.

The game is shipped with a baked analysis so it runs offline.  Re-run this
script (then generate_charts.py) when swapping in another song.

Usage: python3 tools/analyze_song.py [audio] [out]
"""
from __future__ import annotations

import json
import math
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


def z_flux(envelope: np.ndarray) -> np.ndarray:
    """Positive spectral flux normalised to a zero-mean / unit-variance score."""
    diff = np.maximum(0.0, np.diff(envelope, prepend=envelope[0]))
    return (diff - diff.mean()) / (diff.std() + 1e-9)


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
    flux_n = z_flux(total)
    kick_flux = z_flux(band(35, 140))
    snare_flux = z_flux(band(180, 1200) + 0.6 * band(1800, 5000))
    hat_flux = z_flux(band(6000, 11000))

    # Onset strength on every 16th-note step, plus drum band transients.
    n_steps = int((duration - OFFSET) / step) + 1
    strengths: list[float] = []
    kicks: list[float] = []
    snares: list[float] = []
    hats: list[float] = []
    rms: list[float] = []
    low_e: list[float] = []
    high_e: list[float] = []
    for i in range(n_steps):
        t = OFFSET + i * step
        a = max(0, int((t - 0.035) * SR / HOP))
        b = min(frames, int((t + 0.035) * SR / HOP) + 1)
        strengths.append(float(np.max(flux_n[a:b])) if b > a else 0.0)
        kicks.append(float(np.max(kick_flux[a:b])) if b > a else 0.0)
        snares.append(float(np.max(snare_flux[a:b])) if b > a else 0.0)
        hats.append(float(np.max(hat_flux[a:b])) if b > a else 0.0)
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

    # ── melody extraction ────────────────────────────────────────────
    # One high-resolution FFT centred inside each 16th-note step.  A
    # harmonic-product search (120–1400 Hz) finds the lead pitch and the
    # concentration of harmonic energy separates melody from noise/drums.
    win_len = max(64, int(step * SR))
    step_window = np.hanning(win_len).astype(np.float32)
    pad = 4096
    pad_freqs = np.fft.rfftfreq(pad, 1.0 / SR)
    bin_w = SR / pad
    f0_grid = 120.0 * (2.0 ** np.linspace(0.0, math.log2(1400.0 / 120.0), 200))
    harm_bins = []
    for f0 in f0_grid:
        bins = []
        for h in range(1, 6):
            j = int(round(f0 * h / bin_w))
            bins.append((max(0, j - 1), min(pad // 2 + 1, j + 2)))
        harm_bins.append(bins)

    melody_raw: list[float] = []
    pitches: list[float] = []
    for i in range(n_steps):
        t = OFFSET + i * step + 0.012
        s = int(t * SR)
        chunk = x[s : s + win_len]
        if len(chunk) < win_len:
            chunk = np.pad(chunk, (0, win_len - len(chunk)))
        sp = np.abs(np.fft.rfft(chunk * step_window, n=pad))
        sb = sp[(pad_freqs >= 140) & (pad_freqs <= 3500)]
        total_pow = float(np.sum(sp[(pad_freqs >= 40) & (pad_freqs <= 8000)] ** 2)) + 1e-9
        band_pow = float(np.sum(sb ** 2))
        pk, _ = find_peaks(sb, height=float(np.max(sb)) * 0.05, prominence=float(np.max(sb)) * 0.025, distance=3)
        peak_ratio = float(np.sum(sb[pk] ** 2)) / (band_pow + 1e-9) if len(pk) else 0.0

        best_index = 0
        best_value = -1.0
        for k, bins in enumerate(harm_bins):
            value = 0.0
            for h, (a, b) in enumerate(bins, 1):
                value += float(np.max(sp[a:b])) / (h ** 0.65)
            if value > best_value:
                best_value = value
                best_index = k
        best_f0 = float(f0_grid[best_index])

        harm_mask = np.zeros(len(sp), dtype=bool)
        for h in range(1, 7):
            fh = best_f0 * h
            if fh > 8000:
                break
            harm_mask[int(fh * 0.97 / bin_w) : int(fh * 1.03 / bin_w) + 1] = True
        harm_ratio = float(np.sum(sp[harm_mask] ** 2)) / (band_pow + 1e-9)
        mid_ratio = band_pow / total_pow
        salience = (harm_ratio ** 0.5) * (peak_ratio ** 0.5) * (mid_ratio ** 0.35)
        melody_raw.append(salience)
        pitches.append(69.0 + 12.0 * math.log2(best_f0 / 440.0))

    melody_arr = np.asarray(melody_raw, dtype=np.float64)
    melody_p95 = float(np.percentile(melody_arr, 95)) + 1e-9
    melody_norm = melody_arr / melody_p95
    pitch_arr = np.asarray(pitches, dtype=np.float64)

    # Group consecutive steps with stable pitch-class content into melody
    # phrases.  Their length is the real sustain length in 16th steps.
    melody_notes: list[dict] = []
    i = 0
    while i < n_steps:
        if melody_norm[i] < 0.50:
            i += 1
            continue
        j = i + 1
        base_pc = pitch_arr[i] % 12.0
        while j < n_steps and melody_norm[j] >= 0.38:
            delta = abs(((pitch_arr[j] % 12.0 - base_pc + 6.0) % 12.0) - 6.0)
            if delta > 0.75:
                break
            j += 1
        length = j - i
        if length >= 2:
            melody_notes.append(
                {
                    "start": i,
                    "length": length,
                    "midi": round(float(np.median(pitch_arr[i:j])), 1),
                    "strength": round(float(np.mean(melody_norm[i:j])), 3),
                    "peak": round(float(np.max(melody_norm[i:j])), 3),
                }
            )
        i = j

    # Waveform for the song-select UI.
    bins = 180
    edges = np.linspace(0, len(x), bins + 1).astype(int)
    waveform = []
    for i in range(bins):
        chunk = x[edges[i] : edges[i + 1]]
        waveform.append(round(float(np.sqrt((chunk ** 2).mean())), 4))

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
            "melodyNotes": melody_notes,
        },
        "steps": {
            "stepDuration": round(step, 6),
            "strengths": [round(v, 3) for v in strengths],
            "kick": [round(v, 3) for v in kicks],
            "snare": [round(v, 3) for v in snares],
            "hat": [round(v, 3) for v in hats],
            "melody": [round(v, 3) for v in melody_norm],
            "pitch": [round(v, 1) for v in pitches],
            "rms": [round(v, 4) for v in rms],
            "low": [round(v, 1) for v in low_e],
            "high": [round(v, 1) for v in high_e],
        },
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, separators=(",", ":")))
    long_notes = sum(1 for m in melody_notes if m["length"] >= 3)
    print(
        f"Wrote {out_path} — {duration:.2f}s, {bars} bars, "
        f"estimated {estimated_bpm:.2f} BPM, phase {best_offset:.4f}s, "
        f"{n_steps} 16th steps, {len(melody_notes)} melody phrases ({long_notes} sustained)"
    )


if __name__ == "__main__":
    main()
