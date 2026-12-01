import { store } from "../lib/store.js";
import { $, MODES, colorFor, h, nodeName, svg } from "../lib/util.js";

const POSITIONS_KEY = "tesi-node-positions";
const MIN = 8;
const MAX = 92;
const LIVE_MS = 1500;
const FADE_MS = 10000;
const positions = new Map();

function status(text, error = false) {
  $("layout-status").textContent = text;
  $("layout-status").classList.toggle("error", error);
}

try {
  const saved = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? "{}");
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new Error("Invalid saved layout");
  for (const [mac, position] of Object.entries(saved)) {
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
        position.x < MIN || position.x > MAX || position.y < MIN || position.y > MAX) {
      throw new Error("Invalid saved layout");
    }
    positions.set(mac, { x: position.x, y: position.y });
  }
} catch (error) {
  positions.clear();
  status(`Could not read saved layout: ${error.message}`, true);
}

function savePositions() {
  try {
    localStorage.setItem(POSITIONS_KEY, JSON.stringify(Object.fromEntries(positions)));
    status("Layout saved in this browser.");
  } catch (error) {
    status(`Could not save layout: ${error.message}`, true);
  }
}

function nodePosition(mac, index) {
  if (!positions.has(mac)) {
    const defaults = [[28, 36], [72, 36], [28, 70], [72, 70]];
    const [x, y] = defaults[index] ?? [MIN + (index * 37.7 % 84), MIN + (index * 53.1 % 84)];
    positions.set(mac, { x, y });
  }
  return positions.get(mac);
}

const clamp = (value) => Math.max(MIN, Math.min(MAX, value));

// Where a line from the center of a box, heading along (ux, uy), leaves the box.
function edge(center, ux, uy, gap) {
  const t = Math.min(center.hw / Math.max(Math.abs(ux), 1e-6), center.hh / Math.max(Math.abs(uy), 1e-6));
  return { x: center.x + ux * (t + gap), y: center.y + uy * (t + gap) };
}

