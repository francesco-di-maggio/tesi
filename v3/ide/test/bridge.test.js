import test from "node:test";
import assert from "node:assert/strict";
import dgram from "node:dgram";
import { Bridge } from "../src/bridge.js";
import { decode, encode } from "../src/protocol.js";

const mac = "AA:BB:CC:DD:EE:FF";
const i = (value) => ({ type: "integer", value });
const f = (value) => ({ type: "float", value });
const s = (value) => ({ type: "string", value });

async function waitFor(predicate, timeout = 3000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Timed out waiting for expected state");
}

test("discovers, subscribes, reads sound, measures RTT and correlates commands", async (t) => {
  const board = dgram.createSocket("udp4");
  await new Promise((resolve) => board.bind(0, "127.0.0.1", resolve));
  const bridge = new Bridge({ nodePort: board.address().port, replyPort: 0 });
  t.after(() => { bridge.close(); board.close(); });
  const received = [];
  let dropSound = false;
  let rejectPeer = false;
  let soundMode = "normal";
  board.on("message", (data, remote) => {
    const packet = decode(data);
    const values = packet.args.map((arg) => arg.value);
    received.push(packet);
    const send = (address, args) => board.send(encode(address, args), remote.port, remote.address);
    if (packet.address === "/tesi/v3/discover") {
      send("/tesi/v3/status", [s(mac), s("127.0.0.1"), s("test"), i(1), i(-55), i(0), i(0), i(10)]);
    } else if (packet.address === "/tesi/v3/ping") {
      send("/tesi/v3/pong", [s(mac), i(values[1])]);
    } else {
      if (packet.address === "/tesi/v3/sound/get") {
        if (soundMode === "hold") return;
        if (["sound-first", "reject", "invalid"].includes(soundMode)) {
          const pitch = soundMode === "invalid" ? NaN : soundMode === "reject" ? 990 : 880;
          send("/tesi/v3/sound", [s(mac), i(values[2]), f(pitch), f(0.5), f(0.2)]);
          setTimeout(() => send("/tesi/v3/ack", [s(mac), i(values[2]), i(soundMode === "reject" ? 2 : 0)]), 80);
          return;
        }
        send("/tesi/v3/ack", [s(mac), i(values[2]), i(0)]);
        if (!dropSound) setTimeout(() => send("/tesi/v3/sound", [s(mac), i(values[2]), f(440), f(0.5), f(0.2)]), 20);
        return;
      }
      if (packet.address === "/tesi/v3/mode/set") {
        send("/tesi/v3/ack", [s(mac), i(values[2]), i(1)]);
        return;
      }
      if (packet.address === "/tesi/v3/peer/trigger" && rejectPeer) {
        send("/tesi/v3/ack", [s(mac), i(values[2]), i(2)]);
        return;
      }
      send("/tesi/v3/ack", [s(mac), i(values[2]), i(0)]);
    }
  });
  await bridge.connect({ name: "test", address: "127.0.0.1", broadcast: "127.0.0.1" });
  await waitFor(() => {
    const node = bridge.snapshot().nodes[0];
    return node?.sound && node.eventsStatus === "subscribed" && node.rttState === "received";
  });
  const node = bridge.snapshot().nodes[0];
  assert.equal(node.mac, mac);
  assert.equal(node.rssi, -55);
  assert.equal(node.sound.pitch, 440);
  assert.ok(node.rtt >= 0);
  assert.ok(node.history.rssi.length >= 1 && node.history.rssi.every(([time, value]) => time > 0 && value === -55));
  assert.ok(node.history.rtt.some(([, value]) => value === node.rtt));
  for (const [firmware, protocol, mode, muted, uptime] of [
    ["test", 1, 9, 0, 11], ["test", 1, 0, 2, 11], ["test", 0, 0, 0, 11],
    ["test", 1, 0, 0, -1], ["", 1, 0, 0, 11]
  ]) {
    bridge.receive(encode("/tesi/v3/status",
      [s(mac), s("127.0.0.1"), s(firmware), i(protocol), i(-90), i(mode), i(muted), i(uptime)]),
    { address: "127.0.0.1" });
  }
  assert.equal(bridge.snapshot().nodes[0].rssi, -55);
  assert.equal(bridge.snapshot().nodes[0].mode, 0);
  bridge.receive(encode("/tesi/v3/button", [s(mac), i(9)]), { address: "127.0.0.1" });
  assert.equal(bridge.snapshot().events.some((event) => event.kind === "button"), false);
  await bridge.command(mac, "pitch", 440);
  const pitch = received.find((packet) => packet.address === "/tesi/v3/sound/pitch");
  assert.equal(pitch.args[3].type, "float");
  assert.equal(pitch.args[3].value, 440);
  await bridge.command(mac, "led", [-1, 255, 0, 0, 8]);
  const led = received.find((packet) => packet.address === "/tesi/v3/led/set");
  assert.deepEqual(led.args.slice(3).map((arg) => arg.value), [-1, 255, 0, 0, 8]);
  await assert.rejects(bridge.command(mac, "peer-trigger"), /requires node protocol 2/);
  bridge.nodes.get(mac).protocol = 2;
  await bridge.command(mac, "peer-trigger");
  const peer = received.find((packet) => packet.address === "/tesi/v3/peer/trigger");
  assert.deepEqual(peer.args.map((arg) => arg.type), ["string", "integer", "integer"]);
  assert.equal(peer.args[0].value, mac);
  rejectPeer = true;
  await assert.rejects(bridge.command(mac, "peer-trigger"), /Node unavailable/);
  await assert.rejects(bridge.command(mac, "mode", 2), /Node rejected value/);
  await assert.rejects(bridge.command(mac, "mode", 8), /Invalid command/);

  board.send(encode("/tesi/v3/button", [s(mac), i(3)]), bridge.socket.address().port, "127.0.0.1");
  await waitFor(() => bridge.snapshot().events.some((event) => event.message.includes("button 3")));
  const press = bridge.snapshot().events.find((event) => event.kind === "button");
  assert.equal(press.mac, mac);
  assert.equal(press.button, 3);
  assert.ok(press.id);

  board.send(encode("/tesi/v3/status", [s(mac), s("127.0.0.1"), s("test"), i(1), i(-55), i(0), i(0), i(1)]),
    bridge.socket.address().port, "127.0.0.1");
  await waitFor(() => received.filter((packet) => packet.address === "/tesi/v3/events/subscribe").length === 2);
  await waitFor(() => received.filter((packet) => packet.address === "/tesi/v3/sound/get").length === 2);
  await waitFor(() => bridge.snapshot().nodes[0].sound !== null);
  dropSound = true;
  await assert.rejects(bridge.command(mac, "sound-get"), /No complete reply/);

  dropSound = false;
  bridge.nodes.get(mac).lastSeen = Date.now() - 10001;
  bridge.tick();
  bridge.tick();
  assert.equal(bridge.snapshot().events.filter((event) => event.message === `Node not seen: ${mac}`).length, 1);
  await waitFor(() => bridge.snapshot().events.some((event) => event.message === `Node seen again: ${mac}`));
  assert.equal(bridge.snapshot().nodes[0].online, true);
  bridge.nodes.get(mac).lastSeen = Date.now() - 10001;
  bridge.tick();
  await waitFor(() => bridge.snapshot().events.filter((event) => event.message === `Node seen again: ${mac}`).length === 2);
  assert.equal(bridge.snapshot().events.filter((event) => event.message === `Node not seen: ${mac}`).length, 2);

  await waitFor(() => bridge.snapshot().nodes[0].sound !== null);
  soundMode = "sound-first";
  const soundFirst = bridge.command(mac, "sound-get");
  await waitFor(() => [...bridge.pending.values()].some((pending) => pending.sound?.pitch === 880));
  assert.equal(bridge.snapshot().nodes[0].sound.pitch, 440);
  await soundFirst;
  assert.equal(bridge.snapshot().nodes[0].sound.pitch, 880);

  soundMode = "reject";
  await assert.rejects(bridge.command(mac, "sound-get"), /Node unavailable/);
  assert.equal(bridge.snapshot().nodes[0].sound.pitch, 880);

  soundMode = "invalid";
  await assert.rejects(bridge.command(mac, "sound-get"), /No complete reply/);
  assert.equal(bridge.snapshot().nodes[0].sound.pitch, 880);

  soundMode = "hold";
  const sentBefore = received.filter((packet) => packet.address === "/tesi/v3/sound/get").length;
  const pending = assert.rejects(bridge.command(mac, "sound-get"), /Node restarted or changed connection/);
  const queued = assert.rejects(bridge.command(mac, "pitch", 550), /Node is not currently reachable/);
  await waitFor(() => received.filter((packet) => packet.address === "/tesi/v3/sound/get").length > sentBefore);
  soundMode = "normal";
  const uptime = bridge.nodes.get(mac).uptime;
  board.send(encode("/tesi/v3/status", [s(mac), s("127.0.0.1"), s("test"), i(1), i(-55), i(0), i(0), i(uptime - 1)]),
    bridge.socket.address().port, "127.0.0.1");
  await Promise.all([pending, queued]);
  assert.equal(received.some((packet) => packet.address === "/tesi/v3/sound/pitch" && packet.args[3].value === 550), false);
  await waitFor(() => bridge.snapshot().nodes[0].sound?.pitch === 440);
});
