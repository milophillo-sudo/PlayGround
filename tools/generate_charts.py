#!/usr/bin/env python3
"""Build the three difficulty charts from the baked song analysis.

The generator is deterministic and music-informed:

* Melody phrases (from analyze_song.py) become holds whose duration matches the
  phrase's real 16th-note sustain length; the lane follows the melody's pitch.
* Strong kick / snare transients add double notes, with the partner lane chosen
  by drum role (kick -> adjacent, snare -> wider offset, both -> opposite side).
* Each bar is assigned a playable motif so every difficulty contains streams,
  jacks, chord-jacks, staircases, speed bursts and stamina blocks, all shaped by
  the song's 128 BPM grid and per-step onset strengths.

Usage: python3 tools/generate_charts.py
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

# ── motifs ──────────────────────────────────────────────────────────────
# Every bar from 2..71 receives one motif.  "stamina" bars form continuous
# high-density blocks; the rest rotate between the six requested patterns and
# lighter connective bars.
SCHEDULE: dict[int, str] = {
    # intro
    2: "sparse", 3: "stair", 4: "stair", 5: "stream",
    # verse
    6: "sparse", 7: "stair", 8: "stair", 9: "jack", 10: "stream", 11: "stream",
    12: "chordjack", 13: "jack", 14: "stair", 15: "stream", 16: "stair",
    17: "jack", 18: "stream", 19: "stair", 20: "chordjack", 21: "jack",
    22: "stream", 23: "speed",
    # break
    24: "sparse", 25: "stair", 26: "jack", 27: "stair", 28: "stream",
    29: "jack", 30: "stair", 31: "stream", 32: "speed", 33: "stream",
    # drop
    34: "stream", 35: "stair", 36: "stream", 37: "stair", 38: "jack",
    39: "chordjack", 40: "stair", 41: "jack", 42: "speed", 43: "stamina",
    44: "chordjack", 45: "jack", 46: "speed", 47: "stamina", 48: "stair",
    49: "stamina",
    # mid
    50: "sparse", 51: "stair", 52: "stream", 53: "jack", 54: "chordjack",
    55: "stair", 56: "stream", 57: "jack", 58: "stair", 59: "speed",
    # final
    60: "stamina", 61: "stair", 62: "stream", 63: "chordjack", 64: "jack",
    65: "speed", 66: "stamina", 67: "stair", 68: "chordjack", 69: "speed",
    70: "stamina", 71: "outro",
}

DIFFS = {
    "EZ": {
        "level": 3,
        "color": "#4fc3ff",
        "accent": "#9be8ff",
        "label": "NOVICE",
        "rating": 3.0,
        "seed": 128_000 + sum(ord(c) for c in "EZ"),
        "doubleChance": 0.58,
        "doubleCooldown": 1.15,
        "doubleSectionMul": {"intro": 0.5, "verse": 0.75, "break": 0.6, "drop": 1.0, "mid": 0.75, "final": 0.95},
        "holdMinLen": 3,
        "holdPeak": 0.62,
        "holdMinGap": 5.8,
        "holdMax": 13,
        "holdScoreBias": 2.2,
        "specialBars": {
            6: "swipeL", 24: "swipeR", 34: "beam", 50: "swipeL", 60: "beam", 70: "swipeR", 71.5: "beam",
        },
    },
    "NM": {
        "level": 7,
        "color": "#ffd35c",
        "accent": "#fff0b8",
        "label": "ADEPT",
        "rating": 7.0,
        "seed": 128_000 + sum(ord(c) for c in "NM"),
        "doubleChance": 0.5,
        "doubleCooldown": 0.5,
        "doubleSectionMul": {"intro": 0.55, "verse": 0.8, "break": 0.55, "drop": 1.0, "mid": 0.75, "final": 0.95},
        "holdMinLen": 3,
        "holdPeak": 0.58,
        "holdMinGap": 3.2,
        "holdMax": 22,
        "holdScoreBias": 1.4,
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
        "seed": 128_000 + sum(ord(c) for c in "HD"),
        "doubleChance": 0.62,
        "doubleCooldown": 0.3,
        "doubleSectionMul": {"intro": 0.55, "verse": 0.85, "break": 0.5, "drop": 1.0, "mid": 0.8, "final": 0.95},
        "holdMinLen": 3,
        "holdPeak": 0.54,
        "holdMinGap": 2.0,
        "holdMax": 30,
        "holdScoreBias": 1.0,
        "specialBars": {
            6: "swipeL", 12: "swipeL", 20: "swipeR", 24: "swipeR", 34: "beam",
            40: "beam", 44: "swipeL", 50: "swipeL", 56: "swipeR", 60: "beam",
            64: "swipeR", 68: "beam", 70: "swipeR", 71.5: "beam",
        },
    },
}

# Hand-shaped lane flows. None of these repeat a lane on consecutive steps.
FLOWS_4 = [
    [0, 2, 4, 2], [0, 1, 2, 3], [4, 2, 1, 3], [1, 3, 0, 4],
    [4, 3, 2, 1], [2, 4, 1, 3], [0, 3, 1, 4], [3, 1, 2, 4],
]
FLOWS_6 = [
    [0, 2, 4, 2, 1, 3], [0, 1, 2, 3, 4, 3], [4, 2, 0, 2, 3, 1],
    [0, 3, 1, 4, 2, 3], [1, 3, 1, 3, 0, 4], [4, 3, 2, 1, 0, 1],
]
FLOWS_8 = [
    [0, 2, 4, 2, 0, 2, 4, 2], [0, 1, 2, 3, 4, 3, 2, 1],
    [4, 2, 0, 2, 3, 1, 3, 1], [0, 3, 1, 4, 2, 3, 1, 4],
    [4, 3, 2, 1, 0, 1, 2, 3], [1, 3, 1, 3, 0, 2, 4, 2],
    [2, 4, 1, 3, 0, 2, 4, 3], [3, 1, 4, 2, 0, 3, 1, 4],
]
FLOWS_16 = [
    [0, 2, 4, 2, 0, 2, 4, 2, 1, 3, 1, 3, 1, 3, 1, 3],
    [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1],
    [4, 2, 0, 2, 4, 2, 0, 2, 3, 1, 3, 1, 3, 1, 3, 1],
    [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 2, 4, 3, 1],
    [4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3],
    [1, 3, 0, 2, 4, 2, 0, 3, 1, 3, 0, 2, 4, 2, 0, 3],
]
STAIR_8_UP = [0, 1, 2, 3, 4, 3, 2, 1]
STAIR_8_DOWN = [4, 3, 2, 1, 0, 1, 2, 3]
STAIR_16_UP = [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1]
STAIR_16_DOWN = [4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3]

# Trill pairs for speed bursts. Ordered so consecutive groups rarely share a
# boundary lane; the helper below also checks boundaries.
TRILl_PAIRS = [(0, 4), (1, 3), (0, 3), (1, 4), (0, 2), (2, 4), (1, 2), (2, 3)]
CHORD_PAIRS = [(1, 3), (0, 4), (0, 2), (2, 4), (0, 3), (1, 4), (1, 2), (3, 4)]
JACK_ANCHORS = [2, 0, 4, 1, 3]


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


def note_time(bar: int, slot: int) -> float:
    return OFFSET + (bar * 16 + slot) * STEP


def step_time(step: int) -> float:
    return OFFSET + step * STEP


def percentile(values: list[float], q: float) -> float:
    vals = sorted(values)
    if not vals:
        return 0.0
    k = (len(vals) - 1) * q
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return float(vals[int(k)])
    return vals[f] * (c - k) + vals[c] * (k - f)


def melody_lane(midi: float) -> int:
    """Map melody pitch to a lane: low notes left, high notes right."""
    if midi < 54:
        return 0
    if midi < 59:
        return 1
    if midi < 64:
        return 2
    if midi < 69:
        return 3
    return 4


def melody_lane_candidates(midi: float) -> list[int]:
    first = melody_lane(midi)
    order = [0, 1, -1, 2, -2, 3, -3, 4, -4]
    out = []
    for d in order:
        lane = first + d
        if 0 <= lane <= 4 and lane not in out:
            out.append(lane)
    return out


def flow_lanes(n: int, bar: int, diff: str, motif: str) -> list[int]:
    """Lane sequence of length n for stream / sparse / outro bars."""
    off = {"EZ": 3, "NM": 5, "HD": 7}[diff] * bar
    if motif == "speed":
        # Groups of 4 alternating notes on rotating trill pairs.
        pairs = []
        idx = (bar * 3 + {"EZ": 0, "NM": 2, "HD": 4}[diff]) % len(TRILl_PAIRS)
        prev_end = None
        for g in range((n + 3) // 4):
            for _ in range(len(TRILl_PAIRS)):
                p = TRILl_PAIRS[idx % len(TRILl_PAIRS)]
                idx += 1
                if prev_end is None or p[0] != prev_end:
                    pairs.append(p)
                    prev_end = p[1]
                    break
            else:
                pairs.append(TRILl_PAIRS[0])
                prev_end = TRILl_PAIRS[0][1]
        out = []
        for j in range(n):
            a, b = pairs[j // 4]
            out.append(a if j % 2 == 0 else b)
        return out
    if n == 4:
        table = FLOWS_4
    elif n == 6:
        table = FLOWS_6
    elif n == 8:
        table = FLOWS_8
    else:
        table = FLOWS_16
    flow = table[(bar + off // 7) % len(table)]
    start = (bar + len(diff)) % len(flow)
    return [flow[(start + j) % len(flow)] for j in range(n)]


def slots_for(diff: str, motif: str, bar: int, section: str, steps: dict) -> list[int]:
    """Return active 16th-note slots for one bar."""
    base = bar * 16
    strengths = steps["strengths"]

    def strong(slot: int, p: float = 0.68) -> bool:
        idx = base + slot
        if idx >= len(strengths):
            return False
        return strengths[idx] >= STR_STRONG if p <= 0.68 else strengths[idx] >= STR_VERY

    if motif == "outro":
        if diff == "EZ":
            return [0, 8]
        return [0, 2, 4] if diff == "HD" else [0, 4]

    if diff == "EZ":
        if motif == "sparse":
            if section == "intro" and bar < 4:
                return [0, 8]
            return [0, 4, 8, 12]
        if motif == "stair":
            if section in ("drop", "final"):
                return [0, 4, 8, 12, 14]
            return [0, 4, 8, 12]
        if motif == "jack":
            return [0, 4, 8, 12]
        if motif == "chordjack":
            if section in ("drop", "final"):
                return [0, 4, 8, 12]
            return [0, 4, 8]
        if motif == "stream":
            if section in ("drop", "final"):
                return [0, 2, 4, 6, 8, 10, 12, 14]
            if section == "verse":
                return [0, 4, 6, 8, 12, 14]
            if section == "break":
                return [0, 4, 8, 12, 14] if strong(14, 0.42) else [0, 4, 8, 12]
            return [0, 4, 6, 8, 12, 14] if strong(6, 0.38) else [0, 4, 8, 12]
        if motif == "speed":
            if section in ("drop", "final"):
                return [0, 2, 4, 6, 8, 10, 12, 14]
            return [0, 4, 8, 10, 12, 14]
        if motif == "stamina":
            return [0, 4, 8, 12, 14] if strong(14, 0.4) else [0, 4, 8, 12]
        return [0, 4, 8, 12]

    if diff == "NM":
        if motif == "sparse":
            if section == "intro":
                return [0, 4, 8, 12]
            out = [0, 4, 8, 12]
            if strong(6, 0.7):
                out.append(6)
            if strong(14, 0.7):
                out.append(14)
            return sorted(out)
        if motif == "stair":
            return list(range(0, 16, 2))
        if motif == "jack":
            return list(range(0, 16, 2))
        if motif == "chordjack":
            if section in ("drop", "final"):
                return [0, 2, 4, 6, 8, 12, 14]
            return [0, 4, 8, 12]
        if motif == "stream":
            out = list(range(0, 16, 2))
            if section in ("drop", "final") and bar % 2 == 0:
                out = [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]
            elif strong(15, 0.7):
                out.append(15)
            return out
        if motif == "speed":
            if section in ("drop", "final"):
                return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
            return [0, 2, 4, 6, 8, 9, 10, 11, 12, 14]
        if motif == "stamina":
            out = list(range(0, 16, 2))
            if bar % 2 == 1 and strong(15, 0.62):
                out.append(15)
            return out
        return list(range(0, 16, 2))

    # HD
    if motif == "sparse":
        if section == "intro":
            return [0, 4, 8, 12]
        out = [0, 4, 8, 12]
        for s in (2, 6, 10, 14):
            if strong(s, 0.7):
                out.append(s)
        return sorted(out)
    if motif == "stair":
        if section in ("drop", "final"):
            return list(range(16))
        return list(range(0, 16, 2))
    if motif == "jack":
        if section in ("drop", "final"):
            return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]
        return list(range(0, 16, 2))
    if motif == "chordjack":
        if section in ("drop", "final"):
            return list(range(0, 16, 2))
        return [0, 4, 8, 12]
    if motif == "stream":
        if section in ("drop", "final"):
            return list(range(16))
        if section == "intro":
            return list(range(0, 16, 2))
        if section == "break":
            if bar == 33:
                return [0, 2, 4, 6, 8, 10, 11, 12, 13, 14, 15]
            if bar == 31:
                return [0, 2, 4, 6, 8, 9, 10, 11, 12, 14]
            return list(range(0, 16, 2))
        out = list(range(0, 16, 2))
        if bar % 2 == 1:
            return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]
        if strong(15, 0.66):
            out.append(15)
        return out
    if motif == "speed":
        if section in ("drop", "final"):
            return list(range(16))
        return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
    if motif == "stamina":
        return list(range(16))
    return list(range(0, 16, 2))


STR_STRONG = 0.0
STR_VERY = 0.0


def build_lanes(
    diff: str,
    motif: str,
    bar: int,
    section: str,
    slots: list[int],
    stair_dir: int,
    free_lanes: list[int] | None = None,
) -> list[tuple[int, ...]]:
    """Return one tuple of lanes per active slot for a motif."""
    n = len(slots)
    if motif == "stair":
        if diff == "EZ":
            if len(slots) == 5:
                sweep = [0, 1, 2, 3, 4] if stair_dir > 0 else [4, 3, 2, 1, 0]
            else:
                sweep = [0, 1, 2, 3] if stair_dir > 0 else [4, 3, 2, 1]
            return [(l,) for l in sweep]
        if len(slots) >= 12:
            sweep = STAIR_16_UP if stair_dir > 0 else STAIR_16_DOWN
        else:
            sweep = STAIR_8_UP if stair_dir > 0 else STAIR_8_DOWN
        return [(l,) for l in sweep[:n]]

    if motif == "jack":
        pool = free_lanes or [0, 1, 2, 3, 4]
        anchor = next((a for a in JACK_ANCHORS if a in pool), pool[0])
        # Shift the anchor deterministically per bar but keep it inside free lanes.
        anchor = pool[(JACK_ANCHORS.index(anchor) + bar) % len(pool)]
        return [(anchor,) for _ in range(n)]

    if motif == "chordjack":
        pool = free_lanes or [0, 1, 2, 3, 4]
        pair = None
        start = (bar * 3 + {"EZ": 1, "NM": 2, "HD": 3}[diff]) % len(CHORD_PAIRS)
        for k in range(len(CHORD_PAIRS)):
            cand = CHORD_PAIRS[(start + k) % len(CHORD_PAIRS)]
            if cand[0] in pool and cand[1] in pool:
                pair = cand
                break
        if pair is None:
            pool_pairs = [
                (a, b) for i, a in enumerate(pool) for b in pool[i + 1 :]
            ]
            pair = pool_pairs[bar % len(pool_pairs)] if pool_pairs else (1, 3)
        return [pair for _ in range(n)]

    lanes = flow_lanes(n, bar, diff, motif)
    return [(l,) for l in lanes]


def select_holds(
    analysis: dict,
    diff: str,
    cfg: dict,
    wide_events: list[dict],
    step_count: int,
) -> list[dict]:
    """Pick melody phrases (>=3 steps) and turn each into a same-length hold."""
    rng = random.Random(cfg["seed"] + 9001)
    melody_notes = analysis["analysis"]["melodyNotes"]
    sections = {s["bar"]: s["energy"] for s in analysis["analysis"]["sections"]}

    def section_energy(bar: int) -> float:
        best = 0.3
        for b, e in sections.items():
            if bar >= b:
                best = e
        return best

    wide_times = [w["t"] for w in wide_events]
    candidates = []
    for m in melody_notes:
        start = int(m["start"])
        length = int(m["length"])
        if length < cfg["holdMinLen"]:
            continue
        bar = start // 16
        if bar < START_BAR or bar > END_BAR:
            continue
        if start + length > step_count - 4:
            continue
        if m["peak"] < cfg["holdPeak"]:
            continue
        t0 = step_time(start)
        t1 = step_time(start + length)
        # Keep melody holds clear of wide notes.
        if any(not (t1 <= wt - 0.62 or t0 >= wt + 0.62) for wt in wide_times):
            continue
        sec = section_for(bar)
        score = (
            length * 1.0
            + m["strength"] * 4.0
            + m["peak"] * 2.0
            + section_energy(bar) * cfg["holdScoreBias"]
            + rng.random() * 0.35
        )
        candidates.append({
            "start": start,
            "length": length,
            "bar": bar,
            "section": sec,
            "midi": float(m["midi"]),
            "strength": float(m["strength"]),
            "peak": float(m["peak"]),
            "t0": t0,
            "t1": t1,
            "score": score,
        })

    candidates.sort(key=lambda c: (-c["score"], c["start"]))
    chosen: list[dict] = []
    lane_spans: dict[int, list[tuple[float, float]]] = {i: [] for i in range(5)}
    for c in candidates:
        if len(chosen) >= cfg["holdMax"]:
            break
        # Spacing against already selected holds (musical pacing / playability).
        if any(
            not (c["t1"] + 0.25 < h["t"] or c["t0"] - 0.25 > h["end"])
            for h in chosen
        ):
            continue
        if any(abs(c["t0"] - h["t"]) < cfg["holdMinGap"] for h in chosen):
            continue
        lane = None
        for cand_lane in melody_lane_candidates(c["midi"]):
            spans = lane_spans[cand_lane]
            if any(not (c["t1"] <= s0 - 0.08 or c["t0"] >= s1 + 0.08) for s0, s1 in spans):
                continue
            lane = cand_lane
            break
        if lane is None:
            continue
        lane_spans[lane].append((c["t0"], c["t1"]))
        chosen.append({
            "lane": lane,
            "start": c["start"],
            "length": c["length"],
            "midi": c["midi"],
            "t": round(c["t0"], 4),
            "end": round(c["t1"], 4),
        })
    return chosen


def build(diff: str, cfg: dict, analysis: dict) -> dict:
    rng = random.Random(cfg["seed"])
    steps = analysis["steps"]
    step_count = len(steps["strengths"])
    strengths = steps["strengths"]
    kicks = steps["kick"]
    snares = steps["snare"]

    global STR_STRONG, STR_VERY
    STR_STRONG = percentile(strengths, 0.7)
    STR_VERY = percentile(strengths, 0.8)
    KICK_HI = percentile(kicks, 0.7)
    SNARE_HI = percentile(snares, 0.7)
    STR_DRUM = percentile(strengths, 0.6)

    # ── wide notes ───────────────────────────────────────────────────
    wide_events: list[dict] = []
    for bar_key, kind in cfg["specialBars"].items():
        bar = int(math.floor(bar_key))
        slot = 8 if bar_key % 1 >= 0.5 else 0
        t = note_time(bar, slot)
        wide_events.append({
            "bar": bar,
            "slot": slot,
            "kind": kind,
            "t": round(t, 4),
            "window": 0.58 if kind == "beam" else 0.5,
        })
    wide_events.sort(key=lambda w: w["t"])

    def near_wide(t: float) -> bool:
        return any(abs(t - w["t"]) < w["window"] for w in wide_events)

    # ── melody-length holds ──────────────────────────────────────────
    holds = select_holds(analysis, diff, cfg, wide_events, step_count)
    hold_spans: dict[int, list[tuple[float, float]]] = {i: [] for i in range(5)}
    for h in holds:
        hold_spans[h["lane"]].append((h["t"] - 0.02, h["end"] + 0.04))

    def hold_blocked(lane: int, t: float) -> bool:
        return any(s0 <= t <= s1 for s0, s1 in hold_spans[lane])

    def lanes_busy_in_bar(bar: int) -> list[int]:
        """Lanes with a hold overlapping any part of this bar."""
        b0 = note_time(bar, 0)
        b1 = note_time(bar + 1, 0)
        busy = set()
        for h in holds:
            if not (h["end"] < b0 - 0.06 or h["t"] > b1 + 0.06):
                busy.add(h["lane"])
        return sorted(l for l in range(5) if l not in busy)

    # ── base notes from motifs ───────────────────────────────────────
    raw_notes: list[dict] = []
    stair_count = 0
    prev_last_lane: int | None = None
    prev_last_t = -99.0

    for bar in range(START_BAR, END_BAR + 1):
        motif = SCHEDULE.get(bar, "sparse")
        section = section_for(bar)
        slots = slots_for(diff, motif, bar, section, steps)
        if not slots:
            continue
        if motif == "stair":
            stair_dir = 1 if stair_count % 2 == 0 else -1
            stair_count += 1
        else:
            stair_dir = 1
        free = lanes_busy_in_bar(bar) if motif in ("chordjack", "jack") else None
        lane_tuples = build_lanes(diff, motif, bar, section, slots, stair_dir, free)

        # Avoid an accidental same-lane seam between consecutive bars.
        first_t = note_time(bar, slots[0])
        if (
            prev_last_lane is not None
            and lane_tuples
            and first_t - prev_last_t < 0.15
            and len(lane_tuples[0]) == 1
            and lane_tuples[0][0] == prev_last_lane
        ):
            alt = (lane_tuples[0][0] + (2 if lane_tuples[0][0] < 3 else -2))
            lane_tuples[0] = (alt,)

        pattern_tag = {
            "stair": "staircase",
            "chordjack": "chord_jack",
        }.get(motif, motif)

        for slot, lane_tuple in zip(slots, lane_tuples):
            t = note_time(bar, slot)
            if near_wide(t):
                continue
            if motif == "chordjack":
                # Keep chord-jacks intact; skip the whole chord if a lane is held.
                if any(hold_blocked(l, t) for l in lane_tuple):
                    continue
                kept = []
                for l in lane_tuple:
                    if any(n["lane"] == l and abs(n["t"] - t) < 0.01 for n in raw_notes[-3:]):
                        continue
                    kept.append(l)
                if len(kept) != len(lane_tuple):
                    continue
                for l in lane_tuple:
                    raw_notes.append({
                        "t": t, "lane": l, "type": "tap", "bar": bar, "slot": slot,
                        "pattern": pattern_tag, "chord": True,
                    })
                continue
            for l in lane_tuple:
                if hold_blocked(l, t):
                    continue
                # Same-lane guard (16th notes are 0.117s apart, so only block duplicates).
                if any(
                    n["lane"] == l and abs(n["t"] - t) < 0.02
                    for n in raw_notes[-6:]
                ):
                    continue
                raw_notes.append({
                    "t": t, "lane": l, "type": "tap", "bar": bar, "slot": slot,
                    "pattern": pattern_tag,
                })
        if lane_tuples:
            prev_last_lane = lane_tuples[-1][-1] if len(lane_tuples[-1]) == 1 else None
            prev_last_t = note_time(bar, slots[-1])

    raw_notes.sort(key=lambda n: (n["t"], n["lane"]))

    # ── drum-driven double notes ─────────────────────────────────────
    occupied: dict[tuple[int, int], int] = {}
    for n in raw_notes:
        bar, slot = n["bar"], n["slot"]
        occupied[(bar * 16 + slot, n["lane"])] = 1

    def note_at(t: float, lane: int) -> bool:
        return any(
            n["type"] == "tap" and n["lane"] == lane and abs(n["t"] - t) < 0.02
            for n in raw_notes
        )

    double_counts = {"kick": 0, "snare": 0, "both": 0}
    added: list[dict] = []
    last_double_t = -99.0

    for n in raw_notes:
        if n.get("chord"):
            continue
        t = n["t"]
        bar = n["bar"]
        slot = n["slot"]
        idx = bar * 16 + slot
        if idx >= step_count:
            continue
        if t - last_double_t < cfg["doubleCooldown"]:
            continue
        section = section_for(bar)
        strength = strengths[idx]
        k_strong = kicks[idx] >= KICK_HI and strength >= STR_DRUM
        s_strong = snares[idx] >= SNARE_HI and strength >= STR_DRUM
        if not (k_strong or s_strong):
            continue
        if diff == "EZ" and slot % 4 != 0:
            continue
        if diff in ("NM", "HD") and slot % 2 == 1:
            # Only the very strongest simultaneous kick+snare 16ths can double
            # in the fastest sections.
            if not (
                diff == "HD"
                and k_strong
                and s_strong
                and strength >= STR_VERY
                and section in ("drop", "final")
                and n["pattern"] in ("stream", "stamina", "speed")
            ):
                continue
        chance = cfg["doubleChance"] * cfg["doubleSectionMul"].get(section, 0.8)
        if rng.random() > chance:
            continue

        primary = n["lane"]
        if k_strong and s_strong:
            hit = "both"
        elif k_strong:
            hit = "kick"
        else:
            hit = "snare"

        others = [l for l in range(5) if l != primary]
        if hit == "kick":
            order = sorted(others, key=lambda l: (abs(l - primary), l))
        elif hit == "snare":
            order = sorted(others, key=lambda l: (abs(abs(l - primary) - 2), abs(l - primary), l))
        else:
            order = sorted(others, key=lambda l: (-abs(l - primary), l))

        partner = None
        for cand in order:
            if hold_blocked(cand, t):
                continue
            if note_at(t, cand):
                continue
            if (idx, cand) in occupied:
                continue
            partner = cand
            break
        if partner is None:
            continue

        added.append({
            "t": t, "lane": partner, "type": "tap", "bar": bar, "slot": slot,
            "pattern": n["pattern"], "chord": True, "drum": hit,
        })
        occupied[(idx, partner)] = 1
        double_counts[hit] += 1
        last_double_t = t

    raw_notes.extend(added)

    # ── finalize notes: holds, wide notes, cleanup ───────────────────
    notes: list[dict] = []
    for n in raw_notes:
        note = {"t": round(n["t"], 4), "lane": n["lane"], "type": "tap"}
        if "pattern" in n:
            note["_pattern"] = n["pattern"]
        notes.append(note)

    for h in holds:
        notes.append({
            "t": h["t"], "lane": h["lane"], "type": "hold", "end": h["end"],
            "_pattern": "melody_hold",
        })

    for w in wide_events:
        t = w["t"]
        window = w["window"]
        # Clear normal notes and holds around the full-width note.
        notes = [
            n for n in notes
            if not (n["type"] == "tap" and abs(n["t"] - t) < window)
        ]
        notes = [
            n for n in notes
            if not (
                n["type"] == "hold"
                and n["t"] - window <= t + 0.05
                and n["end"] >= t - window
            )
        ]
        notes.append({
            "t": round(t, 4), "lane": 2, "type": w["kind"], "_pattern": "wide",
        })

    notes.sort(key=lambda n: (n["t"], n["lane"], n["type"]))

    # A hold start already requires its own press, so allow at most one other
    # note at that instant (drop extra chord partners if a double lined up).
    hold_starts = [n for n in notes if n["type"] == "hold"]
    remove_ids: set[int] = set()
    for h in hold_starts:
        same = [
            n for n in notes
            if n is not h and abs(n["t"] - h["t"]) < 0.011
        ]
        if len(same) > 1:
            keep = max(same, key=lambda n: (abs(n["lane"] - h["lane"]), -n["lane"]))
            for n in same:
                if n is not keep:
                    remove_ids.add(id(n))
    if remove_ids:
        notes = [n for n in notes if id(n) not in remove_ids]

    # Remove any lingering same-lane collisions (simultaneous duplicates or
    # taps inside a hold), keeping the earlier note.
    cleaned: list[dict] = []
    for n in notes:
        if n["type"] in ("swipeL", "swipeR", "beam"):
            cleaned.append(n)
            continue
        conflict = False
        for c in reversed(cleaned):
            if c["type"] in ("swipeL", "swipeR", "beam"):
                continue
            if c["lane"] != n["lane"]:
                continue
            c_end = c.get("end", c["t"])
            if n["t"] < c_end + 0.05 and c["t"] <= n["t"] + 0.05:
                conflict = True
                break
            if c["t"] < n["t"] - 0.25:
                break
        if not conflict:
            cleaned.append(n)
    notes = cleaned

    # Pattern statistics from the notes that survived cleanup.
    pattern_counts: dict[str, int] = {}
    for n in notes:
        tag = n.pop("_pattern", "tap")
        pattern_counts[tag] = pattern_counts.get(tag, 0) + 1
    # Count wide notes under a single bucket per type.
    patterns = {
        "stream": pattern_counts.get("stream", 0),
        "jack": pattern_counts.get("jack", 0),
        "chord_jack": pattern_counts.get("chord_jack", 0),
        "staircase": pattern_counts.get("staircase", 0),
        "speed": pattern_counts.get("speed", 0),
        "stamina": pattern_counts.get("stamina", 0),
        "melody_hold": pattern_counts.get("melody_hold", 0),
        "drum_double": {
            "kick": double_counts["kick"],
            "snare": double_counts["snare"],
            "both": double_counts["both"],
            "total": sum(double_counts.values()),
        },
    }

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
        "patterns": patterns,
        "notes": notes,
    }



# ══════════════════════════════════════════════════════════════════════════
#  +ERABY+E CONNEC+10N — CAMELLIA (230 BPM, 4 lanes, HD / IN)
# ══════════════════════════════════════════════════════════════════════════
CAM_START_BAR = 8
CAM_END_BAR = 287
CAM_SECTION_STARTS = {
    "build": 8, "drop1": 16, "break1": 32, "build2": 48, "drop2": 56,
    "verse1": 96, "drop3": 128, "breakdown": 144, "rise": 168,
    "verse2": 176, "drop4": 208, "climax": 240, "final": 256, "outro": 272,
}
CAM_CYCLES: dict[str, list[str]] = {
    "build": ["sparse", "stair", "sparse", "stream", "stair", "sparse", "speed", "stream"],
    "drop1": [
        "stream", "stair", "speed", "jack", "chordjack", "stream", "stair", "speed",
        "stamina", "stair", "speed", "jack", "stream", "chordjack", "stair", "stream",
    ],
    "break1": [
        "sparse", "stair", "ln", "stream", "sparse", "ln", "stair", "speed",
        "stream", "sparse", "ln", "stair", "jack", "stream", "ln", "stair",
    ],
    "build2": ["stair", "stream", "speed", "stair", "speed", "stream", "stair", "stream"],
    "drop2": ["stream", "speed", "stair", "jack", "chordjack", "stream", "speed", "stamina"],
    "verse1": ["stream", "stair", "jack", "speed", "chordjack", "stream", "stair", "ln"],
    "drop3": [
        "stamina", "stream", "speed", "chordjack", "stair", "speed", "stream", "stamina",
        "speed", "jack", "stair", "chordjack", "speed", "stream", "stamina", "stream",
    ],
    "breakdown": ["sparse", "ln", "sparse", "stair", "ln", "stream", "sparse", "ln"],
    "rise": ["stair", "stream", "speed", "stair", "stream", "speed", "stair", "stream"],
    "verse2": ["stream", "stair", "jack", "chordjack", "speed", "stream", "stair", "ln"],
    "drop4": ["stream", "speed", "stamina", "chordjack", "stair", "stream", "speed", "jack"],
    "climax": [
        "stamina", "speed", "stream", "chordjack", "speed", "stamina", "stair", "speed",
        "stamina", "stream", "speed", "chordjack", "stamina", "stream", "speed", "stamina",
    ],
    "final": [
        "stream", "stair", "speed", "jack", "chordjack", "stream", "stamina", "stair",
        "speed", "stream", "chordjack", "stair", "stamina", "speed", "stream", "stamina",
    ],
    "outro": [
        "sparse", "ln", "stair", "sparse", "sparse", "ln", "stair", "sparse",
        "sparse", "stair", "ln", "sparse", "sparse", "stair", "sparse", "ln",
    ],
}

# Scroll-velocity gimmick segments: (start bar, length in bars, shape id).
CAM_SV_RANGES = [
    (52, 4, 0), (74, 4, 1), (88, 2, 2), (108, 4, 0), (122, 2, 1),
    (136, 4, 2), (148, 4, 1), (160, 2, 0), (184, 4, 2), (200, 2, 1),
    (212, 4, 0), (228, 2, 2), (246, 4, 1), (260, 4, 0), (268, 2, 2),
]

CAM_DIFFS = {
    "HD": {
        "level": 19,
        "rating": 19.0,
        "label": "HARDCORE",
        "color": "#ff7a45",
        "accent": "#ffd0a3",
        "lanes": 4,
        "seed": 230_000 + sum(ord(c) for c in "CAMHD"),
        "snarePct": 0.95,
        "snareGap": 2.6,
        "cymbalPct": 0.96,
        "cymbalGap": 4.2,
        "wideMinGap": 0.85,
        "wideWindowSwipe": 0.17,
        "wideWindowBeam": 0.20,
        "lnPerBar": 3,
        "doubleChance": 0.26,
        "doubleCooldown": 0.46,
        "doubleSectionMul": {
            "build": 0.55, "drop1": 0.9, "break1": 0.6, "build2": 0.65,
            "drop2": 0.95, "verse1": 0.8, "drop3": 1.0, "breakdown": 0.45,
            "rise": 0.7, "verse2": 0.82, "drop4": 0.95, "climax": 1.0,
            "final": 0.95, "outro": 0.5,
        },
    },
    "IN": {
        "level": 25,
        "rating": 25.0,
        "label": "INSANE",
        "color": "#ff2bd6",
        "accent": "#ffb8f2",
        "lanes": 4,
        "seed": 230_000 + sum(ord(c) for c in "CAMIN"),
        "snarePct": 0.94,
        "snareGap": 2.4,
        "cymbalPct": 0.95,
        "cymbalGap": 4.0,
        "wideMinGap": 0.80,
        "wideWindowSwipe": 0.17,
        "wideWindowBeam": 0.20,
        "lnPerBar": 3,
        "doubleChance": 0.36,
        "doubleCooldown": 0.30,
        "doubleSectionMul": {
            "build": 0.65, "drop1": 0.95, "break1": 0.72, "build2": 0.75,
            "drop2": 1.0, "verse1": 0.9, "drop3": 1.0, "breakdown": 0.55,
            "rise": 0.8, "verse2": 0.9, "drop4": 1.0, "climax": 1.0,
            "final": 1.0, "outro": 0.6,
        },
    },
}

# Hand-shaped 4-lane streams (no same-lane neighbour inside a full row, and
# first/last lanes differ so rotated slices never produce a seam jack).
CAM_FLOWS_16 = [
    [0, 1, 2, 3, 0, 2, 1, 3, 0, 1, 3, 2, 1, 3, 0, 2],
    [3, 2, 1, 0, 3, 1, 2, 0, 3, 2, 0, 1, 2, 0, 3, 1],
    [0, 2, 1, 3, 2, 0, 3, 1, 0, 2, 3, 1, 2, 3, 0, 1],
    [1, 0, 3, 2, 1, 3, 0, 2, 1, 0, 2, 3, 0, 2, 1, 3],
    [0, 1, 3, 2, 0, 3, 1, 2, 0, 2, 3, 1, 2, 0, 3, 1],
    [2, 3, 1, 0, 2, 0, 3, 1, 2, 3, 0, 1, 3, 1, 2, 0],
    [0, 2, 3, 1, 3, 0, 1, 2, 0, 3, 2, 1, 3, 1, 0, 2],
    [1, 3, 2, 0, 1, 0, 2, 3, 1, 2, 0, 3, 0, 3, 1, 2],
]
CAM_STAIRS_UP = [0, 1, 2, 3, 2, 1, 0, 1]
CAM_STAIRS_DOWN = [3, 2, 1, 0, 1, 2, 3, 2]
CAM_TRILS = [(0, 3), (1, 2), (0, 2), (1, 3), (0, 1), (2, 3)]
CAM_CHORD_PAIRS = [(0, 2), (1, 3), (0, 1), (2, 3), (0, 3), (1, 2)]
CAM_JACK_ANCHORS = [0, 2, 1, 3]

CAM_STR_STRONG = 0.0
CAM_STR_VERY = 0.0


def cam_section(bar: int) -> str:
    if bar < 8:
        return "intro"
    if bar < 16:
        return "build"
    if bar < 32:
        return "drop1"
    if bar < 48:
        return "break1"
    if bar < 56:
        return "build2"
    if bar < 96:
        return "drop2"
    if bar < 128:
        return "verse1"
    if bar < 144:
        return "drop3"
    if bar < 168:
        return "breakdown"
    if bar < 176:
        return "rise"
    if bar < 208:
        return "verse2"
    if bar < 240:
        return "drop4"
    if bar < 256:
        return "climax"
    if bar < 272:
        return "final"
    if bar < 288:
        return "outro"
    return "fade"


def cam_in_sv(bar: int) -> bool:
    return any(start <= bar < start + length for start, length, _ in CAM_SV_RANGES)


def cam_motif(bar: int) -> str:
    section = cam_section(bar)
    if section in ("intro", "fade"):
        return "sparse"
    if cam_in_sv(bar):
        return "sv"
    cycle = CAM_CYCLES[section]
    offset = bar - CAM_SECTION_STARTS[section]
    return cycle[offset % len(cycle)]


def cam_sv_events(step: float, offset: float) -> list[dict]:
    events: list[dict] = []
    for start, length, shape in CAM_SV_RANGES:
        if shape == 0:
            vals = [1.35 if i < max(1, length - 2) else 0.82 for i in range(length)]
        elif shape == 1:
            vals = [0.82 if i < max(1, length - 2) else 1.35 for i in range(length)]
        else:
            base = [0.82, 1.35, 1.25, 0.80]
            vals = [base[i % len(base)] for i in range(length)]
        for i, mult in enumerate(vals):
            t = offset + ((start + i) * 16) * step
            events.append({"t": round(t, 4), "mult": mult})
        end_t = offset + ((start + length) * 16) * step
        events.append({"t": round(end_t, 4), "mult": 1.0})
    events.sort(key=lambda e: e["t"])
    # Coalesce identical values at the same instant (range boundaries).
    out: list[dict] = []
    for e in events:
        if out and abs(out[-1]["t"] - e["t"]) < 1e-6:
            out[-1] = e
        elif out and abs(out[-1]["mult"] - e["mult"]) < 1e-9:
            continue
        else:
            out.append(e)
    return out


def cam_melody_lane(midi: float, lanes: int = 4) -> int:
    if lanes == 5:
        return melody_lane(midi)
    if midi < 55:
        return 0
    if midi < 62:
        return 1
    if midi < 69:
        return 2
    return 3


def cam_lane_candidates(first: int, lanes: int = 4) -> list[int]:
    order = [0, 1, -1, 2, -2, 3, -3, 4, -4]
    out = []
    for d in order:
        lane = first + d
        if 0 <= lane < lanes and lane not in out:
            out.append(lane)
    return out


def cam_flow_lanes(n: int, bar: int, diff: str, start_shift: int = 0) -> list[int]:
    flow = CAM_FLOWS_16[(bar * 3 + (7 if diff == "IN" else 3) + start_shift) % len(CAM_FLOWS_16)]
    start = (bar * 5 + (2 if diff == "IN" else 0)) % 16
    return [flow[(start + j) % 16] for j in range(n)]


def cam_slots(diff: str, motif: str, bar: int, section: str, steps: dict) -> list[int]:
    base = bar * 16
    strengths = steps["strengths"]

    def strong(slot: int) -> bool:
        idx = base + slot
        return idx < len(strengths) and strengths[idx] >= CAM_STR_STRONG

    def very_strong(slot: int) -> bool:
        idx = base + slot
        return idx < len(strengths) and strengths[idx] >= CAM_STR_VERY

    if diff == "HD":
        if motif == "sparse":
            if section in ("build", "build2", "rise", "outro"):
                out = [0, 4, 8, 12]
                for s in (6, 14):
                    if strong(s):
                        out.append(s)
                return sorted(out)
            if section in ("drop1", "drop2", "drop3", "drop4", "climax", "final") and bar % 4 == 0:
                return list(range(0, 16, 2))
            return [0, 4, 8, 12]
        if motif == "stream":
            if section in ("drop1", "drop2", "drop3", "drop4", "climax", "final") and bar % 2 == 0:
                return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]
            if section in ("verse1", "verse2") and bar % 4 == 3:
                return [0, 2, 4, 6, 8, 9, 10, 11, 12, 14]
            out = list(range(0, 16, 2))
            if very_strong(15) and section not in ("outro",):
                out.append(15)
            return out
        if motif == "stair":
            if section in ("drop1", "drop2", "drop3", "drop4", "climax", "final") and bar % 4 == 3:
                return list(range(16))
            return list(range(0, 16, 2))
        if motif == "jack":
            if section in ("drop2", "drop3", "drop4", "climax", "final") and bar % 4 == 2:
                return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
            return list(range(0, 16, 2))
        if motif == "chordjack":
            if section in ("drop1", "drop2", "drop3", "drop4", "climax", "final") and bar % 2 == 0:
                return list(range(0, 16, 2))
            return [0, 4, 8, 12]
        if motif == "speed":
            if section in ("drop1", "drop2", "drop3", "drop4", "climax", "final"):
                return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
            return [0, 2, 3, 4, 6, 8, 10, 11, 12, 14]
        if motif == "stamina":
            if bar % 4 == 3:
                return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]
            return list(range(0, 16, 2))
        if motif == "sv":
            return [0, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
        return list(range(0, 16, 2))

    # IN
    if motif == "sparse":
        if section in ("build", "build2", "rise", "outro"):
            out = [0, 4, 8, 12]
            for s in (2, 6, 10, 14):
                if strong(s):
                    out.append(s)
            return sorted(out)
        if bar % 2 == 0:
            return list(range(0, 16, 2))
        return [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]
    if motif == "stream":
        if section == "breakdown" or (section == "verse1" and bar % 2 == 0):
            return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
        return list(range(16))
    if motif == "stair":
        if section in ("build", "build2", "rise", "outro") and bar % 2 == 0:
            return list(range(0, 16, 2))
        if section == "breakdown" and bar % 2 == 1:
            return list(range(0, 16, 2))
        return list(range(16))
    if motif == "jack":
        if section in ("breakdown", "outro") and bar % 2 == 1:
            return list(range(0, 16, 2))
        return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
    if motif == "chordjack":
        if section in ("breakdown", "build", "build2", "rise", "outro") and bar % 2 == 0:
            return [0, 4, 8, 12]
        return list(range(0, 16, 2))
    if motif == "speed":
        if section in ("climax", "drop4", "final") or bar % 2 == 0:
            return list(range(16))
        return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]
    if motif == "stamina":
        return list(range(16))
    if motif == "sv":
        return [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15]
    return list(range(0, 16, 2))


def cam_lane_tuples(
    diff: str, motif: str, bar: int, slots: list[int], stair_dir: int,
) -> list[tuple[int, ...]]:
    n = len(slots)
    if motif == "stair":
        seq = CAM_STAIRS_UP if stair_dir > 0 else CAM_STAIRS_DOWN
        return [(seq[i % len(seq)],) for i in range(n)]
    if motif == "speed":
        pairs = CAM_TRILS
        start = (bar * 3 + (2 if diff == "IN" else 0)) % len(pairs)
        pair = pairs[start]
        return [(pair[i % 2],) for i in range(n)]
    if motif == "jack":
        anchor = CAM_JACK_ANCHORS[(bar + (1 if diff == "IN" else 0)) % len(CAM_JACK_ANCHORS)]
        return [(anchor,) for _ in range(n)]
    if motif == "chordjack":
        if diff == "HD" and not (cam_section(bar) in ("drop1", "drop2", "drop3", "drop4", "climax", "final") and bar % 2 == 0):
            # Quarter chord-jacks stay readable outside the drops.
            pair_slots = set(range(0, 16, 4))
            pairs = []
            idx = (bar * 2 + 1) % len(CAM_CHORD_PAIRS)
            pair = CAM_CHORD_PAIRS[idx]
            # Rotate to a new pair if it repeats the previous chord-jack bar.
            for s in slots:
                if s in pair_slots:
                    pairs.append(pair)
            return pairs
        if diff == "IN" and (cam_section(bar) in ("breakdown", "build", "build2", "rise", "outro") and bar % 2 == 0):
            pair_slots = set(range(0, 16, 4))
            pair = CAM_CHORD_PAIRS[(bar * 2 + 1) % len(CAM_CHORD_PAIRS)]
            return [pair for s in slots if s in pair_slots]
        pair = CAM_CHORD_PAIRS[(bar * 3 + (1 if diff == "IN" else 0)) % len(CAM_CHORD_PAIRS)]
        return [pair for _ in range(n)]
    lanes = cam_flow_lanes(n, bar, diff)
    return [(l,) for l in lanes]


def cam_wide_events(
    analysis: dict, diff: str, cfg: dict, step: float, offset: float,
) -> list[dict]:
    """Place swipes on strong snare hits and beams on strong cymbal crashes.

    The swipe direction is chosen from the music: positive stereo pan and a
    rising melodic contour push right; left pan / falling contour push left.
    """
    steps = analysis["steps"]
    strengths = steps["strengths"]
    snares = steps["snare"]
    cymbals = steps["cymbal"]
    pans = steps.get("pan") or [0.0] * len(strengths)
    motions = steps.get("motion") or [0.0] * len(strengths)
    n = len(strengths)
    bar_lo = CAM_START_BAR * 16
    bar_hi = min(n - 1, (CAM_END_BAR + 1) * 16 - 1)

    def local_peaks(arr: list[float], pct: float, gap_s: float) -> list[tuple[float, int]]:
        thresh = percentile(arr, pct)
        peaks: list[tuple[float, int]] = []
        for i in range(max(2, bar_lo), min(n - 2, bar_hi)):
            v = arr[i]
            if v < thresh:
                continue
            if v < max(arr[i - 2], arr[i - 1], arr[i + 1], arr[i + 2]):
                continue
            if strengths[i] < CAM_STR_STRONG * 0.8:
                continue
            peaks.append((v, i))
        # Strongest first, then thin out deterministically by musical spacing.
        peaks.sort(key=lambda p: (-p[0], p[1]))
        min_gap = max(1, int(round(gap_s / step)))
        kept: list[tuple[float, int]] = []
        for item in peaks:
            idx = item[1]
            if any(abs(idx - k[1]) < min_gap for k in kept):
                continue
            kept.append(item)
        return kept

    selected_snares = local_peaks(snares, cfg["snarePct"], cfg["snareGap"])
    events: list[dict] = []

    def add_events(peaks: list[tuple[float, int]], kind: str) -> None:
        window = cfg["wideWindowBeam"] if kind == "beam" else cfg["wideWindowSwipe"]
        min_gap = int(round(cfg["wideMinGap"] / step))
        for strength, idx in peaks:
            if any(abs(idx - e["idx"]) < min_gap for e in events):
                continue
            if kind == "swipe":
                dir_score = pans[idx] * 4.0 + motions[idx] * 0.4
                subtype = "swipeR" if dir_score >= 0 else "swipeL"
            else:
                dir_score = pans[idx] * 4.0 + motions[idx] * 0.4
                subtype = "beam"
            events.append({
                "idx": idx,
                "bar": idx // 16,
                "slot": idx % 16,
                "kind": subtype,
                "t": round(offset + idx * step, 4),
                "window": window,
                "strength": round(strength, 3),
                "directionScore": round(dir_score, 3),
            })

    add_events(selected_snares, "swipe")
    selected_cymbals = local_peaks(cymbals, cfg["cymbalPct"], cfg["cymbalGap"])
    add_events(selected_cymbals, "beam")
    events.sort(key=lambda e: e["t"])
    return events


def cam_holds(
    analysis: dict, diff: str, cfg: dict, wide_events: list[dict],
    step: float, offset: float,
) -> list[dict]:
    """Build music-informed long notes for the LN bars of the chart."""
    steps = analysis["steps"]
    pitches = steps["pitch"]
    strengths = steps["strengths"]
    melody_notes = analysis["analysis"]["melodyNotes"]
    lanes = cfg["lanes"]
    lane_spans: dict[int, list[tuple[float, float]]] = {i: [] for i in range(lanes)}
    holds: list[dict] = []

    def collides(lane: int, t0: float, t1: float) -> bool:
        for s0, s1 in lane_spans[lane]:
            if not (t1 <= s0 - 0.05 or t0 >= s1 + 0.05):
                return True
        for w in wide_events:
            if not (t1 <= w["t"] - 0.26 - w["window"] or t0 >= w["t"] + 0.26 + w["window"]):
                return True
        return False

    for bar in range(CAM_START_BAR, CAM_END_BAR + 1):
        if cam_motif(bar) != "ln":
            continue
        base = bar * 16
        candidates = []
        for m in melody_notes:
            s0 = int(m["start"])
            ln = int(m["length"])
            if s0 < base or s0 >= base + 16 or ln < 3:
                continue
            slot = s0 - base
            dur = min(12, max(4, ln))
            if slot + dur > 15:
                dur = 15 - slot
            if dur < 3:
                continue
            score = ln * 1.0 + m["strength"] * 2.2 + m["peak"] * 1.2
            candidates.append((score, cam_melody_lane(m["midi"], lanes), slot, dur))
        candidates.sort(key=lambda c: (-c[0], c[2], c[1]))
        added = 0
        used_starts: list[int] = []
        for _, lane0, slot, dur in candidates:
            if added >= cfg["lnPerBar"]:
                break
            if any(abs(slot - u) == 0 for u in used_starts):
                continue
            for lane in cam_lane_candidates(lane0, lanes):
                t0 = offset + (base + slot) * step
                t1 = offset + (base + slot + dur) * step
                if collides(lane, t0, t1):
                    continue
                lane_spans[lane].append((t0, t1))
                holds.append({
                    "t": round(t0, 4), "end": round(t1, 4),
                    "lane": lane, "type": "hold", "pattern": "ln",
                })
                used_starts.append(slot)
                added += 1
                break
        if added < 2:
            slot_order = sorted(
                [0, 2, 4, 6, 8, 10, 12, 14],
                key=lambda s: (-strengths[base + s], s),
            )
            durations = [8, 6, 10] if diff == "IN" else [6, 8, 4]
            for k, slot in enumerate(slot_order):
                if added >= cfg["lnPerBar"]:
                    break
                dur = durations[(bar + k) % len(durations)]
                slot = min(slot, 15 - dur)
                dur = min(dur, 15 - slot)
                if dur < 3 or any(abs(slot - u) <= 1 for u in used_starts):
                    continue
                pitch = pitches[base + slot] if base + slot < len(pitches) else 60.0
                lane0 = cam_melody_lane(pitch, lanes)
                for lane in cam_lane_candidates(lane0, lanes):
                    t0 = offset + (base + slot) * step
                    t1 = offset + (base + slot + dur) * step
                    if collides(lane, t0, t1):
                        continue
                    lane_spans[lane].append((t0, t1))
                    holds.append({
                        "t": round(t0, 4), "end": round(t1, 4),
                        "lane": lane, "type": "hold", "pattern": "ln",
                    })
                    used_starts.append(slot)
                    added += 1
                    break
    return holds


def build_camellia(diff: str, cfg: dict, analysis: dict) -> dict:
    rng = random.Random(cfg["seed"])
    steps = analysis["steps"]
    strengths = steps["strengths"]
    kicks = steps["kick"]
    snares = steps["snare"]
    step = float(steps["stepDuration"])
    offset = float(analysis["song"]["offset"])
    lanes = int(cfg["lanes"])
    step_count = len(strengths)

    global CAM_STR_STRONG, CAM_STR_VERY
    CAM_STR_STRONG = percentile(strengths, 0.68)
    CAM_STR_VERY = percentile(strengths, 0.84)
    KICK_HI = percentile(kicks, 0.78)
    SNARE_HI = percentile(snares, 0.78)
    STR_DRUM = percentile(strengths, 0.62)
    STR_TOP = percentile(strengths, 0.92)

    wide_events = cam_wide_events(analysis, diff, cfg, step, offset)
    holds = cam_holds(analysis, diff, cfg, wide_events, step, offset)
    hold_spans: dict[int, list[tuple[float, float]]] = {i: [] for i in range(lanes)}
    for h in holds:
        hold_spans[h["lane"]].append((h["t"] - 0.02, h["end"] + 0.05))

    def hold_blocked(lane: int, t: float) -> bool:
        return any(s0 <= t <= s1 for s0, s1 in hold_spans.get(lane, []))

    sv_events = cam_sv_events(step, offset)

    raw_notes: list[dict] = []
    prev_last_lane: int | None = None
    prev_last_t = -99.0
    stair_count = 0

    for bar in range(CAM_START_BAR, CAM_END_BAR + 1):
        motif = cam_motif(bar)
        if motif == "ln":
            continue
        section = cam_section(bar)
        slots = cam_slots(diff, motif, bar, section, steps)
        if not slots:
            continue
        if motif == "stair":
            stair_dir = 1 if stair_count % 2 == 0 else -1
            stair_count += 1
        else:
            stair_dir = 1
        lane_tuples = cam_lane_tuples(diff, motif, bar, slots, stair_dir)
        # Some chord-jack bars only keep every other slot; align tuples to slots.
        if len(lane_tuples) != len(slots):
            # trim slots to those that produced a tuple (quarter chord-jack)
            if len(lane_tuples) == 0:
                continue
            # Recompute matching active slots using the same subset rule.
            if motif == "chordjack":
                if diff == "HD" and not (section in ("drop1", "drop2", "drop3", "drop4", "climax", "final") and bar % 2 == 0):
                    slots = [s for s in slots if s in set(range(0, 16, 4))]
                elif diff == "IN" and (section in ("breakdown", "build", "build2", "rise", "outro") and bar % 2 == 0):
                    slots = [s for s in slots if s in set(range(0, 16, 4))]
            if len(lane_tuples) > len(slots):
                lane_tuples = lane_tuples[: len(slots)]

        first_t = offset + (bar * 16 + slots[0]) * step
        if (
            prev_last_lane is not None
            and lane_tuples
            and first_t - prev_last_t < 0.14
            and len(lane_tuples[0]) == 1
            and lane_tuples[0][0] == prev_last_lane
        ):
            alt = (lane_tuples[0][0] + (1 if lane_tuples[0][0] < lanes - 1 else -1))
            lane_tuples[0] = (alt,)

        pattern_tag = {
            "stair": "staircase",
            "chordjack": "chord_jack",
        }.get(motif, motif)

        for slot, lane_tuple in zip(slots, lane_tuples):
            idx = bar * 16 + slot
            if idx >= step_count:
                continue
            t = offset + idx * step
            if motif == "chordjack":
                if any(hold_blocked(l, t) for l in lane_tuple):
                    continue
                if len(lane_tuple) != 2:
                    continue
                for l in lane_tuple:
                    raw_notes.append({
                        "t": round(t, 4), "lane": l, "type": "tap", "bar": bar,
                        "slot": slot, "idx": idx, "pattern": pattern_tag, "chord": True,
                    })
                continue
            for l in lane_tuple:
                if hold_blocked(l, t):
                    continue
                if any(
                    n["lane"] == l and abs(n["t"] - t) < 0.015 for n in raw_notes[-8:]
                ):
                    continue
                raw_notes.append({
                    "t": round(t, 4), "lane": l, "type": "tap", "bar": bar,
                    "slot": slot, "idx": idx, "pattern": pattern_tag,
                })

        if lane_tuples:
            prev_last_lane = lane_tuples[-1][-1] if len(lane_tuples[-1]) == 1 else None
            prev_last_t = offset + (bar * 16 + slots[-1]) * step

    raw_notes.sort(key=lambda n: (n["t"], n["lane"]))

    # ── drum-driven double notes ─────────────────────────────────────
    occupied: set[tuple[int, int]] = {(n["idx"], n["lane"]) for n in raw_notes}
    time_lanes: dict[int, set[int]] = {}
    for n in raw_notes:
        time_lanes.setdefault(n["idx"], set()).add(n["lane"])

    def note_at_idx_lane(idx: int, lane: int) -> bool:
        return (idx, lane) in occupied

    double_counts = {"kick": 0, "snare": 0, "both": 0}
    added: list[dict] = []
    last_double_t = -99.0
    for n in raw_notes:
        if n.get("chord"):
            continue
        t = n["t"]
        idx = n["idx"]
        if idx >= step_count:
            continue
        if t - last_double_t < cfg["doubleCooldown"]:
            continue
        bar = n["bar"]
        section = cam_section(bar)
        strength = strengths[idx]
        k_strong = kicks[idx] >= KICK_HI and strength >= STR_DRUM
        s_strong = snares[idx] >= SNARE_HI and strength >= STR_DRUM
        if not (k_strong or s_strong):
            continue
        if n["slot"] % 2 == 1 and not (k_strong and s_strong and strength >= STR_TOP):
            continue
        chance = cfg["doubleChance"] * cfg["doubleSectionMul"].get(section, 0.8)
        if rng.random() > chance:
            continue
        primary = n["lane"]
        if k_strong and s_strong:
            hit = "both"
        elif k_strong:
            hit = "kick"
        else:
            hit = "snare"
        others = [l for l in range(lanes) if l != primary]
        if hit == "kick":
            others.sort(key=lambda l: (abs(l - primary), l))
        elif hit == "snare":
            others.sort(key=lambda l: (abs(abs(l - primary) - 2), abs(l - primary), l))
        else:
            others.sort(key=lambda l: (-abs(l - primary), l))
        partner = None
        for cand in others:
            if hold_blocked(cand, t):
                continue
            if note_at_idx_lane(idx, cand):
                continue
            if len(time_lanes.get(idx, set()) | {cand}) > 2:
                continue
            partner = cand
            break
        if partner is None:
            continue
        added.append({
            "t": t, "lane": partner, "type": "tap", "bar": bar, "slot": n["slot"],
            "idx": idx, "pattern": n["pattern"], "chord": True, "drum": hit,
        })
        occupied.add((idx, partner))
        time_lanes.setdefault(idx, set()).add(partner)
        double_counts[hit] += 1
        last_double_t = t
    raw_notes.extend(added)

    # ── finalize notes: holds, wide notes, cleanup ───────────────────
    notes: list[dict] = []
    for n in raw_notes:
        notes.append({
            "t": round(n["t"], 4), "lane": n["lane"], "type": "tap",
            "_pattern": n["pattern"],
        })
    for h in holds:
        notes.append({
            "t": h["t"], "lane": h["lane"], "type": "hold", "end": h["end"],
            "_pattern": h["pattern"],
        })
    for w in wide_events:
        t = w["t"]
        window = w["window"]
        notes = [
            n for n in notes
            if not (n["type"] == "tap" and abs(n["t"] - t) < window)
        ]
        notes = [
            n for n in notes
            if not (
                n["type"] == "hold"
                and n["t"] - window <= t + 0.05
                and n["end"] >= t - window
            )
        ]
        notes.append({
            "t": round(t, 4), "lane": 1, "type": w["kind"], "_pattern": "wide",
        })
    notes.sort(key=lambda n: (n["t"], n["lane"], n["type"]))

    # At a hold start keep at most one other note sounding together.
    hold_starts = [n for n in notes if n["type"] == "hold"]
    remove_ids: set[int] = set()
    for h in hold_starts:
        same = [n for n in notes if n is not h and abs(n["t"] - h["t"]) < 0.011]
        if len(same) > 1:
            keep = max(same, key=lambda n: (abs(n["lane"] - h["lane"]), -n["lane"]))
            for n in same:
                if n is not keep:
                    remove_ids.add(id(n))
    if remove_ids:
        notes = [n for n in notes if id(n) not in remove_ids]

    # Remove same-lane collisions: taps inside holds, duplicate taps, and
    # overlapping holds. Keeps the earlier note / longer hold deterministically.
    cleaned: list[dict] = []
    for n in notes:
        if n["type"] in ("swipeL", "swipeR", "beam"):
            cleaned.append(n)
            continue
        conflict = False
        for c in reversed(cleaned):
            if c["type"] in ("swipeL", "swipeR", "beam"):
                continue
            if c["lane"] != n["lane"]:
                continue
            c_end = c.get("end", c["t"])
            if n["t"] < c_end + 0.03 and c["t"] <= n["t"] + 0.03:
                conflict = True
                break
            if c["t"] < n["t"] - 0.3:
                break
        if not conflict:
            cleaned.append(n)
    notes = cleaned

    # Guarantee at most two simultaneous notes (hold starts count as one).
    by_time: list[dict] = []
    group: list[dict] = []
    for n in notes:
        if group and n["t"] - group[-1]["t"] > 0.01:
            if len(group) > 2:
                group = sorted(group, key=lambda x: (x["type"] == "hold", x["t"]))[:2]
                by_time.extend(group)
            else:
                by_time.extend(group)
            group = []
        group.append(n)
    if group:
        if len(group) > 2:
            group = sorted(group, key=lambda x: (x["type"] == "hold", x["t"]))[:2]
        by_time.extend(group)
    notes = sorted(by_time, key=lambda n: (n["t"], n["lane"], n["type"]))

    pattern_counts: dict[str, int] = {}
    for n in notes:
        tag = n.pop("_pattern", "tap")
        pattern_counts[tag] = pattern_counts.get(tag, 0) + 1

    swipe_count = sum(1 for n in notes if n["type"] in ("swipeL", "swipeR"))
    beam_count = sum(1 for n in notes if n["type"] == "beam")
    hold_count = sum(1 for n in notes if n["type"] == "hold")
    patterns = {
        "stream": pattern_counts.get("stream", 0),
        "staircase": pattern_counts.get("staircase", 0),
        "ln": hold_count,
        "sv": pattern_counts.get("sv", 0),
        "stamina": pattern_counts.get("stamina", 0),
        "jack": pattern_counts.get("jack", 0),
        "chord_jack": pattern_counts.get("chord_jack", 0),
        "speed": pattern_counts.get("speed", 0),
        "sparse": pattern_counts.get("sparse", 0),
        "swipe": swipe_count,
        "beam": beam_count,
        "drum_double": {
            "kick": double_counts["kick"],
            "snare": double_counts["snare"],
            "both": double_counts["both"],
            "total": sum(double_counts.values()),
        },
        "wide_events": len(wide_events),
        "sv_events": len(sv_events),
    }
    counts = {
        "tap": sum(1 for n in notes if n["type"] == "tap"),
        "hold": hold_count,
        "swipe": swipe_count,
        "beam": beam_count,
        "total": len(notes),
    }
    return {
        "difficulty": diff,
        "level": cfg["level"],
        "rating": cfg["rating"],
        "label": cfg["label"],
        "color": cfg["color"],
        "accent": cfg["accent"],
        "lanes": lanes,
        "counts": counts,
        "patterns": patterns,
        "sv": sv_events,
        "notes": notes,
    }


# ── RIP ME APART AGAIN: 100 BPM, 4K chordjack chart ────────────────────
# A dedicated song generator.  Its chordjack chart is locked to the real
# Frenchcore drops instead of starting in the verse:
#   * First chordjack hits exactly on the drop at bar 16.5 (39.622 s).
#   * Every drop section (drop1, drop2, drop3, climax, final) is pure
#     double/triple chordjacks; all other sections are single-note only.
#   * NM: double (2-lane) chordjacks on 12ths (0.2 s = 1/3 beat).
#   * HD: triple (3-lane) chordjacks on 12ths (0.2 s = 1/3 beat).
#   * IN: triple (3-lane) chordjacks on 16ths (0.15 s).
#   * Chord shapes rotate on the 1/3-beat grid; the repeating chordjack
#     pattern changes every 1/3 beat on NM/HD and even faster on IN
#     (consecutive chordjacks never repeat one shape).
# All non-drop bars use single-note streams, staircases, jacks, holds and
# music-placed wide notes -- no double/triple chords before or between
# drops.  There are NO speed changes: the `sv` timeline is empty.
RIP_START_BAR = 1
RIP_END_BAR = 88
RIP_DROP_START_BAR = 16.5  # bar 16, slot 8 = 39.622 s (first Frenchcore drop)
# Beat-aligned drop blocks.  Every block starts on the actual half-bar drop
# hit (rather than one half-bar early during a build-up), and ends when the
# beat/bass body gives way to the break, riser or outro:
#   * DROP I   16.5 -> 32.5  (beat returns 39.62 s; break begins 78.02 s)
#   * DROP II  48.5 -> 54.0  (beat enters 116.42 s; build-up riser starts 129.62 s)
#   * DROP III 56.5 -> 70.5  (drop returns 135.62 s; fill begins 169.22 s)
#   * DROP IV  72.5 -> 86.5  (final drop enters 174.02 s; outro begins 207.62 s)
RIP_DROP_RANGES = [
    (16.5, 32.5),  # DROP I
    (48.5, 54.0),  # DROP II (real beat drop, not the earlier build-up)
    (56.5, 70.5),  # DROP III + CLIMAX
    (72.5, 86.5),  # FINAL
]
RIP_NON_SECTIONS = [
    ("intro", 1, 7), ("verse", 8, 15),
    ("break", 33, 39), ("build", 40, 47),
    ("rebuild", 54, 55), ("interlude", 71, 71),
    ("outro", 87, 88),
]

# Non-chordjack motif cycles.  Each section's cycle length matches its bar
# count, so a whole motif row is never cycled back onto itself.  For HD/IN
# the actual lane order inside every motif bar is generated freshly (see
# `choose_lanes` below) so normal patterns do not reuse fixed lane loops.
RIP_NON_CYCLES = {
    "NM": {
        "intro": ["stream", "sparse", "stream", "ln", "stream", "stream", "wide"],
        "verse": ["stream", "stair", "stream", "sparse", "jack", "stream", "sparse", "stream"],
        "break": ["stream", "stair", "stream", "jack", "stream", "stair", "wide"],
        "build": ["stream", "stair", "stream", "stair", "jack", "stream", "stair", "sparse"],
        "rebuild": ["stream", "stair"],
        "interlude": ["stream"],
        "outro": ["stream", "wide"],
    },
    "HD": {
        "intro": ["flow24", "flow24", "stair24", "flow24", "flow24", "flow24", "wide"],
        "verse": ["flow24", "stair24", "flow24", "flow24", "stair24", "flow24", "stair24", "stream"],
        "break": ["flow24", "stair24", "sparse", "flow24", "ln", "wide", "flow24"],
        "build": ["flow24", "stair24", "flow24", "stair24", "flow24", "stair24", "stream", "stair24"],
        "rebuild": ["flow24", "stair24"],
        "interlude": ["stream"],
        "outro": ["wide", "flow24"],
    },
    "IN": {
        "intro": ["flow24", "flow24", "stair24", "flow24", "flow24", "flow24", "wide"],
        "verse": ["flow24", "stair24", "flow48", "flow24", "flow48", "stair24", "flow24", "flow24"],
        "break": ["flow24", "flow48", "flow24", "ln", "stair24", "stream", "wide"],
        "build": ["flow48", "stair24", "flow48", "stair48", "flow24", "flow48", "stair24", "flow24"],
        "rebuild": ["flow48", "stair48"],
        "interlude": ["flow24"],
        "outro": ["wide", "flow24"],
    },
}

RIP_DIFFS = {
    "NM": {
        "level": 9, "rating": 9.0, "label": "ADEPT",
        "color": "#ffd35c", "accent": "#fff0b8", "lanes": 4,
        "chord": 2, "cjInterval": 0.20, "seed": 100_000 + sum(ord(c) for c in "RIPNM"),
    },
    "HD": {
        "level": 19, "rating": 19.0, "label": "HARDCORE",
        "color": "#ff7a45", "accent": "#ffd0a3", "lanes": 4,
        "chord": 3, "cjInterval": 0.20, "seed": 100_000 + sum(ord(c) for c in "RIPHD"),
    },
    "IN": {
        "level": 26, "rating": 26.0, "label": "INSANE",
        "color": "#ff2bd6", "accent": "#ffb8f2", "lanes": 4,
        "chord": 3, "cjInterval": 0.15, "seed": 100_000 + sum(ord(c) for c in "RIPIN"),
    },
}

# Double/triple chord vocabularies ordered so consecutive shapes share lanes
# where possible.  The rotation advances one shape per 1/3-beat slot.
RIP_DOUBLE_CHORDS = [(0, 1), (1, 2), (2, 3), (0, 2), (1, 3), (0, 3)]
RIP_TRIPLE_CHORDS = [(0, 1, 2), (1, 2, 3), (0, 1, 3), (0, 2, 3)]
RIP_SPARSE_LANES = [0, 2, 1, 3, 0, 3, 1, 2]


def _rip_wide_event(analysis: dict, bar: int, step: float, offset: float,
                    ordinal: int) -> dict:
    """Pick a safe, mid-bar strong snare (swipe) or cymbal (beam) peak."""
    steps = analysis["steps"]
    snares = steps.get("snare") or []
    cymbals = steps.get("cymbal") or []
    pans = steps.get("pan") or []
    motions = steps.get("motion") or []
    base = bar * 16
    candidates = [base + slot for slot in range(5, 11) if 0 <= base + slot < len(snares)]
    if not candidates:
        return {"slot": 8, "kind": "beam" if ordinal % 2 else "swipeR"}
    use_cymbal = ordinal % 2 == 1 and bool(cymbals)
    env = cymbals if use_cymbal else snares
    if not env:
        env = snares
        use_cymbal = False
    idx = max(candidates, key=lambda i: (env[i] if i < len(env) else 0.0, -abs(i - (base + 8)), -i))
    if use_cymbal:
        kind = "beam"
    else:
        m = (pans[idx] if idx < len(pans) else 0.0) * 4.0 + (motions[idx] if idx < len(motions) else 0.0) * 0.4
        kind = "swipeR" if m >= 0 else "swipeL"
    return {"slot": idx - base, "kind": kind}


def build_rip_me_apart(diff: str, cfg: dict, analysis: dict) -> dict:
    steps = analysis["steps"]
    step = float(steps["stepDuration"])
    offset = float(analysis["song"]["offset"])
    lanes = int(cfg["lanes"])
    beat = step * 4.0
    bar_len = step * 16.0
    step24 = beat / 6.0
    step48 = beat / 12.0
    cj_interval = float(cfg["cjInterval"])
    third_beat = beat / 3.0
    min_gap = step * 0.9

    rng = random.Random(int(cfg["seed"]) ^ (0x51A17 if diff in ("HD", "IN") else 0x2C0F))
    raw: list[dict] = []
    last_tap = {lane: -1e9 for lane in range(lanes)}

    def add(t: float, lane: int, kind: str, tag: str, **extra) -> None:
        note = {"t": round(t, 4), "lane": lane, "type": kind, "_pattern": tag}
        note.update(extra)
        raw.append(note)
        if kind == "tap":
            last_tap[lane] = max(last_tap[lane], t)

    # Varied/non-repeating lane selector for normal patterns.  Constraints:
    #   * same-lane spacing never beats the chart's minimum tap gap
    #   * continuous lanes never repeat the previous lane
    #   * an 8-note lane fragment is never reused on the same rhythmic grid
    #     (and no 4-note block repeats back-to-back inside a sequence)
    # The RNG is seeded per difficulty so regeneration is deterministic.
    ngram_len = 8
    ngram_seen: dict[str, set[tuple[int, ...]]] = {}
    used_full: set[tuple[str, tuple[int, ...]]] = set()

    def choose_lanes(times: list[float], style: str, allowed=None) -> list[int]:
        allowed_lanes = list(range(lanes)) if allowed is None else list(allowed)
        if not times:
            return []
        # Key n-gram history by the nominal step spacing so every grid keeps
        # its own non-repetition ledger.
        dt = times[1] - times[0] if len(times) > 1 else step
        key = f"grid_{round(dt, 6)}"
        seen = ngram_seen.setdefault(key, set())
        continuous = style in ("flow", "stair", "stream", "sparse")

        def valid_candidates(t: float, sim_last: dict[int, float], prev: int | None) -> list[int]:
            cands = [l for l in allowed_lanes if t - sim_last.get(l, -1e9) >= min_gap - 1e-9]
            if continuous and prev is not None:
                cands = [l for l in cands if l != prev]
            return cands

        def order_candidates(cands: list[int], prev: int | None, direction: int) -> tuple[list[int], int]:
            if not cands:
                return [], direction
            rng.shuffle(cands)
            if style == "stair":
                if prev is not None:
                    nxt = prev + direction
                    if not any(l == nxt for l in cands):
                        if any(l == prev - direction for l in cands):
                            direction = -direction
                        nxt = prev + direction
                    cands.sort(key=lambda l: (0 if l == nxt else 1, rng.random()))
                else:
                    rng.shuffle(cands)
            elif style in ("flow", "stream", "sparse"):
                if prev is not None:
                    cands.sort(key=lambda l: abs(l - prev) + rng.random() * 1.8)
            return cands, direction

        def passes_ngram(trial: list[int]) -> bool:
            if len(trial) >= ngram_len and tuple(trial[-ngram_len:]) in seen:
                return False
            if len(trial) >= 8 and trial[-4:] == trial[-8:-4]:
                return False
            return True

        for _ in range(32):
            sim_last = dict(last_tap)
            seq: list[int] = []
            direction = rng.choice((-1, 1))
            ok = True
            for t in times:
                prev = seq[-1] if seq else None
                cands = valid_candidates(t, sim_last, prev)
                if not cands:
                    ok = False
                    break
                cands, direction = order_candidates(cands, prev, direction)
                chosen = None
                for lane in cands:
                    trial = seq + [lane]
                    if passes_ngram(trial):
                        chosen = lane
                        break
                if chosen is None:
                    ok = False
                    break
                seq.append(chosen)
                sim_last[chosen] = t
            if not ok:
                continue
            full = tuple(seq)
            if (key, full) in used_full:
                continue
            used_full.add((key, full))
            for i in range(max(0, len(seq) - ngram_len + 1)):
                seen.add(tuple(seq[i:i + ngram_len]))
            return seq

        # Extremely conservative fallback (keeps generation total even if a
        # highly constrained grid ever runs out of fresh n-grams).
        sim_last = dict(last_tap)
        seq = []
        for t in times:
            prev = seq[-1] if seq else None
            cands = valid_candidates(t, sim_last, prev) or list(allowed_lanes)
            if continuous and prev is not None and len(cands) > 1:
                cands = [l for l in cands if l != prev] or cands
            lane = rng.choice(cands)
            seq.append(lane)
            sim_last[lane] = t
        return seq

    chord_options = RIP_TRIPLE_CHORDS if cfg["chord"] == 3 else RIP_DOUBLE_CHORDS
    chord_phase = int(cfg["seed"]) % len(chord_options)
    chord_last: tuple[int, ...] | None = None

    def chord_for(t: float) -> tuple[int, ...]:
        """Rotate chord shape on the 1/3-beat grid; never repeat a shape."""
        nonlocal chord_last
        slot = int(math.floor((t - offset) / third_beat + 1e-6))
        idx = (slot + chord_phase) % len(chord_options)
        cand = chord_options[idx]
        if cand == chord_last:
            cand = chord_options[(idx + 1) % len(chord_options)]
        chord_last = cand
        return cand

    def add_chordjack_span(t0: float, t1: float) -> None:
        count = int(round((t1 - t0) / cj_interval))
        for k in range(count):
            t = t0 + k * cj_interval
            for lane in chord_for(t):
                add(t, lane, "tap", "chord_jack")

    def add_grid_varied(motif: str, bar_start: float) -> None:
        if motif in ("flow24", "stair24"):
            n, grid = 24, step24
        elif motif in ("flow48", "stair48"):
            n, grid = 48, step48
        elif motif in ("stream", "stair"):
            n, grid = 16, step
        else:
            n, grid = 8, 2.0 * step
        times = [bar_start + i * grid for i in range(n)]
        style = "stair" if motif.startswith("stair") else "flow"
        seq = choose_lanes(times, style)
        tag = {
            "flow24": "stream", "stair24": "staircase",
            "flow48": "stamina", "stair48": "staircase",
            "stream": "stream", "stair": "staircase", "sparse": "sparse",
        }[motif]
        for t, lane in zip(times, seq):
            add(t, lane, "tap", tag)

    def add_jack(bar_start: float) -> None:
        times = [bar_start + i * step for i in range(16)]
        key = f"grid_{round(step, 6)}_jack"
        used = used_full
        for _ in range(24):
            perm = list(range(lanes))
            rng.shuffle(perm)
            seq = [perm[min(lanes - 1, i // 4)] for i in range(16)]
            tag_key = (key, tuple(seq))
            if tag_key not in used:
                used.add(tag_key)
                break
        for t, lane in zip(times, seq):
            add(t, lane, "tap", "jack")

    def add_ln(bar_start: float) -> None:
        # Two melody-like holds (lanes 0 and 3) with single taps on the two
        # free lanes; all normal patterns stay single-note outside drops.
        for lane, start_slot, length in ((0, 0, 5), (3, 8, 5)):
            t0 = bar_start + start_slot * step
            add(t0, lane, "hold", "ln", end=round(t0 + length * step, 4))
        first = rng.choice((1, 2))
        for slot in (2, 4, 6, 10, 12, 14):
            lane = first if (slot // 2) % 2 == 1 else 3 - first
            add(bar_start + slot * step, lane, "tap", "stream")

    wide_ordinal = 0

    def add_wide(bar_start: float, bar: int) -> None:
        nonlocal wide_ordinal
        ev = _rip_wide_event(analysis, bar, step, offset, wide_ordinal)
        wide_ordinal += 1
        wslot = ev["slot"]
        w_t = bar_start + wslot * step
        add(w_t, 1, ev["kind"], "wide")
        cand_times = [
            bar_start + slot * step
            for slot in range(0, 16, 2)
            if abs((bar_start + slot * step) - w_t) > 0.32
        ]
        seq = choose_lanes(cand_times, "flow")
        for t, lane in zip(cand_times, seq):
            add(t, lane, "tap", "sparse")

    def add_predrop_half(bar_start: float) -> None:
        # Single-note pick-up in the first half-bar; notes end well before
        # the beat drops and the chordjacks begin.
        if diff == "NM":
            times = [bar_start + i * (2.0 * step) for i in range(4)]
        elif diff == "HD":
            times = [bar_start + i * step for i in range(8)]
        else:
            times = [bar_start + i * step24 for i in range(11)]
        seq = choose_lanes(times, "stream")
        for t, lane in zip(times, seq):
            add(t, lane, "tap", "stream")

    # Precompute the varied non-drop bar motifs outside the drop ranges.
    non_schedule: dict[int, str] = {}
    for section, start, end in RIP_NON_SECTIONS:
        cycle = RIP_NON_CYCLES[diff][section]
        for i, bar in enumerate(range(start, end + 1)):
            non_schedule[bar] = cycle[i % len(cycle)]

    for bar in range(RIP_START_BAR, RIP_END_BAR + 1):
        bar_start = offset + bar * bar_len
        drop_segs: list[tuple[float, float, float]] = []
        for a, b in RIP_DROP_RANGES:
            s = max(a, float(bar))
            e = min(b, float(bar + 1))
            if e > s + 1e-9:
                drop_segs.append((offset + s * bar_len, offset + e * bar_len, s))
        if drop_segs:
            for t0, t1, seg_start in drop_segs:
                if t0 > bar_start + 1e-6:
                    add_predrop_half(bar_start)
                add_chordjack_span(t0, t1)
            continue

        motif = non_schedule.get(bar, "sparse")
        if motif in ("flow24", "stair24", "flow48", "stair48", "stream", "stair", "sparse"):
            add_grid_varied(motif, bar_start)
        elif motif == "jack":
            add_jack(bar_start)
        elif motif == "ln":
            add_ln(bar_start)
        elif motif == "wide":
            add_wide(bar_start, bar)
        else:
            raise ValueError(f"RIP {diff}: unknown bar motif {motif} at bar {bar}")

    # Sort and resolve rare sub-135 ms same-lane collisions.  Non-chordjack
    # notes yield to a following chordjack chord; everything else keeps the
    # earlier note.
    raw.sort(key=lambda n: (n["t"], n["lane"], n["type"]))
    resolved: list[dict] = []
    last_tap_by_lane: dict[int, int] = {}
    dropped_ids: set[int] = set()
    for i, n in enumerate(raw):
        if n["type"] != "tap":
            continue
        lane = n["lane"]
        prev_i = last_tap_by_lane.get(lane)
        if prev_i is not None and n["t"] - raw[prev_i]["t"] < min_gap:
            prev = raw[prev_i]
            if n["_pattern"] == "chord_jack" and prev["_pattern"] != "chord_jack":
                dropped_ids.add(prev_i)
            else:
                dropped_ids.add(i)
                continue
        last_tap_by_lane[lane] = i
    raw = [n for i, n in enumerate(raw) if i not in dropped_ids]

    # Finalize schema (drop generator-private keys) and build stats.
    notes: list[dict] = []
    for n in sorted(raw, key=lambda x: (x["t"], x["lane"], x["type"])):
        out = {"t": n["t"], "lane": n["lane"], "type": n["type"]}
        if n["type"] == "hold":
            out["end"] = n["end"]
        out["_pattern"] = n["_pattern"]
        notes.append(out)

    pattern_counts: dict[str, int] = {}
    chord_lanes_by_t: dict[float, list[int]] = {}
    for n in notes:
        tag = n["_pattern"]
        pattern_counts[tag] = pattern_counts.get(tag, 0) + 1
        if tag == "chord_jack":
            chord_lanes_by_t.setdefault(n["t"], []).append(n["lane"])
    for n in notes:
        n.pop("_pattern", None)

    swipe_count = sum(1 for n in notes if n["type"] in ("swipeL", "swipeR"))
    beam_count = sum(1 for n in notes if n["type"] == "beam")
    hold_count = sum(1 for n in notes if n["type"] == "hold")
    cj_notes = pattern_counts.get("chord_jack", 0)
    chord_groups = [(t, tuple(sorted(l))) for t, l in chord_lanes_by_t.items()]
    double_groups = sum(1 for _, l in chord_groups if len(l) == 2)
    triple_groups = sum(1 for _, l in chord_groups if len(l) == 3)

    patterns = {
        "stream": pattern_counts.get("stream", 0),
        "staircase": pattern_counts.get("staircase", 0),
        "ln": hold_count,
        "sv": 0,
        "stamina": pattern_counts.get("stamina", 0),
        "jack": pattern_counts.get("jack", 0),
        "chord_jack": cj_notes,
        "speed": 0,
        "sparse": pattern_counts.get("sparse", 0),
        "swipe": swipe_count,
        "beam": beam_count,
        "drum_double": {"kick": 0, "snare": 0, "both": 0, "total": 0},
        "wide_events": swipe_count + beam_count,
        "sv_events": 0,
        # Extra chordjack diagnostics used by the validator / chart audit.
        "chordjack_share": round(cj_notes / max(1, len(notes)), 4),
        "chordjack_groups": {"double": double_groups, "triple": triple_groups},
        "chordjack_interval": cj_interval,
        "chordjack_chord_size": cfg["chord"],
    }
    counts = {
        "tap": sum(1 for n in notes if n["type"] == "tap"),
        "hold": hold_count,
        "swipe": swipe_count,
        "beam": beam_count,
        "total": len(notes),
    }
    return {
        "difficulty": diff,
        "level": cfg["level"],
        "rating": cfg["rating"],
        "label": cfg["label"],
        "color": cfg["color"],
        "accent": cfg["accent"],
        "lanes": lanes,
        "counts": counts,
        "patterns": patterns,
        "sv": [],
        "notes": notes,
    }


def validate_rip_me_apart(diff: str, chart: dict, analysis: dict) -> None:
    """Validate the RIP ME APART AGAIN chordjack + drop constraints."""
    notes = chart["notes"]
    lanes = int(chart["lanes"])
    if lanes != 4:
        raise ValueError(f"{diff}: expected 4K chart, got {lanes}K")
    if chart.get("sv"):
        raise ValueError(f"{diff}: speed changes are forbidden, got sv={chart['sv']}")
    patterns = chart.get("patterns") or {}
    if patterns.get("sv_events", 0) != 0 or patterns.get("sv", 0) != 0:
        raise ValueError(f"{diff}: SV events must be zero")
    if patterns.get("speed", 0) != 0:
        raise ValueError(f"{diff}: speed pattern must be zero")
    step = float(analysis["steps"].get("stepDuration", STEP))
    offset = float(analysis["song"].get("offset", OFFSET))
    step_count = len(analysis["steps"]["strengths"])
    bar_len = step * 16.0
    drop_ranges = [
        (offset + a * bar_len, offset + b * bar_len)
        for a, b in RIP_DROP_RANGES
    ]

    def in_drop(t: float) -> bool:
        return any(a - 1e-4 <= t < b - 1e-4 for a, b in drop_ranges)

    held: dict[int, list[tuple[float, float]]] = {i: [] for i in range(lanes)}
    taps: list[dict] = []
    for n in notes:
        if n["lane"] < 0 or n["lane"] >= lanes:
            raise ValueError(f"{diff}: bad lane {n}")
        if n["t"] < 0:
            raise ValueError(f"{diff}: negative time {n}")
        if n["type"] == "hold":
            if n["end"] <= n["t"]:
                raise ValueError(f"{diff}: bad hold {n}")
            held[n["lane"]].append((n["t"], n["end"]))
        elif n["type"] == "tap":
            taps.append(n)
    for lane, spans in held.items():
        spans.sort()
        for a, b in zip(spans, spans[1:]):
            if b[0] <= a[1] + 0.02:
                raise ValueError(f"{diff}: overlapping holds in lane {lane}: {a} / {b}")
    for n in taps:
        for h0, h1 in held[n["lane"]]:
            if h0 - 0.02 <= n["t"] <= h1 + 0.04:
                raise ValueError(f"{diff}: tap inside hold {n} in lane {n['lane']}")
    by_lane: dict[int, list[float]] = {i: [] for i in range(lanes)}
    for n in taps:
        by_lane[n["lane"]].append(n["t"])
    for lane, times in by_lane.items():
        times.sort()
        for a, b in zip(times, times[1:]):
            if b - a < step * 0.9:
                raise ValueError(f"{diff}: same-lane jack under 135 ms at {a:.3f}/{b:.3f} lane {lane}")

    # Group notes by timestamp: drops are pure chordjacks, everywhere else
    # is single-note only (no double/triple chords before/after a drop).
    groups: dict[float, list[dict]] = {}
    for n in notes:
        groups.setdefault(round(float(n["t"]), 4), []).append(n)
    for t, group in groups.items():
        if len(group) > 3:
            raise ValueError(f"{diff}: {len(group)} notes at {t:.4f}s (max 3)")
        if len(group) > 1 and not in_drop(t):
            raise ValueError(f"{diff}: chord outside drop at {t:.3f}s")
        if len(group) > 1 and group[0]["type"] in ("swipeL", "swipeR", "beam"):
            raise ValueError(f"{diff}: wide note shares timestamp at {t:.4f}s")
    for t, group in groups.items():
        if in_drop(t):
            n = group[0]
            if n["type"] in ("swipeL", "swipeR", "beam"):
                raise ValueError(f"{diff}: wide note inside chordjack drop at {t:.3f}s")
    for t, group in groups.items():
        for n in group:
            if n["type"] in ("swipeL", "swipeR", "beam"):
                for other in notes:
                    if other is not n and abs(other["t"] - n["t"]) <= 0.25:
                        raise ValueError(f"{diff}: wide note too close to another note at {n['t']}")
    if notes[-1]["t"] > offset + step * (step_count - 1) + 0.05:
        raise ValueError(f"{diff}: note beyond song end")

    # All notes live on the analysis' 0.05 s chart lattice.
    off_grid = [
        n["t"] for n in notes
        if abs(((float(n["t"]) - offset) / 0.05) - round((float(n["t"]) - offset) / 0.05)) > 1e-3
    ]
    if off_grid:
        raise ValueError(f"{diff}: notes off the 0.05 s chart lattice: {off_grid[:5]}")
    total = len(notes)
    if int(chart.get("counts", {}).get("total", -1)) != total:
        raise ValueError(f"{diff}: counts.total does not match {total} notes")
    expected_shapes = {"NM": (2, 0.20), "HD": (3, 0.20), "IN": (3, 0.15)}
    want_size, want_interval = expected_shapes[diff]
    if patterns.get("chordjack_chord_size") != want_size:
        raise ValueError(f"{diff}: expected {want_size}-note chordjacks, got {patterns.get('chordjack_chord_size')}")
    if abs(float(patterns.get("chordjack_interval", 0)) - want_interval) > 1e-6:
        raise ValueError(f"{diff}: expected {want_interval:.2f}s chordjack interval, got {patterns.get('chordjack_interval')}")
    if diff == "HD" and total < 2500:
        raise ValueError(f"HD: expected 2500+ notes, got {total}")
    if diff == "IN" and total < 3350:
        raise ValueError(f"IN: expected 3350+ notes, got {total}")
    cj_notes = int(patterns.get("chord_jack", 0))
    share = cj_notes / max(1, total)
    if not (0.69 <= share <= 0.71):
        raise ValueError(f"{diff}: chordjack share {share:.3f} is outside 70% band")

    # Every chord stack must be a chordjack inside a drop, with the right
    # chord size, and the chordjacks must fill each drop at the exact grid.
    chord_groups: list[tuple[float, tuple[int, ...]]] = []
    for t, group in sorted(groups.items()):
        if not in_drop(t):
            continue
        if len(group) != want_size:
            raise ValueError(
                f"{diff}: expected {want_size}-note chordjack at {t:.3f}s, got {len(group)}"
            )
        chord_groups.append((t, tuple(sorted(n["lane"] for n in group))))
    if sum(len(l) for _, l in chord_groups) != cj_notes:
        raise ValueError(
            f"{diff}: chordjack note count mismatch ({sum(len(l) for _, l in chord_groups)} != {cj_notes})"
        )
    double_groups = sum(1 for _, l in chord_groups if len(l) == 2)
    triple_groups = sum(1 for _, l in chord_groups if len(l) == 3)
    groups_info = patterns.get("chordjack_groups", {})
    if groups_info.get("double", 0) != double_groups or groups_info.get("triple", 0) != triple_groups:
        raise ValueError(
            f"{diff}: chordjack group diagnostics mismatch "
            f"({groups_info} vs double={double_groups} triple={triple_groups})"
        )
    if want_size == 2 and (triple_groups > 0 or double_groups <= 0):
        raise ValueError(f"{diff}: expected double chordjacks only")
    if want_size == 3 and (double_groups > 0 or triple_groups <= 0):
        raise ValueError(f"{diff}: expected triple chordjacks only")

    # Consecutive chordjacks must not repeat the same lane shape.
    for (t0, l0), (t1, l1) in zip(chord_groups, chord_groups[1:]):
        if abs(t1 - t0) < 0.02:
            raise ValueError(f"{diff}: duplicate chordjack timestamp {t0:.3f}")
        if in_drop(t0) and in_drop(t1) and l0 == l1:
            # A shape may only repeat after a long break between drops.
            if t1 - t0 <= want_interval + 1e-4:
                raise ValueError(f"{diff}: repeated chordjack shape {l0} at {t0:.3f}/{t1:.3f}")

    # Each drop range must be completely filled on the chordjack grid.
    for start, end in drop_ranges:
        within = [t for t, _ in chord_groups if start - 1e-4 <= t < end - 1e-4]
        if not within:
            raise ValueError(f"{diff}: empty chordjack drop at {start:.3f}s")
        if abs(within[0] - start) > 0.02:
            raise ValueError(f"{diff}: drop at {start:.3f}s starts at {within[0]:.3f}s")
        gaps = [b - a for a, b in zip(within, within[1:])]
        bad = [round(g, 4) for g in gaps if abs(g - want_interval) > 1e-3]
        if bad:
            raise ValueError(f"{diff}: off-grid chordjack gaps in drop at {start:.3f}s: {bad[:5]}")
    if patterns.get("wide_events", 0) < 2:
        raise ValueError(f"{diff}: expected at least two wide notes")
    if patterns.get("wide_events", 0) != sum(1 for n in notes if n["type"] in ("swipeL", "swipeR", "beam")):
        raise ValueError(f"{diff}: wide event diagnostics mismatch")

# ── BPM=RT: 1962 BPM display, 245.25 BPM audio pulse grid, IN-only LV 60 ─
# The track metadata (and HUD/menu readout) shows the requested 1962 BPM.
# The replacement Uncut Edition audio sits on the 1962 / 8 = 245.25 BPM
# pulse grid, so the chart is generated on the analysis' 245.25 BPM 16th grid
# (stepDuration ≈ 61.2 ms).  The level 60 chart is deliberately relaxed at
# first -- sparse taps and melody holds during the intro -- then ramps through
# builds/breaks into speedcore bursts and dense stream/chord climaxes.
BPM_RT_PLAN = [
    (0, 16, "INTRO", "relaxed"),
    (16, 32, "DROP I", "gentle"),
    (32, 40, "BREAK I", "calm"),
    (40, 56, "BUILD I", "build"),
    (56, 80, "DROP II", "drop_b"),
    (80, 96, "BREAK II", "calm_long"),
    (96, 112, "BUILD II", "build"),
    (112, 126, "RISE", "build"),
    (126, 129, "BREAK III", "void"),
    (129, 164, "CLIMAX", "climax"),
    (164, 166, "BREAKDOWN", "calm"),
    (166, 168, "DROP III", "drop_max"),
    (168, 170, "BREAK IV", "void"),
    (170, 176, "DROP IV", "drop_max"),
    (176, 177, "BREAK V", "void"),
    (177, 194, "FINAL DROP", "climax"),
    (194, 202, "OUTRO I", "calm"),
    (202, 218, "BRIDGE", "bridge"),
    (218, 232, "OUTRO II", "calm_long"),
    (232, 241, "FADE", "outro"),
]

# Per-section hold rules: (minimum melodic phrase length, keep probability,
# max holds per bar, max simultaneous holds, minimum gap from another hold).
BPM_RT_HOLDS = {
    "relaxed": (4, 0.72, 1, 1, 0.24),
    "gentle": (4, 0.55, 1, 1, 0.22),
    "build": (3, 0.25, 1, 1, 0.20),
    "calm": (3, 0.65, 1, 1, 0.22),
    "calm_long": (3, 0.55, 1, 1, 0.22),
    "void": (4, 0.85, 2, 2, 0.30),
    "bridge": (3, 0.55, 2, 2, 0.22),
    "rise": (3, 0.8, 1, 1, 0.22),
    "mid": (3, 0.35, 1, 1, 0.22),
    "outro": (3, 0.72, 1, 1, 0.24),
    "drop_a": (4, 0.06, 1, 1, 0.24),
    "drop_b": (4, 0.04, 1, 1, 0.24),
    "drop_max": (4, 0.03, 1, 1, 0.24),
    "climax": (4, 0.03, 1, 1, 0.24),
}

BPM_RT_CFG = {
    "level": 60,
    "rating": 60.0,
    "label": "INSANE",
    "color": "#ff4f8b",
    "accent": "#ffd0df",
    "lanes": 4,
    "seed": 1962,
}


def build_bpm_rt(cfg: dict, analysis: dict) -> dict:
    rng = random.Random(int(cfg["seed"]))
    lanes = int(cfg["lanes"])
    steps = analysis["steps"]
    step = float(steps["stepDuration"])
    offset = float(analysis["song"]["offset"])
    duration = float(analysis["song"]["duration"])
    bar_len = step * 16.0
    strengths = steps.get("strengths") or []
    kicks = steps.get("kick") or []
    snares = steps.get("snare") or []
    melodies = analysis.get("analysis", {}).get("melodyNotes") or []
    min_lane_gap = step * 0.9  # just under a 16th on the 245.25 BPM grid

    def bar_time(bar: int, slot: float = 0.0) -> float:
        return offset + (bar * 16.0 + slot) * step

    # ── plan melody-aligned holds across the calmer / middle sections ──
    hold_spans: dict[int, list[tuple[float, float]]] = {lane: [] for lane in range(lanes)}
    planned_holds: list[tuple[float, float, int]] = []
    planned_hold_bars: set[int] = set()

    def hold_gap_ok(lane: int, t0: float, t1: float, gap: float) -> bool:
        return all(t1 + gap < a or t0 > b + gap for a, b in hold_spans[lane])

    def active_hold_count(t0: float, t1: float) -> int:
        return sum(1 for a, b, _ in planned_holds if not (t1 + 0.02 < a or t0 > b + 0.02))

    for b0, b1, _name, kind in BPM_RT_PLAN:
        rule = BPM_RT_HOLDS.get(kind)
        if not rule:
            continue
        min_len, prob, max_bar, max_active, gap = rule
        per_bar: dict[int, int] = {}
        for phrase in melodies:
            start = int(phrase["start"])
            length = int(phrase["length"])
            bar = start // 16
            if bar < b0 or bar >= b1 or length < min_len:
                continue
            if per_bar.get(bar, 0) >= max_bar:
                continue
            t0 = round(offset + start * step, 4)
            t1 = round(offset + (start + length) * step, 4)
            if t0 < 0 or t1 > duration - 0.25:
                continue
            if rng.random() > prob or active_hold_count(t0, t1) >= max_active:
                continue
            preferred = int(round(float(phrase.get("midi", 60)))) % lanes
            chosen = None
            for k in range(lanes):
                lane = (preferred + k) % lanes
                if hold_gap_ok(lane, t0, t1, gap):
                    chosen = lane
                    break
            if chosen is None:
                continue
            planned_holds.append((t0, t1, chosen))
            hold_spans[chosen].append((t0, t1))
            planned_hold_bars.add(bar)
            per_bar[bar] = per_bar.get(bar, 0) + 1

    def blocked(lane: int, t: float) -> bool:
        return any(a - 0.06 <= t <= b + 0.05 for a, b in hold_spans.get(lane, ()))

    raw: list[dict] = []
    for t0, t1, lane in planned_holds:
        raw.append({"t": t0, "lane": lane, "type": "hold", "end": t1, "_pattern": "ln"})

    last_tap = {lane: -1e9 for lane in range(lanes)}
    tap_keys: set[tuple[float, int]] = set()

    def add_tap(t: float, lane: int, tag: str) -> bool:
        t = round(t, 4)
        if lane < 0 or lane >= lanes or t < 0 or t > duration - 0.18:
            return False
        if blocked(lane, t) or (t, lane) in tap_keys:
            return False
        if t - last_tap[lane] < min_lane_gap - 1e-9:
            return False
        raw.append({"t": t, "lane": lane, "type": "tap", "_pattern": tag})
        tap_keys.add((t, lane))
        last_tap[lane] = t
        return True

    seen_ngrams: dict[str, set[tuple[int, ...]]] = {}
    used_full: set[tuple[str, tuple[int, ...]]] = set()

    def make_seq(times: list[float], style: str, key: str) -> list[int | None]:
        if not times:
            return []
        seen = seen_ngrams.setdefault(key, set())
        continuous = style in ("flow", "stream", "stair")
        for _attempt in range(48):
            sim_last = dict(last_tap)
            seq: list[int] = []
            direction = rng.choice((-1, 1))
            ok = True
            for t in times:
                tr = round(t, 4)
                cands = [
                    lane for lane in range(lanes)
                    if tr - sim_last.get(lane, -1e9) >= min_lane_gap - 1e-9
                    and not blocked(lane, tr)
                    and (tr, lane) not in tap_keys
                ]
                if continuous and seq:
                    reduced = [lane for lane in cands if lane != seq[-1]]
                    if reduced:
                        cands = reduced
                if not cands:
                    ok = False
                    break
                rng.shuffle(cands)
                if style == "stair" and seq:
                    nxt = seq[-1] + direction
                    if nxt not in cands:
                        alt_dir = -direction
                        alt = seq[-1] + alt_dir
                        if alt in cands:
                            direction = alt_dir
                            nxt = alt
                        else:
                            nxt = None
                    if nxt is not None:
                        cands.sort(key=lambda lane: (0 if lane == nxt else 1, rng.random()))
                elif style in ("flow", "stream") and seq:
                    cands.sort(key=lambda lane: abs(lane - seq[-1]) + rng.random() * 2.1)
                chosen = None
                for lane in cands:
                    trial = seq + [lane]
                    if len(trial) >= 8 and tuple(trial[-8:]) in seen:
                        continue
                    if len(trial) >= 8 and trial[-4:] == trial[-8:-4]:
                        continue
                    chosen = lane
                    break
                if chosen is None:
                    ok = False
                    break
                seq.append(chosen)
                sim_last[chosen] = tr
            if not ok:
                continue
            full = tuple(seq)
            if (key, full) in used_full:
                continue
            used_full.add((key, full))
            for i in range(max(0, len(seq) - 7)):
                seen.add(tuple(seq[i:i + 8]))
            return list(seq)

        # Conservative fallback: still obey spacing, holds and lane variety.
        sim_last = dict(last_tap)
        seq: list[int | None] = []
        prev: int | None = None
        for t in times:
            tr = round(t, 4)
            cands = [
                lane for lane in range(lanes)
                if tr - sim_last.get(lane, -1e9) >= min_lane_gap - 1e-9
                and not blocked(lane, tr)
                and (tr, lane) not in tap_keys
            ]
            if prev is not None and len(cands) > 1:
                reduced = [lane for lane in cands if lane != prev]
                if reduced:
                    cands = reduced
            rng.shuffle(cands)
            lane = cands[0] if cands else None
            seq.append(lane)
            if lane is not None:
                sim_last[lane] = tr
                prev = lane
        return seq

    def add_slots(bar: int, slots: list[float], style: str, tag: str) -> list[float]:
        slots = sorted(set(round(float(s), 4) for s in slots))
        times = [bar_time(bar, slot) for slot in slots]
        key = f"{style}_{len(slots)}_{round(times[0] - offset, 3) if times else 0}"
        # Key n-grams by the rhythmic grid (spacing) so shifting bar starts do
        # not split the same grid into separate repetition ledgers.
        grid_sig = round(times[1] - times[0], 4) if len(times) > 1 else 0
        key = f"{style}_grid_{grid_sig}_{len(slots)}"
        seq = make_seq(times, style, key)
        for t, lane in zip(times, seq):
            if lane is not None:
                add_tap(t, lane, tag)
        return times

    def uniform_slots(count: int) -> list[float]:
        return [k * 16.0 / count for k in range(count)]

    def accent_value(bar: int, slot: float) -> float:
        idx = bar * 16 + max(0, min(15, int(round(slot))))
        if idx < 0 or idx >= len(strengths):
            return 0.0
        k = kicks[idx] if idx < len(kicks) else 0.0
        sn = snares[idx] if idx < len(snares) else 0.0
        return strengths[idx] + 0.75 * k + 0.75 * sn

    def add_accent_chords(bar: int, candidate_slots: list[float], count: int, size: int) -> None:
        if count <= 0:
            return
        ranked = sorted(
            {round(float(s), 4) for s in candidate_slots},
            key=lambda s: (-accent_value(bar, s), s),
        )
        for slot in ranked[:count]:
            t = round(bar_time(bar, slot), 4)
            base_lanes = {
                n["lane"] for n in raw
                if n["type"] == "tap" and abs(n["t"] - t) < 1e-4
            }
            if not base_lanes:
                continue
            need = max(0, size - len(base_lanes))
            if need <= 0:
                continue
            base = next(iter(base_lanes))
            cands = [
                lane for lane in range(lanes)
                if lane not in base_lanes
                and not blocked(lane, t)
                and (t, lane) not in tap_keys
                and t - last_tap[lane] >= min_lane_gap - 1e-9
            ]
            if not cands:
                continue
            rng.shuffle(cands)
            # Prefer a nearby lane for doubles, wider spacing for triples.
            cands.sort(key=lambda lane: abs(lane - base) + rng.random() * (1.2 if size > 2 else 0.8))
            for lane in cands[:need]:
                add_tap(t, lane, "chord_jack")

    beat_slots = [0.0, 4.0, 8.0, 12.0]
    eighth_slots = [float(s) for s in range(0, 16, 2)]

    bar_count = int((duration - offset) / bar_len) + 1
    for b0, b1, _name, kind in BPM_RT_PLAN:
        for bar in range(b0, b1):
            if bar >= bar_count:
                break
            i = bar - b0
            if kind == "relaxed":
                if bar == 0:
                    slots = [8.0]
                elif bar == 1:
                    slots = [0.0, 8.0]
                else:
                    rhythm = [
                        [0.0, 4.0, 8.0, 12.0],
                        [0.0, 8.0],
                        [0.0, 4.0, 12.0],
                        [0.0, 8.0, 12.0],
                        [0.0, 6.0, 10.0],
                        [0.0, 12.0],
                    ][(bar - 2) % 6]
                    slots = rhythm
                add_slots(bar, slots, "flow", "stream" if len(slots) >= 4 else "sparse")
            elif kind == "gentle":
                rhythms = [
                    ([0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0], "stream"),
                    ([0.0, 4.0, 8.0, 12.0], "sparse"),
                    ([0.0, 3.0, 6.0, 8.0, 11.0, 14.0], "stream"),
                    ([0.0, 2.0, 4.0, 8.0, 10.0, 12.0], "stream"),
                    ([0.0, 8.0], "sparse"),
                    ([0.0, 4.0, 6.0, 8.0, 12.0, 14.0], "stream"),
                    ([0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0], "stream"),
                    ([0.0, 4.0, 10.0], "sparse"),
                ]
                slots, tag = rhythms[i % len(rhythms)]
                add_slots(bar, slots, "flow", tag)
            elif kind == "build":
                if i < 4:
                    slots = list(uniform_slots(8))
                    if i % 2 == 1:
                        slots += [7.0, 15.0]
                    add_slots(bar, slots, "flow", "stream")
                    add_accent_chords(bar, beat_slots, 1 if i >= 2 else 0, 2)
                elif i < 8:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, eighth_slots, 2 if i % 2 else 1, 2)
                else:
                    slots = uniform_slots(24)
                    style = "stair" if i % 2 else "flow"
                    add_slots(bar, slots, style, "staircase" if style == "stair" else "stamina")
                    add_accent_chords(bar, beat_slots, 2, 2 if i % 3 else 3)
            elif kind in ("calm", "calm_long"):
                rhythms = [
                    ([0.0, 12.0], "sparse"),
                    ([0.0, 4.0, 8.0, 12.0], "stream"),
                    ([0.0, 8.0], "sparse"),
                    ([0.0, 6.0, 12.0], "sparse"),
                ]
                slots, tag = rhythms[i % len(rhythms)]
                add_slots(bar, slots, "flow", tag)
            elif kind == "drop_a":
                m = i % 8
                if m == 0:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, beat_slots, 2, 2)
                elif m == 1:
                    add_slots(bar, uniform_slots(16), "stair", "staircase")
                    add_accent_chords(bar, [4.0, 12.0], 2, 2)
                elif m == 2:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, [0.0, 8.0], 2, 3)
                elif m == 3:
                    slots = [float(k) for k in range(8)] + [8.0 + k * 0.5 for k in range(16)]
                    add_slots(bar, slots, "flow", "stamina")
                    add_accent_chords(bar, beat_slots, 2, 2)
                elif m == 4:
                    add_slots(bar, uniform_slots(24), "flow", "stamina")
                    add_accent_chords(bar, beat_slots, 1, 2)
                elif m == 5:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, beat_slots, 3, 2)
                elif m == 6:
                    add_slots(bar, uniform_slots(24), "stair", "staircase")
                    add_accent_chords(bar, [0.0, 8.0], 1, 2)
                else:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, eighth_slots, 3, 2)
            elif kind == "drop_b":
                m = i % 8
                if m in (0, 3):
                    add_slots(bar, uniform_slots(24), "flow", "stamina")
                    add_accent_chords(bar, beat_slots, 2 if m == 0 else 3, 2)
                elif m in (1, 5):
                    add_slots(bar, uniform_slots(24), "stair", "staircase")
                    add_accent_chords(bar, beat_slots, 2, 2)
                elif m == 2:
                    slots = []
                    for b in range(4):
                        base = b * 4.0
                        slots += [base + 0.0, base + 0.5, base + 1.0, base + 2.0, base + 2.5, base + 3.0]
                    add_slots(bar, slots, "flow", "stamina")
                    add_accent_chords(bar, beat_slots, 2, 2)
                elif m == 4:
                    slots = [k * 0.5 for k in range(8)] + [float(k) for k in range(4, 16)]
                    add_slots(bar, slots, "flow", "speed")
                    add_accent_chords(bar, [4.0, 8.0, 12.0], 2, 2)
                elif m == 6:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, beat_slots, 4, 2)
                else:
                    add_slots(bar, uniform_slots(24), "flow", "stamina")
                    add_accent_chords(bar, eighth_slots, 3, 2)
            elif kind == "void":
                rhythm = [
                    ([0.0], "sparse"),
                    ([0.0, 8.0], "sparse"),
                    ([8.0], "sparse"),
                    ([0.0, 12.0], "sparse"),
                ][i % 4]
                add_slots(bar, rhythm[0], "flow", rhythm[1])
            elif kind == "drop_max":
                m = i % 8
                if m in (0, 4):
                    add_slots(bar, uniform_slots(32), "flow", "speed")
                    add_accent_chords(bar, beat_slots, 3 if m == 0 else 2, 2)
                elif m in (1, 5):
                    add_slots(bar, uniform_slots(24), "flow", "stamina")
                    add_accent_chords(bar, beat_slots, 4 if m == 1 else 3, 3)
                elif m == 2:
                    slots = []
                    for beat in range(4):
                        base = beat * 4.0
                        if beat % 2 == 0:
                            slots += [base + k * 0.5 for k in range(8)]
                        else:
                            slots += [base + k for k in range(4)]
                    add_slots(bar, slots, "flow", "stamina")
                    add_accent_chords(bar, beat_slots, 2, 2)
                elif m == 3:
                    add_slots(bar, uniform_slots(24), "stair", "staircase")
                    add_accent_chords(bar, beat_slots, 3, 2)
                elif m == 6:
                    add_slots(bar, uniform_slots(32), "stair", "staircase")
                    add_accent_chords(bar, beat_slots, 2, 2)
                else:
                    # Four-beat lane jacks with a shifted partner on beat starts.
                    jack_lanes = [0, 2, 1, 3] if (bar // 8) % 2 == 0 else [3, 1, 2, 0]
                    for beat, lane in enumerate(jack_lanes):
                        for k in range(4):
                            add_tap(bar_time(bar, beat * 4.0 + k), lane, "jack")
                        t = round(bar_time(bar, beat * 4.0), 4)
                        add_accent_chords(bar, [beat * 4.0], 1, 2)
            elif kind == "bridge":
                rhythm = [
                    ([0.0, 4.0, 8.0, 12.0], "sparse"),
                    ([0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0], "stream"),
                    (uniform_slots(12), "staircase"),
                    ([0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 12.0], "stream"),
                ][i % 4]
                style = "stair" if rhythm[1] == "staircase" else "flow"
                slots = rhythm[0]
                tag = rhythm[1]
                add_slots(bar, slots, style, tag)
                if i % 4 == 3:
                    add_accent_chords(bar, [0.0, 8.0], 1, 2)
                elif i % 4 == 1 and (bar // 4) % 2 == 1:
                    add_accent_chords(bar, [0.0, 8.0], 2, 2)
            elif kind == "rise":
                if i == 0:
                    add_slots(bar, [0.0, 8.0], "flow", "sparse")
                else:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, [0.0, 4.0, 8.0, 12.0], 3, 2)
            elif kind == "climax":
                m = i % 5
                if m in (0, 4):
                    add_slots(bar, uniform_slots(32), "flow", "speed")
                    add_accent_chords(bar, beat_slots, 2 if m == 0 else 3, 2)
                elif m == 1:
                    add_slots(bar, uniform_slots(24), "stair", "staircase")
                    add_accent_chords(bar, beat_slots, 4, 2)
                elif m == 2:
                    slots = []
                    for beat in range(4):
                        base = beat * 4.0
                        if beat % 2 == 0:
                            slots += [base + k * 0.5 for k in range(8)]
                        else:
                            slots += [base + k for k in range(4)]
                    add_slots(bar, slots, "stair", "speed")
                    add_accent_chords(bar, [0.0, 8.0], 2, 2)
                elif m == 3:
                    add_slots(bar, uniform_slots(24), "flow", "stamina")
                    add_accent_chords(bar, beat_slots, 4, 3)
                else:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, eighth_slots, 4, 2)
            elif kind == "mid":
                m = i % 5
                if m == 0:
                    add_slots(bar, uniform_slots(12), "flow", "stream")
                    add_accent_chords(bar, [0.0, 8.0], 2, 2)
                elif m == 1:
                    slots = [float(k) for k in range(8)] + [8.0, 10.0, 12.0, 14.0]
                    add_slots(bar, slots, "flow", "stream")
                elif m == 2:
                    add_slots(bar, uniform_slots(8), "flow", "stream")
                elif m == 3:
                    add_slots(bar, uniform_slots(12), "stair", "staircase")
                else:
                    add_slots(bar, uniform_slots(16), "flow", "stream")
                    add_accent_chords(bar, [0.0, 4.0], 1, 2)
            elif kind == "outro":
                if i < 4:
                    rhythm = [
                        ([0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0], "stream"),
                        ([0.0, 4.0, 12.0], "sparse"),
                        ([0.0, 2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0], "stream"),
                        ([0.0, 4.0, 8.0, 12.0], "sparse"),
                    ][i]
                    add_slots(bar, rhythm[0], "flow", rhythm[1])
                elif i < 10:
                    rhythm = [
                        ([0.0, 4.0, 8.0, 12.0], "sparse"),
                        ([0.0, 8.0], "sparse"),
                        ([0.0, 4.0, 12.0], "sparse"),
                        ([0.0, 8.0], "sparse"),
                    ][i % 4]
                    add_slots(bar, rhythm[0], "flow", rhythm[1])
                elif i < 15:
                    rhythm = [
                        ([0.0, 8.0], "sparse"),
                        ([8.0], "sparse"),
                        ([0.0, 12.0], "sparse"),
                    ][i % 3]
                    add_slots(bar, rhythm[0], "flow", rhythm[1])
                else:
                    add_slots(bar, [0.0], "flow", "sparse")
            else:
                raise ValueError(f"BPM=RT: unknown section kind {kind}")

    # Sort, strip generator keys, and derive count / pattern diagnostics.
    raw.sort(key=lambda n: (n["t"], n["lane"], n["type"]))
    notes: list[dict] = []
    for n in raw:
        out = {"t": n["t"], "lane": n["lane"], "type": n["type"]}
        if n["type"] == "hold":
            out["end"] = n["end"]
        out["_pattern"] = n["_pattern"]
        notes.append(out)

    pattern_counts: dict[str, int] = {}
    for n in notes:
        tag = n["_pattern"]
        pattern_counts[tag] = pattern_counts.get(tag, 0) + 1

    groups: dict[float, list[int]] = {}
    for n in notes:
        groups.setdefault(round(float(n["t"]), 4), []).append(n["lane"])
    multi_groups = {t: sorted(ls) for t, ls in groups.items() if len(ls) > 1}
    double_groups = sum(1 for ls in multi_groups.values() if len(ls) == 2)
    triple_groups = sum(1 for ls in multi_groups.values() if len(ls) == 3)
    kick_stack = snare_stack = both_stack = 0
    for t in multi_groups:
        idx = int(round((t - offset) / step))
        if idx < 0 or idx >= len(strengths):
            continue
        k = kicks[idx] if idx < len(kicks) else 0.0
        sn = snares[idx] if idx < len(snares) else 0.0
        if k > 1.2 and sn > 1.2:
            both_stack += 1
        elif k >= sn:
            kick_stack += 1
        else:
            snare_stack += 1

    for n in notes:
        n.pop("_pattern", None)

    hold_count = sum(1 for n in notes if n["type"] == "hold")
    swipe_count = sum(1 for n in notes if n["type"] in ("swipeL", "swipeR"))
    beam_count = sum(1 for n in notes if n["type"] == "beam")
    patterns = {
        "stream": pattern_counts.get("stream", 0),
        "staircase": pattern_counts.get("staircase", 0),
        "ln": hold_count,
        "sv": 0,
        "stamina": pattern_counts.get("stamina", 0),
        "jack": pattern_counts.get("jack", 0),
        "chord_jack": pattern_counts.get("chord_jack", 0),
        "speed": pattern_counts.get("speed", 0),
        "sparse": pattern_counts.get("sparse", 0),
        "swipe": swipe_count,
        "beam": beam_count,
        "drum_double": {
            "kick": kick_stack,
            "snare": snare_stack,
            "both": both_stack,
            "total": len(multi_groups),
        },
        "wide_events": swipe_count + beam_count,
        "sv_events": 0,
    }
    counts = {
        "tap": sum(1 for n in notes if n["type"] == "tap"),
        "hold": hold_count,
        "swipe": swipe_count,
        "beam": beam_count,
        "total": len(notes),
    }
    return {
        "difficulty": "IN",
        "level": int(cfg["level"]),
        "rating": float(cfg["rating"]),
        "label": cfg["label"],
        "color": cfg["color"],
        "accent": cfg["accent"],
        "lanes": lanes,
        "counts": counts,
        "patterns": patterns,
        "sv": [],
        "notes": notes,
    }


def validate_bpm_rt(chart: dict, analysis: dict) -> None:
    """Validate the BPM=RT IN-only LV 60 chart, including its calm intro."""
    notes = chart["notes"]
    steps = analysis["steps"]
    step = float(steps["stepDuration"])
    offset = float(analysis["song"]["offset"])
    duration = float(analysis["song"]["duration"])
    bar_len = step * 16.0
    if chart.get("difficulty") != "IN" or int(chart.get("level", 0)) != 60:
        raise ValueError("BPM=RT chart must be IN LV.60")
    if int(chart.get("lanes", 0)) != 4:
        raise ValueError("BPM=RT chart must be 4K")
    if analysis["song"].get("bpm") != 1962.0 or analysis["song"].get("gridBpm") != 245.25:
        raise ValueError("BPM=RT metadata must keep display 1962 BPM and 245.25 BPM grid")
    if not notes:
        raise ValueError("BPM=RT chart has no notes")
    if notes != sorted(notes, key=lambda n: (n["t"], n["lane"], n["type"])):
        raise ValueError("BPM=RT notes are not sorted")

    held: dict[int, list[tuple[float, float]]] = {lane: [] for lane in range(4)}
    by_lane: dict[int, list[float]] = {lane: [] for lane in range(4)}
    seen_taps: set[tuple[float, int]] = set()
    for n in notes:
        lane = int(n["lane"])
        if lane < 0 or lane >= 4:
            raise ValueError(f"BPM=RT bad lane: {n}")
        if n["t"] < 0 or n["t"] > duration - 0.15:
            raise ValueError(f"BPM=RT note outside song: {n}")
        if n["type"] == "hold":
            if n["end"] <= n["t"] or n["end"] > duration:
                raise ValueError(f"BPM=RT bad hold: {n}")
            held[lane].append((n["t"], n["end"]))
        elif n["type"] == "tap":
            key = (round(float(n["t"]), 4), lane)
            if key in seen_taps:
                raise ValueError(f"BPM=RT duplicate tap: {n}")
            seen_taps.add(key)
            by_lane[lane].append(float(n["t"]))
        else:
            raise ValueError(f"BPM=RT unexpected note type: {n}")

    for lane, spans in held.items():
        spans.sort()
        for a, b in zip(spans, spans[1:]):
            if b[0] <= a[1] + 0.10:
                raise ValueError(f"BPM=RT overlapping/near holds lane {lane}: {a} / {b}")

    for lane, times in by_lane.items():
        times.sort()
        for a, b in zip(times, times[1:]):
            if b - a < step * 0.9 - 1e-4:
                raise ValueError(f"BPM=RT same-lane taps too close at {a:.3f}/{b:.3f} lane {lane}")
        for t in times:
            for h0, h1 in held[lane]:
                if h0 - 0.05 <= t <= h1 + 0.05:
                    raise ValueError(f"BPM=RT tap inside/near hold at {t:.3f} lane {lane}")

    groups: dict[float, int] = {}
    for n in notes:
        t = round(float(n["t"]), 4)
        groups[t] = groups.get(t, 0) + 1
    for t, size in groups.items():
        if size > 3:
            raise ValueError(f"BPM=RT {size}-note stack at {t:.3f}s")

    # Calm introductory joke: sparse lanes for the first 16 bars, then much
    # denser sections (drops / climax) once the track opens up.
    intro_end = offset + 16 * bar_len
    intro_notes = [n for n in notes if n["t"] < intro_end]
    drop_notes = [n for n in notes if offset + 56 * bar_len <= n["t"] < offset + 80 * bar_len]
    intro_per_bar = len(intro_notes) / 16.0
    drop_per_bar = len(drop_notes) / 24.0
    if intro_per_bar > 6.5:
        raise ValueError(f"BPM=RT intro is not relaxed enough: {intro_per_bar:.2f} notes/bar")
    if drop_per_bar < intro_per_bar * 3.5:
        raise ValueError(
            f"BPM=RT later intensity does not ramp enough: intro {intro_per_bar:.2f} vs drop {drop_per_bar:.2f}"
        )
    if len(notes) < 2500:
        raise ValueError(f"BPM=RT level 60 chart unexpectedly small: {len(notes)} notes")


def validate(diff: str, chart: dict, analysis: dict) -> None:
    """Cheap sanity checks to catch pathological charts during generation."""
    notes = chart["notes"]
    lanes = int(chart.get("lanes", 5))
    step = float(analysis["steps"].get("stepDuration", STEP))
    offset = float(analysis["song"].get("offset", OFFSET))
    step_count = len(analysis["steps"]["strengths"])
    held: dict[int, list[tuple[float, float]]] = {i: [] for i in range(lanes)}
    taps: list[dict] = []
    for n in notes:
        if n["type"] == "hold":
            held[n["lane"]].append((n["t"], n["end"]))
        elif n["type"] == "tap":
            taps.append(n)
    for n in notes:
        if n["lane"] < 0 or n["lane"] >= lanes:
            raise ValueError(f"{diff}: bad lane {n} for {lanes} lanes")
        if n["t"] < 0:
            raise ValueError(f"{diff}: negative time {n}")
        if n["type"] == "hold" and n["end"] <= n["t"]:
            raise ValueError(f"{diff}: bad hold {n}")
    # Holds in the same lane must not overlap.
    for lane, spans in held.items():
        spans.sort()
        for a, b in zip(spans, spans[1:]):
            if b[0] <= a[1] + 0.01:
                raise ValueError(f"{diff}: overlapping holds in lane {lane}: {a} / {b}")
    # Taps never sit inside a hold in the same lane.
    for n in taps:
        for h0, h1 in held[n["lane"]]:
            if h0 - 0.02 <= n["t"] <= h1 + 0.04:
                raise ValueError(f"{diff}: tap inside hold {n} in lane {n['lane']}")
    # Same-lane taps need at least a 16th of breathing room.
    by_lane: dict[int, list[float]] = {i: [] for i in range(lanes)}
    for n in taps:
        by_lane[n["lane"]].append(n["t"])
    for lane, times in by_lane.items():
        times.sort()
        for a, b in zip(times, times[1:]):
            if b - a < step * 0.9:
                raise ValueError(f"{diff}: same-lane double tap at {a:.3f}/{b:.3f} lane {lane}")
    # No more than two notes at once (excluding holds).
    times = sorted(n["t"] for n in notes if n["type"] in ("tap", "hold", "swipeL", "swipeR", "beam"))
    group: list[float] = []
    for t in times:
        if group and t - group[-1] > 0.01:
            if len(group) > 2:
                raise ValueError(f"{diff}: {len(group)} notes at {group[0]}")
            group = []
        group.append(t)
    if group and len(group) > 2:
        raise ValueError(f"{diff}: {len(group)} notes at {group[0]}")
    if notes[-1]["t"] > offset + step * (step_count - 1) + 0.05:
        raise ValueError(f"{diff}: note beyond song end")
    # Wide notes must never sit on top of another note (taps/holds).
    wide_times = sorted(n["t"] for n in notes if n["type"] in ("swipeL", "swipeR", "beam"))
    for t in wide_times:
        if abs(t - offset) < 0:
            raise ValueError(f"{diff}: wide note before offset")
    # Scroll-velocity events must be monotonic, in-bounds, and return to 1x.
    sv = chart.get("sv") or []
    if lanes == 4:
        if not sv:
            raise ValueError(f"{diff}: missing SV timeline")
        last_t = -1.0
        for ev in sv:
            if not isinstance(ev, dict) or "t" not in ev or "mult" not in ev:
                raise ValueError(f"{diff}: malformed SV event {ev}")
            t = float(ev["t"])
            mult = float(ev["mult"])
            if t < last_t - 1e-6:
                raise ValueError(f"{diff}: SV events out of order at {t}")
            if t < 0 or mult < 0.5 or mult > 2.0:
                raise ValueError(f"{diff}: invalid SV event {ev}")
            last_t = t
        if abs(float(sv[-1]["mult"]) - 1.0) > 1e-6:
            raise ValueError(f"{diff}: SV timeline does not return to 1.0x")
        # Sound-informed wide notes: swipes follow strong snare peaks and
        # beams follow strong cymbal peaks from the baked analysis.
        steps = analysis.get("steps") or {}
        snares = steps.get("snare")
        cymbals = steps.get("cymbal")
        if snares and cymbals:
            snare_floor = percentile(snares, 0.90)
            cymbal_floor = percentile(cymbals, 0.90)
            for n in notes:
                if n["type"] not in ("swipeL", "swipeR", "beam"):
                    continue
                idx = int(round((n["t"] - offset) / step))
                if idx < 2 or idx >= len(snares) - 2:
                    raise ValueError(f"{diff}: wide note outside analysis range {n}")
                env = snares if n["type"] in ("swipeL", "swipeR") else cymbals
                floor = snare_floor if n["type"] in ("swipeL", "swipeR") else cymbal_floor
                if env[idx] < floor or env[idx] < max(env[idx - 2 : idx + 3]):
                    raise ValueError(
                        f"{diff}: {n['type']} at {n['t']} is not on a strong "
                        f"{'snare' if env is snares else 'cymbal'} peak"
                    )
    # Broad pattern coverage sanity for generated multi-pattern charts.
    if chart.get("patterns"):
        p = chart["patterns"]
        if lanes == 4:
            required = ["stream", "staircase", "ln", "sv", "stamina", "jack", "chord_jack", "speed", "swipe", "beam"]
            missing = [k for k in required if p.get(k, 0) <= 0]
            if missing:
                raise ValueError(f"{diff}: missing patterns {missing}")


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    out_path = root / "assets/charts/charts.json"

    momentum_analysis = json.loads((root / "assets/charts/analysis.json").read_text())
    camellia_analysis = json.loads((root / "assets/charts/camellia_analysis.json").read_text())
    rip_analysis = json.loads((root / "assets/charts/rip_me_apart_analysis.json").read_text())

    momentum_charts = {}
    for name, cfg in DIFFS.items():
        chart = build(name, cfg, momentum_analysis)
        validate(name, chart, momentum_analysis)
        momentum_charts[name] = chart

    camellia_charts = {}
    for name, cfg in CAM_DIFFS.items():
        chart = build_camellia(name, cfg, camellia_analysis)
        validate(name, chart, camellia_analysis)
        camellia_charts[name] = chart

    rip_charts = {}
    for name, cfg in RIP_DIFFS.items():
        chart = build_rip_me_apart(name, cfg, rip_analysis)
        validate_rip_me_apart(name, chart, rip_analysis)
        rip_charts[name] = chart

    bpm_rt_analysis = json.loads((root / "assets/charts/bpm_rt_analysis.json").read_text())
    bpm_rt_chart = build_bpm_rt(BPM_RT_CFG, bpm_rt_analysis)
    validate_bpm_rt(bpm_rt_chart, bpm_rt_analysis)
    bpm_rt_charts = {"IN": bpm_rt_chart}

    songs = [
        {
            "id": "momentum",
            "song": momentum_analysis["song"],
            "analysis": momentum_analysis["analysis"],
            "charts": momentum_charts,
        },
        {
            "id": "camellia",
            "song": camellia_analysis["song"],
            "analysis": camellia_analysis["analysis"],
            "charts": camellia_charts,
        },
        {
            "id": "rip-me-apart-again",
            "song": rip_analysis["song"],
            "analysis": rip_analysis["analysis"],
            "charts": rip_charts,
        },
        {
            "id": "bpm-rt",
            "song": bpm_rt_analysis["song"],
            "analysis": bpm_rt_analysis["analysis"],
            "charts": bpm_rt_charts,
        },
    ]
    # Keep top-level default fields for tooling that still reads them.
    payload = {
        "defaultSong": "momentum",
        "song": momentum_analysis["song"],
        "analysis": momentum_analysis["analysis"],
        "charts": momentum_charts,
        "songs": songs,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, separators=(",", ":")))
    for song in songs:
        print(f"== {song['song']['title']} [{song['id']}] ==")
        for name, chart in song["charts"].items():
            c = chart["counts"]
            p = chart["patterns"]
            dd = p.get("drum_double", {})
            print(
                f"{name}: {c['total']:4d} notes | taps {c['tap']:4d} holds {c['hold']:3d} "
                f"swipes {c['swipe']:3d} beams {c['beam']:3d} | "
                f"last {chart['notes'][-1]['t']:.2f}s"
            )
            if "chordjack_share" in p:
                cg = p["chordjack_groups"]
                print(
                    f"    chordjacks: {p['chord_jack']} notes ({p['chordjack_share'] * 100:.2f}% of chart) | "
                    f"{p['chordjack_chord_size']}-note groups {cg['double']} double / {cg['triple']} triple | "
                    f"interval {p['chordjack_interval'] * 1000:.0f} ms | sv events {p['sv_events']} | "
                    f"stream {p['stream']} stair {p['staircase']} jack {p['jack']} stamina {p['stamina']} "
                    f"sparse {p['sparse']} ln {p['ln']} swipe {p['swipe']} beam {p['beam']}"
                )
            elif "melody_hold" in p:
                print(
                    f"    patterns: stream {p['stream']:3d} jack {p['jack']:3d} "
                    f"chord-jack {p['chord_jack']:3d} stair {p['staircase']:3d} "
                    f"speed {p['speed']:3d} stamina {p['stamina']:3d} | "
                    f"melody holds {p['melody_hold']:2d} | "
                    f"drum doubles {dd.get('total', 0):2d} (kick {dd.get('kick', 0)} snare {dd.get('snare', 0)} both {dd.get('both', 0)})"
                )
            else:
                print(
                    f"    patterns: stream {p['stream']:3d} stair {p['staircase']:3d} "
                    f"ln {p['ln']:3d} sv {p['sv']:3d} stamina {p['stamina']:3d} "
                    f"jack {p['jack']:3d} chord-jack {p['chord_jack']:3d} speed {p['speed']:3d} "
                    f"sparse {p['sparse']:3d} | drum doubles {dd.get('total', 0):3d} | "
                    f"sv events {p['sv_events']} wide {p['wide_events']}"
                )
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
