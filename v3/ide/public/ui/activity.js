import { store } from "../lib/store.js";
import { $, colorFor, formatTime, h, nodeName } from "../lib/util.js";

const INTERACTION = new Set(["button", "play", "peer"]);
const FILTERS = {
  all: () => true,
  interaction: (event) => INTERACTION.has(event.kind),
  command: (event) => event.kind === "command",
  system: (event) => !event.kind || event.kind === "system"
};
const KIND_LABEL = { button: "button", play: "tone", peer: "peer", command: "command" };

// Interaction lines are built from their fields so they use node labels, not MACs.
function describe(event) {
  if (event.kind === "button") return `Key ${event.button} pressed`;
  if (event.kind === "play") return `${Math.round(event.frequency)} Hz queued (${event.source})${event.muted ? ", node muted" : ""}`;
  if (event.kind === "peer") return `Heard a peer event from ${nodeName(event.from)}`;
  return event.mac && event.message.startsWith(`${event.mac}: `) ? event.message.slice(event.mac.length + 2) : event.message;
}

export function mountActivity({ clear }) {
  const list = $("events");
  let filter = "all";
  let renderedKey = "";

  $("clear-activity").addEventListener("click", () => clear("activity"));

  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      filter = button.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach((other) => {
        other.setAttribute("aria-pressed", String(other === button));
      });
      render();
    });
  });

  $("panel-toggle").addEventListener("click", () => {
    const collapsed = $("activity").classList.toggle("collapsed");
    $("panel-toggle").setAttribute("aria-expanded", String(!collapsed));
    $("panel-toggle").textContent = collapsed ? "Expand" : "Collapse";
  });

  function row(event) {
    const who = h("span", { class: "who", text: event.mac ? nodeName(event.mac) : "" });
    if (event.mac) who.style.setProperty("--node-color", colorFor(event.mac));
    return h("li", {},
      h("span", { class: "time", text: formatTime(event.time) }), who,
      h("span", { class: "kind", text: KIND_LABEL[event.kind] ?? "system" }),
      h("span", { class: "text", text: describe(event) }));
  }

  function render() {
    const events = store.state.events.filter(FILTERS[filter]);
    const key = `${filter}|${Object.values(store.labels).join("|")}|${events.map((event) => event.id).join()}`;
    if (key === renderedKey) return;
    renderedKey = key;
    list.replaceChildren(...(events.length ? events.map(row)
      : [h("li", { class: "empty", text: "Nothing to show yet. Button presses, tones, peer events and command results appear here." })]));
  }

  return { render };
}
