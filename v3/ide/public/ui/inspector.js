import { nodeByMac, saveJson, store } from "../lib/store.js";
import { $, MODES, duration, h, nodeName, rttText } from "../lib/util.js";
import { mountTwin } from "./twin.js";

const soundNames = ["pitch", "timbre", "level"];
const kb = (bytes) => `${Math.round(bytes / 1024).toLocaleString()} KB`;

export function mountInspector({ post, changed }) {
  const twin = mountTwin($("twin"));
  const soundDirty = new Set();
  const soundEdits = Object.fromEntries(soundNames.map((name) => [name, 0]));
  let soundKey = "";
  let modeKey = "";

  function result(text, error = false) {
    const element = $("result");
    element.textContent = text;
    element.classList.toggle("error", error);
    element.hidden = !text || !nodeByMac(store.selected);
  }

  function syncSoundSlider(name) {
    const input = $(name);
    const slider = $(`${name}-slider`);
    if (!input.value || !input.checkValidity()) return;
    slider.value = input.value;
    slider.setAttribute("aria-valuetext", `${slider.value}${name === "level" ? "%" : name === "pitch" ? " Hz" : ""}`);
  }

  function setRows(list, rows) {
    const key = JSON.stringify(rows);
    if (list.dataset.key === key) return;
    list.dataset.key = key;
    list.replaceChildren(...rows.flatMap(([term, value]) => [h("dt", { text: term }), h("dd", { text: value })]));
  }

  // Called when another node is selected: clears per-node edit state.
  function reset(mac) {
    soundKey = "";
    modeKey = "";
    soundDirty.clear();
    for (const name of soundNames) {
      $(name).value = "";
      $(`${name}-slider`).value = $(`${name}-slider`).min;
      $(`${name}-slider`).setAttribute("aria-valuetext", "Not read");
    }
    $("label").value = store.labels[mac] ?? "";
    result("");
  }

  function renderControls(node) {
    $("controls").disabled = !store.connected || !node.online;
    $("peer-trigger").disabled = node.protocol < 2 || $("peer-trigger").dataset.pending === "true";
    $("peer-requirement").hidden = node.protocol >= 2;
    const currentMode = `${node.mac}:${node.mode}`;
    if (currentMode !== modeKey && document.activeElement !== $("mode")) {
      $("mode").value = String(node.mode);
      modeKey = currentMode;
    }
    const key = JSON.stringify([node.mac, node.sound]);
    if (key === soundKey) return;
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

  function render() {
    const node = nodeByMac(store.selected);
    $("inspector-empty").hidden = Boolean(node);
    $("inspector-body").hidden = !node;
    $("result").hidden = !node || !$("result").textContent;
    if (!node) return;

    $("node-dot").classList.toggle("offline", !node.online);
    $("node-name").textContent = nodeName(node.mac);
    $("node-badge").textContent = node.online ? "online" : "not seen";
    $("node-badge").className = `badge ${node.online ? "ok" : "off"}`;
    $("node-sub").textContent = `${node.mac} · ${node.ip}`;
    twin.render(node);
    $("twin-caption").textContent = node.protocol >= 3
      ? "Schematic, not to scale. LEDs show the colors the node reports."
      : "Schematic, not to scale. This firmware (protocol 2) does not report LED state.";

    setRows($("overview"), [
      ["Firmware", node.firmware],
      ["Protocol", String(node.protocol)],
      ["Mode", MODES[node.mode] ?? "unknown"],
      ["Sound", node.muted ? "muted" : "unmuted"],
      ["Uptime", duration(node.uptime)],
      ["RSSI", Number.isFinite(node.rssi) ? `${node.rssi} dBm` : "—"],
      ["RTT", rttText(node)],
      ["Events", node.eventsStatus]
    ]);
    setRows($("health"), node.health ? [
      ["Free heap", kb(node.health.freeHeap)],
      ["Lowest free", kb(node.health.minHeap)],
      ["Wi-Fi channel", String(node.health.channel)],
      ["Chip temp.", `${node.health.temperature} °C`]
    ] : [["Health", node.protocol >= 3 ? "waiting for first report" : "not reported by protocol 2"]]);
    renderControls(node);
  }

  for (const name of soundNames) {
    $(name).addEventListener("input", () => {
      soundDirty.add(name);
      soundEdits[name]++;
      syncSoundSlider(name);
    });
    $(`${name}-slider`).addEventListener("input", () => {
      soundDirty.add(name);
      soundEdits[name]++;
      $(name).value = $(`${name}-slider`).value;
      syncSoundSlider(name);
    });
  }

  $("save-label").addEventListener("click", () => {
    if (!store.selected) return;
    const label = $("label").value.trim();
    if (label) store.labels[store.selected] = label;
    else delete store.labels[store.selected];
    try {
      saveJson("tesi-node-labels", store.labels);
      result("Label saved in this browser.");
    } catch (error) {
      result(`Could not save label: ${error.message}`, true);
    }
    changed();
  });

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
      const mac = store.selected;
      const edits = { ...soundEdits };
      button.dataset.pending = "true";
      button.disabled = true;
      result(`Sending ${actionLabel}…`);
      try {
        const response = await post("/api/command", { mac, command: action, value });
        if (store.selected === mac) {
          if (!response.warning && (soundNames.includes(action) || action === "sound-get")) {
            for (const name of action === "sound-get" ? soundNames : [action]) {
              if (soundEdits[name] === edits[name]) soundDirty.delete(name);
            }
            soundKey = "";
            render();
          }
          result(response.warning ? `${actionLabel}: ${response.warning}` : `${actionLabel}: accepted by ${nodeName(mac)}.`, Boolean(response.warning));
        }
      } catch (error) {
        if (store.selected === mac) result(`${actionLabel}: ${error.message}`, true);
      } finally {
        delete button.dataset.pending;
        const current = nodeByMac(store.selected);
        button.disabled = action === "peer-trigger" && (!current || current.protocol < 2);
      }
    });
  });

  return {
    render,
    reset,
    react(event) {
      if (event.mac !== store.selected) return;
      if (event.kind === "button") twin.pressKey(event.button);
      if (event.kind === "play") twin.sound(event.muted);
    }
  };
}
