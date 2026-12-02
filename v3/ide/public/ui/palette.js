import { rankCommands } from "../lib/palette.js";
import { $, h } from "../lib/util.js";

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = isMac ? "⌘" : "Ctrl";

// A command palette over a list supplied at open time: { id, title, group, keywords, shortcut, run }.
export function mountPalette({ commands }) {
  const dialog = $("palette");
  const input = $("palette-input");
  const list = $("palette-list");
  let shown = [];
  let active = 0;
  let opener = null;

  function paint() {
    list.replaceChildren(...shown.map((command, index) => h("li", {
      id: `palette-item-${index}`, role: "option", class: "palette-item", "aria-selected": String(index === active),
      onclick: () => choose(index), onmousemove: () => { if (active !== index) { active = index; mark(); } }
    },
    h("span", { class: "palette-group", text: command.group ?? "" }),
    h("span", { class: "palette-title", text: command.title }),
    command.shortcut ? h("kbd", { text: command.shortcut }) : null)));
    $("palette-empty").hidden = shown.length > 0;
    mark();
  }

  function mark() {
    [...list.children].forEach((item, index) => item.setAttribute("aria-selected", String(index === active)));
    if (shown.length) {
      input.setAttribute("aria-activedescendant", `palette-item-${active}`);
      list.children[active]?.scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function choose(index) {
    const command = shown[index];
    if (!command) return;
    close();
    command.run();
  }

  function open() {
    if (dialog.open) return;
    opener = document.activeElement;
    input.value = "";
    shown = rankCommands(commands(), "");
    active = 0;
    paint();
    dialog.showModal();
    input.focus();
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  input.addEventListener("input", () => {
    shown = rankCommands(commands(), input.value);
    active = 0;
    paint();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!shown.length) return;
      active = (active + (event.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
      mark();
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(active);
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("close", () => opener?.isConnected && opener.focus());

  return { open, close };
}

// A plain dialog with a close button and backdrop click.
export function mountDialog(id, closeId) {
  const dialog = $(id);
  $(closeId).addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  let opener = null;
  dialog.addEventListener("close", () => opener?.isConnected && opener.focus());
  return {
    open() {
      if (dialog.open) return;
      opener = document.activeElement;
      dialog.showModal();
    }
  };
}
