import { loadJson, nodeByMac, saveJson, store } from "./lib/store.js";
import { $, MODES, h, nodeName } from "./lib/util.js";
import { mountActivity } from "./ui/activity.js";
import { mountExplorer } from "./ui/explorer.js";
import { mountInspector } from "./ui/inspector.js";
import { mountMap } from "./ui/map.js";
import { modKey, mountDialog, mountPalette } from "./ui/palette.js";
import { mountSplitters } from "./ui/splitters.js";
import { mountTelemetry } from "./ui/telemetry.js";
import { currentTheme, toggleTheme } from "./ui/theme.js";
import { mountTimeline } from "./ui/timeline.js";

const INTERACTION_LIMIT = 300;
const VIEWS = ["map", "telemetry", "interaction"];
let activeView = VIEWS.includes(loadJson("tesi-ide-view", "")) ? loadJson("tesi-ide-view", "") : "map";
let scheduled = false;

async function post(path, value) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data;
}

function choose(mac) {
  if (store.selected === mac) return;
  store.selected = mac;
  inspector.reset(mac);
  render();
}

// Shows a short message in the status bar for a few seconds.
function notify(text, error = false) {
  store.notice = { text, error, until: Date.now() + 5000 };
  render();
}

// Asks the service to forget recorded data; every open page follows its update.
async function clear(scope) {
  try {
    await post("/api/clear", { scope });
  } catch (error) {
    notify(error.message, true);
  }
}

const explorer = mountExplorer({ choose });
const inspector = mountInspector({ post, changed: () => render() });
const map = mountMap({ choose });
const telemetry = mountTelemetry({ choose, clear });
const timeline = mountTimeline({ clear });
const activity = mountActivity({ clear });

function renderConnect() {
  const { network } = store.state;
  const select = $("network");
  const connectedHere = Boolean(select.value) && Boolean(network) && select.value === `${network.name}|${network.address}`;
  const button = $("connect");
  button.textContent = store.connecting ? "Connecting…" : connectedHere ? "Connected" : "Connect";
  button.disabled = store.connecting || connectedHere;
  button.classList.toggle("primary", !connectedHere);
  button.classList.toggle("connected", connectedHere && !store.connecting);
  $("connect-note").textContent = store.connectError ?? "";
  $("connect-note").classList.toggle("error", Boolean(store.connectError));
}

function renderStatus() {
  const { nodes, network, error } = store.state;
  const online = nodes.filter((node) => node.online).length;
  const connection = $("status-connection");
  connection.replaceChildren(h("span", { class: `dot${store.connected ? "" : " offline"}` }),
    document.createTextNode(store.connected ? "Service connected" : "Service disconnected"));
  $("status-network").textContent = network ? `${network.name} · ${network.address}` : "No network selected";
  $("status-nodes").textContent = `${online} of ${nodes.length} ${nodes.length === 1 ? "node" : "nodes"} online`;
  $("status-version").textContent = store.state.version ? `v${store.state.version}` : "";
  const notice = $("status-notice");
  const active = store.notice && store.notice.until > Date.now() ? store.notice : null;
  notice.classList.toggle("error", !store.connected || Boolean(error) || Boolean(active?.error));
  notice.textContent = !store.connected ? "Connection to the service was lost. Reconnecting…"
    : active?.text ?? error ?? (store.selected ? `Selected ${nodeName(store.selected)}` : "");
}

function renderView() {
  if (activeView === "map") map.render();
  if (activeView === "telemetry") telemetry.render();
  if (activeView === "interaction") timeline.render();
}

function render() {
  renderConnect();
  explorer.render();
  inspector.render();
  renderStatus();
  renderView();
  activity.render();
}

function scheduleRender() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    render();
  });
}

function showView(view, focus = false) {
  activeView = view;
  for (const tab of document.querySelectorAll(".tabs [role=tab]")) {
    const selected = tab.dataset.view === view;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $(`view-${tab.dataset.view}`).hidden = !selected;
    if (selected && focus) tab.focus();
  }
  try {
    saveJson("tesi-ide-view", view);
  } catch (error) {
    console.warn("Could not save the active view:", error);
  }
  renderView();
}

for (const tab of document.querySelectorAll(".tabs [role=tab]")) {
  tab.addEventListener("click", () => showView(tab.dataset.view));
  tab.addEventListener("keydown", (event) => {
    const index = VIEWS.indexOf(tab.dataset.view);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: VIEWS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    showView(VIEWS[(next + VIEWS.length) % VIEWS.length], true);
  });
}

function renderTheme() {
  const next = currentTheme() === "light" ? "dark" : "light";
  $("theme-toggle").setAttribute("aria-label", `Switch to ${next} theme`);
}

function switchTheme() {
  toggleTheme();
  renderTheme();
  render();
}
$("theme-toggle").addEventListener("click", switchTheme);
renderTheme();

const splitters = mountSplitters({ changed: scheduleRender });
const help = mountDialog("help", "help-close");
$("help-open").addEventListener("click", help.open);
$("palette-key").textContent = `${modKey} K`;
document.querySelectorAll(".mod-key").forEach((key) => { key.textContent = modKey; });

