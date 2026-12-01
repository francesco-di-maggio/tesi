import { EventEmitter } from "events";
import type { DeviceCommand, CommandResult, DeviceStatus } from "./protocol.js";

/**
 * Sound parameters for a node.
 */
export interface SoundState {
  pitch: number; // Hz
  timbre: number; // 0–1
  level: number; // 0–100%
}

/**
 * Sensor readings from a node.
 */
export interface SensorState {
  battery?: number; // %
  temperature?: number; // °C
  buttonPressed?: boolean;
  proximity?: number; // cm
  accelX?: number;
  accelY?: number;
  accelZ?: number;
  gyroX?: number;
  gyroY?: number;
  gyroZ?: number;
}

/**
 * Information about a peer node adjacent to this node.
 */
export interface PeerInfo {
  mac: string;
  rssi: number; // signal strength between peers, if available
  lastSeen: number; // ms timestamp
  signalEvents?: number; // count of peer events recently received
}

/**
 * Complete state for a single TESI node.
 */
export interface NodeState {
  mac: string;
  ip: string;
  firmware: string; // e.g., "v3-demo-osc5"
  protocol: number;
  rssi: number; // dBm (negative, to access point)
  mode: 0 | 1 | 2; // Echo, Accumulate, Independent
  muted: boolean;
  uptime: number; // seconds
  lastSeen: number; // ms timestamp (when last status received)
  online: boolean; // derived: now - lastSeen < OFFLINE_THRESHOLD
  rtt: number; // ms (round-trip time from bridge to node)
  sound: SoundState;
  sensors: SensorState;
  peers: PeerInfo[];
  recentCommands: CommandResult[]; // last 20 commands
  errors: Array<{ message: string; timestamp: number }>;
}

/**
 * Layout state (position + label) for a node in the workspace diagram.
 */
export interface NodeLayout {
  mac: string;
  x: number; // 0–100%
  y: number; // 0–100%
  label: string; // user-assigned friendly name
}

/**
 * Activity event for the event log.
 */
export type ActivityEventType =
  | "button-press"
  | "command-sent"
  | "command-ack"
  | "command-error"
  | "node-discovered"
  | "node-offline"
  | "node-online"
  | "error";

export interface ActivityEvent {
  id: string; // UUID
  timestamp: number; // ms
  type: ActivityEventType;
  mac?: string; // which node, if applicable
  message: string;
  details?: Record<string, any>;
}

/**
 * Global workspace state.
 */
export interface WorkspaceState {
  network: { name: string; address: string } | null;
  connected: boolean;
  nodes: Map<string, NodeState>;
  layout: Map<string, NodeLayout>;
  events: ActivityEvent[]; // most recent first
  error: string | null; // last network error
}

export class StateManager extends EventEmitter {
  private workspace: WorkspaceState;
  private readonly OFFLINE_THRESHOLD_MS = 10000;
  private readonly MAX_EVENTS = 50;
  private readonly MAX_COMMANDS_PER_NODE = 20;

  constructor() {
    super();
    this.workspace = {
      network: null,
      connected: false,
      nodes: new Map(),
      layout: new Map(),
      events: [],
      error: null,
    };
  }

  /**
   * Get a snapshot of current state.
   */
  snapshot(): WorkspaceState {
    // Update online status based on current time
    const now = Date.now();
    for (const node of this.workspace.nodes.values()) {
      node.online = now - node.lastSeen < this.OFFLINE_THRESHOLD_MS;
    }
    return {
      ...this.workspace,
      nodes: new Map(this.workspace.nodes),
      layout: new Map(this.workspace.layout),
      events: [...this.workspace.events],
    };
  }

  /**
   * Register or update a network connection.
   */
  setNetwork(network: { name: string; address: string } | null): void {
    if (this.workspace.network !== network) {
      this.workspace.network = network;
      this.workspace.connected = network !== null;
      this.workspace.error = null;
      this.emit("update", this.snapshot());
    }
  }

