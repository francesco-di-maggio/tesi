import { store } from "../lib/store.js";
import { findCauses } from "../lib/interaction.js";
import { $, colorFor, formatTime, h, nodeName } from "../lib/util.js";
import { canvasColors } from "./theme.js";

let GRID, TEXT, CONNECTOR, STRONG;
const PLOT = { left: 108, right: 20, top: 14, bottom: 28 };
const HIT_RADIUS = 11;

export function mountTimeline({ clear }) {
  const canvas = $("timeline");
  const tip = $("timeline-tip");
  let hits = [];
  $("clear-interaction").addEventListener("click", () => clear("interaction"));

  function renderLinks() {
    const rows = [...store.state.links].sort((a, b) => b.last - a.last).map((link) =>
      h("tr", {},
        h("td", { text: `${nodeName(link.from)} → ${nodeName(link.to)}` }),
        h("td", { text: String(link.count) }),
        h("td", { text: `${Math.max(0, Math.round((Date.now() - link.last) / 1000))} s ago` })));
    $("link-rows").replaceChildren(...(rows.length ? rows : [h("tr", {},
      h("td", { class: "none", colspan: "3", text: "No peer events observed yet. Trigger one from the inspector, or press Key1 on a board." }))]));
  }

  function size() {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return null;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const context = canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    return { context, width, height };
  }

  function draw() {
    const area = size();
    if (!area) return;
    const { context, width, height } = area;
    ({ grid: GRID, text: TEXT, connector: CONNECTOR, strong: STRONG } = canvasColors());
    const nodes = [...store.state.nodes].sort((a, b) => a.mac.localeCompare(b.mac));
    const windowMs = Number($("timeline-window").value);
    const now = Date.now();
    const from = now - windowMs;
    const plotWidth = width - PLOT.left - PLOT.right;
    const plotHeight = height - PLOT.top - PLOT.bottom;
    const x = (time) => PLOT.left + ((time - from) / windowMs) * plotWidth;
    hits = [];
    context.font = "11px ui-monospace, Menlo, Consolas, monospace";
    context.lineWidth = 1;

    const step = windowMs <= 30000 ? 5000 : windowMs <= 60000 ? 10000 : 60000;
    context.strokeStyle = GRID;
    context.fillStyle = TEXT;
    context.textAlign = "center";
    for (let time = Math.ceil(from / step) * step; time <= now; time += step) {
      const position = Math.round(x(time)) + 0.5;
      context.beginPath();
      context.moveTo(position, PLOT.top);
      context.lineTo(position, PLOT.top + plotHeight);
      context.stroke();
      const ago = Math.round((now - time) / 1000);
      context.fillText(windowMs > 60000 ? `−${Math.round(ago / 60)} min` : `−${ago} s`, position, height - 9);
    }
    context.textAlign = "right";
    context.fillText("now", width - PLOT.right + 6, height - 9);

    if (!nodes.length) {
      context.textAlign = "center";
      context.fillText("No nodes yet", PLOT.left + plotWidth / 2, PLOT.top + plotHeight / 2);
      return;
    }

    const laneHeight = plotHeight / nodes.length;
    const rowGap = Math.max(10, Math.min(26, laneHeight / 4));
    const lane = new Map(nodes.map((node, index) => [node.mac, index]));
    const centerY = (mac) => PLOT.top + lane.get(mac) * laneHeight + laneHeight / 2;
    nodes.forEach((node, index) => {
      const top = PLOT.top + index * laneHeight;
      context.strokeStyle = GRID;
      context.beginPath();
      context.moveTo(0, Math.round(top + laneHeight) + 0.5);
      context.lineTo(width, Math.round(top + laneHeight) + 0.5);
      context.stroke();
      context.fillStyle = colorFor(node.mac);
      context.fillRect(14, top + laneHeight / 2 - 5, 3, 10);
      context.fillStyle = STRONG;
      context.textAlign = "left";
      context.fillText(nodeName(node.mac), 24, top + laneHeight / 2 + 4);
    });

    const visible = store.interactions.filter((entry) => entry.time >= from - 200 && lane.has(entry.mac));
    const positionOf = new Map();
    const rowY = { button: -rowGap, play: 0, peer: rowGap };
    for (const entry of visible) positionOf.set(entry.id, { x: x(entry.time), y: centerY(entry.mac) + rowY[entry.kind] });

    const causeOf = new Map();
    context.strokeStyle = CONNECTOR;
    context.fillStyle = CONNECTOR;
    for (const pair of findCauses(visible)) {
      const start = positionOf.get(pair.cause.id);
      const end = positionOf.get(pair.effect.id);
      if (!start || !end) continue;
      causeOf.set(pair.effect.id, pair);
      context.beginPath();
      context.moveTo(start.x, start.y + 5);
      context.lineTo(end.x, end.y - 5);
      context.stroke();
    }

    context.save();
    context.beginPath();
    context.rect(PLOT.left, 0, plotWidth + 8, height);
    context.clip();
    for (const entry of visible) {
      const { x: px, y: py } = positionOf.get(entry.id);
      const color = colorFor(entry.mac);
      context.fillStyle = color;
      context.strokeStyle = color;
      context.lineWidth = 1.6;
      context.beginPath();
      if (entry.kind === "button") {
        context.moveTo(px, py - 6); context.lineTo(px + 6, py); context.lineTo(px, py + 6); context.lineTo(px - 6, py);
        context.closePath();
        context.fill();
      } else if (entry.kind === "play") {
        context.arc(px, py, entry.muted ? 4.2 : 5, 0, Math.PI * 2);
        if (entry.muted) context.stroke();
        else {
          context.globalAlpha = entry.source === "peer response" ? 0.55 : 1;
          context.fill();
          context.globalAlpha = 1;
          if (entry.source === "peer response") context.stroke();
        }
      } else {
        context.moveTo(px - 5, py - 4); context.lineTo(px + 5, py - 4); context.lineTo(px, py + 5);
        context.closePath();
        context.fill();
      }
      hits.push({ x: px, y: py, entry, cause: causeOf.get(entry.id) });
    }
    context.restore();

    if (!visible.length) {
      context.fillStyle = TEXT;
      context.textAlign = "center";
      context.fillText("No interactions in this window yet", PLOT.left + plotWidth / 2, PLOT.top + plotHeight / 2);
    }
    canvas.setAttribute("aria-label", `Timeline of the last ${Math.round(windowMs / 1000)} seconds: ${visible.length} events across ${nodes.length} nodes.`);
  }

  function describe({ entry, cause }) {
    const lines = [h("div", { text: `${nodeName(entry.mac)} · ${formatTime(entry.time)}` })];
    if (entry.kind === "button") lines.push(h("div", { text: `Key ${entry.button} pressed` }));
    if (entry.kind === "play") {
      lines.push(h("div", { text: `Tone ${Math.round(entry.frequency)} Hz queued (${entry.source})` }));
      if (entry.muted) lines.push(h("div", { class: "dim", text: "Node was muted: not sounded" }));
    }
    if (entry.kind === "peer") {
      lines.push(h("div", { text: `Heard a peer event from ${nodeName(entry.from)}` }));
      if (cause) {
        lines.push(h("div", { class: "dim", text: `≈ ${cause.delayMs} ms after its tone (arrival times at this computer)` }));
      }
    }
    return lines;
  }

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let best = null;
    for (const hit of hits) {
      const distance = Math.hypot(hit.x - px, hit.y - py);
      if (distance <= HIT_RADIUS && (!best || distance < best.distance)) best = { hit, distance };
    }
    if (!best) { tip.hidden = true; return; }
    tip.replaceChildren(...describe(best.hit));
    tip.hidden = false;
    tip.style.left = `${Math.min(px + 14, rect.width - tip.offsetWidth - 8)}px`;
    tip.style.top = `${Math.max(8, py - tip.offsetHeight - 10)}px`;
  });
  canvas.addEventListener("pointerleave", () => { tip.hidden = true; });
  $("timeline-window").addEventListener("change", render);
  window.addEventListener("resize", () => { if (!$("view-interaction").hidden) render(); });

  function render() {
    renderLinks();
    draw();
  }

  return { render };
}
