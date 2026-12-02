// Keeps a pane size inside its limits; a maximum below the minimum yields the minimum.
export const clampSize = (value, min, max) => Math.min(Math.max(Math.round(value), min), Math.max(min, Math.round(max)));
