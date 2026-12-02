import dgram from "node:dgram";
import { decode, encode } from "../../src/protocol.js";

export const mac = "AA:BB:CC:DD:EE:01";
export const other = "AA:BB:CC:DD:EE:02";
export const i = (value) => ({ type: "integer", value });
export const f = (value) => ({ type: "float", value });
export const s = (value) => ({ type: "string", value });
export const colors = `ffffff${"000000".repeat(6)}`;

export async function waitFor(predicate, timeout = 3000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Timed out waiting for expected state");
}

// A simulated board that reports two node MACs (so links between nodes can be tested) and answers
// like a node of the given protocol. `requests` lists the addresses it received and `commands`
// the full messages; `push` sends a message of its own to whoever last talked to it, the way a
// node sends events.
export async function startFakeNode({ protocol = 3, port = 0, latencyMs = 0 } = {}) {
  const socket = dgram.createSocket("udp4");
  await new Promise((resolve) => socket.bind(port, "127.0.0.1", resolve));
  const requests = [];
  const commands = [];
  let peer = null;
  const reply = (address, args) => {
    const packet = encode(address, args);
    const { port: toPort, address: toAddress } = peer;
    if (latencyMs) setTimeout(() => socket.send(packet, toPort, toAddress), latencyMs);
    else socket.send(packet, toPort, toAddress);
  };
  socket.on("message", (data, remote) => {
    peer = remote;
    const packet = decode(data);
    const values = packet.args.map((arg) => arg.value);
    requests.push(packet.address);
    commands.push({ address: packet.address, values });
    if (packet.address === "/tesi/v3/discover") {
      for (const id of [mac, other]) {
        reply("/tesi/v3/status", [s(id), s("127.0.0.1"), s("test"), i(protocol), i(-55), i(0), i(0), i(10)]);
      }
      return;
    }
    if (packet.address === "/tesi/v3/ping") {
      reply("/tesi/v3/pong", [s(mac), i(values[1])]);
      return;
    }
    reply("/tesi/v3/ack", [s(values[0]), i(values[2]), i(0)]);
    if (packet.address === "/tesi/v3/sound/get") reply("/tesi/v3/sound", [s(values[0]), i(values[2]), f(440), f(0.5), f(0.2)]);
    if (packet.address === "/tesi/v3/led/get") reply("/tesi/v3/led", [s(values[0]), i(0), i(8), s(colors)]);
    if (packet.address === "/tesi/v3/health/get") {
      reply("/tesi/v3/health", [s(values[0]), i(214536), i(180204), i(6), f(41.5)]);
    }
  });
  return {
    port: socket.address().port,
    requests,
    commands,
    push: (address, args) => reply(address, args),
    close: () => socket.close()
  };
}
