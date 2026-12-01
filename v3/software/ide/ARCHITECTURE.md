# TESI v3 Web IDE Architecture

## Overview

The TESI v3 Web IDE is a comprehensive, production-ready monitor and controller for distributed AudioBoard nodes. Built on Node.js + vanilla JS (initially), it provides real-time telemetry, topology visualization, batch control, debugging tools, and device management.

**Goal**: Build the foundational toolkit for TESI v3 C++ firmware development, replacing Max/Pd (v2) with a web-native platform.

## Design Principles

1. **Modular**: Clear separation of concerns—protocol, state, UI, storage.
2. **Type-safe**: Migrate to TypeScript progressively; validate at boundaries.
3. **Extensible**: Plugin-ready architecture for future features (OTA, scripting, cloud).
4. **Testable**: Comprehensive tests—unit, integration, E2E.
5. **Transparent**: All communication visible in debugger; no hidden state.
6. **User-first**: Responsive, accessible, keyboard-friendly.

## Layers

```
┌─────────────────────────────────────────────────────┐
│                 Browser (Vite + React)              │
│  ┌────────────────────────────────────────────────┐ │
│  │  UI Components (React, Tailwind)               │ │
│  │  - Dashboard, Controls, Visualizations         │ │
│  └────────┬────────────────────────────────────────┤ │
│           │ Fetch API / Server-Sent Events         │ │
├───────────┼─────────────────────────────────────────┤
│  Node.js Backend (HTTP + UDP)                      │
│  ┌────────────────────────────────────────────────┐ │
│  │  API Server (Express or native http)           │ │
│  │  - POST /api/command, GET /api/events SSE     │ │
│  └────────┬────────────────────────────────────────┤ │
│           │                                         │ │
│  ┌────────▼────────────────────────────────────────┐ │
│  │  Bridge & Node Manager                         │ │
│  │  - OSC encoding/decoding                       │ │
│  │  - Node discovery, state sync                  │ │
│  └────────┬────────────────────────────────────────┤ │
│           │ UDP (port 42101/42104)                 │ │
├───────────┼─────────────────────────────────────────┤
│           │  Network (Broadcast + Unicast)         │
│           │                                         │
└───────────┼─────────────────────────────────────────┘
            │
      ┌─────▼─────────┬──────────────┬──────────────┐
      │               │              │              │
   ┌──▼──┐        ┌──▼──┐       ┌──▼──┐       ┌──▼──┐
   │Node1│        │Node2│       │Node3│  ...  │NodeN│
   │ESP32│        │ESP32│       │ESP32│       │ESP32│
   └─────┘        └─────┘       └─────┘       └─────┘
   (v3-demo-osc5)
```

## Core Modules

### 1. Protocol Layer (`src/protocol.ts`)

**Responsibility**: OSC encoding/decoding and v3 schema validation.

**Current**: Simple control messages.

**v3 Extensions**:
- Sensor readings (IMU, battery, temperature)
- Firmware metadata (version, capabilities, compilation timestamp)
- Peer topology info (adjacent nodes, signal strength)
- Acknowledgement tracking (sequence numbers)
- Error reporting from device

**Key Types**:
```typescript
interface OSCMessage {
  address: string;
  types: string; // OSC type tags (i, f, s, etc.)
  args: Array<number | string>;
}

type DeviceCommand = 
  | 'mode' | 'mute' | 'pitch' | 'timbre' | 'level'
  | 'led' | 'led-follow' | 'peer-trigger'
  | 'sound-get' | 'sensor-read' | 'config-get' | 'config-set'
  | 'firmware-info' | 'peer-list';

interface CommandResult {
  mac: string;
  command: DeviceCommand;
  accepted: boolean;
  error?: string;
  rtt: number; // round-trip time
  timestamp: number;
}
```

### 2. Node State Manager (`src/state.ts`)

**Responsibility**: Authoritative state for each node and global state.

**Per-Node State**:
```typescript
interface NodeState {
  mac: string;
  ip: string;
  firmware: string; // e.g., "v3-demo-osc5"
  protocol: number;
  rssi: number; // dBm
  mode: 0 | 1 | 2; // Echo, Accumulate, Independent
  muted: boolean;
  uptime: number; // seconds
  lastSeen: number; // ms timestamp
  rtt: number; // RTT to this node in ms
  sound: {
    pitch: number;
    timbre: number;
    level: number;
  };
  sensors: {
    battery?: number; // %
    temperature?: number; // °C
    buttonPressed?: boolean;
    proximity?: number; // cm
  };
  peers: Array<{ mac: string; rssi: number; lastSeen: number }>;
  events: CommandResult[]; // recent commands/results
}

interface WorkspaceState {
  network: { name: string; address: string } | null;
  connected: boolean;
  nodes: Map<string, NodeState>;
  events: ActivityEvent[];
  layout: Map<string, { x: number; y: number; label: string }>;
  errors: Array<{ message: string; timestamp: number }>;
}
```

### 3. Network Bridge (`src/bridge.ts`)

**Responsibility**: OSC communication, node discovery, state synchronization.

**Features**:
- Discovery (broadcast `/tesi/v3/discover`; collect `/tesi/v3/status` replies)
- Subscription (button press events)
- Command execution (send, track responses, timeout handling)
- RTT measurement (via `/tesi/v3/ping`)
- Peer topology inference (adjacent nodes sharing events)

### 4. Storage Layer (`src/storage.ts`) — NEW

**Responsibility**: Persist layout, presets, logs, device profiles.

**Implementations**:
- Browser LocalStorage (for layout, labels, UI state)
- IndexedDB (for logs, telemetry history)
- Server-side SQLite (for shared workspaces, device profiles)

