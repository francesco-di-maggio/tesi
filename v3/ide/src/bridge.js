import dgram from "node:dgram";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { performance } from "node:perf_hooks";
import { control, decode, encode } from "./protocol.js";

const NODE_PORT = 42101;
const OFFLINE_MS = 10000;
const HISTORY_POINTS = 150;
const MAC_PATTERN = /^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i;
const PLAY_SOURCES = ["button", "peer response", "command"];
const REQUIRED_PROTOCOL = { "peer-trigger": 2, "led-get": 3, "health-get": 3 };
const EVENT_LIMIT = 80;
const INTERACTION_LIMIT = 300;
const INTERACTION_KINDS = new Set(["button", "play", "peer"]);
const int = (value) => ({ type: "integer", value });
const str = (value) => ({ type: "string", value });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Bridge extends EventEmitter {
  constructor({ nodePort = NODE_PORT, replyPort = 42104 } = {}) {
    super();
    this.nodePort = nodePort;
    this.replyPort = replyPort;
    this.nodes = new Map();
    this.pending = new Map();
    this.pings = new Map();
    this.links = new Map();
    this.interactions = [];
    this.events = [];
    this.sequence = 0;
    this.generation = 0;
    this.timer = null;
    this.socket = null;
    this.network = null;
    this.error = null;
  }

  snapshot() {
    const now = Date.now();
    return {
      network: this.network,
      error: this.error,
      nodes: [...this.nodes.values()].map((node) => ({
        mac: node.mac, ip: node.ip, firmware: node.firmware, protocol: node.protocol,
        rssi: node.rssi, mode: node.mode, muted: node.muted, uptime: node.uptime,
        lastSeen: node.lastSeen, online: now - node.lastSeen < OFFLINE_MS,
        rtt: node.rtt, rttState: node.rttState, sound: node.sound,
        eventsStatus: node.eventsStatus, history: node.history,
        led: node.led, health: node.health, lastPlay: node.lastPlay
      })),
      links: [...this.links.values()],
      events: this.events
    };
  }

  record(node, series, value) {
    const points = node.history[series];
    points.push([Date.now(), value]);
    if (points.length > HISTORY_POINTS) points.shift();
  }

  recordLink(from, to) {
    const key = `${from}>${to}`;
    const link = this.links.get(key) ?? { from, to, count: 0, last: 0 };
    link.count++;
    link.last = Date.now();
    this.links.set(key, link);
  }

  update() {
    this.emit("update", this.snapshot());
  }

  log(message, details = {}) {
    const event = { id: randomUUID(), time: Date.now(), message, ...details };
    this.events.unshift(event);
    this.events.length = Math.min(this.events.length, EVENT_LIMIT);
    if (INTERACTION_KINDS.has(details.kind)) {
      const { message: _message, ...interaction } = event;
      this.interactions.push(interaction);
      if (this.interactions.length > INTERACTION_LIMIT) this.interactions.shift();
      this.emit("interaction", interaction);
    }
    this.update();
  }

  async connect(network) {
    if (this.socket && this.network?.name === network.name && this.network.address === network.address) return;
    const socket = dgram.createSocket("udp4");
    await new Promise((resolve, reject) => {
      socket.once("error", reject);
      socket.bind(this.replyPort, network.address, () => {
        socket.removeListener("error", reject);
        resolve();
      });
    });
    try {
      socket.setBroadcast(true);
    } catch (error) {
      socket.close();
      throw error;
    }

    this.close();
    this.socket = socket;
    this.network = network;
    this.error = null;
    const generation = this.generation;
    socket.on("error", (error) => {
      if (this.socket !== socket) return;
      this.error = `UDP error: ${error.message}`;
      this.log(this.error, { kind: "system" });
    });
    socket.on("message", (data, remote) => {
      if (this.socket === socket) this.receive(data, remote);
    });
    this.timer = setInterval(() => this.tick(), 3000);
    this.log(`Listening on ${network.name} (${network.address})`, { kind: "system" });
    this.tick();
    return generation;
  }

  close() {
    this.generation++;
    clearInterval(this.timer);
    this.timer = null;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("Network disconnected"));
    }
    this.pending.clear();
    for (const ping of this.pings.values()) clearTimeout(ping.timer);
    this.pings.clear();
    if (this.socket) this.socket.close();
    this.socket = null;
    this.network = null;
    this.nodes.clear();
    this.links.clear();
    this.interactions.length = 0;
  }

  nextId() {
    this.sequence = this.sequence >= 2147483647 ? 1 : this.sequence + 1;
    return this.sequence;
  }

  send(address, args, destination) {
    if (!this.socket) return Promise.reject(new Error("Select a network first"));
    const packet = encode(address, args);
    return new Promise((resolve, reject) => {
      this.socket.send(packet, this.nodePort, destination, (error) => error ? reject(error) : resolve());
    });
  }

  tick() {
    if (!this.socket) return;
    const generation = this.generation;
    const port = this.socket.address().port;
    for (const node of this.nodes.values()) {
      if (!node.notSeen && Date.now() - node.lastSeen >= OFFLINE_MS) {
        node.notSeen = true;
        this.log(`Node not seen: ${node.mac}`, { kind: "system", mac: node.mac });
      }
    }
    this.send("/tesi/v3/discover", [int(port)], this.network.broadcast).then(() => {
      if (generation === this.generation && this.error?.startsWith("Discovery failed:")) {
        this.error = null;
        this.update();
      }
    }).catch((error) => {
      if (generation === this.generation) {
        this.error = `Discovery failed: ${error.message}`;
        this.update();
      }
    });
    setTimeout(() => {
      if (generation !== this.generation) return;
      for (const node of this.nodes.values()) {
        if (Date.now() - node.lastSeen >= OFFLINE_MS) continue;
        this.ping(node);
        if (node.protocol >= 3) this.refreshHealth(node);
        if (Date.now() - node.subscriptionAttempt >= 20000) this.subscribe(node);
      }
    }, 350);
    this.update();
  }

  ping(node) {
    if (!this.socket || this.pings.has(node.mac)) return;
    const id = this.nextId();
    const started = performance.now();
    const timer = setTimeout(() => {
      this.pings.delete(node.mac);
      node.rtt = null;
      node.rttState = "timeout";
      this.record(node, "rtt", null);
      this.update();
    }, 1800);
    this.pings.set(node.mac, { id, started, timer });
    this.send("/tesi/v3/ping", [int(this.socket.address().port), int(id)], node.ip).catch((error) => {
      clearTimeout(timer);
      if (this.pings.get(node.mac)?.id !== id) return;
      this.pings.delete(node.mac);
      node.rtt = null;
      node.rttState = "error";
      this.log(`Ping failed: ${error.message}`, { kind: "system", mac: node.mac });
    });
  }

  refreshHealth(node) {
    if (node.healthPending) return;
    node.healthPending = true;
    const generation = this.generation;
    const revision = node.revision;
    this.command(node.mac, "health-get").catch((error) => {
      if (generation === this.generation && revision === node.revision && !node.healthWarned) {
        node.healthWarned = true;
        this.log(`Health unavailable for ${node.mac}: ${error.message}`, { kind: "system", mac: node.mac });
      }
    }).finally(() => { node.healthPending = false; });
  }

  subscribe(node) {
    node.subscriptionAttempt = Date.now();
    const generation = this.generation;
    const revision = node.revision;
    this.command(node.mac, "subscribe", 1).then(() => {
      if (generation !== this.generation || revision !== node.revision) return;
      node.eventsStatus = "subscribed";
      this.update();
    }).catch((error) => {
      if (generation !== this.generation || revision !== node.revision) return;
      node.eventsStatus = `unavailable: ${error.message}`;
      this.update();
    });
  }

  async command(mac, name, value) {
    const [address, args] = control(name, value);
    const node = this.nodes.get(mac);
    if (!this.socket || !node || Date.now() - node.lastSeen >= OFFLINE_MS) {
      throw new Error("Node is not currently reachable");
    }
    const required = REQUIRED_PROTOCOL[name];
    if (required && node.protocol < required) throw new Error(`${name} requires node protocol ${required}`);
    if (node.queued >= 32) throw new Error("Too many pending commands for this node");
    node.queued++;
    const generation = this.generation;
    const revision = node.revision;
    const run = async () => {
      const delay = Math.max(0, 60 - (performance.now() - node.lastCommand));
      if (delay) await sleep(delay);
      if (generation !== this.generation || !this.socket) throw new Error("Network disconnected");
      if (revision !== node.revision || Date.now() - node.lastSeen >= OFFLINE_MS) {
        throw new Error("Node is not currently reachable");
      }
      if (required && node.protocol < required) throw new Error(`${name} requires node protocol ${required}`);
      node.lastCommand = performance.now();
      const id = this.nextId();
      const reply = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          reject(new Error("No complete reply from node"));
        }, 1800);
        this.pending.set(id, { mac, name, resolve, reject, timer, acknowledged: false, sound: null });
      });
      this.send(address, [str(mac), int(this.socket.address().port), int(id), ...args], node.ip).catch((error) => {
        const pending = this.pending.get(id);
        if (pending) {
          clearTimeout(pending.timer);
          this.pending.delete(id);
          pending.reject(error);
        }
      });
      return reply;
    };
    const result = node.queue.then(run, run);
    node.queue = result.then(() => undefined, () => undefined);
    try {
      await result;
      // The node acknowledged a state change; show it now instead of at the next status report.
      if ((name === "mute" || name === "mode") && revision === node.revision) {
        if (name === "mute") node.muted = value ? 1 : 0;
        else node.mode = value;
        this.update();
      }
    } finally {
      node.queued--;
    }
  }

  // Empties what the IDE has recorded: the activity log, the telemetry history, or the interaction
  // timeline together with the observed links.
  clear(scope) {
    if (scope === "activity") {
      this.events.length = 0;
    } else if (scope === "telemetry") {
      for (const node of this.nodes.values()) {
        for (const series of Object.values(node.history)) series.length = 0;
      }
    } else if (scope === "interaction") {
      this.interactions.length = 0;
      this.links.clear();
      this.emit("interactions", this.interactions);
    } else {
      throw new Error("Unknown scope to clear");
    }
    this.update();
  }

  receive(data, remote) {
    let packet;
    try {
      packet = decode(data);
    } catch (error) {
      console.warn(`Invalid OSC packet from ${remote.address}: ${error.message}`);
      return;
    }
    const types = packet.args.map((arg) => arg.type).join(",");
    const values = packet.args.map((arg) => arg.value);
    const mac = values[0];
    if (packet.address === "/tesi/v3/status") {
      if (types !== "string,string,string,integer,integer,integer,integer,integer" ||
          !MAC_PATTERN.test(mac) || values[1] !== remote.address ||
          !values[2] || values[3] < 1 || values[5] < 0 || values[5] > 2 ||
          values[6] < 0 || values[6] > 1 || values[7] < 0) {
        console.warn(`Invalid node status from ${remote.address}`);
        return;
      }
      let node = this.nodes.get(mac);
      const isNew = !node;
      const restarted = node && values[7] < node.uptime;
      const returned = node && (Date.now() - node.lastSeen >= OFFLINE_MS || node.ip !== remote.address);
      const seenAgain = node && node.notSeen;
      if (!node) {
        node = { mac, queue: Promise.resolve(), queued: 0, lastCommand: 0, revision: 0,
          subscriptionAttempt: 0, eventsStatus: "pending", rtt: null, rttState: "pending", sound: null,
          notSeen: false, led: null, health: null, lastPlay: null, healthPending: false, healthWarned: false,
          history: { rssi: [], rtt: [], heap: [], temp: [] } };
        this.nodes.set(mac, node);
      }
      if (restarted || returned) {
        node.revision++;
        for (const [id, pending] of this.pending) {
          if (pending.mac !== mac) continue;
          clearTimeout(pending.timer);
          this.pending.delete(id);
          pending.reject(new Error("Node restarted or changed connection"));
        }
        const ping = this.pings.get(mac);
        if (ping) clearTimeout(ping.timer);
        this.pings.delete(mac);
        node.rtt = null;
        node.rttState = "pending";
      }
      [node.ip, node.firmware, node.protocol, node.rssi, node.mode, node.muted, node.uptime] = values.slice(1);
      this.record(node, "rssi", node.rssi);
      node.lastSeen = Date.now();
      node.notSeen = false;
      if (isNew || restarted || returned) {
        node.sound = null;
        node.led = null;
        node.health = null;
        node.eventsStatus = "pending";
        this.subscribe(node);
        const generation = this.generation;
        const revision = node.revision;
        this.command(mac, "sound-get").catch((error) => {
          if (generation === this.generation && revision === node.revision) {
            this.log(`Sound state unavailable for ${mac}: ${error.message}`, { kind: "system", mac });
          }
        });
        if (node.protocol >= 3) {
          this.command(mac, "led-get").catch((error) => {
            if (generation === this.generation && revision === node.revision) {
              this.log(`LED state unavailable for ${mac}: ${error.message}`, { kind: "system", mac });
            }
          });
        }
      }
      if (isNew) this.log(`Node discovered: ${mac}`, { kind: "system", mac });
      else if (seenAgain) this.log(`Node seen again: ${mac}`, { kind: "system", mac });
      this.update();
      return;
    }
    const node = this.nodes.get(mac);
    if (!node || node.ip !== remote.address) return;
    if (packet.address === "/tesi/v3/ack" && types === "string,integer,integer") {
      const pending = this.pending.get(values[1]);
      if (!pending || pending.mac !== mac) return;
      if (values[2] === 0 && pending.name === "sound-get" && !pending.sound) {
        pending.acknowledged = true;
      } else {
        clearTimeout(pending.timer);
        this.pending.delete(values[1]);
        if (values[2] === 0) {
          if (pending.name === "sound-get") {
            node.sound = pending.sound;
            this.update();
          }
          pending.resolve();
        }
        else pending.reject(new Error(values[2] === 1 ? "Node rejected value" :
          values[2] === 2 ? "Node unavailable" : `Unknown acknowledgement result ${values[2]}`));
      }
    } else if (packet.address === "/tesi/v3/sound" && types === "string,integer,float,float,float") {
      const pending = this.pending.get(values[1]);
      if (!pending || pending.mac !== mac || pending.name !== "sound-get") return;
      if (!Number.isFinite(values[2]) || values[2] < 80 || values[2] > 2000 ||
          !Number.isFinite(values[3]) || values[3] < 0 || values[3] > 1 ||
          !Number.isFinite(values[4]) || values[4] < 0 || values[4] > 1) return;
      pending.sound = { pitch: values[2], timbre: values[3], level: values[4] };
      if (pending.acknowledged) {
        clearTimeout(pending.timer);
        this.pending.delete(values[1]);
        node.sound = pending.sound;
        this.update();
        pending.resolve();
      }
    } else if (packet.address === "/tesi/v3/button" && types === "string,integer") {
      if (values[1] < 1 || values[1] > 3) {
        console.warn(`Invalid button event from ${remote.address}`);
        return;
      }
      this.log(`${mac}: button ${values[1]} pressed`, { kind: "button", mac, button: values[1] });
    } else if (packet.address === "/tesi/v3/led" && types === "string,integer,integer,string") {
      if ((values[1] !== 0 && values[1] !== 1) || values[2] < 0 || values[2] > 32 ||
          !/^[0-9a-f]{42}$/.test(values[3])) {
        console.warn(`Invalid LED state from ${remote.address}`);
        return;
      }
      node.led = { manual: values[1] === 1, brightness: values[2], colors: values[3].match(/.{6}/g) };
      this.update();
    } else if (packet.address === "/tesi/v3/health" && types === "string,integer,integer,integer,float") {
      const [, freeHeap, minHeap, channel, rawTemperature] = values;
      if (freeHeap < 0 || minHeap < 0 || channel < 0 || channel > 14 ||
          !Number.isFinite(rawTemperature) || rawTemperature < -50 || rawTemperature > 150) {
        console.warn(`Invalid health report from ${remote.address}`);
        return;
      }
      const temperature = Math.round(rawTemperature * 10) / 10;
      node.health = { freeHeap, minHeap, channel, temperature };
      node.healthWarned = false;
      this.record(node, "heap", freeHeap);
      this.record(node, "temp", temperature);
      this.update();
    } else if (packet.address === "/tesi/v3/play" && types === "string,float,integer,integer") {
      const [, frequency, source, muted] = values;
      if (!Number.isFinite(frequency) || frequency < 20 || frequency > 20000 ||
          source < 0 || source >= PLAY_SOURCES.length || (muted !== 0 && muted !== 1)) {
        console.warn(`Invalid play event from ${remote.address}`);
        return;
      }
      const detail = { kind: "play", mac, frequency, source: PLAY_SOURCES[source], muted: muted === 1 };
      node.lastPlay = { time: Date.now(), frequency, source: detail.source, muted: detail.muted };
      this.log(`${mac}: ${Math.round(frequency)} Hz queued (${detail.source})${detail.muted ? ", node muted" : ""}`, detail);
    } else if (packet.address === "/tesi/v3/peer" && types === "string,string") {
      if (!MAC_PATTERN.test(values[1])) {
        console.warn(`Invalid peer event from ${remote.address}`);
        return;
      }
      const from = values[1].toUpperCase();
      if (from !== mac && this.nodes.has(from)) this.recordLink(from, mac);
      this.log(`${mac}: heard peer event from ${from}`, { kind: "peer", mac, from });
    } else if (packet.address === "/tesi/v3/pong" && types === "string,integer") {
      const ping = this.pings.get(mac);
      if (!ping || ping.id !== values[1]) return;
      clearTimeout(ping.timer);
      this.pings.delete(mac);
      node.rtt = Math.round((performance.now() - ping.started) * 10) / 10;
      node.rttState = "received";
      this.record(node, "rtt", node.rtt);
      this.update();
    }
  }
}
