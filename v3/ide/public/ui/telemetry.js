import { store } from "../lib/store.js";
import { $, colorFor, h, nodeName } from "../lib/util.js";
import { drawChart } from "./chart.js";

const CHARTS = [
  { id: "chart-rssi", readout: "read-rssi", label: "RSSI", unit: "dBm", minSpan: 10, digits: 0, series: "rssi", scale: 1, current: (node) => node.rssi },
  { id: "chart-rtt", readout: "read-rtt", label: "RTT", unit: "ms", minSpan: 5, digits: 1, series: "rtt", scale: 1, current: (node) => node.rtt },
  { id: "chart-heap", readout: "read-heap", label: "Free heap", unit: "KB", minSpan: 32, digits: 0, series: "heap", scale: 1 / 1024, current: (node) => node.health && node.health.freeHeap / 1024 },
  { id: "chart-temp", readout: "read-temp", label: "Chip temperature", unit: "°C", minSpan: 4, digits: 1, series: "temp", scale: 1, current: (node) => node.health?.temperature }
];

export function mountTelemetry({ choose, clear }) {
  const legend = $("chart-legend");
  const buttons = new Map();
  $("chart-window").addEventListener("change", render);
  $("clear-telemetry").addEventListener("click", () => clear("telemetry"));
  window.addEventListener("resize", () => { if (!$("view-telemetry").hidden) render(); });

  function renderLegend() {
    const nodes = [...store.state.nodes].sort((a, b) => a.mac.localeCompare(b.mac));
    const current = new Set(nodes.map((node) => node.mac));
    for (const [mac, button] of buttons) {
      if (!current.has(mac)) { button.remove(); buttons.delete(mac); }
    }
    for (const node of nodes) {
      let button = buttons.get(node.mac);
      if (!button) {
        button = h("button", { type: "button", onclick: () => choose(node.mac) }, h("span", { class: "swatch" }), h("span"));
        button.firstChild.style.setProperty("--swatch", colorFor(node.mac));
        legend.append(button);
        buttons.set(node.mac, button);
      }
      button.lastChild.textContent = nodeName(node.mac);
      button.setAttribute("aria-pressed", String(node.mac === store.selected));
    }
  }

  function render() {
    renderLegend();
    const windowMs = Number($("chart-window").value);
    const nodes = [...store.state.nodes].sort((a, b) => a.mac.localeCompare(b.mac));
    for (const chart of CHARTS) {
      const series = nodes.map((node) => ({
        color: colorFor(node.mac),
        selected: node.mac === store.selected,
        points: (node.history?.[chart.series] ?? []).map(([time, value]) => [time, value === null ? null : value * chart.scale])
      }));
      drawChart($(chart.id), series, { windowMs, maxGapMs: 9000, minSpan: chart.minSpan });
      const readouts = nodes.map((node) => {
        const value = chart.current(node);
        const span = h("span", { text: `${nodeName(node.mac)} ${Number.isFinite(value) ? `${Number(value.toFixed(chart.digits))} ${chart.unit}` : "—"}` });
        span.style.setProperty("--node-color", colorFor(node.mac));
        return span;
      });
      $(chart.readout).replaceChildren(...readouts);
      $(chart.id).setAttribute("aria-label", `${chart.label} over time. ${readouts.map((span) => span.textContent).join("; ") || "No nodes yet."}`);
    }
  }

  return { render };
}