**Schema**:
```typescript
interface PresetDevice {
  id: string;
  name: string;
  mac: string;
  settings: { mode: number; muted: boolean; sound: Sound };
}

interface PresetGroup {
  id: string;
  name: string;
  macs: string[]; // nodes in this group
  settings: Partial<NodeState>;
}

interface CommandLog {
  id: string;
  timestamp: number;
  mac: string;
  command: DeviceCommand;
  value?: any;
  accepted: boolean;
  error?: string;
  rtt: number;
}
```

### 5. UI/Frontend (`public/` → `src/ui/`) — RESTRUCTURE

**Current**: Single `app.js` (461 lines, imperative DOM).

**v3**: React + TypeScript, component-based.

**Components**:
- `<Dashboard />` – Overview, node list, activity stream
- `<NodeSpace />` – Spatial layout, drag-and-drop
- `<NodeCard />` – Status, metrics, quick actions
- `<ControlPanel />` – LED, sound, behavior controls
- `<Telemetry />` – Real-time graphs, signal strength
- `<TopologyGraph />` – Peer relationships
- `<DeviceSettings />` – Profile, firmware, WiFi
- `<CommandLog />` – History, replay, filtering
- `<GroupControl />` – Batch operations

## Phase 1: Foundation

### Phase 1.1: Architecture & Code Structure

**Goals**:
- Migrate to TypeScript
- Modularize backend (protocol, state, bridge become separate modules with exports)
- Set up build tools (esbuild, minification)
- Establish testing structure

**Tasks**:
1. Add TypeScript, tsconfig, build script
2. Refactor `src/` into typed modules
3. Create `src/__tests__/` with unit test examples
4. Add ESLint, Prettier, pre-commit hooks

**Deliverables**:
- Compile-time type safety in backend
- Clear module boundaries
- Tests pass, build succeeds

### Phase 1.2: Extended OSC Protocol

**Goals**:
- Extend `/tesi/v3/status` to include sensors, peers, firmware metadata
- Add `/tesi/v3/sensor-read`, `/tesi/v3/config-get/set`
- Firmware side: update `osc_service.cpp` to include new fields

**Firmware Changes** (in tesi repo):
```cpp
void sendStatus(const IPAddress &destination, uint16_t port, ...) {
  // Existing: mac, ip, label, protocol, rssi, mode, muted, uptime
  // NEW:
  // - battery percentage (via ADC)
  // - temperature (if available)
  // - peer list (adjacent nodes seen recently)
  // - last command result (error, timing)
}
```

**Backend Changes** (`src/protocol.ts`):
- Decode new fields from status message
- Validate sensor ranges
- Track peer adjacency over time

**Deliverables**:
- Firmware updated to send battery, peers, metadata
- Backend parses extended `/tesi/v3/status`
- Tests validate sensor data types

### Phase 1.3: State Management & Validation

**Goals**:
- Implement `src/state.ts` with centralized node state
- Add validation layer (ranges, types, consistency)
- Establish event emitter pattern for state updates

**Tasks**:
1. Create StateManager class
2. Add validation schemas (Zod or simple type guards)
3. Emit events on state changes (for UI reactivity)
4. Add state snapshots for SSE

**Deliverables**:
- Authoritative state in one place
- Invalid commands rejected early
- Tests verify state transitions

---

## Phase 2: UI Core — React Migration

(Detailed design to follow once Phase 1 is in progress)

---

## Phase 3: Monitoring & Analytics

(Graphs, topology, logging)

---

## Phase 4: Advanced Control

(Batch, sequences, profiles)

---

## Phase 5: Tooling & Testing

(Simulation, debugging, perf)

---

## Development Workflow

### Local Setup
```bash
# Install dependencies
npm install

# Start dev server (watches, hot-reload)
npm run dev

# Run tests
npm test

# Build for production
npm run build
```

### Git Workflow
- Main branch: stable, tagged releases
- Dev branch: integration point
- Feature branches: `feat/*`, `fix/*`, `refactor/*`
- Commits: conventional (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`)

### Testing Strategy
- **Unit**: Protocol encoding, state validation, command logic
- **Integration**: Bridge ↔ State ↔ API (mock nodes)
- **E2E**: Real hardware in lab (periodic, documented results)

### CI/CD
- GitHub Actions: test on push, type-check, lint
- Build artifact: single JS bundle for browser, production Node server

---

## Security & Safety

- **OSC scope**: Local network only (broadcast with no roaming IP)
- **HTTP**: Localhost binding, origin validation, CSP headers
- **Sound**: Digital levels clamped; always test with low volume
- **Firmware**: No remote updates without explicit user action
- **Logging**: Redact sensitive data (passwords, tokens)

---

## Roadmap Anchors

**v0.2** (Phase 1–2 complete):
- TypeScript, extended protocol, state management
- React dashboard, real-time metrics
- Batch control basic (mute all, set color all)

**v0.3** (Phase 3 complete):
- Telemetry graphs (RSSI, RTT, uptime)
- Peer topology visualization
- Event log with replay

**v0.4** (Phase 4 complete):
- Presets & profiles
- Macro recording/playback
- Firmware info, WiFi config UI

**v1.0** (Phase 5 complete):
- Network simulator for testing
- Full debugging suite
- Production deployment docs
- 95%+ test coverage

---

## References

- [OSC 1.0 Spec](http://opensoundcontrol.org/spec-1_0.html)
- Firmware: `tesi/v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/`
- Max/Pd v3 monitors: `tesi/v3/software/{max,pd}/`
