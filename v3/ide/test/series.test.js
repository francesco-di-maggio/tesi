import assert from "node:assert/strict";
import test from "node:test";
import { inWindow, niceTicks, splitSegments, valueRange } from "../public/lib/series.js";

test("splitSegments breaks runs at timeouts and at gaps longer than the limit", () => {
  const points = [[0, -50], [3000, -51], [6000, null], [9000, -52], [30000, -53], [33000, -54]];
  assert.deepEqual(splitSegments(points, 9000), [
    [[0, -50], [3000, -51]],
    [[9000, -52]],
    [[30000, -53], [33000, -54]]
  ]);
});

test("splitSegments ignores non-finite values and returns no segments for no data", () => {
  assert.deepEqual(splitSegments([[0, NaN], [1000, undefined]], 9000), []);
  assert.deepEqual(splitSegments([], 9000), []);
});

test("valueRange keeps at least the minimum span centered on the data", () => {
  const { min, max } = valueRange([-41, -41], { minSpan: 10, padding: 0 });
  assert.equal(max - min, 10);
  assert.equal((min + max) / 2, -41);
  const wide = valueRange([-90, -40], { minSpan: 10, padding: 0 });
  assert.deepEqual(wide, { min: -90, max: -40 });
  assert.deepEqual(valueRange([], { minSpan: 5 }), { min: 0, max: 5 });
});

test("inWindow keeps only points at or after the start of the window", () => {
  assert.deepEqual(inWindow([[1, 1], [5, 2], [9, 3]], 5), [[5, 2], [9, 3]]);
});

test("niceTicks covers the range with round values", () => {
  assert.deepEqual(niceTicks(-47, -35), { ticks: [-50, -45, -40, -35], min: -50, max: -35, digits: 0 });
  assert.deepEqual(niceTicks(3.3, 47.7), { ticks: [0, 20, 40, 60], min: 0, max: 60, digits: 0 });
  const small = niceTicks(0.1, 0.9);
  assert.deepEqual(small.ticks, [0, 0.2, 0.4, 0.6, 0.8, 1]);
  assert.equal(small.digits, 1);
});
