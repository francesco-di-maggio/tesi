import { saveJson } from "../lib/store.js";

const root = document.documentElement;

export const currentTheme = () => (root.dataset.theme === "light" ? "light" : "dark");

export function setTheme(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", theme);
  try {
    saveJson("tesi-ide-theme", theme);
  } catch (error) {
    console.warn("Could not save the theme:", error);
  }
}

export const toggleTheme = () => setTheme(currentTheme() === "light" ? "dark" : "light");

// Canvas drawing cannot use CSS variables directly, so views read the active tokens when they draw.
export function canvasColors() {
  const style = getComputedStyle(root);
  const read = (name) => style.getPropertyValue(name).trim();
  return { grid: read("--chart-grid"), text: read("--chart-text"), connector: read("--chart-connector"), strong: read("--text"), bad: read("--bad") };
}
