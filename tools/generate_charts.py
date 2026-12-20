#!/usr/bin/env python3
"""Build the three difficulty charts from the baked song analysis.

The generator is deterministic.  It uses the 128 BPM grid, the per-16th onset
strength extracted by analyze_song.py, and the song's section map to choose
density, holds, swipes and beams.
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

BPM = 128.0
BEAT = 60.0 / BPM
STEP = BEAT / 4.0
OFFSET = 0.036
START_BAR = 2
END_BAR = 71

LANE_PATTERNS = [
    [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1],
    [4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3],
    [0, 2, 4, 2, 0, 2, 4, 2, 1, 3, 1, 3, 1, 3, 1, 3],
    [0, 4, 0, 4, 1, 3, 1, 3, 2, 2, 2, 2, 1, 3, 1, 3],
    [2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3],
    [2, 1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3],
    [0, 1, 3, 4, 2, 3, 1, 0, 1, 2, 4, 3, 2, 1, 3, 4],
    [1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4],
    [0, 3, 1, 4, 2, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3],
]

DIFFS = {
    "EZ": {
        "level": 3,
        "color": "#4fc3ff",
        "accent": "#9be8ff",
        "label": "NOVICE",
        "rating": 3.0,
        "chord": 0.06,
        "holdChance": 0.5,
        "specialBars": {6: "swipeL", 24: "swipeR", 34: "beam", 50: "swipeL", 60: "beam", 70: "swipeR", 71.5: "beam"},
    },
    "NM": {
        "level": 7,
        "color": "#ffd35c",
        "accent": "#fff0b8",
        "label": "ADEPT",
        "rating": 7.0,
        "chord": 0.12,
        "holdChance": 0.8,
        "specialBars": {
            6: "swipeL", 16: "swipeR", 24: "swipeR", 34: "beam", 44: "swipeL",
            50: "swipeL", 56: "swipeR", 60: "beam", 70: "swipeR", 71.5: "beam",
        },
    },
    "HD": {
        "level": 11,
        "color": "#ff5470",
        "accent": "#ffb3c0",
        "label": "ASTRAL",
        "rating": 11.0,
        "chord": 0.22,
        "holdChance": 0.9,
        "specialBars": {
            6: "swipeL", 12: "swipeL", 20: "swipeR", 24: "swipeR", 34: "beam",
            40: "beam", 44: "swipeL", 50: "swipeL", 56: "swipeR", 60: "beam",
            64: "swipeR", 68: "beam", 70: "swipeR", 71.5: "beam",
        },
    },
}


def section_for(bar: int) -> str:
    if bar < 6:
        return "intro"
    if bar < 24:
        return "verse"
    if bar < 34:
        return "break"
    if bar < 50:
        return "drop"
    if bar < 60:
        return "mid"
    if bar < 72:
        return "final"
    return "outro"


def rhythm_slots(diff: str, section: str, bar: int, bar_in_section: int) -> list[int]:
    """Return the 16th-note slots used in a bar (0..15)."""
    fill = bar % 4 == 3
    every_other = bar % 2 == 1
    if section == "intro":
        if diff == "EZ":
            return [0, 8]
        if diff == "NM":
            return [0, 4, 8, 12]
        return [0, 2, 4, 6, 8, 10, 12, 14]
    if section == "verse":
        if diff == "EZ":
            return [0, 4, 8, 12] + ([6, 14] if bar % 4 == 2 else [])
        if diff == "NM":
            return [0, 2, 4, 6, 8, 10, 12, 14]
        return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15] if fill else [0, 2, 4, 6, 8, 10, 12, 14]
    if section == "break":
        if diff == "EZ":
            return [0, 8]
        if diff == "NM":
            return [0, 4, 8, 12] if bar_in_section % 2 == 0 else [0, 4, 6, 8, 12, 14]
        return [0, 4, 8, 12] if bar_in_section % 2 == 0 else [0, 2, 4, 6, 8, 10, 12, 14]
    if section == "drop":
        if diff == "EZ":
            return [0, 4, 8, 12] + ([2, 6, 10, 14] if bar % 2 == 1 else [])
        if diff == "NM":
            return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15] if fill else [0, 2, 4, 6, 8, 10, 12, 14]
        return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14] if fill else [0, 2, 4, 6, 8, 10, 12, 14]
    if section == "mid":
        if diff == "EZ":
            return [0, 4, 8, 12]
        if diff == "NM":
            return [0, 2, 4, 6, 8, 10, 12, 14] if not fill else [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]
        return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15] if every_other else [0, 2, 4, 6, 8, 10, 12, 14]
    if section == "final":
        if diff == "EZ":
            return [0, 4, 8, 12] + ([2, 6, 10, 14] if bar % 2 == 0 else [])
        if diff == "NM":
            return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15] if fill else [0, 2, 4, 6, 8, 10, 12, 14]
        return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15] if fill else [0, 2, 4, 6, 8, 10, 12, 14]
    return []


def note_time(bar: int, slot: int) -> float:
    return round(OFFSET + (bar * 16 + slot) * STEP, 4)


def build(diff: str, cfg: dict, strengths: list[float]) -> dict:
    rng = random.Random(128_000 + sum(ord(c) for c in diff))
    notes: list[dict] = []
    holds: list[dict] = []
    last_lane: dict[int, float] = {i: -99.0 for i in range(5)}

    def add_note(bar: int, slot: int, lane: int, kind: str = "tap", end: float | None = None) -> None:
        t = note_time(bar, slot)
        if t < 0 or lane < 0 or lane > 4:
            return
        if kind == "tap" and t - last_lane[lane] < 0.19:
            return
        note = {"t": t, "lane": lane, "type": kind}
        if end is not None:
            note["end"] = round(end, 4)
        notes.append(note)
        last_lane[lane] = max(last_lane[lane], note.get("end", t))

    for bar in range(START_BAR, END_BAR + 1):
        section = section_for(bar)
        slots = rhythm_slots(diff, section, bar, bar - (2 if section == "intro" else 6 if section == "verse" else 24 if section == "break" else 34 if section == "drop" else 50 if section == "mid" else 60))
        if not slots:
            continue
        pattern = LANE_PATTERNS[(bar * 5 + (3 if diff == "HD" else 1)) % len(LANE_PATTERNS)]
        rotation = (bar * 3) % 16
        strong_slots = {0, 4, 8, 12}
        for j, slot in enumerate(slots):
            # Skip sparse intro notes until the groove is audible.
            if section == "intro" and bar < 4 and j > 1:
                continue
            lane = pattern[(j + rotation) % 16]
            # 16th fills only where the song actually accents the grid.
            if diff == "HD" and slot % 2 == 1:
                strength = strengths[bar * 16 + slot] if bar * 16 + slot < len(strengths) else 0.0
                if strength < 0.35:
                    continue
            add_note(bar, slot, lane)
            # Chords / jumps on strong beats.
            if slot in strong_slots and rng.random() < cfg["chord"]:
                other = lane + (1 if lane < 2 else -1)
                add_note(bar, slot, other)
            # HD gets an occasional extra 16th "kick" just before the beat.
            if diff == "HD" and slot in {4, 12} and rng.random() < 0.25:
                add_note(bar, slot - 1, (lane + 2) % 5)

    # ---- holds ---------------------------------------------------------
    hold_bars = {
        "EZ": [8, 16, 28, 32, 38, 46, 54, 62, 66],
        "NM": [9, 17, 27, 31, 37, 45, 53, 57, 63, 67],
        "HD": [10, 18, 26, 29, 32, 37, 45, 53, 57, 61, 65, 69],
    }[diff]
    for bar in hold_bars:
        if rng.random() > cfg["holdChance"]:
            continue
        slot = 0 if bar % 2 == 0 else 8
        start = note_time(bar, slot)
        dur_beats = rng.choice([1.5, 2.0, 2.0, 2.5, 3.0] if diff != "HD" else [1.0, 1.5, 1.5, 2.0])
        end = start + dur_beats * BEAT
        lane = (bar * 2 + (1 if diff == "NM" else 0)) % 5
        # Remove taps in that lane for the hold's lifetime.
        notes[:] = [n for n in notes if not (n["lane"] == lane and n["type"] == "tap" and start - 0.01 <= n["t"] <= end + 0.05)]
        notes.append({"t": round(start, 4), "lane": lane, "type": "hold", "end": round(end, 4)})
        holds.append({"t": start, "lane": lane})

    # ---- wide notes ----------------------------------------------------
    for bar_key, kind in cfg["specialBars"].items():
        bar = int(math.floor(bar_key))
        slot = 8 if bar_key % 1 >= 0.5 else 0
        t = note_time(bar, slot)
        window = 0.58 if kind == "beam" else 0.5
        # Clear normal notes and holds around the full-width note.
        notes[:] = [
            n for n in notes
            if not (n["type"] in ("tap", "swipeL", "swipeR", "beam") and abs(n["t"] - t) < window)
        ]
        notes = [
            n for n in notes
            if not (n["type"] == "hold" and n["t"] - 0.02 <= t + window and n.get("end", n["t"]) >= t - window)
        ]
        notes.append({"t": round(t, 4), "lane": 2, "type": kind})

    notes.sort(key=lambda n: (n["t"], n["lane"], n["type"]))
    # Remove any lingering same-lane collisions (keep the earlier note).
    cleaned: list[dict] = []
    for n in notes:
        if n["type"] in ("swipeL", "swipeR", "beam"):
            cleaned.append(n)
            continue
        conflict = any(
            c["lane"] == n["lane"]
            and c["type"] not in ("swipeL", "swipeR", "beam")
            and abs(c["t"] - n["t"]) < 0.18
            for c in cleaned
        )
        if not conflict:
            cleaned.append(n)
    notes = cleaned

    counts = {
        "tap": sum(1 for n in notes if n["type"] == "tap"),
        "hold": sum(1 for n in notes if n["type"] == "hold"),
        "swipe": sum(1 for n in notes if n["type"] in ("swipeL", "swipeR")),
        "beam": sum(1 for n in notes if n["type"] == "beam"),
        "total": len(notes),
    }
    return {
        "difficulty": diff,
        "level": cfg["level"],
        "rating": cfg["rating"],
        "label": cfg["label"],
        "color": cfg["color"],
        "accent": cfg["accent"],
        "counts": counts,
        "notes": notes,
    }


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    analysis_path = root / "assets/charts/analysis.json"
    out_path = root / "assets/charts/charts.json"
    analysis = json.loads(analysis_path.read_text())
    strengths = analysis["steps"]["strengths"]
    charts = {name: build(name, cfg, strengths) for name, cfg in DIFFS.items()}
    payload = {
        "song": analysis["song"],
        "analysis": analysis["analysis"],
        "charts": charts,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, separators=(",", ":")))
    for name, chart in charts.items():
        c = chart["counts"]
        print(
            f"{name}: {c['total']:4d} notes | taps {c['tap']:4d} holds {c['hold']:2d} "
            f"swipes {c['swipe']:2d} beams {c['beam']:2d} | "
            f"last {chart['notes'][-1]['t']:.2f}s"
        )
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
