// Difficulty is derived from chart note density, measured as note events per
// ten seconds. A density of exactly 20 belongs to IN (not HD).
export function chartNoteDensity(chart) {
  const duration = Number(chart?.song?.duration);
  const noteCount = Array.isArray(chart?.notes) ? chart.notes.length : 0;
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return (noteCount / duration) * 10;
}

export function difficultyFromDensity(density) {
  if (density >= 20) return 'IN';
  if (density >= 15) return 'HD';
  if (density >= 10) return 'NM';
  return 'EZ';
}

export function chartDifficulty(chart) {
  return difficultyFromDensity(chartNoteDensity(chart));
}

export function formatChartDifficulty(chart) {
  const density = chartNoteDensity(chart);
  return `${difficultyFromDensity(density)} · ${density.toFixed(1)}`;
}
