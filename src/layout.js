export const LANE_COUNT = 5;
export const LANE_WIDTH = 1.68;
export const LANE_W = LANE_WIDTH * LANE_COUNT;
export const LANE_HALF = LANE_W / 2;
export const NOTE_Y = 0.95;
export const LANE_FRONT = 2.0;
export const LANE_BACK = -20.0;
export const LANE_LEN = LANE_FRONT - LANE_BACK;
export const LANE_CENTER_Z = (LANE_FRONT + LANE_BACK) / 2;

export const LANE_X = Array.from({ length: LANE_COUNT }, (_, i) => (i - 2) * LANE_WIDTH);

// Thin rectangular note footprint (3:1 aspect).
export const NOTE_W = 1.44;
export const NOTE_H = 0.48;