export function mountMap({ choose }) {
  const space = $("space");
  const layer = $("link-layer");
  const markers = new Map();
  const paths = new Map();
  let frame = 0;

  function moveMarker(marker, position) {
    const halfWidth = marker.offsetWidth / 2;
    const halfHeight = marker.offsetHeight / 2;
    marker.style.left = `clamp(${halfWidth}px, ${position.x}%, calc(100% - ${halfWidth}px))`;
    marker.style.top = `clamp(${halfHeight}px, ${position.y}%, calc(100% - ${halfHeight}px))`;
  }

  function scheduleLinks() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      renderLinks();
    });
  }

  function addMarker(node, index) {
    const marker = h("button", { type: "button", class: "space-node", title: "Select or drag this node. Arrow keys move it." },
      h("span", { class: "name" }, h("span", { class: "dot" }), h("span")), h("span", { class: "sub" }));
    marker.style.setProperty("--node-color", colorFor(node.mac));
    moveMarker(marker, nodePosition(node.mac, index));
    let start = null;
    let grab = { x: 0, y: 0 };
    let dragged = false;
    marker.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      start = { x: event.clientX, y: event.clientY };
      const rect = marker.getBoundingClientRect();
      grab = { x: event.clientX - (rect.left + rect.width / 2), y: event.clientY - (rect.top + rect.height / 2) };
      dragged = false;
      marker.setPointerCapture(event.pointerId);
    });
    marker.addEventListener("pointermove", (event) => {
      if (!start) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) dragged = true;
      if (!dragged) return;
      const rect = space.getBoundingClientRect();
      const position = {
        x: clamp((event.clientX - grab.x - rect.left) / rect.width * 100),
        y: clamp((event.clientY - grab.y - rect.top) / rect.height * 100)
      };
      positions.set(node.mac, position);
      moveMarker(marker, position);
      scheduleLinks();
    });
    marker.addEventListener("pointerup", () => { if (dragged) savePositions(); start = null; });
    marker.addEventListener("pointercancel", () => { if (dragged) savePositions(); start = null; dragged = false; });
    marker.addEventListener("click", () => {
      if (dragged) { dragged = false; return; }
      choose(node.mac);
    });
    marker.addEventListener("keydown", (event) => {
      const moves = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
      if (!moves[event.key]) return;
      event.preventDefault();
      const position = positions.get(node.mac);
      position.x = clamp(position.x + moves[event.key][0]);
      position.y = clamp(position.y + moves[event.key][1]);
      moveMarker(marker, position);
      savePositions();
      scheduleLinks();
    });
    marker.addEventListener("animationend", (event) => {
      if (event.animationName === "node-pulse") marker.classList.remove("pulse");
    });
    space.append(marker);
    markers.set(node.mac, marker);
  }

  function renderLinks() {
    const box = space.getBoundingClientRect();
    const center = (marker) => {
      const rect = marker.getBoundingClientRect();
      return { x: rect.left - box.left + rect.width / 2, y: rect.top - box.top + rect.height / 2, hw: rect.width / 2, hh: rect.height / 2 };
    };
    const seen = new Set();
    for (const link of store.state.links) {
      const fromMarker = markers.get(link.from);
      const toMarker = markers.get(link.to);
      if (!fromMarker || !toMarker) continue;
      const from = center(fromMarker);
      const to = center(toMarker);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length < 1) continue;
      const ux = (to.x - from.x) / length;
      const uy = (to.y - from.y) / length;
      const start = edge(from, ux, uy, 4);
      const end = edge(to, -ux, -uy, 6);
      const bow = { x: (start.x + end.x) / 2 + uy * 26, y: (start.y + end.y) / 2 - ux * 26 };
      const key = `${link.from}>${link.to}`;
      seen.add(key);
      let entry = paths.get(key);
      if (!entry) {
        entry = { path: svg("path", { class: "link", "marker-end": "url(#arrow)" }), label: svg("text", { class: "link-label", "text-anchor": "middle" }) };
        layer.append(entry.path, entry.label);
        paths.set(key, entry);
      }
      const age = Date.now() - link.last;
      entry.path.setAttribute("d", `M${start.x} ${start.y} Q${bow.x} ${bow.y} ${end.x} ${end.y}`);
      entry.path.setAttribute("stroke-width", String(1.25 + Math.min(3, Math.log2(link.count + 1) * 0.7)));
      entry.path.setAttribute("opacity", String(0.5 + 0.5 * Math.max(0, 1 - age / FADE_MS)));
      entry.path.classList.toggle("live", age < LIVE_MS);
      entry.label.setAttribute("x", String(start.x * 0.25 + bow.x * 0.5 + end.x * 0.25));
      entry.label.setAttribute("y", String(start.y * 0.25 + bow.y * 0.5 + end.y * 0.25 - 4));
      entry.label.textContent = `×${link.count}`;
    }
    for (const [key, entry] of paths) {
      if (!seen.has(key)) { entry.path.remove(); entry.label.remove(); paths.delete(key); }
    }
  }

  function render() {
    const nodes = [...store.state.nodes].sort((a, b) => a.mac.localeCompare(b.mac));
    const current = new Set(nodes.map((node) => node.mac));
    for (const [mac, marker] of markers) {
      if (!current.has(mac)) { marker.remove(); markers.delete(mac); }
    }
    nodes.forEach((node, index) => {
      if (!markers.has(node.mac)) addMarker(node, index);
      const marker = markers.get(node.mac);
      marker.querySelector(".name span:last-child").textContent = nodeName(node.mac);
      marker.querySelector(".dot").classList.toggle("offline", !node.online);
      marker.querySelector(".sub").textContent = node.online
        ? `${MODES[node.mode] ?? "?"}${node.muted ? " · muted" : ""} · ${node.ip}` : `not seen · ${node.ip}`;
      marker.setAttribute("aria-label", `${nodeName(node.mac)}, ${node.online ? "online" : "not seen"}`);
      marker.setAttribute("aria-pressed", String(node.mac === store.selected));
      marker.classList.toggle("offline", !node.online);
      moveMarker(marker, nodePosition(node.mac, index));
    });
    $("space-empty").hidden = nodes.length > 0;
    renderLinks();
  }

  $("reset-layout").addEventListener("click", () => {
    try {
      localStorage.removeItem(POSITIONS_KEY);
      positions.clear();
      [...store.state.nodes].sort((a, b) => a.mac.localeCompare(b.mac)).forEach((node, index) => {
        const marker = markers.get(node.mac);
        if (marker) moveMarker(marker, nodePosition(node.mac, index));
      });
      scheduleLinks();
      status("Layout reset.");
    } catch (error) {
      status(`Could not reset layout: ${error.message}`, true);
    }
  });

  new ResizeObserver(() => scheduleLinks()).observe(space);

  return {
    render,
    react(event) {
      if (event.kind !== "button" && event.kind !== "play") return;
      const marker = markers.get(event.mac);
      if (!marker) return;
      marker.classList.remove("pulse");
      void marker.offsetWidth;
      marker.classList.add("pulse");
    }
  };
}
