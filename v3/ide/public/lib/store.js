// Shared UI state. Views read it and app.js notifies them after each change.
export const store = {
  state: { nodes: [], links: [], events: [], interfaces: [], network: null, error: null },
  interactions: [],
  selected: null,
  connected: false,
  connecting: false,
  connectError: null,
  // A short message for the status bar: { text, error, until }.
  notice: null,
  labels: {}
};

export function loadJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value ?? fallback;
  } catch (error) {
    console.warn(`Could not read ${key}:`, error);
    return fallback;
  }
}

export function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

const labels = loadJson("tesi-node-labels", {});
if (labels && typeof labels === "object" && !Array.isArray(labels)) {
  store.labels = Object.fromEntries(Object.entries(labels).filter(([, value]) => typeof value === "string"));
}

export const nodeByMac = (mac) => store.state.nodes.find((node) => node.mac === mac);
