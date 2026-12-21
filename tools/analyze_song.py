#!/usr/bin/env python3
"""Analyse a song and write the baked chart-analysis JSON.

Besides the per-16th onset strengths this extracts:
  * kick / snare / hat / cymbal transient envelopes (for drums, swipes and beams)
  * stereo pan + melodic motion per step (used to choose swipe direction)
  * a melody salience + estimated MIDI pitch for every 16th-note step
  * sustained melody phrases (start, length, pitch, strength) used by the
    chart generator to size long notes to the actual melody sounds.

The game is shipped with a baked analysis so it runs offline.  Re-run this
script (then generate_charts.py) when swapping in another song.

Usage:
  python3 tools/analyze_song.py                    # Momentum analysis
  python3 tools/analyze_song.py --song camellia    # +ERABY+E CONNEC+10N
  python3 tools/analyze_song.py [audio] [out]      # legacy custom file
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import miniaudio
import numpy as np
from scipy.signal import find_peaks

SR = 22050
HOP = 256
WIN = 1024

SONGS = {
    "momentum": {
        "bpm": 128.0,
        "offset": 0.036,
        "title": "Momentum",
        "subtitle": "Astral Cut",
        "artist": "ASTRAL SIGNAL",
        "audio": "assets/audio/momentum.mp3",
        "out": "assets/charts/analysis.json",
        "fixed_sections": [
            {"bar": 0, "name": "INTRO", "energy": 0.20},
            {"bar": 6, "name": "VERSE", "energy": 0.72},
            {"bar": 24, "name": "BREAK", "energy": 0.48},
            {"bar": 34, "name": "DROP", "energy": 0.95},
            {"bar": 50, "name": "MID", "energy": 0.58},
            {"bar": 60, "name": "FINAL", "energy": 0.92},
            {"bar": 72, "name": "OUTRO", "energy": 0.22},
        ],
    },
    "camellia": {
        "bpm": 230.0,
        "offset": 0.047,
        "title": "+ERABY+E CONNEC+10N",
        "subtitle": "Hardcore",
        "artist": "CAMELLIA",
        "audio": "assets/audio/erabye-connection.mp3",
        "out": "assets/charts/camellia_analysis.json",
        "section_bounds": [
            (0, "INTRO"), (8, "BUILD"), (16, "DROP I"), (32, "BREAK"),
            (48, "BUILD II"), (56, "DROP II"), (96, "VERSE"), (128, "DROP III"),
            (144, "BREAKDOWN"), (168, "RISE"), (176, "VERSE II"),
            (208, "DROP IV"), (240, "CLIMAX"), (256, "FINAL"), (272, "OUTRO"),
            (288, "FADE"),
        ],
    },
    "rip_me_apart": {
        "bpm": 100.0,
        "offset": 0.022,
        "title": "RIP ME APART AGAIN",
        "subtitle": "Frenchcore",
        "artist": "ORIGINAL SIGNAL",
        "audio": "assets/audio/rip-me-apart-again.mp3",
        "out": "assets/charts/rip_me_apart_analysis.json",
        "section_bounds": [
            (0, "INTRO"), (8, "VERSE"), (16, "DROP I"), (32, "BREAK"),
            (40, "BUILD"), (48, "DROP II"), (56, "DROP III"), (64, "CLIMAX"),
            (72, "FINAL"), (84, "OUTRO"),
        ],
    },
    "cremated": {
        # 親愛なるあなたは火葬 by 虻瀬, requested as "I want to be cremated".
        # The audio sits on a 94 / 188 BPM pulse grid; use 188 BPM so the
        # 16th-note chart grid follows every sung/percussive onset.
        "bpm": 188.0,
        "offset": 0.053,
        "title": "I Want To Be Cremated",
        "subtitle": "親愛なるあなたは火葬",
        "artist": "虻瀬",
        "audio": "assets/audio/i-want-to-be-cremated.mp3",
        "out": "assets/charts/cremated_analysis.json",
        "section_bounds": [
            (0, "INTRO"), (18, "VERSE"), (26, "BUILD"), (38, "BREAK"),
            (42, "DROP I"), (50, "DROP II"), (66, "BREAK II"),
            (76, "DROP III"), (84, "VOID"), (100, "DROP IV"),
            (120, "BRIDGE"), (128, "DROP V"), (136, "RISE"),
            (137, "CLIMAX"), (153, "VERSE II"), (168, "BREAK III"),
            (169, "FINAL"), (185, "OUTRO"),
        ],
    },
    "bpm_rt": {
        # The track is officially 1962 BPM.  The chart and analysis lock onto
        # the 245.25 BPM playable pulse (1962 / 8), which is one of the mapped
        # grids for this song and keeps every 16th step aligned with the audio.
        "bpm": 1962.0,
        "gridBpm": 245.25,
        "offset": 0.293,
        "title": "BPM=RT",
        "subtitle": "Speedcore",
        "artist": "t+pazolite",
        "audio": "assets/audio/bpm-rt.mp3",
        "out": "assets/charts/bpm_rt_analysis.json",
        "section_bounds": [
            (0, "INTRO"), (16, "DROP I"), (32, "BREAK I"), (40, "BUILD I"),
            (56, "DROP II"), (80, "BREAK II"), (96, "BUILD II"), (112, "RISE"),
            (126, "BREAK III"), (129, "CLIMAX"), (164, "BREAKDOWN"),
            (166, "DROP III"), (168, "BREAK IV"), (170, "DROP IV"),
            (176, "BREAK V"), (177, "FINAL DROP"), (194, "OUTRO I"),
            (202, "BRIDGE"), (218, "OUTRO II"), (232, "FADE"),
        ],
    },
}


def z_flux(envelope: np.ndarray) -> np.ndarray:
    """Positive spectral flux normalised to a zero-mean / unit-variance score."""
    diff = np.maximum(0.0, np.diff(envelope, prepend=envelope[0]))
    return (diff - diff.mean()) / (diff.std() + 1e-9)


def clamp(v: float, lo: float, hi: float) -> float:
    return lo if v < lo else hi if v > hi else v


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    argv = sys.argv[1:]
    config_name = "momentum"
    audio_override = None
    out_override = None
    if argv and argv[0] == "--song":
        if len(argv) < 2 or argv[1] not in SONGS:
            raise SystemExit(f"unknown song; choose from: {', '.join(SONGS)}")
        config_name = argv[1]
        argv = argv[2:]
    if len(argv) >= 1 and argv[0] not in SONGS:
        audio_override = argv[0]
        if len(argv) >= 2:
            out_override = argv[1]

    cfg = SONGS[config_name]
    BPM = float(cfg["bpm"])
    GRID_BPM = float(cfg.get("gridBpm", BPM))
    OFFSET = float(cfg["offset"])
    audio_path = Path(audio_override) if audio_override else root / cfg["audio"]
    out_path = Path(out_override) if out_override else root / cfg["out"]

    decoded = miniaudio.decode_file(
        str(audio_path),
        output_format=miniaudio.SampleFormat.FLOAT32,
        nchannels=2,
        sample_rate=SR,
    )
    stereo = np.asarray(decoded.samples, dtype=np.float32).reshape(-1, 2)
    x = stereo.mean(axis=1)
    duration = len(x) / SR

    beat = 60.0 / GRID_BPM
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
    cymbal_flux = z_flux(band(4500, 11000))

    # Onset strength on every 16th-note step, plus drum band transients.
    n_steps = int((duration - OFFSET) / step) + 1
    strengths: list[float] = []
    kicks: list[float] = []
    snares: list[float] = []
    hats: list[float] = []
    cymbals: list[float] = []
    pan: list[float] = []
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
        cymbals.append(float(np.max(cymbal_flux[a:b])) if b > a else 0.0)
        s = int(t * SR)
        seg_end = min(len(x), s + int(step * SR))
        rms.append(float(np.sqrt((x[s:seg_end] ** 2).mean())) if seg_end > s else 0.0)
        low_e.append(float(low[a:b].mean()) if b > a else 0.0)
        high_e.append(float(high[a:b].mean()) if b > a else 0.0)
        # Stereo balance across the 16th: positive = energy leans right.
        lch = stereo[s:seg_end, 0]
        rch = stereo[s:seg_end, 1]
        denom = float(np.abs(lch).sum() + np.abs(rch).sum()) + 1e-9
        pan.append(float((np.abs(rch).sum() - np.abs(lch).sum()) / denom) if seg_end > s else 0.0)

    # Tempo estimate, purely as a sanity check shown in the tooling output.
    env = flux_n - flux_n.mean()
    ac = np.correlate(env, env, "full")[len(env) - 1 :]
    lags = np.arange(len(ac)) / (SR / HOP)
    mask = (lags > 0.25) & (lags < 1.2)
    estimated_bpm = float(60.0 / lags[mask][np.argmax(ac[mask])])
    if estimated_bpm < 90:
        estimated_bpm *= 2.0  # autocorrelation often locks to the half-time pulse
    if abs(estimated_bpm * 2.0 - GRID_BPM) / GRID_BPM < 0.06:
        estimated_bpm *= 2.0  # 230 BPM tracks often autocorrelate at 115 BPM
    elif abs(estimated_bpm - GRID_BPM * 2.0) / GRID_BPM < 0.06:
        estimated_bpm *= 0.5

    # Downbeat phase search (used as a diagnostic; config offset is the grid).
    peaks, _ = find_peaks(flux_n, distance=int(0.08 * SR / HOP), prominence=0.9)
    onset_times = peaks / (SR / HOP)
    best_offset, best_score = 0.0, -1.0
    grid_step = step if GRID_BPM >= 200 else beat
    for cand in np.arange(0.0, grid_step, 0.001):
        err = np.abs(((onset_times - cand + grid_step / 2) % grid_step) - grid_step / 2)
        score = float(np.exp(-((err / 0.018) ** 2)).sum())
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
    f0_grid = 120.0 * (2.0 ** np.linspace(0.0, math.log2(1400.0 / 120.0), 160))
    harm_bins = []
    for f0 in f0_grid:
        bins = []
        for h in range(1, 6):
            j = int(round(f0 * h / bin_w))
            bins.append((max(0, j - 1), min(pad // 2 + 1, j + 2)))
        harm_bins.append(bins)

    # Precompute the normalised log-pitch of each f0 bin.
    f0_midi = 69.0 + 12.0 * np.log2(f0_grid / 440.0)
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
        max_sb = float(np.max(sb)) + 1e-9
        pk, _ = find_peaks(sb, height=max_sb * 0.05, prominence=max_sb * 0.025, distance=3)
        peak_ratio = float(np.sum(sb[pk] ** 2)) / (band_pow + 1e-9) if len(pk) else 0.0

        # Vectorised harmonic salience across the f0 candidates.
        scores = np.zeros(len(harm_bins), dtype=np.float64)
        for h in range(1, 6):
            # harm_bins[h - 1] is the (lo, hi) bin window for harmonic h.
            vals = np.array([float(sp[hb[h - 1][0]:hb[h - 1][1]].max()) for hb in harm_bins])
            scores += vals / (h ** 0.65)
        best_index = int(np.argmax(scores))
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
        pitches.append(float(f0_midi[best_index]))

    melody_arr = np.asarray(melody_raw, dtype=np.float64)
    melody_p95 = float(np.percentile(melody_arr, 95)) + 1e-9
    melody_norm = melody_arr / melody_p95
    pitch_arr = np.asarray(pitches, dtype=np.float64)

    # Melodic direction per step: pitch trend over the surrounding 8 steps
    # (four behind, four ahead), normalised to [-1, 1].  Together with the
    # stereo pan this chooses left/right swipe direction from the music.
    motion: list[float] = []
    for i in range(n_steps):
        before = pitch_arr[max(0, i - 4) : i]
        after = pitch_arr[i + 1 : min(n_steps, i + 5)]
        if len(before) == 0 or len(after) == 0:
            motion.append(0.0)
        else:
            delta = float(np.median(after) - np.median(before))
            motion.append(float(math.tanh(delta / 4.0)))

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
    if cfg.get("fixed_sections"):
        sections = cfg["fixed_sections"]
    else:
        # Measure the energy of each named region from the real audio.
        bar_rms = np.zeros(max(1, bars), dtype=np.float64)
        for b in range(bars):
            s0 = int((OFFSET + b * beat * 4) * SR)
            s1 = int((OFFSET + (b + 1) * beat * 4) * SR)
            seg = x[s0:min(len(x), s1)]
            bar_rms[b] = float(np.sqrt((seg ** 2).mean())) if len(seg) else 0.0
        ref = float(np.percentile(bar_rms, 92)) + 1e-9
        sections = []
        bounds = cfg["section_bounds"]
        for k, (start_bar, name) in enumerate(bounds):
            end_bar = bounds[k + 1][0] if k + 1 < len(bounds) else bars
            vals = bar_rms[min(start_bar, bars - 1) : min(end_bar, bars)]
            energy = float(vals.mean() / ref) if len(vals) else 0.0
            sections.append({
                "bar": start_bar,
                "name": name,
                "energy": round(clamp(energy, 0.0, 1.0), 2),
            })

    song_meta = {
        "title": cfg["title"],
        "subtitle": cfg["subtitle"],
        "artist": cfg["artist"],
        "bpm": BPM,
    }
    if "gridBpm" in cfg:
        song_meta["gridBpm"] = GRID_BPM
    song_meta.update({
        "offset": OFFSET,
        "duration": round(duration, 3),
        "audio": cfg["audio"],
    })
    data = {
        "song": song_meta,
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
            "cymbal": [round(v, 3) for v in cymbals],
            "pan": [round(v, 4) for v in pan],
            "motion": [round(v, 3) for v in motion],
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
