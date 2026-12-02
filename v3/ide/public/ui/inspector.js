import { latestWins } from "../lib/live.js";
import { parseHex } from "../lib/color.js";
import { loadJson, nodeByMac, saveJson, store } from "../lib/store.js";
import { $, MODES, duration, h, nodeName, rttText } from "../lib/util.js";
import { mountColorPicker } from "./colorpicker.js";
import { mountTwin } from "./twin.js";

const SOUND = {
  pitch: { label: "Pitch", scale: 1, unit: " Hz" },
  timbre: { label: "Timbre", scale: 1, unit: "" },
  level: { label: "Volume", scale: 100, unit: "%" }
};
const soundNames = Object.keys(SOUND);
const LABELS = { ...Object.fromEntries(soundNames.map((name) => [name, SOUND[name].label])), mode: "Mode", mute: "Mute", led: "LED" };
const ACTIONS = { "peer-trigger": "Peer event", trigger: "Play local sound", "sound-get": "Read from node", "led-follow": "Show mode indicator" };
// How long a control keeps showing the user's value after it was applied, so a refresh that is still
// on its way from the node cannot move it back.
const SETTLE_MS = 700;
const kb = (bytes) => `${Math.round(bytes / 1024).toLocaleString()} KB`;

export function mountInspector({ post, changed }) {
  const twin = mountTwin($("twin"));
  const holdUntil = new Map();
  const live = new Map();
  const pendingMute = new Map();
  let soundKey = "";
  let modeKey = "";

  const held = (name) => (holdUntil.get(name) ?? 0) > Date.now();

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
    slider.setAttribute("aria-valuetext", `${slider.value}${SOUND[name].unit}`);
  }

  function setRows(list, rows) {
    const key = JSON.stringify(rows);
    if (list.dataset.key === key) return;
    list.dataset.key = key;
    list.replaceChildren(...rows.flatMap(([term, value]) => [h("dt", { text: term }), h("dd", { text: value })]));
  }

  function showState(command, state) {
    for (const element of document.querySelectorAll(`[data-control="${command}"]`)) {
      if (state) element.dataset.state = state;
      else delete element.dataset.state;
    }
  }

  // One sender per node and control, so a drag on one control never waits for another.
  function control(mac, command) {
    const key = `${mac}:${command}`;
    if (!live.has(key)) {
      live.set(key, latestWins(async (value, final) => {
        const response = await post("/api/command", { mac, command, value, refresh: final });
        if (response.warning) throw new Error(response.warning);
      }, (state, error) => {
        if (command === "mute" && state !== "pending") pendingMute.delete(mac);
        if ((soundNames.includes(command) || command === "led") && state === "idle") holdUntil.set(command, Date.now() + SETTLE_MS);
        if (store.selected !== mac) return;
        showState(command, state === "idle" ? "" : state);
        if (command === "led") $("led-set").disabled = state === "pending";
        if (state === "idle") {
          soundKey = "";
          result("");
        }
        if (state === "error") result(`${LABELS[command]}: ${error.message}`, true);
        changed();
      }));
    }
    return live.get(key);
  }

  // Called when another node is selected: clears per-node edit state.
  function reset(mac) {
    soundKey = "";
    modeKey = "";
    holdUntil.clear();
    pendingMute.clear();
    for (const element of document.querySelectorAll("[data-state]")) delete element.dataset.state;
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
    $("mute").setAttribute("aria-checked", String(Boolean(pendingMute.has(node.mac) ? pendingMute.get(node.mac) : node.muted)));

    if (node.led?.manual && !held("led")) {
      $("brightness").value = String(node.led.brightness);
      $("brightness-slider").value = String(node.led.brightness);
    }

    const key = JSON.stringify([node.mac, node.sound]);
    if (key === soundKey) return;
    for (const name of soundNames) {
      if (held(name)) continue;
      const value = node.sound && node.sound[name] * SOUND[name].scale;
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

  // Sliders apply while dragging and once more, with a read-back, when released. Typed values apply on
  // Enter or when the field loses focus, never on each keystroke.
  function editSound(name, displayValue, final) {
    const mac = store.selected;
    if (!mac) return;
    holdUntil.set(name, Infinity);
    control(mac, name).push(displayValue / SOUND[name].scale, final);
  }

  for (const name of soundNames) {
    const input = $(name);
    const slider = $(`${name}-slider`);
    slider.addEventListener("input", () => {
      input.value = slider.value;
      syncSoundSlider(name);
      editSound(name, Number(slider.value), false);
    });
    slider.addEventListener("change", () => editSound(name, Number(slider.value), true));
    input.addEventListener("input", () => {
      holdUntil.set(name, Infinity);
      syncSoundSlider(name);
    });
    input.addEventListener("change", () => {
      if (!input.value || !input.reportValidity()) return result(`Enter a valid ${SOUND[name].label.toLowerCase()} value.`, true);
      syncSoundSlider(name);
      editSound(name, Number(input.value), true);
    });
  }

  // The LED section stages a color, brightness and target; Set applies them, and Live applies every change.
  const picker = mountColorPicker($("led-picker"), { onChange: (_rgb, final) => { if (liveLed()) editLed(final); } });
  const liveLed = () => $("led-live").getAttribute("aria-checked") === "true";
  $("led-live").setAttribute("aria-checked", String(loadJson("tesi-led-live", false) === true));

  function editLed(final) {
    const mac = store.selected;
    if (!mac) return;
    if (!$("brightness").checkValidity()) return result("Brightness must be a whole number from 0 to 32.", true);
    holdUntil.set("led", Infinity);
    control(mac, "led").push([Number($("led-index").value), ...picker.rgb, Number($("brightness").value)], final);
  }

  $("led-set").addEventListener("click", () => editLed(true));
  $("led-live").addEventListener("click", () => {
    const on = !liveLed();
    $("led-live").setAttribute("aria-checked", String(on));
    try {
      saveJson("tesi-led-live", on);
    } catch (error) {
      console.warn("Could not save the Live setting:", error);
    }
  });
  // Choosing a target LED shows that LED's current color, ready to adjust.
  $("led-index").addEventListener("change", () => {
    const color = nodeByMac(store.selected)?.led?.colors[Number($("led-index").value)];
    if (color) picker.setRgb(parseHex(color));
    if (liveLed()) editLed(true);
  });
  $("brightness-slider").addEventListener("input", () => {
    $("brightness").value = $("brightness-slider").value;
    holdUntil.set("led", Infinity);
    if (liveLed()) editLed(false);
  });
  $("brightness-slider").addEventListener("change", () => { if (liveLed()) editLed(true); });
  $("brightness").addEventListener("change", () => {
    if (!$("brightness").reportValidity()) return result("Brightness must be a whole number from 0 to 32.", true);
    $("brightness-slider").value = $("brightness").value;
    holdUntil.set("led", Infinity);
    if (liveLed()) editLed(true);
  });

  $("mode").addEventListener("change", () => {
    if (store.selected) control(store.selected, "mode").push(Number($("mode").value), true);
  });

  $("mute").addEventListener("click", () => {
    const mac = store.selected;
    const node = nodeByMac(mac);
    if (!node) return;
    const next = 1 - (pendingMute.has(mac) ? pendingMute.get(mac) : node.muted ? 1 : 0);
    pendingMute.set(mac, next);
    $("mute").setAttribute("aria-checked", String(next === 1));
    control(mac, "mute").push(next, true);
  });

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

  // One-shot actions stay buttons: they do something once rather than set a value.
  async function run(action) {
    const mac = store.selected;
    if (!mac || !ACTIONS[action]) return;
    const buttons = [...document.querySelectorAll(`[data-action="${action}"]`)];
    for (const button of buttons) {
      button.dataset.pending = "true";
      button.disabled = true;
    }
    result(`${ACTIONS[action]}…`);
    try {
      await post("/api/command", { mac, command: action });
      if (action === "sound-get") {
        holdUntil.clear();
        soundKey = "";
      }
      if (store.selected === mac) {
        result(`${ACTIONS[action]}: accepted by ${nodeName(mac)}.`);
        render();
      }
    } catch (error) {
      if (store.selected === mac) result(`${ACTIONS[action]}: ${error.message}`, true);
    } finally {
      const current = nodeByMac(store.selected);
      for (const button of buttons) {
        delete button.dataset.pending;
        button.disabled = action === "peer-trigger" && (!current || current.protocol < 2);
      }
    }
  }

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => run(button.dataset.action));
  });

  return {
    render,
    reset,
    run,
    react(event) {
      if (event.mac !== store.selected) return;
      if (event.kind === "button") twin.pressKey(event.button);
      if (event.kind === "play") twin.sound(event.muted);
    }
  };
}
