import assert from "node:assert/strict";
import test from "node:test";
import { clamp, hsvToRgb, parseHex, rgbToHex, rgbToHsv } from "../public/lib/color.js";

test("rgbToHex writes lowercase two-digit channels and clamps", () => {
  assert.equal(rgbToHex([255, 0, 16]), "#ff0010");
  assert.equal(rgbToHex([300, -5, 7.6]), "#ff0008");
});

test("parseHex accepts the usual forms and rejects the rest", () => {
  assert.deepEqual(parseHex("#3db9c9"), [61, 185, 201]);
  assert.deepEqual(parseHex("3DB9C9"), [61, 185, 201]);
  assert.deepEqual(parseHex(" #f80 "), [255, 136, 0]);
  for (const bad of ["", "#12", "#12345", "#gggggg", "#1234567", "red", null, undefined]) assert.equal(parseHex(bad), null, String(bad));
});

test("hsvToRgb gives the primaries, secondaries, white and black", () => {
  assert.deepEqual(hsvToRgb({ h: 0, s: 1, v: 1 }), [255, 0, 0]);
  assert.deepEqual(hsvToRgb({ h: 60, s: 1, v: 1 }), [255, 255, 0]);
  assert.deepEqual(hsvToRgb({ h: 120, s: 1, v: 1 }), [0, 255, 0]);
  assert.deepEqual(hsvToRgb({ h: 180, s: 1, v: 1 }), [0, 255, 255]);
  assert.deepEqual(hsvToRgb({ h: 240, s: 1, v: 1 }), [0, 0, 255]);
  assert.deepEqual(hsvToRgb({ h: 300, s: 1, v: 1 }), [255, 0, 255]);
  assert.deepEqual(hsvToRgb({ h: 123, s: 0, v: 1 }), [255, 255, 255]);
  assert.deepEqual(hsvToRgb({ h: 200, s: 0.7, v: 0 }), [0, 0, 0]);
  assert.deepEqual(hsvToRgb({ h: 360, s: 1, v: 1 }), [255, 0, 0]);
  assert.deepEqual(hsvToRgb({ h: -120, s: 1, v: 1 }), [0, 0, 255]);
});

test("rgbToHsv reads hue, saturation and value, and greys have no saturation", () => {
  assert.deepEqual(rgbToHsv([255, 0, 0]), { h: 0, s: 1, v: 1 });
  assert.deepEqual(rgbToHsv([0, 0, 255]), { h: 240, s: 1, v: 1 });
  assert.deepEqual(rgbToHsv([128, 128, 128]), { h: 0, s: 0, v: 128 / 255 });
  assert.deepEqual(rgbToHsv([0, 0, 0]), { h: 0, s: 0, v: 0 });
  assert.ok(Math.abs(rgbToHsv([61, 185, 201]).h - 186) < 1);
});

test("RGB survives a round trip through HSV for every channel combination sampled", () => {
  for (let r = 0; r <= 255; r += 17) {
    for (let g = 0; g <= 255; g += 17) {
      for (let b = 0; b <= 255; b += 17) {
        assert.deepEqual(hsvToRgb(rgbToHsv([r, g, b])), [r, g, b], `${r},${g},${b}`);
      }
    }
  }
});

test("clamp keeps a value inside its range", () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});
