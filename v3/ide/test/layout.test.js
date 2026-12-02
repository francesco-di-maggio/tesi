import assert from "node:assert/strict";
import test from "node:test";
import { clampSize } from "../public/lib/layout.js";

test("sizes are rounded and kept within limits", () => {
  assert.equal(clampSize(250.4, 200, 400), 250);
  assert.equal(clampSize(50, 200, 400), 200);
  assert.equal(clampSize(900, 200, 400), 400);
});

test("a maximum below the minimum yields the minimum", () => {
  assert.equal(clampSize(300, 200, 150), 200);
});
