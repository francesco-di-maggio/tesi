import assert from "node:assert/strict";
import test from "node:test";
import { Bridge } from "../src/bridge.js";
import { encode } from "../src/protocol.js";
import { colors, f, i, mac, other, s, startFakeNode, waitFor } from "./helpers/fake-node.js";

const from = { address: "127.0.0.1" };

async function connect(t, protocol) {
  const board = await startFakeNode({ protocol });
  const bridge = new Bridge({ nodePort: board.port, replyPort: 0 });
  t.after(() => { bridge.close(); board.close(); });
  await bridge.connect({ name: "test", address: "127.0.0.1", broadcast: "127.0.0.1" });
  await waitFor(() => bridge.snapshot().nodes.length === 2);
  return { bridge, requests: board.requests, board };
}

const node = (bridge, id) => bridge.snapshot().nodes.find((entry) => entry.mac === id);

test("protocol 3 node: reads LED state and health and keeps their history", async (t) => {
  const { bridge, requests } = await connect(t, 3);
  await waitFor(() => node(bridge, mac).led && node(bridge, mac).health);
  const led = node(bridge, mac).led;
  assert.deepEqual(led, { manual: false, brightness: 8, colors: [colors.slice(0, 6), ...Array(6).fill("000000")] });
  assert.deepEqual(node(bridge, mac).health, { freeHeap: 214536, minHeap: 180204, channel: 6, temperature: 41.5 });
  assert.equal(node(bridge, mac).history.heap.at(-1)[1], 214536);
  assert.equal(node(bridge, mac).history.temp.at(-1)[1], 41.5);
  assert.ok(requests.includes("/tesi/v3/led/get") && requests.includes("/tesi/v3/health/get"));
});

test("protocol 3 events update LED state, play status and observed links", async (t) => {
  const { bridge } = await connect(t, 3);
  const manual = `ff0000${"000000".repeat(6)}`;
  bridge.receive(encode("/tesi/v3/led", [s(mac), i(1), i(20), s(manual)]), from);
  assert.deepEqual(node(bridge, mac).led, { manual: true, brightness: 20, colors: [manual.slice(0, 6), ...Array(6).fill("000000")] });

  bridge.receive(encode("/tesi/v3/play", [s(mac), f(660), i(1), i(1)]), from);
  assert.equal(node(bridge, mac).lastPlay.frequency, 660);
  assert.equal(node(bridge, mac).lastPlay.source, "peer response");
  assert.equal(node(bridge, mac).lastPlay.muted, true);
  const play = bridge.snapshot().events.find((event) => event.kind === "play");
  assert.deepEqual([play.mac, play.frequency, play.source, play.muted], [mac, 660, "peer response", true]);

  bridge.receive(encode("/tesi/v3/peer", [s(mac), s(other.toLowerCase())]), from);
  bridge.receive(encode("/tesi/v3/peer", [s(mac), s(other)]), from);
  const link = bridge.snapshot().links.find((entry) => entry.from === other && entry.to === mac);
  assert.equal(link.count, 2);
  const heard = bridge.snapshot().events.find((event) => event.kind === "peer");
  assert.deepEqual([heard.mac, heard.from], [mac, other]);

  const kinds = bridge.interactions.map((entry) => entry.kind);
  assert.deepEqual(kinds, ["play", "peer", "peer"]);
  assert.equal("message" in bridge.interactions[0], false);
  assert.deepEqual(bridge.interactions[0].frequency, 660);
  assert.equal(bridge.snapshot().events.find((event) => event.message.startsWith("Node discovered")).kind, "system");
  assert.equal(bridge.snapshot().events.find((event) => event.message.startsWith("Node discovered")).mac.length, 17);

  bridge.receive(encode("/tesi/v3/peer", [s(mac), s(mac)]), from);
  bridge.receive(encode("/tesi/v3/peer", [s(mac), s("AA:BB:CC:DD:EE:99")]), from);
  assert.deepEqual(bridge.snapshot().links.map((entry) => `${entry.from}>${entry.to}`), [`${other}>${mac}`]);
});

