import { inWindow, niceTicks, splitSegments, valueRange } from "../lib/series.js";
import { canvasColors } from "./theme.js";

let GRID, TEXT, TIMEOUT;

// Draws one line per series over a sliding time window. Each series is
// { color, selected, points: [[time, value|null], ...] }; a null value marks a timeout.
export function drawChart(canvas, series, { windowMs, minSpan, maxGapMs, now = Date.now() }) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.font = "11px ui-monospace, Menlo, Consolas, monospace";
  ({ grid: GRID, text: TEXT, bad: TIMEOUT } = canvasColors());

  const plot = { left: 46, right: 10, top: 10, bottom: 22 };
  const plotWidth = width - plot.left - plot.right;
  const plotHeight = height - plot.top - plot.bottom;
  const from = now - windowMs;
  const visible = series.map((entry) => ({ ...entry, points: inWindow(entry.points, from) }));
  const values = visible.flatMap((entry) => entry.points.map(([, value]) => value).filter(Number.isFinite));
  const range = valueRange(values, { minSpan });
  const { min, max, ticks, digits } = niceTicks(range.min, range.max);
  const x = (time) => plot.left + ((time - from) / windowMs) * plotWidth;
  const y = (value) => plot.top + (1 - (value - min) / (max - min)) * plotHeight;

  context.lineWidth = 1;
  context.strokeStyle = GRID;
  context.fillStyle = TEXT;
  context.textAlign = "right";
  context.textBaseline = "middle";
  for (const value of ticks) {
    const position = Math.round(y(value)) + 0.5;
    context.beginPath();
    context.moveTo(plot.left, position);
    context.lineTo(width - plot.right, position);
    context.stroke();
    context.fillText(value.toFixed(digits), plot.left - 6, position);
  }
  context.textBaseline = "alphabetic";
  context.textAlign = "left";
  context.fillText(`−${Number((windowMs / 60000).toFixed(1))} min`, plot.left, height - 6);
  context.textAlign = "right";
  context.fillText("now", width - plot.right, height - 6);

  if (!values.length && !visible.some((entry) => entry.points.length)) {
    context.textAlign = "center";
    context.fillText("No data yet", plot.left + plotWidth / 2, plot.top + plotHeight / 2);
    return;
  }

  context.save();
  context.beginPath();
  context.rect(plot.left, plot.top - 2, plotWidth, plotHeight + 4);
  context.clip();
  for (const entry of visible) {
    context.strokeStyle = entry.color;
    context.fillStyle = entry.color;
    context.lineWidth = entry.selected ? 2.5 : 1.5;
    context.globalAlpha = entry.selected ? 1 : 0.75;
    for (const segment of splitSegments(entry.points, maxGapMs)) {
      if (segment.length === 1) {
        context.beginPath();
        context.arc(x(segment[0][0]), y(segment[0][1]), 2.5, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      context.beginPath();
      segment.forEach(([time, value], index) => {
        if (index === 0) context.moveTo(x(time), y(value));
        else context.lineTo(x(time), y(value));
      });
      context.stroke();
    }
    context.globalAlpha = 1;
    context.strokeStyle = TIMEOUT;
    context.lineWidth = 1.5;
    for (const [time, value] of entry.points) {
      if (value !== null) continue;
      const position = x(time);
      context.beginPath();
      context.moveTo(position, plot.top + plotHeight - 8);
      context.lineTo(position, plot.top + plotHeight);
      context.stroke();
    }
  }
  context.restore();
}
