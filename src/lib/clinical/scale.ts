/** Y scale with round ticks (steps of 1, 2, 2.5 or 5 × 10ⁿ), ~4 intervals, covering values + band. */
export function niceScale(
  values: number[],
  band: [number, number] | undefined,
  minSpan: number,
  /** Physical ceiling, e.g. 100 for a percentage. */
  max?: number,
): { domain: [number, number]; ticks: number[] } {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (band) {
    lo = Math.min(lo, band[0]);
    hi = Math.max(hi, band[1]);
  }
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const breathing = (hi - lo) * 0.06;
  lo -= breathing;
  hi += breathing;
  const raw = (hi - lo) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / magnitude;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * magnitude;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = start; t <= end + step / 1000; t += step) {
    const tick = Math.round(t * 1000) / 1000;
    if (max !== undefined && tick > max) break;
    ticks.push(tick);
  }
  const top = max !== undefined && ticks[ticks.length - 1] < max && end > max ? max : ticks[ticks.length - 1];
  if (top !== ticks[ticks.length - 1]) ticks.push(top);
  return { domain: [ticks[0], top], ticks };
}