  /**
   * Register or update a node's status.
   * Called when device sends `/tesi/v3/status`.
   */
  updateNode(status: DeviceStatus): void {
    const mac = status.mac;
    const existing = this.workspace.nodes.get(mac);

    const updated: NodeState = {
      mac,
      ip: status.ip,
      firmware: status.firmware,
      protocol: status.protocol,
      rssi: status.rssi,
      mode: status.mode,
      muted: status.muted,
      uptime: status.uptime,
      lastSeen: Date.now(),
      online: true,
      rtt: existing?.rtt ?? 0,
      sound: existing?.sound ?? { pitch: 0, timbre: 0, level: 0 },
      sensors: {
        ...existing?.sensors,
        battery: status.battery,
        temperature: status.temperature,
      },
      peers: existing?.peers ?? [],
      recentCommands: existing?.recentCommands ?? [],
      errors: existing?.errors ?? [],
    };

    this.workspace.nodes.set(mac, updated);

    // Log discovery of new nodes
    if (!existing) {
      this.logEvent({
        type: "node-discovered",
        mac,
        message: `Node ${mac.slice(-8)} discovered (${status.firmware})`,
      });
    }

    this.emit("update", this.snapshot());
  }

  /**
   * Record the result of a command sent to a node.
   */
  recordCommand(result: CommandResult): void {
    const node = this.workspace.nodes.get(result.mac);
    if (!node) {
      this.logEvent({
        type: "command-error",
        mac: result.mac,
        message: `Command to unknown node ${result.mac}`,
      });
      return;
    }

    // Add to recent commands
    node.recentCommands.unshift(result);
    node.recentCommands.length = Math.min(
      node.recentCommands.length,
      this.MAX_COMMANDS_PER_NODE
    );

    // Update sound state if command was sound control and successful
    if (result.accepted && ["pitch", "timbre", "level"].includes(result.command)) {
      const val = (result as any).value;
      if (typeof val === "number") {
        node.sound[result.command as keyof SoundState] = val;
      }
    }

    // Log the event
    if (result.accepted) {
      this.logEvent({
        type: "command-ack",
        mac: result.mac,
        message: `${result.command} accepted (RTT: ${result.rtt}ms)`,
        details: { command: result.command, rtt: result.rtt },
      });
    } else {
      this.logEvent({
        type: "command-error",
        mac: result.mac,
        message: `${result.command} failed: ${result.error}`,
        details: { command: result.command, error: result.error },
      });
      node.errors.unshift({
        message: result.error ?? "Unknown error",
        timestamp: Date.now(),
      });
      node.errors.length = Math.min(node.errors.length, 10);
    }

    this.emit("update", this.snapshot());
  }

  /**
   * Update or create a layout entry for a node.
   */
  setLayout(mac: string, layout: NodeLayout): void {
    this.workspace.layout.set(mac, layout);
    this.emit("update", this.snapshot());
  }

  /**
   * Add an activity event to the log.
   */
  logEvent(event: Omit<ActivityEvent, "id" | "timestamp">): void {
    const activityEvent: ActivityEvent = {
      ...event,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    };

    this.workspace.events.unshift(activityEvent);
    this.workspace.events.length = Math.min(
      this.workspace.events.length,
      this.MAX_EVENTS
    );

    this.emit("update", this.snapshot());
  }

  /**
   * Record a network error.
   */
  setError(error: string | null): void {
    if (this.workspace.error !== error) {
      this.workspace.error = error;
      if (error) {
        this.logEvent({
          type: "error",
          message: error,
        });
      }
      this.emit("update", this.snapshot());
    }
  }

  /**
   * Clear all state (e.g., when disconnecting).
   */
  reset(): void {
    this.workspace = {
      network: null,
      connected: false,
      nodes: new Map(),
      layout: new Map(),
      events: [],
      error: null,
    };
    this.emit("update", this.snapshot());
  }
}
