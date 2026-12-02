import { clamp, hsvToRgb, parseHex, rgbToHex, rgbToHsv } from "../lib/color.js";
import { h } from "../lib/util.js";

const SIZE = 168;
const PRESETS = [
  ["Red", "#ff0000"], ["Orange", "#ff7a00"], ["Yellow", "#ffd400"], ["Green", "#00ff00"], ["Cyan", "#00e5ff"],
  ["Blue", "#0040ff"], ["Magenta", "#ff00d4"], ["White", "#ffffff"], ["Off", "#000000"]
];

// A colour picker: a hue and saturation wheel, a value slider, hex and RGB fields and presets.
// onChange(rgb, final) fires on every change; final is true when a gesture ends (release, Enter, click).
export function mountColorPicker(root, { onChange }) {
  let hsv = { h: 186, s: 0.7, v: 0.79 };
  let dragging = false;

  const canvas = h("canvas", { "aria-hidden": "true" });
  const handle = h("span", { class: "cp-handle" });
  const wheel = h("div", {
    class: "cp-wheel", tabindex: "0", role: "group",
    "aria-label": "Color wheel. Arrow keys change hue and saturation; the fields below set an exact color."
  }, canvas, handle);
  const value = h("input", { type: "range", min: "0", max: "100", step: "1", class: "cp-value", "aria-label": "Color value, dark to bright" });
  const swatch = h("div", { class: "cp-swatch", "aria-hidden": "true" });
  const hex = h("input", { type: "text", maxlength: "7", spellcheck: "false", autocomplete: "off", "aria-label": "Hex color", class: "cp-hex" });
  const channels = ["Red", "Green", "Blue"].map((name) => h("input", { type: "number", min: "0", max: "255", step: "1", "aria-label": name }));
  const presets = h("div", { class: "cp-presets", role: "group", "aria-label": "Preset colors" },
    PRESETS.map(([name, color]) => {
      const button = h("button", { type: "button", "aria-label": name, title: name });
      button.style.background = color;
      button.addEventListener("click", () => setFrom(parseHex(color), true));
      return button;
    }));
  root.replaceChildren(h("div", { class: "cp" },
    h("div", { class: "cp-top" }, wheel,
      h("div", { class: "cp-side" }, swatch, hex,
        h("div", { class: "cp-rgb" }, channels.map((input, index) => h("label", {}, h("span", { text: "RGB"[index] }), input))))),
    value, presets));

  function drawWheel() {
    const ratio = window.devicePixelRatio || 1;
    const px = Math.round(SIZE * ratio);
    canvas.width = px;
    canvas.height = px;
    const context = canvas.getContext("2d");
    const image = context.createImageData(px, px);
    const middle = px / 2;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const dx = x + 0.5 - middle;
        const dy = y + 0.5 - middle;
        const distance = Math.hypot(dx, dy) / middle;
        if (distance > 1) continue;
        const [r, g, b] = hsvToRgb({ h: (Math.atan2(dy, dx) * 180) / Math.PI, s: distance, v: 1 });
        image.data.set([r, g, b, distance > 0.985 ? Math.round((255 * (1 - distance)) / 0.015) : 255], (y * px + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
  }

  function sync() {
    const rgb = hsvToRgb(hsv);
    const color = rgbToHex(rgb);
    const angle = (hsv.h * Math.PI) / 180;
    handle.style.left = `${SIZE / 2 + Math.cos(angle) * hsv.s * (SIZE / 2)}px`;
    handle.style.top = `${SIZE / 2 + Math.sin(angle) * hsv.s * (SIZE / 2)}px`;
    handle.style.background = color;
    canvas.style.filter = `brightness(${hsv.v})`;
    value.value = String(Math.round(hsv.v * 100));
    value.style.background = `linear-gradient(to right, #000, ${rgbToHex(hsvToRgb({ ...hsv, v: 1 }))})`;
    swatch.style.background = color;
    if (document.activeElement !== hex) hex.value = color;
    hex.removeAttribute("aria-invalid");
    channels.forEach((input, index) => {
      if (document.activeElement !== input) input.value = String(rgb[index]);
    });
  }

  const emit = (final) => onChange(hsvToRgb(hsv), final);

  // Hue and saturation are kept when the new colour is grey or black, where they are undefined.
  function setFrom(rgb, final) {
    const next = rgbToHsv(rgb);
    hsv = { h: next.s === 0 || next.v === 0 ? hsv.h : next.h, s: next.s, v: next.v };
    sync();
    if (final !== undefined) emit(final);
  }

  function fromPointer(event) {
    const rect = wheel.getBoundingClientRect();
    const dx = event.clientX - rect.left - rect.width / 2;
    const dy = event.clientY - rect.top - rect.height / 2;
    hsv = { ...hsv, h: ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, s: clamp(Math.hypot(dx, dy) / (rect.width / 2), 0, 1) };
    sync();
    emit(false);
  }

  wheel.addEventListener("pointerdown", (event) => {
    wheel.setPointerCapture(event.pointerId);
    dragging = true;
    fromPointer(event);
  });
  wheel.addEventListener("pointermove", (event) => { if (dragging) fromPointer(event); });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    emit(true);
  };
  wheel.addEventListener("pointerup", release);
  wheel.addEventListener("pointercancel", release);
  wheel.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 15 : 3;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] }[event.key];
    if (!moves) return;
    event.preventDefault();
    hsv = { ...hsv, h: (hsv.h + moves[0] + 360) % 360, s: clamp(hsv.s + moves[1], 0, 1) };
    sync();
    emit(true);
  });

  value.addEventListener("input", () => {
    hsv = { ...hsv, v: Number(value.value) / 100 };
    sync();
    emit(false);
  });
  value.addEventListener("change", () => emit(true));

  hex.addEventListener("change", () => {
    const rgb = parseHex(hex.value);
    if (!rgb) return hex.setAttribute("aria-invalid", "true");
    setFrom(rgb, true);
  });
  for (const input of channels) {
    input.addEventListener("change", () => {
      setFrom(channels.map((channel) => clamp(Math.round(Number(channel.value) || 0), 0, 255)), true);
    });
  }

  drawWheel();
  sync();

  return {
    get rgb() {
      return hsvToRgb(hsv);
    },
    setRgb(rgb) {
      setFrom(rgb);
    }
  };
}
