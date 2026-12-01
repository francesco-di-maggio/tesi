import { store } from "./store.js";

export const $ = (id) => document.getElementById(id);
export const MODES = ["Echo", "Accumulate", "Independent"];

function build(element, props, children) {
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") element.setAttribute("class", value);
    else if (key === "text") element.textContent = value;
    else if (key.startsWith("on")) element.addEventListener(key.slice(2), value);
    else if (value === true) element.setAttribute(key, "");
    else if (value !== false && value != null) element.setAttribute(key, value);
  }
  element.append(...children.flat().filter((child) => child != null && child !== false));
  return element;
}

export function h(tag, props = {}, ...children) {
  return build(document.createElement(tag), props, children);
}

export function svg(tag, props = {}, ...children) {
  return build(document.createElementNS("http://www.w3.org/2000/svg", tag), props, children);
}

export const shortMac = (mac) => mac.slice(-8);
export const nodeName = (mac) => store.labels[mac] || shortMac(mac);
export const formatTime = (ms) => new Date(ms).toLocaleTimeString([], { hour12: false });

const palette = ["#3db9c9", "#e5a84b", "#8fd16a", "#c08cf0", "#f2777a", "#7aa7ff"];
const colors = new Map();

// A stable color per node for the whole session, shared by every view.
export function colorFor(mac) {
  if (!colors.has(mac)) colors.set(mac, palette[colors.size % palette.length]);
  return colors.get(mac);
}

export function signalLevel(rssi) {
  if (!Number.isFinite(rssi)) return 0;
  if (rssi >= -55) return 4;
  if (rssi >= -65) return 3;
  if (rssi >= -75) return 2;
  return 1;
}

export function rttText(node) {
  if (node.rttState === "received") return `${node.rtt} ms`;
  return node.rttState === "timeout" ? "timeout" : "—";
}

export function duration(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h ? `${h} h ${m} min` : m ? `${m} min ${s} s` : `${s} s`;
}
