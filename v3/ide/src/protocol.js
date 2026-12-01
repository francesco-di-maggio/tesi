import { fromBuffer, toBuffer } from "osc-min";

export function encode(address, args) {
  return toBuffer({ address, args });
}

export function decode(buffer) {
  const packet = fromBuffer(buffer);
  if (packet.oscType !== "message" || !packet.address || !Array.isArray(packet.args)) {
    throw new Error("Expected one OSC message");
  }
  return packet;
}

const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const number = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

export function control(command, value) {
  switch (command) {
    case "mode":
      if (integer(value, 0, 2)) return ["/tesi/v3/mode/set", [{ type: "integer", value }]];
      break;
    case "mute":
      if (integer(value, 0, 1)) return ["/tesi/v3/mute/set", [{ type: "integer", value }]];
      break;
    case "led":
      if (Array.isArray(value) && value.length === 5 &&
          integer(value[0], -1, 6) && value.slice(1, 4).every((v) => integer(v, 0, 255)) &&
          integer(value[4], 0, 32)) {
        return ["/tesi/v3/led/set", value.map((v) => ({ type: "integer", value: v }))];
      }
      break;
    case "led-follow":
      return ["/tesi/v3/led/follow", []];
    case "pitch":
    case "timbre":
    case "level": {
      const min = command === "pitch" ? 80 : 0;
      const max = command === "pitch" ? 2000 : 1;
      if (number(value, min, max)) return [`/tesi/v3/sound/${command}`, [{ type: "float", value }]];
      break;
    }
    case "trigger":
      return ["/tesi/v3/sound/trigger", []];
    case "peer-trigger":
      return ["/tesi/v3/peer/trigger", []];
    case "sound-get":
      return ["/tesi/v3/sound/get", []];
    case "led-get":
      return ["/tesi/v3/led/get", []];
    case "health-get":
      return ["/tesi/v3/health/get", []];
    case "subscribe":
      if (integer(value, 0, 1)) return ["/tesi/v3/events/subscribe", [{ type: "integer", value }]];
      break;
  }
  throw new Error("Invalid command or value");
}
