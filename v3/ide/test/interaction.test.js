import assert from "node:assert/strict";
import test from "node:test";
import { findCauses } from "../public/lib/interaction.js";

const a = "AA:BB:CC:DD:EE:01";
const b = "AA:BB:CC:DD:EE:02";
const play = (id, mac, time, source = "button") => ({ id, kind: "play", mac, time, source, frequency: 440, muted: false });
const peer = (id, mac, from, time) => ({ id, kind: "peer", mac, from, time });

test("a peer event is paired with the closest earlier tone from its sender", () => {
  const events = [play("t1", a, 1000), play("t2", a, 5000, "command"), peer("p1", b, a, 5008), play("r1", b, 5010, "peer response")];
  const [cause] = findCauses(events);
  assert.equal(cause.cause.id, "t2");
  assert.equal(cause.effect.id, "p1");
  assert.equal(cause.delayMs, 8);
});

test("tones from other nodes, peer responses and tones too long before are not causes", () => {
  const events = [
    play("other", b, 1000),
    play("response", a, 1000, "peer response"),
    play("old", a, 1000),
    peer("p1", b, a, 4000)
  ];
  assert.deepEqual(findCauses(events), []);
  assert.equal(findCauses([play("old", a, 1000), peer("p1", b, a, 2400)]).length, 1);
  assert.equal(findCauses([play("old", a, 1000), peer("p1", b, a, 2501)]).length, 0);
});

test("small negative delays from arrival jitter still pair, larger ones do not", () => {
  assert.equal(findCauses([play("t", a, 1000), peer("p", b, a, 970)])[0].delayMs, -30);
  assert.deepEqual(findCauses([play("t", a, 1000), peer("p", b, a, 850)]), []);
});

test("every receiver of one broadcast is paired with the same tone", () => {
  const c = "AA:BB:CC:DD:EE:03";
  const events = [play("t", a, 1000), peer("p1", b, a, 1010), peer("p2", c, a, 1020)];
  assert.deepEqual(findCauses(events).map((entry) => [entry.cause.id, entry.effect.id]), [["t", "p1"], ["t", "p2"]]);
});
