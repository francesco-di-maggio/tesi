import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseHex } from "../public/lib/color.js";

const read = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8");
const tokensCss = read("tokens.css");
const styleCss = read("style.css");

function declarations(css, selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `${selector} not found`);
  const block = css.slice(start, css.indexOf("\n}", start) >= 0 ? css.indexOf("\n}", start) : css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
}

// tokens.css is the family source; style.css adds the IDE's aliases and shades on top of it.
const light = { ...declarations(tokensCss, ":root"), ...declarations(styleCss, ":root") };
const dark = { ...light, ...declarations(tokensCss, ':root[data-theme="dark"]'), ...declarations(styleCss, ':root[data-theme="dark"]') };

function resolve(theme, name) {
  let value = theme[name];
  for (let depth = 0; value?.startsWith("var("); depth++) {
    assert.ok(depth < 5, `${name} does not resolve`);
    value = theme[value.slice(4, -1)];
  }
  assert.match(value ?? "", /^#[0-9a-f]{6}$/i, `${name} is not a plain hex colour`);
  return value;
}

const luminance = (hex) => {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
};

for (const [name, theme] of Object.entries({ light, dark })) {
  test(`${name} theme: text meets WCAG AA on the surfaces it sits on`, () => {
    for (const surface of ["--bg", "--panel", "--raised"]) {
      for (const color of ["--text", "--dim", "--chart-text"]) {
        const ratio = contrast(resolve(theme, color), resolve(theme, surface));
        assert.ok(ratio >= 4.5, `${color} on ${surface} is ${ratio.toFixed(2)}:1`);
      }
    }
    const hovered = contrast(resolve(theme, "--text"), resolve(theme, "--hover"));
    assert.ok(hovered >= 4.5, `--text on --hover is ${hovered.toFixed(2)}:1`);
  });

  test(`${name} theme: the accent and status colors are visible as dots and fills`, () => {
    for (const color of ["--accent", "--ok", "--err"]) {
      for (const surface of ["--bg", "--panel"]) {
        const ratio = contrast(resolve(theme, color), resolve(theme, surface));
        assert.ok(ratio >= 2.4, `${color} on ${surface} is ${ratio.toFixed(2)}:1`);
      }
    }
  });
}

test("accent and status colors are never used as text colors", () => {
  const offenders = styleCss.split("\n").filter((line) => /(^|[\s{;])color:\s*var\(--(accent|ok|err|bad|warn)\)/.test(line));
  assert.deepEqual(offenders, []);
});
