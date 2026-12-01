import { loadJson, saveJson, store } from "./lib/store.js";
import { $, h, nodeName } from "./lib/util.js";
import { mountActivity } from "./ui/activity.js";
import { mountExplorer } from "./ui/explorer.js";
import { mountInspector } from "./ui/inspector.js";
import { mountMap } from "./ui/map.js";
import { mountTelemetry } from "./ui/telemetry.js";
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

const explorer = mountExplorer({ choose });
const inspector = mountInspector({ post, changed: () => render() });
const map = mountMap({ choose });
const telemetry = mountTelemetry({ choose });
const timeline = mountTimeline();
const activity = mountActivity();

function renderStatus() {
  const { nodes, network, error } = store.state;
  const online = nodes.filter((node) => node.online).length;
  const connection = $("status-connection");
  connection.replaceChildren(h("span", { class: `dot${store.connected ? "" : " offline"}` }),
    document.createTextNode(store.connected ? "Service connected" : "Service disconnected"));
  $("status-network").textContent = network ? `${network.name} · ${network.address}` : "No network selected";
  $("status-nodes").textContent = `${online} of ${nodes.length} ${nodes.length === 1 ? "node" : "nodes"} online`;
  const notice = $("status-notice");
  notice.classList.toggle("error", Boolean(error) || !store.connected);
  notice.textContent = !store.connected ? "Connection to the service was lost. Reconnecting…"
    : error ?? (store.selected ? `Selected ${nodeName(store.selected)}` : "");
}

function renderView() {
  if (activeView === "map") map.render();
  if (activeView === "telemetry") telemetry.render();
  if (activeView === "interaction") timeline.render();
}

function render() {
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

$("connect").addEventListener("click", async () => {
  const [name, address] = $("network").value.split("|");
  if (!name || !address) {
    $("status-notice").textContent = "Choose a network interface first.";
    $("status-notice").classList.add("error");
    return;
  }
  $("connect").disabled = true;
  $("status-notice").classList.remove("error");
  $("status-notice").textContent = "Connecting to the selected network…";
  const { network } = store.state;
  const changedNetwork = !network || network.name !== name || network.address !== address;
  try {
    await post("/api/network", { name, address });
    if (changedNetwork) {
      store.selected = null;
      store.interactions = [];
    }
    $("status-notice").textContent = "Discovering nodes on the selected network…";
    render();
  } catch (error) {
    $("status-notice").textContent = error.message;
    $("status-notice").classList.add("error");
  } finally {
    $("connect").disabled = false;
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