test("protocol 3 events with invalid values are ignored", async (t) => {
  const { bridge } = await connect(t, 3);
  await waitFor(() => node(bridge, mac).led && node(bridge, mac).health);
  const before = JSON.stringify([node(bridge, mac).led, node(bridge, mac).health, bridge.snapshot().events.length]);
  for (const packet of [
    encode("/tesi/v3/led", [s(mac), i(2), i(8), s(colors)]),
    encode("/tesi/v3/led", [s(mac), i(0), i(33), s(colors)]),
    encode("/tesi/v3/led", [s(mac), i(0), i(8), s(colors.slice(1))]),
    encode("/tesi/v3/led", [s(mac), i(0), i(8), s(colors.toUpperCase())]),
    encode("/tesi/v3/health", [s(mac), i(1), i(1), i(99), f(40)]),
    encode("/tesi/v3/health", [s(mac), i(-1), i(1), i(6), f(40)]),
    encode("/tesi/v3/health", [s(mac), i(1), i(1), i(6), f(NaN)]),
    encode("/tesi/v3/play", [s(mac), f(660), i(3), i(0)]),
    encode("/tesi/v3/play", [s(mac), f(660), i(0), i(2)]),
    encode("/tesi/v3/play", [s(mac), f(5), i(0), i(0)]),
    encode("/tesi/v3/play", [s(mac), f(NaN), i(0), i(0)]),
    encode("/tesi/v3/peer", [s(mac), s("not a mac")]),
    encode("/tesi/v3/peer", [s(mac), i(1)])
  ]) bridge.receive(packet, from);
  assert.equal(JSON.stringify([node(bridge, mac).led, node(bridge, mac).health, bridge.snapshot().events.length]), before);
  assert.equal(bridge.snapshot().links.length, 0);
});

test("older nodes are never sent protocol 3 commands", async (t) => {
  const { bridge, requests } = await connect(t, 2);
  await waitFor(() => node(bridge, mac).sound);
  await assert.rejects(bridge.command(mac, "led-get"), /led-get requires node protocol 3/);
  await assert.rejects(bridge.command(mac, "health-get"), /health-get requires node protocol 3/);
  await new Promise((resolve) => setTimeout(resolve, 700));
  assert.equal(requests.some((address) => address === "/tesi/v3/led/get" || address === "/tesi/v3/health/get"), false);
  assert.equal(node(bridge, mac).led, null);
});

test("mute and mode show as soon as the node acknowledges them", async (t) => {
  const { bridge } = await connect(t, 3);
  assert.equal(node(bridge, mac).muted, 0);
  await bridge.command(mac, "mute", 1);
  assert.equal(node(bridge, mac).muted, 1);
  await bridge.command(mac, "mute", 0);
  assert.equal(node(bridge, mac).muted, 0);
  await bridge.command(mac, "mode", 2);
  assert.equal(node(bridge, mac).mode, 2);
  assert.equal(node(bridge, other).mode, 0);
});

test("clear empties the activity log, the telemetry history, or the interactions and links", async (t) => {
  const { bridge } = await connect(t, 3);
  await waitFor(() => node(bridge, mac).health && node(bridge, mac).history.rssi.length);
  bridge.receive(encode("/tesi/v3/play", [s(mac), f(660), i(1), i(0)]), from);
  bridge.receive(encode("/tesi/v3/peer", [s(mac), s(other)]), from);
  assert.ok(bridge.snapshot().events.length > 0 && bridge.interactions.length === 2 && bridge.snapshot().links.length === 1);

  bridge.clear("activity");
  assert.equal(bridge.snapshot().events.length, 0);
  assert.equal(bridge.interactions.length, 2);

  bridge.clear("telemetry");
  assert.ok(Object.values(node(bridge, mac).history).every((series) => series.length === 0));
  assert.equal(bridge.interactions.length, 2);

  const announced = [];
  bridge.on("interactions", (list) => announced.push(list.length));
  bridge.clear("interaction");
  assert.deepEqual([bridge.interactions.length, bridge.snapshot().links.length, announced], [0, 0, [0]]);
  assert.throws(() => bridge.clear("everything"), /Unknown scope/);
});
