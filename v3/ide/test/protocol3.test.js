import assert from "node:assert/strict";
import dgram from "node:dgram";
import test from "node:test";
import { Bridge } from "../src/bridge.js";
import { decode, encode } from "../src/protocol.js";

const mac = "AA:BB:CC:DD:EE:01";
const other = "AA:BB:CC:DD:EE:02";
const i = (value) => ({ type: "integer", value });
const f = (value) => ({ type: "float", value });
const s = (value) => ({ type: "string", value });
const colors = `ffffff${"000000".repeat(6)}`;
const from = { address: "127.0.0.1" };

async function waitFor(predicate, timeout = 3000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Timed out waiting for expected state");
}

// One simulated board that reports two node MACs so link tracking can be tested.
async function connect(t, protocol) {
  const board = dgram.createSocket("udp4");
  await new Promise((resolve) => board.bind(0, "127.0.0.1", resolve));
  const bridge = new Bridge({ nodePort: board.address().port, replyPort: 0 });
  t.after(() => { bridge.close(); board.close(); });
  const requests = [];
  board.on("message", (data, remote) => {
    const packet = decode(data);
    const values = packet.args.map((arg) => arg.value);
    requests.push(packet.address);
    const send = (address, args) => board.send(encode(address, args), remote.port, remote.address);
    if (packet.address === "/tesi/v3/discover") {
      for (const id of [mac, other]) {
        send("/tesi/v3/status", [s(id), s("127.0.0.1"), s("test"), i(protocol), i(-55), i(0), i(0), i(10)]);
      }
      return;
    }
    if (packet.address === "/tesi/v3/ping") {
      send("/tesi/v3/pong", [s(mac), i(values[1])]);
      return;
    }
    send("/tesi/v3/ack", [s(values[0]), i(values[2]), i(0)]);
    if (packet.address === "/tesi/v3/sound/get") send("/tesi/v3/sound", [s(values[0]), i(values[2]), f(440), f(0.5), f(0.2)]);
    if (packet.address === "/tesi/v3/led/get") send("/tesi/v3/led", [s(values[0]), i(0), i(8), s(colors)]);
    if (packet.address === "/tesi/v3/health/get") {
      send("/tesi/v3/health", [s(values[0]), i(214536), i(180204), i(6), f(41.5)]);
    }
  });
  await bridge.connect({ name: "test", address: "127.0.0.1", broadcast: "127.0.0.1" });
  await waitFor(() => bridge.snapshot().nodes.length === 2);
  return { bridge, requests };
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
