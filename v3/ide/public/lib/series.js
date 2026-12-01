// Pure helpers for the telemetry charts. No DOM access, so they run under node --test.

// Splits [time, value] points into contiguous runs. A null or non-finite value, or a
// gap longer than maxGapMs between samples, ends a run so charts show a break.
export function splitSegments(points, maxGapMs) {
  const segments = [];
  let current = [];
  let previousTime = null;
  for (const [time, value] of points) {
    const finite = Number.isFinite(value);
    const gap = previousTime !== null && time - previousTime > maxGapMs;
    if (!finite || gap) {
      if (current.length) segments.push(current);
      current = [];
    }
    if (finite) current.push([time, value]);
    previousTime = time;
  }
  if (current.length) segments.push(current);
  return segments;
}

// A y range that always spans at least minSpan, centered on the data, with padding.
export function valueRange(values, { minSpan = 10, padding = 0.1 } = {}) {
  if (!values.length) return { min: 0, max: minSpan };
  let min = Math.min(...values);
  let max = Math.max(...values);
  const span = Math.max(max - min, minSpan);
  const middle = (min + max) / 2;
  min = middle - span / 2;
  max = middle + span / 2;
  return { min: min - span * padding, max: max + span * padding };
}

export function inWindow(points, from) {
  return points.filter(([time]) => time >= from);
}

// Round gridline values (steps of 1, 2 or 5 times a power of ten) covering [min, max].
export function niceTicks(min, max, target = 4) {
  const rough = (max - min) / target;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const digits = step >= 1 ? 0 : Math.ceil(-Math.log10(step));
  const ticks = [];
  for (let value = start; value <= end + step / 2; value += step) {
    ticks.push(Number((Math.round(value / step) * step).toFixed(digits)));
  }
  return { ticks, min: ticks[0], max: ticks[ticks.length - 1], digits };
}