// Every command the palette offers. Node commands appear while a node is selected.
function commands() {
  const node = nodeByMac(store.selected);
  const list = [
    ...VIEWS.map((view, index) => ({ title: `Go to ${view[0].toUpperCase()}${view.slice(1)}`, group: "View", shortcut: String(index + 1), run: () => showView(view) })),
    { title: `Switch to ${currentTheme() === "light" ? "dark" : "light"} theme`, group: "Appearance", keywords: ["light", "dark", "colour"], run: switchTheme },
    { title: "Reset pane sizes", group: "Layout", keywords: ["splitter", "resize"], run: () => splitters.resetAll() },
    { title: "Collapse or expand the activity panel", group: "Layout", run: () => $("panel-toggle").click() },
    { title: "Clear the activity log", group: "Data", run: () => $("clear-activity").click() },
    { title: "Clear the telemetry history", group: "Data", run: () => clear("telemetry") },
    { title: "Clear the interaction history", group: "Data", run: () => clear("interaction") },
    { title: "Show keyboard shortcuts", group: "Help", shortcut: "?", run: help.open }
  ];
  if (!$("connect").disabled) list.unshift({ title: "Connect to the selected network", group: "Network", run: () => $("connect").click() });
  for (const entry of store.state.nodes) {
    list.push({ title: `Select ${nodeName(entry.mac)}`, group: "Node", keywords: [entry.mac, entry.ip ?? ""], run: () => choose(entry.mac) });
  }
  if (node) {
    const name = nodeName(node.mac);
    list.push(
      { title: `Play a sound on ${name}`, group: name, keywords: ["trigger", "tone"], run: () => inspector.run("trigger") },
      { title: `Read the sound settings from ${name}`, group: name, run: () => inspector.run("sound-get") },
      { title: `Show ${name}'s mode on its LEDs`, group: name, keywords: ["led", "indicator"], run: () => inspector.run("led-follow") },
      { title: node.muted ? `Unmute ${name}` : `Mute ${name}`, group: name, keywords: ["silence"], run: () => $("mute").click() },
      ...MODES.map((mode, index) => ({
        title: `Set ${name} to ${mode}`, group: name, keywords: ["mode"],
        run: () => { $("mode").value = String(index); $("mode").dispatchEvent(new Event("change", { bubbles: true })); }
      }))
    );
    if (node.protocol >= 2) list.push({ title: `Send a peer event from ${name}`, group: name, keywords: ["trigger"], run: () => inspector.run("peer-trigger") });
  }
  return list;
}

const palette = mountPalette({ commands });
$("palette-open").addEventListener("click", palette.open);

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if ($("palette").open) palette.close();
    else palette.open();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]")) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName))) return;
  if (event.key === "?") {
    event.preventDefault();
    help.open();
  } else if (["1", "2", "3"].includes(event.key)) {
    showView(VIEWS[Number(event.key) - 1]);
  }
});

function renderInterfaces() {
  const key = JSON.stringify(store.state.interfaces);
  if (key === renderInterfaces.key) return;
  renderInterfaces.key = key;
  const select = $("network");
  const previous = select.value;
  select.replaceChildren(new Option("Choose a network", ""));
  for (const item of store.state.interfaces) {
    select.add(new Option(`${item.name} · ${item.address}`, `${item.name}|${item.address}`));
  }
  if (previous && [...select.options].some((option) => option.value === previous)) select.value = previous;
  else if (store.state.network) select.value = `${store.state.network.name}|${store.state.network.address}`;
}

$("network").addEventListener("change", () => {
  store.connectError = null;
  render();
});

$("connect").addEventListener("click", async () => {
  const value = $("network").value;
  const [name, address] = value.split("|");
  if (!name || !address) {
    store.connectError = "Choose a network interface first.";
    render();
    return;
  }
  store.connecting = true;
  store.connectError = null;
  render();
  const { network } = store.state;
  const changedNetwork = !network || network.name !== name || network.address !== address;
  try {
    await post("/api/network", { name, address });
    if (changedNetwork) {
      store.selected = null;
      store.interactions = [];
    }
    // Reflect the connection now; the service's next update repeats it.
    store.state = { ...store.state, network: store.state.interfaces.find((entry) => entry.name === name && entry.address === address) ?? store.state.network };
  } catch (error) {
    store.connectError = error.message;
  } finally {
    store.connecting = false;
    render();
  }
});

const stream = new EventSource("/api/events");
stream.onopen = () => {
  store.connected = true;
  scheduleRender();
};
stream.onerror = () => {
  store.connected = false;
  scheduleRender();
};
stream.onmessage = (event) => {
  store.state = JSON.parse(event.data);
  renderInterfaces();
  scheduleRender();
};
stream.addEventListener("interactions", (event) => {
  store.interactions = JSON.parse(event.data);
  scheduleRender();
});
stream.addEventListener("interaction", (event) => {
  const interaction = JSON.parse(event.data);
  store.interactions.push(interaction);
  if (store.interactions.length > INTERACTION_LIMIT) store.interactions.shift();
  inspector.react(interaction);
  map.react(interaction);
  scheduleRender();
});

// Keeps relative times, chart windows and the timeline moving between server pushes.
setInterval(render, 1000);
showView(activeView);
render();
