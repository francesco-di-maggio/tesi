import type { Buffer } from "buffer";

export interface OSCType {
  type: "integer" | "float" | "string" | "blob";
  value: number | string | Buffer;
}

export interface OSCMessage {
  address: string;
  types: string; // OSC type tags (i, f, s, b)
  args: Array<number | string | Buffer>;
}

/**
 * Device command types supported by TESI v3 nodes.
 * Core: mode, mute, sound control, LED
 * Extended: sensors, config, firmware info, peer discovery
 */
export type DeviceCommand =
  | "mode"
  | "mute"
  | "pitch"
  | "timbre"
  | "level"
  | "trigger" // play local sound
  | "peer-trigger" // play + broadcast event
  | "led"
  | "led-follow"
  | "sound-get"
  | "sensor-read"
  | "config-get"
  | "config-set"
  | "firmware-info"
  | "peer-list";

/**
 * Validation for command argument ranges.
 */
export const CONTROL_RANGES: Record<
  DeviceCommand,
  { min?: number; max?: number; type: "int" | "float" | "string" }
> = {
  mode: { min: 0, max: 2, type: "int" },
  mute: { min: 0, max: 1, type: "int" },
  pitch: { min: 20, max: 20000, type: "float" },
  timbre: { min: 0, max: 1, type: "float" },
  level: { min: 0, max: 100, type: "float" },
  trigger: { type: "int" },
  "peer-trigger": { type: "int" },
  led: { type: "int" },
  "led-follow": { type: "int" },
  "sound-get": { type: "int" },
  "sensor-read": { type: "string" },
  "config-get": { type: "string" },
  "config-set": { type: "string" },
  "firmware-info": { type: "int" },
  "peer-list": { type: "int" },
};

/**
 * Encode a device command into an OSC message.
 * Returns the encoded binary buffer ready to send via UDP.
 */
export function encodeCommand(
  command: DeviceCommand,
  value?: number | string
): Buffer {
  // For now, re-export the control-encoding logic from protocol.js
  // After full refactor, this will be the source of truth.
  throw new Error("Not yet implemented in TypeScript");
}

/**
 * Decode an OSC message received from device.
 * Validates types and ranges, returns structured data.
 */
export function decodeMessage(buffer: Buffer): OSCMessage | null {
  // Parse OSC binary format: address, type tags, arguments
  // Validate against known device message schemas
  throw new Error("Not yet implemented in TypeScript");
}

/**
 * Supported device status message schema.
 * `/tesi/v3/status` reply format.
 */
export interface DeviceStatus {
  mac: string;
  ip: string;
  firmware: string; // e.g., "v3-demo-osc5"
  protocol: number;
  rssi: number; // dBm (negative)
  mode: 0 | 1 | 2;
  muted: boolean;
  uptime: number; // seconds
  battery?: number; // %, optional in v3-demo-osc5
  temperature?: number; // °C, optional
  peerCount?: number; // number of adjacent nodes seen
}

/**
 * Result of a command sent to device.
 * Includes timing and outcome.
 */
export interface CommandResult {
  mac: string;
  command: DeviceCommand;
  sentAt: number; // ms timestamp
  repliedAt?: number; // ms timestamp when reply received
  accepted: boolean;
  error?: string;
  rtt?: number; // milliseconds
  sequenceNumber?: number; // for correlation if device supports it
}
