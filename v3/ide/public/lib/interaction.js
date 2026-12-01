// Pure helpers for the interaction timeline. No DOM access, so they run under node --test.

// Arrival times at the IDE can order two nodes' events slightly wrong; allow this much.
const JITTER_MS = 100;

// Pairs each peer event a node heard with the tone its sender most likely triggered it with:
// the closest tone from that sender, queued by a button or a command, up to maxGapMs earlier.
// Times are when this computer received each report, so delays are approximate.
export function findCauses(interactions, maxGapMs = 1500) {
  const triggers = interactions.filter((entry) => entry.kind === "play" && (entry.source === "button" || entry.source === "command"));
  const causes = [];
  for (const effect of interactions) {
    if (effect.kind !== "peer") continue;
    let best = null;
    for (const cause of triggers) {
      if (cause.mac !== effect.from) continue;
      const delayMs = effect.time - cause.time;
      if (delayMs < -JITTER_MS || delayMs > maxGapMs) continue;
      if (!best || Math.abs(delayMs) < Math.abs(best.delayMs)) best = { cause, effect, delayMs };
    }
    if (best) causes.push(best);
  }
  return causes;
}
