import test from "node:test";
import assert from "node:assert/strict";
import { control, decode, encode } from "../src/protocol.js";

test("sound controls encode OSC floats even for whole numbers", () => {
  const [address, args] = control("pitch", 440);
  const packet = decode(encode(address, args));
  assert.equal(packet.args[0].type, "float");
  assert.equal(packet.args[0].value, 440);
});

test("peer trigger encodes the node command without extra arguments", () => {
  const [address, args] = control("peer-trigger");
  assert.equal(address, "/tesi/v3/peer/trigger");
  assert.deepEqual(args, []);
});

test("control validation rejects out-of-range and non-finite values", () => {
  for (const [command, value] of [
    ["pitch", 79], ["pitch", Infinity], ["timbre", NaN], ["level", 1.1],
    ["mode", 3], ["mute", true], ["led", [-1, 256, 0, 0, 8]], ["led", [-1, 0, 0, 0, 33]]
  ]) {
    assert.throws(() => control(command, value), /Invalid command or value/);
  }
  assert.equal(control("led", [-1, 255, 0, 0, 8])[1].length, 5);
});
