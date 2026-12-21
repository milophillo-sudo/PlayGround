export const LANE_WIDTH = 1.68;
// Notes sit just above the lane base instead of floating high above it.
export const NOTE_Y = 0.12;
export const LANE_FRONT = 2.0;
export const LANE_BACK = -20.0;
export const LANE_LEN = LANE_FRONT - LANE_BACK;
export const LANE_CENTER_Z = (LANE_FRONT + LANE_BACK) / 2;

// World-space centre of the glowing blue judgment line.  Hit effects and
// lane input bounds are anchored to this exact point so they stay aligned.
export const HIT_Y = 0.04;
export const HIT_Z = 0.02;

// Thin rectangular note footprint (3:1 aspect).
export const NOTE_W = 1.44;
export const NOTE_H = 0.48;

// Mutable playfield layout.  Momentum uses five lanes; CAMELLIA's charts use
// four.  Consumers import these live bindings so switching songs re-centres
// the whole field without rebuilding the game.
export let LANE_COUNT = 5;
export let LANE_W = LANE_WIDTH * LANE_COUNT;
export let LANE_HALF = LANE_W / 2;
export let LANE_X = Array.from({ length: LANE_COUNT }, (_, i) => (i - (LANE_COUNT - 1) / 2) * LANE_WIDTH);

export function setLaneCount(count) {
  const n = Math.max(1, Math.min(5, Math.round(Number(count) || 5)));
  if (n === LANE_COUNT && LANE_X.length === n) return n;
  LANE_COUNT = n;
  LANE_W = LANE_WIDTH * n;
  LANE_HALF = LANE_W / 2;
  const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * LANE_WIDTH);
  LANE_X.length = 0;
  LANE_X.push(...xs);
  return n;
}
