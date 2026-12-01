const $ = (id) => document.getElementById(id);
let state = { nodes: [], interfaces: [], events: [], network: null };
let connected = false;
let selected = null;
let interfaceKey = "";
let soundKey = "";
let modeKey = "";
const soundDirty = new Set();
const soundNames = ["pitch", "timbre", "level"];
const positions = new Map();
const markers = new Map();
let knownEvents = null;
let labels = {};
try {
  const saved = JSON.parse(localStorage.getItem("tesi-node-positions") ?? "{}");
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new Error("Invalid saved layout");
  for (const [mac, position] of Object.entries(saved)) {
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
        position.x < 8 || position.x > 92 || position.y < 8 || position.y > 92) {
      throw new Error("Invalid saved layout");
    }
    positions.set(mac, { x: position.x, y: position.y });
  }
} catch (error) {
  positions.clear();
  $("layout-status").textContent = `Could not read saved layout: ${error.message}`;
  $("layout-status").classList.add("error");
}
try {
  const saved = JSON.parse(localStorage.getItem("tesi-node-labels") ?? "{}");
  if (saved && typeof saved === "object" && !Array.isArray(saved)) labels = saved;
} catch (error) {
  console.warn("Could not read local node labels:", error);
}

function message(text, error = false) {
  $("notice").textContent = text;
  $("notice").classList.toggle("error", error);
}

function result(text, error = false) {
  $("result").textContent = text;
  $("result").classList.toggle("error", error);
}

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
  selected = mac;
  soundKey = "";
  modeKey = "";
  soundDirty.clear();
  for (const name of soundNames) {
    $(name).value = "";
    $(`${name}-slider`).value = $(`${name}-slider`).min;
    $(`${name}-slider`).setAttribute("aria-valuetext", "Not read");
  }
  $("label").value = typeof labels[mac] === "string" ? labels[mac] : "";
  result("Node selected. Choose a control.");
  render();
}

function syncSoundSlider(name) {
  const input = $(name);
  const slider = $(`${name}-slider`);
  if (!input.value || !input.checkValidity()) return;
  slider.value = input.value;
  slider.setAttribute("aria-valuetext", `${slider.value}${name === "level" ? "%" : name === "pitch" ? " Hz" : ""}`);
}

function renderInterfaces() {
  const key = JSON.stringify(state.interfaces);
  if (key === interfaceKey) return;
  interfaceKey = key;
  const previous = $("network").value;
  $("network").replaceChildren(new Option("Choose a network", ""));
  for (const item of state.interfaces) {
    $("network").add(new Option(`${item.name} · ${item.address}`, `${item.name}|${item.address}`));
  }
  if (previous && [...$("network").options].some((option) => option.value === previous)) $("network").value = previous;
  else if (state.network) $("network").value = `${state.network.name}|${state.network.address}`;
}

function savePositions() {
  try {
    localStorage.setItem("tesi-node-positions", JSON.stringify(Object.fromEntries(positions)));
    $("layout-status").textContent = "Layout saved in this browser.";
    $("layout-status").classList.remove("error");
  } catch (error) {
    $("layout-status").textContent = `Could not save layout: ${error.message}`;
    $("layout-status").classList.add("error");
  }
}

function nodePosition(mac, index) {
  if (!positions.has(mac)) {
    const defaults = [[25, 28], [75, 28], [25, 72], [75, 72]];
    const [x, y] = defaults[index % defaults.length];
    positions.set(mac, { x, y });
  }
  return positions.get(mac);
}

function moveMarker(marker, position) {
  marker.style.left = `${position.x}%`;
  marker.style.top = `${position.y}%`;
}

function addMarker(node, index) {
  const marker = document.createElement("button");
  marker.type = "button";
  marker.className = "space-node";
  marker.dataset.mac = node.mac;
  marker.title = "Select or drag this node. Arrow keys move it.";
  const label = document.createElement("span");
  label.className = "space-node-label";
  marker.append(label);
  moveMarker(marker, nodePosition(node.mac, index));
  let start = null;
  let dragged = false;
  marker.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    start = { x: event.clientX, y: event.clientY };
    dragged = false;
    marker.setPointerCapture(event.pointerId);
  });
  marker.addEventListener("pointermove", (event) => {
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) dragged = true;
    if (!dragged) return;
    const rect = $("space").getBoundingClientRect();
    const position = {
      x: Math.max(8, Math.min(92, (event.clientX - rect.left) / rect.width * 100)),
      y: Math.max(8, Math.min(92, (event.clientY - rect.top) / rect.height * 100))
    };
    positions.set(node.mac, position);
    moveMarker(marker, position);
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
    position.x = Math.max(8, Math.min(92, position.x + moves[event.key][0]));
    position.y = Math.max(8, Math.min(92, position.y + moves[event.key][1]));
    moveMarker(marker, position);
    savePositions();
  });
  marker.addEventListener("animationend", (event) => {
    if (event.animationName === "node-pulse") marker.classList.remove("pulse");
  });
  $("space").append(marker);
  markers.set(node.mac, marker);
}

