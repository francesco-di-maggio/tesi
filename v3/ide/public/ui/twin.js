import { MODES, svg } from "../lib/util.js";

const LED_COUNT = 7;
const RING = { x: 92, y: 84, radius: 46 };

// Schematic of an AudioBoard node, driven by what the node reports. Not to scale.
export function mountTwin(root) {
  const leds = [];
  const keys = [];

  const halo = (index) => {
    const angle = (-90 + (360 / LED_COUNT) * index) * (Math.PI / 180);
    return { x: RING.x + RING.radius * Math.cos(angle), y: RING.y + RING.radius * Math.sin(angle) };
  };

  root.replaceChildren(
    svg("defs", {}, svg("filter", { id: "twin-blur", x: "-100%", y: "-100%", width: "300%", height: "300%" },
      svg("feGaussianBlur", { stdDeviation: "4" }))),
    svg("rect", { class: "board", x: 1, y: 1, width: 318, height: 198, rx: 10 })
  );

  const ring = svg("g");
  for (let index = 0; index < LED_COUNT; index++) {
    const { x, y } = halo(index);
    const glow = svg("circle", { class: "halo", cx: x, cy: y, r: 15, filter: "url(#twin-blur)", opacity: 0 });
    const led = svg("circle", { class: "led unknown", cx: x, cy: y, r: 9.5 }, svg("title", { text: `LED ${index}` }));
    ring.append(glow, led);
    leds.push({ led, glow });
  }
  const mode = svg("text", { class: "mode", x: RING.x, y: RING.y + 2, "text-anchor": "middle" });
  const modeSub = svg("text", { x: RING.x, y: RING.y + 18, "text-anchor": "middle" });
  root.append(ring, mode, modeSub);

  [1, 2, 3].forEach((number, index) => {
    const x = 58 + index * 34;
    const key = svg("circle", { class: "key", cx: x, cy: 168, r: 12 });
    key.addEventListener("animationend", () => key.classList.remove("pulse"));
    keys.push(key);
    root.append(key, svg("text", { x, y: 172, "text-anchor": "middle", text: `K${number}` }));
  });

  const speaker = svg("g", { transform: "translate(236 54)" },
    svg("path", { class: "glyph", d: "M-16 -7 H-8 L2 -15 V15 L-8 7 H-16 Z" }),
    svg("path", { class: "wave", d: "M9 -8 A10 10 0 0 1 9 8" }),
    svg("path", { class: "wave", d: "M15 -14 A18 18 0 0 1 15 14" }),
    svg("path", { class: "slash", d: "M-18 -17 L20 17" }));
  const slash = speaker.lastChild;
  speaker.querySelector(".wave").addEventListener("animationend", () => {
    root.classList.remove("sounding", "sounding-muted");
  });
  const tone = svg("text", { x: 236, y: 92, "text-anchor": "middle" });
  const toneSub = svg("text", { x: 236, y: 106, "text-anchor": "middle" });
  const rssi = svg("text", { x: 306, y: 22, "text-anchor": "end" });
  const mic = svg("g", { transform: "translate(236 144)", opacity: 0.55 },
    svg("rect", { class: "glyph", x: -4, y: -12, width: 8, height: 15, rx: 4 }),
    svg("path", { class: "glyph", d: "M-9 -2 A9 9 0 0 0 9 -2 M0 7 V12" }));
  root.append(speaker, tone, toneSub, rssi, mic,
    svg("text", { x: 236, y: 172, "text-anchor": "middle", opacity: 0.7, text: "Mic: no data" }));

  function render(node) {
    root.classList.toggle("offline", !node.online);
    const led = node.led;
    leds.forEach((entry, index) => {
      entry.led.classList.toggle("unknown", !led);
      const color = led?.colors[index];
      const lit = color && color !== "000000";
      entry.led.style.fill = lit ? `#${color}` : "";
      entry.led.classList.toggle("lit", Boolean(lit));
      const level = led ? Math.max(0.35, led.brightness / 32) : 0;
      entry.led.setAttribute("opacity", lit ? String(0.45 + 0.55 * level) : "1");
      entry.glow.style.fill = lit ? `#${color}` : "";
      entry.glow.setAttribute("opacity", lit ? String(0.15 + 0.5 * level) : "0");
    });
    mode.textContent = MODES[node.mode] ?? "Unknown";
    modeSub.textContent = node.muted ? "muted" : "";
    slash.style.display = node.muted ? "" : "none";
    rssi.textContent = Number.isFinite(node.rssi) ? `${node.rssi} dBm` : "";
    if (node.lastPlay) {
      tone.textContent = `${Math.round(node.lastPlay.frequency)} Hz`;
      toneSub.textContent = node.lastPlay.source;
    } else {
      tone.textContent = "—";
      toneSub.textContent = node.protocol >= 3 ? "no tone yet" : "not reported";
    }
  }

  // Restarts an animation class so repeated events replay it.
  function restart(element, className) {
    element.classList.remove(className);
    void element.getBoundingClientRect();
    element.classList.add(className);
  }

  return {
    render,
    pressKey(button) {
      if (keys[button - 1]) restart(keys[button - 1], "pulse");
    },
    sound(muted) {
      root.classList.remove("sounding", "sounding-muted");
      restart(root, muted ? "sounding-muted" : "sounding");
    }
  };
}
