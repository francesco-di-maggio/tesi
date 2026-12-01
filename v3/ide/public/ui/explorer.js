import { store } from "../lib/store.js";
import { $, MODES, colorFor, h, nodeName, signalLevel } from "../lib/util.js";

export function mountExplorer({ choose }) {
  const list = $("nodes");
  const rows = new Map();
  const empty = h("p", { class: "empty-state" });

  list.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = [...list.querySelectorAll(".node-row")];
    const index = buttons.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    buttons[Math.max(0, Math.min(buttons.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))].focus();
  });

  function createRow(node) {
    const dot = h("span", { class: "dot" });
    const label = h("span");
    const sub = h("span", { class: "sub" });
    const rssi = h("span");
    const bars = h("span", { class: "bars" }, h("i"), h("i"), h("i"), h("i"));
    const row = h("button", { type: "button", class: "node-row", onclick: () => choose(node.mac) },
      h("span", { class: "bar" }),
      h("span", { class: "main" }, h("span", { class: "name" }, dot, label), sub),
      h("span", { class: "meta" }, rssi, bars));
    row.style.setProperty("--node-color", colorFor(node.mac));
    return { row, dot, label, sub, rssi, bars };
  }

  function render() {
    const { nodes, network } = store.state;
    $("count").textContent = String(nodes.length);
    $("net-interface").textContent = network?.name ?? "—";
    $("net-address").textContent = network?.address ?? "—";
    $("net-broadcast").textContent = network?.broadcast ?? "—";

    const current = new Set(nodes.map((node) => node.mac));
    for (const [mac, entry] of rows) {
      if (!current.has(mac)) { entry.row.remove(); rows.delete(mac); }
    }
    if (!nodes.length) {
      empty.replaceChildren(
        h("strong", { text: network ? "No nodes found yet" : "No nodes yet" }),
        document.createTextNode(network
          ? "Discovery runs every 3 s. Check that the boards are powered and on this network."
          : "Choose the network interface connected to your TESI router and click Connect."));
      if (!empty.isConnected) list.append(empty);
    } else {
      empty.remove();
    }

    let previous = null;
    for (const node of [...nodes].sort((a, b) => a.mac.localeCompare(b.mac))) {
      let entry = rows.get(node.mac);
      if (!entry) {
        entry = createRow(node);
        rows.set(node.mac, entry);
      }
      if (previous ? previous.nextElementSibling !== entry.row : list.firstElementChild !== entry.row) {
        previous ? previous.after(entry.row) : list.prepend(entry.row);
      }
      previous = entry.row;
      const age = Math.max(0, Math.floor((Date.now() - node.lastSeen) / 1000));
      entry.row.classList.toggle("offline", !node.online);
      entry.row.setAttribute("aria-pressed", String(node.mac === store.selected));
      entry.dot.classList.toggle("offline", !node.online);
      entry.label.textContent = nodeName(node.mac);
      entry.sub.textContent = node.online
        ? `${node.ip} · ${MODES[node.mode] ?? "?"}${node.muted ? " · muted" : ""}`
        : `${node.ip} · not seen ${age} s`;
      entry.rssi.textContent = Number.isFinite(node.rssi) ? `${node.rssi} dBm` : "—";
      entry.bars.dataset.level = String(node.online ? signalLevel(node.rssi) : 0);
    }
  }

  return { render };
}