function renderSpace() {
  const current = new Set(state.nodes.map((node) => node.mac));
  for (const [mac, marker] of markers) {
    if (!current.has(mac)) { marker.remove(); markers.delete(mac); }
  }
  state.nodes.forEach((node, index) => {
    if (!markers.has(node.mac)) addMarker(node, index);
    const marker = markers.get(node.mac);
    marker.querySelector(".space-node-label").textContent = labels[node.mac] || node.mac.slice(-8);
    marker.setAttribute("aria-label", `${node.mac}, ${node.online ? "online" : "not seen"}`);
    marker.classList.toggle("offline", !node.online);
    marker.classList.toggle("selected", node.mac === selected);
  });
  $("space-empty").hidden = state.nodes.length > 0;
  $("count").textContent = `${state.nodes.length} ${state.nodes.length === 1 ? "node" : "nodes"}`;
}

function renderGraphEvents() {
  if (knownEvents) {
    for (const event of [...state.events].reverse()) {
      if (event.kind !== "button" || !event.id || knownEvents.has(event.id)) continue;
      const marker = markers.get(event.mac);
      if (!marker) continue;
      marker.classList.remove("pulse");
      void marker.offsetWidth;
      marker.classList.add("pulse");
    }
  }
  knownEvents = new Set(state.events.map((event) => event.id).filter(Boolean));
}

function metric(label, value) {
  const container = document.createElement("span");
  container.className = "node-metric";
  const heading = document.createElement("small");
  heading.textContent = label;
  container.append(heading, document.createTextNode(value));
  return container;
}

function renderNodes() {
  const list = $("nodes");
  list.replaceChildren();
  if (!state.nodes.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No nodes discovered yet.";
    list.append(empty);
    return;
  }
  for (const node of state.nodes) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `node-card${selected === node.mac ? " selected" : ""}`;
    card.addEventListener("click", () => choose(node.mac));
    const identity = document.createElement("span");
    const name = document.createElement("span");
    name.className = "node-name";
    const dot = document.createElement("span");
    dot.className = `status-dot${node.online ? "" : " offline"}`;
    name.append(dot, document.createTextNode(labels[node.mac] || node.mac));
    const ip = document.createElement("span");
    ip.className = "node-detail";
    ip.textContent = labels[node.mac] ? `${node.mac} · ${node.ip}` : `IP ${node.ip}`;
    identity.append(name, document.createElement("br"), ip);
    const age = Math.max(0, Math.floor((Date.now() - node.lastSeen) / 1000));
    const rtt = node.rttState === "received" ? `${node.rtt} ms` : node.rttState === "timeout" ? "timeout" : "—";
    card.append(identity, metric("RSSI", `${node.rssi} dBm`), metric("RTT", rtt),
      metric(node.online ? "LAST SEEN" : "NOT SEEN", `${age} s`));
    list.append(card);
  }
}

function renderControls() {
  const node = state.nodes.find((entry) => entry.mac === selected);
  $("controls").disabled = !connected || !node?.online;
  $("peer-trigger").disabled = !node || node.protocol < 2 || $("peer-trigger").dataset.pending === "true";
  $("peer-requirement").hidden = Boolean(node && node.protocol >= 2);
  if (!node) {
    $("selected").textContent = "Select a node in the overview.";
    return;
  }
  const modes = ["Echo", "Accumulate", "Independent"];
  $("selected").textContent = `${node.mac} · ${node.ip} · ${node.online ? "online" : "not seen"}\n${modes[node.mode] ?? "unknown mode"} · ${node.muted ? "muted" : "unmuted"} · events ${node.eventsStatus}\n${node.firmware} · protocol ${node.protocol} · uptime ${node.uptime} s`;
  const currentMode = `${node.mac}:${node.mode}`;
  if (currentMode !== modeKey && document.activeElement !== $("mode")) {
    $("mode").value = String(node.mode);
    modeKey = currentMode;
  }
  const key = JSON.stringify([node.mac, node.sound]);
  if (key !== soundKey) {
    for (const name of soundNames) {
      if (soundDirty.has(name)) continue;
      const value = node.sound && node.sound[name] * (name === "level" ? 100 : 1);
      $(name).value = node.sound ? String(Math.round(value * 1000) / 1000) : "";
      if (node.sound) syncSoundSlider(name);
      else {
        $(`${name}-slider`).value = $(`${name}-slider`).min;
        $(`${name}-slider`).setAttribute("aria-valuetext", "Not read");
      }
    }
    soundKey = key;
  }
}

