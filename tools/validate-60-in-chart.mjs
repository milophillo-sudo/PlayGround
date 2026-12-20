// Validates the authored "60 IN" chart against the timing, lane, playability
// and lane-change rules. Run: node tools/validate-60-in-chart.mjs
import assert from 'node:assert/strict';
import { CHART } from '../src/charts/60-in.js';
import { chartDifficulty, chartNoteDensity, formatChartDifficulty } from '../src/difficulty.js';

const BPM = 112.35;
const BEAT = 60 / BPM;
const OFFSET = 0.396;
const SUBDIVISIONS = new Set([0, 4, 8, 12]);
const EPS = 1e-4;
const checks = [];
const check = (name, fn) => {
  try {
    const detail = fn();
    checks.push({ name, ok: true, detail });
    console.log(`PASS ${name}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  } catch (err) {
    checks.push({ name, ok: false, detail: err.message });
    console.log(`FAIL ${name} — ${err.message}`);
  }
};
const timeAt = (m, b, s) => OFFSET + ((m - 1) * 4 + (b - 1) + s / 16) * BEAT;
const sectionAt = (t) => CHART.sections.find((s) => t >= s.start - EPS && t < s.end - EPS) || CHART.sections[CHART.sections.length - 1];
const notes = CHART.notes;
const laneChanges = CHART.events.filter((e) => e.type === 'lane_change');
const inBuffer = (t) => laneChanges.some((e) => Math.abs(t - e.t) < BEAT - EPS);
const groupsByT = new Map();
for (const n of notes) {
  const key = n.t.toFixed(5);
  if (!groupsByT.has(key)) groupsByT.set(key, { t: n.t, notes: [] });
  groupsByT.get(key).notes.push(n);
}
const groups = [...groupsByT.values()].sort((a, b) => a.t - b.t);

check('metadata has 1,000+ notes and IN · 60.0 density', () => {
  assert.ok(notes.length >= 1000);
  const density = chartNoteDensity(CHART);
  assert.ok(Math.abs(density - 59.98) < 0.03);
  assert.equal(formatChartDifficulty(CHART), 'IN · 60.0');
  assert.equal(chartDifficulty(CHART), 'IN');
  return { notes: notes.length, density: density.toFixed(3), label: formatChartDifficulty(CHART) };
});

check('source duration, tempo, offset and full chart scope agree', () => {
  assert.equal(CHART.song.bpm, BPM);
  assert.equal(CHART.song.beatOffset, OFFSET);
  assert.equal(CHART.song.duration, 228.4089342403628);
  assert.equal(CHART.song.measureCount, 105);
  assert.ok(Math.abs(CHART.song.chartEnd - timeAt(106, 1, 0)) < 1e-5);
  assert.ok(CHART.song.chartEnd < CHART.song.duration - 3);
  assert.ok(CHART.song.scopeNote.includes('13-20') && CHART.song.scopeNote.includes('105'));
  return { chartEnd: CHART.song.chartEnd, sourceEnd: CHART.song.duration, measures: CHART.song.measureCount };
});

check('every note uses explicit [Measure, Beat, Subdivision] timing out of 16', () => {
  for (const n of notes) {
    assert.ok(Array.isArray(n.mbs) && n.mbs.length === 3, `missing mbs at t=${n.t}`);
    const [m, b, s] = n.mbs;
    assert.ok(Number.isInteger(m) && m >= 1 && m <= 105);
    assert.ok(Number.isInteger(b) && b >= 1 && b <= 4);
    assert.ok(Number.isInteger(s) && s >= 0 && s < 16 && SUBDIVISIONS.has(s));
    assert.ok(Math.abs(n.t - timeAt(m, b, s)) < 2e-5, `mbs/time mismatch ${n.mbs} -> ${n.t}`);
  }
  for (const ev of CHART.events) {
    assert.ok(Array.isArray(ev.mbs) && ev.mbs.length === 3);
    const [m, b, s] = ev.mbs;
    assert.ok(Math.abs(ev.t - timeAt(m, b, s)) < 2e-5);
  }
  return { notes: notes.length, events: CHART.events.length };
});

check('opening measures map 1-4 intro, 5-12 verse, 13-20 chorus and chart continues beyond', () => {
  const [intro, verse, chorus] = CHART.sections;
  assert.deepEqual(
    CHART.sections.map((s) => [s.startMeasure, s.endMeasure]),
    [[1, 4], [5, 12], [13, 20], [21, 24], [25, 36], [37, 52], [53, 56], [57, 60], [61, 72], [73, 88], [89, 92], [93, 105]],
  );
  assert.equal(intro.kind, 'intro');
  assert.equal(verse.kind, 'verse');
  assert.equal(chorus.kind, 'chorus');
  assert.ok(intro.name.includes('INTRO'));
  assert.ok(verse.name.includes('VERSE'));
  assert.ok(chorus.name.includes('CHORUS'));
  assert.ok(CHART.sections.length > 3);
  assert.ok(CHART.sections.at(-1).endMeasure > 20);
  for (let i = 0; i < CHART.sections.length; i++) {
    const s = CHART.sections[i];
    assert.ok(Math.abs(s.start - timeAt(s.startMeasure, 1, 0)) < 1e-4);
    assert.ok(Math.abs(s.end - timeAt(s.endMeasure + 1, 1, 0)) < 1e-4);
    if (i) assert.equal(s.startMeasure, CHART.sections[i - 1].endMeasure + 1);
    assert.ok(s.keys >= 1 && s.keys <= 5);
  }
  return { opening: CHART.song.openingPhrase, totalMeasures: CHART.song.measureCount };
});

check('all notes stay in valid lanes for the active lane count (max 5)', () => {
  let maxLane = 0;
  for (const n of notes) {
    const sec = sectionAt(n.t);
    assert.ok(Number.isInteger(n.lane), `non-integer lane at ${n.t}`);
    assert.ok(n.lane >= 0 && n.lane < sec.keys, `lane ${n.lane} invalid for ${sec.keys} lanes at t=${n.t}`);
    maxLane = Math.max(maxLane, n.lane);
  }
  assert.ok(maxLane <= 4);
  assert.ok(CHART.sections.every((s) => s.keys <= 5 && s.compactLanes === true));
  return { maxLane, maxLanes: Math.max(...CHART.sections.map((s) => s.keys)) };
});

check('lane_change events occur only at clear section transitions', () => {
  assert.ok(laneChanges.length >= 2);
  const times = new Set(laneChanges.map((e) => e.t.toFixed(5)));
  assert.equal(times.size, laneChanges.length);
  for (const ev of laneChanges) {
    assert.ok(ev.keys >= 1 && ev.keys <= 5);
    assert.equal(ev.keys, ev.to);
    assert.equal(ev.keys, ev.lanes);
    const sec = CHART.sections.find((s) => Math.abs(s.start - ev.t) < 1e-4);
    assert.ok(sec, `lane_change at ${ev.t} is not a section boundary`);
    assert.equal(sec.startMeasure, ev.atMeasure);
    assert.equal(sec.keys, ev.keys);
    const prev = CHART.sections[CHART.sections.indexOf(sec) - 1];
    assert.equal(prev.keys, ev.from);
    assert.notEqual(ev.from, ev.to);
  }
  return { count: laneChanges.length, transitions: laneChanges.map((e) => `${e.mbs[0]}:${e.from}->${e.to}`) };
});

check('no note sits on a lane_change tick and both sides keep >= 1 beat buffer', () => {
  for (const ev of laneChanges) {
    const nearest = notes.reduce((best, n) => Math.min(best, Math.abs(n.t - ev.t)), Infinity);
    assert.ok(nearest >= BEAT - 2e-4, `nearest note to lane_change at ${ev.t} is ${nearest.toFixed(4)}s (< ${BEAT.toFixed(4)}s)`);
  }
  return { minGapSec: Math.min(...laneChanges.map((ev) => notes.reduce((best, n) => Math.min(best, Math.abs(n.t - ev.t)), Infinity))).toFixed(4), beatSec: BEAT.toFixed(4) };
});

check('verses/intro/breakdowns use 4th/8th notes and no chords; choruses use 16ths + 2-3 note chords', () => {
  let chorusStreamTicks = 0;
  let chorusExpectedTicks = 0;
  let chords = 0;
  for (const sec of CHART.sections) {
    const secNotes = notes.filter((n) => n.t >= sec.start - EPS && n.t < sec.end - EPS);
    const secGroups = groups.filter((g) => g.t >= sec.start - EPS && g.t < sec.end - EPS);
    if (sec.kind !== 'chorus') {
      for (const n of secNotes) assert.ok(n.mbs[2] === 0 || n.mbs[2] === 8, `non-4th/8th subdivision ${n.mbs[2]} in ${sec.name}`);
      for (const g of secGroups) assert.equal(g.notes.length, 1, `chord in non-chorus section ${sec.name} at ${g.t}`);
    } else {
      const tickList = secGroups.map((g) => g.t);
      for (let m = sec.startMeasure; m <= sec.endMeasure; m++) {
        for (let beat = 1; beat <= 4; beat++) {
          for (const sub of [0, 4, 8, 12]) {
            const t = timeAt(m, beat, sub);
            if (inBuffer(t)) continue;
            chorusExpectedTicks++;
            const nearest = tickList.reduce((best, gt) => Math.min(best, Math.abs(gt - t)), Infinity);
            assert.ok(nearest < 2e-5, `missing chorus 16th tick at m${m} b${beat} s${sub} (${t.toFixed(4)}s)`);
            if (nearest < 2e-5) chorusStreamTicks++;
          }
        }
      }
      for (const g of secGroups) {
        assert.ok(g.notes.length >= 1 && g.notes.length <= 3, `chorus group size ${g.notes.length} at ${g.t}`);
        if (g.notes.length > 1) {
          chords++;
          assert.ok(g.notes.every((n) => [0, 2, 4].includes(n.lane) || g.notes.length <= 3));
        }
      }
    }
  }
  assert.ok(chords > 100);
  assert.equal(chorusStreamTicks, chorusExpectedTicks);
  return { chorusSixteenthTicks: chorusStreamTicks, chordTicks: chords };
});

check('chord groups are unique lanes, max 3 notes, and never jacks', () => {
  let maxGroup = 0;
  for (const g of groups) {
    const lanes = g.notes.map((n) => n.lane);
    assert.ok(lanes.length <= 3, `group with ${lanes.length} notes at ${g.t}`);
    assert.equal(new Set(lanes).size, lanes.length, `duplicate lane in chord at ${g.t}`);
    maxGroup = Math.max(maxGroup, lanes.length);
  }
  const byLane = Array.from({ length: 5 }, () => []);
  for (const n of notes) byLane[n.lane].push(n.t);
  let minGap = Infinity;
  for (const ts of byLane) {
    ts.sort((a, b) => a - b);
    for (let i = 1; i < ts.length; i++) {
      const gap = ts[i] - ts[i - 1];
      minGap = Math.min(minGap, gap);
      assert.ok(gap >= 0.2, `rapid same-lane repeat (${gap.toFixed(4)}s) on lane at ${ts[i]}`);
    }
  }
  for (let i = 1; i < groups.length; i++) {
    const prev = groups[i - 1];
    const cur = groups[i];
    if (cur.notes.length === 1 && prev.notes.length === 1 && cur.t - prev.t < BEAT / 4 + EPS) {
      assert.ok(Math.abs(cur.notes[0].lane - prev.notes[0].lane) <= 2, `large 16th lane jump at ${cur.t}`);
    }
  }
  return { maxChord: maxGroup, minSameLaneGapSec: minGap.toFixed(4) };
});

check('notes are ordered, inside the chart window and complete at target count', () => {
  assert.equal(notes.length, 1370);
  for (let i = 1; i < notes.length; i++) {
    const a = notes[i - 1], b = notes[i];
    assert.ok(b.t > a.t || (b.t === a.t && b.lane > a.lane), `notes out of order at ${i}`);
  }
  const first = notes[0].t;
  const last = Math.max(...notes.map((n) => n.t));
  assert.ok(first >= OFFSET - EPS);
  assert.ok(last < CHART.song.chartEnd);
  assert.ok(CHART.song.chartEnd <= CHART.song.duration);
  return { first: first.toFixed(3), last: last.toFixed(3), chartEnd: CHART.song.chartEnd.toFixed(3), sourceDuration: CHART.song.duration.toFixed(3) };
});

check('events are sorted and every lane_change carries a readable label', () => {
  for (let i = 1; i < CHART.events.length; i++) assert.ok(CHART.events[i].t >= CHART.events[i - 1].t);
  for (const ev of laneChanges) assert.ok(ev.label.includes(`${ev.keys} LANE`));
  return { totalEvents: CHART.events.length };
});

const failed = checks.filter((c) => !c.ok);
console.log(`\nSUMMARY ${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) {
  console.error(failed);
  process.exit(1);
}
