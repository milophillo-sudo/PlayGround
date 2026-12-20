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


def validate(diff: str, chart: dict, analysis: dict) -> None:
    """Cheap sanity checks to catch pathological charts during generation."""
    notes = chart["notes"]
    step_count = len(analysis["steps"]["strengths"])
    held: dict[int, list[tuple[float, float]]] = {i: [] for i in range(5)}
    taps: list[dict] = []
    for n in notes:
        if n["type"] == "hold":
            held[n["lane"]].append((n["t"], n["end"]))
        elif n["type"] == "tap":
            taps.append(n)
    for n in notes:
        if n["lane"] < 0 or n["lane"] > 4:
            raise ValueError(f"{diff}: bad lane {n}")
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
    by_lane: dict[int, list[float]] = {i: [] for i in range(5)}
    for n in taps:
        by_lane[n["lane"]].append(n["t"])
    for lane, times in by_lane.items():
        times.sort()
        for a, b in zip(times, times[1:]):
            if b - a < STEP * 0.9:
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
    if notes[-1]["t"] > step_time(step_count - 1):
        raise ValueError(f"{diff}: note beyond song end")


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    analysis_path = root / "assets/charts/analysis.json"
    out_path = root / "assets/charts/charts.json"
    analysis = json.loads(analysis_path.read_text())
    charts = {}
    for name, cfg in DIFFS.items():
        chart = build(name, cfg, analysis)
        validate(name, chart, analysis)
        charts[name] = chart
    payload = {
        "song": analysis["song"],
        "analysis": analysis["analysis"],
        "charts": charts,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, separators=(",", ":")))
    for name, chart in charts.items():
        c = chart["counts"]
        p = chart["patterns"]
        dd = p["drum_double"]
        print(
            f"{name}: {c['total']:4d} notes | taps {c['tap']:4d} holds {c['hold']:2d} "
            f"swipes {c['swipe']:2d} beams {c['beam']:2d} | "
            f"last {chart['notes'][-1]['t']:.2f}s"
        )
        print(
            f"    patterns: stream {p['stream']:3d} jack {p['jack']:3d} "
            f"chord-jack {p['chord_jack']:3d} stair {p['staircase']:3d} "
            f"speed {p['speed']:3d} stamina {p['stamina']:3d} | "
            f"melody holds {p['melody_hold']:2d} | "
            f"drum doubles {dd['total']:2d} (kick {dd['kick']} snare {dd['snare']} both {dd['both']})"
        )
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