function renderEvents() {
  const list = $("events");
  list.replaceChildren();
  if (!state.events.length) {
    const item = document.createElement("li");
    item.className = "empty";
    item.textContent = "Button presses and command results appear here.";
    list.append(item);
    return;
  }
  for (const event of state.events) {
    const item = document.createElement("li");
    const time = document.createElement("time");
    time.textContent = new Date(event.time).toLocaleTimeString();
    item.append(time, document.createTextNode(event.message));
    list.append(item);
  }
}

function render() {
  renderInterfaces();
  renderSpace();
  renderNodes();
  renderControls();
  renderEvents();
}

$("reset-layout").addEventListener("click", () => {
  try {
    localStorage.removeItem("tesi-node-positions");
    positions.clear();
    state.nodes.forEach((node, index) => {
      const marker = markers.get(node.mac);
      if (marker) moveMarker(marker, nodePosition(node.mac, index));
    });
    $("layout-status").textContent = "Layout reset.";
    $("layout-status").classList.remove("error");
  } catch (error) {
    $("layout-status").textContent = `Could not reset layout: ${error.message}`;
    $("layout-status").classList.add("error");
  }
});

$("connect").addEventListener("click", async () => {
  const [name, address] = $("network").value.split("|");
  if (!name || !address) return message("Choose a network interface first.", true);
  $("connect").disabled = true;
  message("Connecting to the selected network…");
  try {
    await post("/api/network", { name, address });
    selected = null;
    soundKey = "";
    modeKey = "";
    message("Discovering nodes on the selected network…");
  } catch (error) {
    message(error.message, true);
  } finally {
    $("connect").disabled = false;
  }
});

$("save-label").addEventListener("click", () => {
  if (!selected) return;
  const label = $("label").value.trim();
  if (label) labels[selected] = label;
  else delete labels[selected];
  try {
    localStorage.setItem("tesi-node-labels", JSON.stringify(labels));
    result("Label saved in this browser.");
  } catch (error) {
    result(`Could not save label: ${error.message}`, true);
  }
  render();
});

for (const name of soundNames) {
  $(name).addEventListener("input", () => {
    soundDirty.add(name);
    syncSoundSlider(name);
  });
  $(`${name}-slider`).addEventListener("input", () => {
    soundDirty.add(name);
    $(name).value = $(`${name}-slider`).value;
    syncSoundSlider(name);
  });
}

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", async () => {
    const action = button.dataset.action;
    const actionLabel = action === "level" ? "volume" : action;
    let value;
    if (action === "mode") value = Number($("mode").value);
    if (action === "mute") value = Number(button.dataset.value);
    if (action === "led") {
      if (!$("brightness").reportValidity()) return;
      const color = $("color").value;
      value = [Number($("led-index").value), ...[1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16)), Number($("brightness").value)];
    }
    let soundValue;
    if (soundNames.includes(action)) {
      const input = $(action);
      if (!input.value || !input.reportValidity()) return result(`Enter a valid ${actionLabel} value.`, true);
      soundValue = Number(input.value);
      value = action === "level" ? soundValue / 100 : soundValue;
    }
    const mac = selected;
    button.dataset.pending = "true";
    button.disabled = true;
    result(`Sending ${actionLabel}…`);
    try {
      await post("/api/command", { mac, command: action, value });
      if (selected === mac) {
        if (soundNames.includes(action) && Number($(action).value) === soundValue) soundDirty.delete(action);
        result(`${actionLabel}: accepted by ${mac}.`);
      }
    } catch (error) {
      if (selected === mac) result(`${actionLabel}: ${error.message}`, true);
    } finally {
      delete button.dataset.pending;
      const current = state.nodes.find((node) => node.mac === selected);
      button.disabled = action === "peer-trigger" && (!current || current.protocol < 2);
    }
  });
});

const stream = new EventSource("/api/events");
stream.onopen = () => {
  connected = true;
  $("connection").textContent = "Workspace connected";
  $("connection").className = "connection online";
  render();
};
stream.onerror = () => {
  connected = false;
  $("connection").textContent = "Workspace disconnected";
  $("connection").className = "connection error";
  message("Connection to the workspace was lost. Reconnecting…", true);
  render();
};
stream.onmessage = (event) => {
  state = JSON.parse(event.data);
  if (state.error) message(state.error, true);
  else if (state.network) message(`Monitoring ${state.network.name} · ${state.network.address} · broadcast ${state.network.broadcast}`);
  render();
  renderGraphEvents();
};
