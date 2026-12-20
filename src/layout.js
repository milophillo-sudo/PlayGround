export const LANE_COUNT = 5;
export const LANE_WIDTH = 1.68;
export const LANE_W = LANE_WIDTH * LANE_COUNT;
export const LANE_HALF = LANE_W / 2;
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

export const LANE_X = Array.from({ length: LANE_COUNT }, (_, i) => (i - 2) * LANE_WIDTH);

// Thin rectangular note footprint (3:1 aspect).
export const NOTE_W = 1.44;
export const NOTE_H = 0.48;
