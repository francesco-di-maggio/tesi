import { clampSize } from "../lib/layout.js";
import { loadJson, saveJson } from "../lib/store.js";
import { $, h } from "../lib/util.js";

const root = document.documentElement;
const STORAGE_KEY = "tesi-ide-layout";
const STEP = 16;
const BIG_STEP = 64;

// Each pane is sized by a CSS variable. `grow` is +1 when dragging toward the end of the axis enlarges the pane.
const PANES = [
  { id: "explorer", label: "Resize the explorer", variable: "--explorer-w", axis: "x", grow: 1, min: 200, max: () => Math.min(420, innerWidth * 0.4), size: () => $("explorer-pane").getBoundingClientRect().width },
  { id: "inspector", label: "Resize the inspector", variable: "--inspector-w", axis: "x", grow: -1, min: 300, max: () => Math.min(560, innerWidth * 0.45), size: () => $("inspector").getBoundingClientRect().width },
  { id: "panel", label: "Resize the activity panel", variable: "--panel-h", axis: "y", grow: -1, min: 120, max: () => innerHeight * 0.6, size: () => $("activity").getBoundingClientRect().height }
];

export function mountSplitters({ changed }) {
  const saved = loadJson(STORAGE_KEY, {});
  const sizes = { ...(typeof saved === "object" && saved ? saved : {}) };

  function apply(pane, value) {
    const size = clampSize(value, pane.min, pane.max());
    root.style.setProperty(pane.variable, `${size}px`);
    return size;
  }

  function persist() {
    try {
      saveJson(STORAGE_KEY, sizes);
    } catch (error) {
      console.warn("Could not save the layout:", error);
    }
  }

  function describe(pane, element) {
    element.setAttribute("aria-valuenow", String(Math.round(pane.size())));
    element.setAttribute("aria-valuemin", String(pane.min));
    element.setAttribute("aria-valuemax", String(Math.round(pane.max())));
  }

  function set(pane, element, value, save = true) {
    sizes[pane.id] = apply(pane, value);
    describe(pane, element);
    if (save) persist();
    changed();
  }

  function reset(pane, element) {
    delete sizes[pane.id];
    root.style.removeProperty(pane.variable);
    describe(pane, element);
    persist();
    changed();
  }

  const elements = PANES.map((pane) => {
    const element = h("div", {
      id: `split-${pane.id}`, class: `splitter ${pane.axis === "x" ? "v" : "h"}`, role: "separator", tabindex: "0",
      "aria-orientation": pane.axis === "x" ? "vertical" : "horizontal", "aria-label": pane.label, title: "Drag, use arrow keys, or double-click to reset"
    });

    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      element.classList.add("dragging");
      const origin = pane.axis === "x" ? event.clientX : event.clientY;
      const start = pane.size();
      const move = (next) => set(pane, element, start + pane.grow * ((pane.axis === "x" ? next.clientX : next.clientY) - origin), false);
      const end = () => {
        element.classList.remove("dragging");
        element.removeEventListener("pointermove", move);
        element.removeEventListener("pointerup", end);
        element.removeEventListener("pointercancel", end);
        persist();
      };
      element.addEventListener("pointermove", move);
      element.addEventListener("pointerup", end);
      element.addEventListener("pointercancel", end);
    });

    element.addEventListener("keydown", (event) => {
      const horizontalKeys = pane.axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
      const step = event.shiftKey ? BIG_STEP : STEP;
      const towardEnd = event.key === horizontalKeys[1];
      let next;
      if (horizontalKeys.includes(event.key)) next = pane.size() + pane.grow * (towardEnd ? step : -step);
      else if (event.key === "Home") next = pane.min;
      else if (event.key === "End") next = pane.max();
      else if (event.key === "Enter") {
        event.preventDefault();
        reset(pane, element);
        return;
      } else return;
      event.preventDefault();
      set(pane, element, next);
    });
    element.addEventListener("dblclick", () => reset(pane, element));
    return element;
  });

  const [explorer, inspector, panel] = elements;
  $("app").append(explorer, inspector);
  $("activity").prepend(panel);

  // Restores saved sizes, and keeps them inside the limits when the window shrinks.
  function restore() {
    PANES.forEach((pane, index) => {
      if (sizes[pane.id] !== undefined) apply(pane, sizes[pane.id]);
      describe(pane, elements[index]);
    });
  }
  restore();
  addEventListener("resize", restore);

  function resetAll() {
    PANES.forEach((pane, index) => reset(pane, elements[index]));
  }

  return { restore, resetAll };
}
