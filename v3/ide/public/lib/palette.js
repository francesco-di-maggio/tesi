// Ranks commands for a palette query. Every word of the query must appear in a command's title,
// group or keywords; titles that start with a word, then word starts, then any substring rank first.
export function rankCommands(commands, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...commands];
  const scored = [];
  commands.forEach((command, order) => {
    const title = command.title.toLowerCase();
    const rest = `${command.group ?? ""} ${(command.keywords ?? []).join(" ")}`.toLowerCase();
    let score = 0;
    for (const word of words) {
      if (title.startsWith(word)) score += 0;
      else if (title.includes(` ${word}`)) score += 1;
      else if (title.includes(word)) score += 2;
      else if (rest.includes(word)) score += 3;
      else return;
    }
    scored.push({ command, score, order });
  });
  return scored.sort((a, b) => a.score - b.score || a.order - b.order).map((entry) => entry.command);
}
