# TESI v3 Web IDE – Quick Reference

## Project Status: Foundation Complete ✅

**Version**: 0.1.0  
**Phase**: 1.1 (Architecture & TypeScript)  
**Tests**: 5/5 passing  
**Type Safety**: 100% (strict mode)

---

## Start Developing

```bash
npm install         # install deps (ESM modules, Node.js 20+)
npm run dev        # start dev server on http://127.0.0.1:8765
npm test           # run tests (5/5 pass, ~5 seconds)
npm run typecheck  # verify TypeScript (strict mode, no errors)
npm run lint       # check code style (ESLint)
npm run format     # auto-format with Prettier
npm run build      # production bundle (minified)
```

---

## Architecture at a Glance

```
Browser (127.0.0.1:8765)
    ↓ Fetch API + SSE
Node.js Backend (ES2020 modules)
    ├─ /src/server.js       → HTTP API (network, commands, events)
    ├─ /src/bridge.js       → OSC communication (UDP)
    ├─ /src/protocol.js     → OSC encoding (legacy)
    ├─ /src/protocol.ts     → OSC schema + validation (NEW)
    ├─ /src/state.ts        → State management (NEW)
    └─ /src/network.js      → Interface detection
         ↓ UDP 42101/42104
    TESI v3 Nodes (ESP32-S3)
         └─ a0:f2:62:e3:57:34 (flashed ✅)
         └─ a0:f2:62:e3:4a:9c (flashed ✅)
```

---

## Module Overview

| Module | Type | Purpose | Status |
|--------|------|---------|--------|
| **protocol.ts** | TS | OSC schema, 15 commands, validation | ✅ Ready |
| **state.ts** | TS | State mgmt, EventEmitter, node tracking | ✅ Ready |
| **server.js** | JS | HTTP + SSE API | ✅ Working |
| **bridge.js** | JS | UDP/OSC communication | ✅ Working |
| **app.js** | JS | UI (vanilla, → React Phase 2) | ✅ Working |

---

## Supported Commands

```typescript
type DeviceCommand = 
  "mode" | "mute" | "pitch" | "timbre" | "level" |
  "trigger" | "peer-trigger" | "led" | "led-follow" |
  "sound-get" | "sensor-read" | "config-get" | "config-set" |
  "firmware-info" | "peer-list";
```

**Validation**:
- mode: 0–2 (Echo, Accumulate, Independent)
- mute: 0–1 (off, on)
- pitch: 20–20,000 Hz
- timbre: 0–1
- level: 0–100%

---

## Key Features by Phase

| Phase | Features | Status |
|-------|----------|--------|
| **1.1** | TypeScript, state management, protocol schema | ✅ Complete |
| **1.2** | Extended OSC (sensors, battery, peers) | ⏳ Next |
| **2** | React UI, dashboard, controls | ⏳ Planned |
| **3** | Telemetry graphs, topology visualization | ⏳ Planned |
| **4** | Batch control, macros, profiles | ⏳ Planned |
| **5** | Network simulation, debugging tools | ⏳ Planned |

---

## Current Hardware

**Two ESP32-S3-AUDIO-Board nodes** (flashed with v3-demo-osc5):
- MAC a0:f2:62:e3:57:34 (PORT: /dev/cu.usbmodem1121301)
- MAC a0:f2:62:e3:4a:9c (PORT: /dev/cu.usbmodem1121401)

Capabilities: LED ring, sound output, button input, WiFi (optional)

---

## File Structure

```
tesi/v3/software/ide/
├── src/
│   ├── server.js              (HTTP + SSE)
│   ├── bridge.js              (OSC UDP)
│   ├── protocol.js            (legacy OSC)
│   ├── protocol.ts            (NEW: typed schema)
│   ├── state.ts               (NEW: state mgmt)
│   ├── network.js             (interface detect)
│   └── __tests__/
├── public/
│   ├── index.html
│   ├── app.js                 (vanilla JS → React later)
│   ├── style.css
│   └── dist/                  (built assets)
├── test/
│   ├── server.test.js
│   ├── protocol.test.js
│   └── bridge.test.js
├── ARCHITECTURE.md            (5 phases, design principles)
├── DEVELOPMENT.md             (dev workflow, debugging)
├── PROGRESS.md                (Phase 1.1 summary)
├── QUICK_REFERENCE.md         (this file)
├── tsconfig.json
├── build.mjs
├── .prettierrc
├── .eslintrc.cjs
├── package.json
└── README.md
```

---

## Next: Phase 1.2

**Goal**: Extend firmware to send battery, temperature, peers in `/tesi/v3/status`

1. **Firmware change** (tesi-node):
   - Add `battery_percent`, `temperature_c`, `peer_count` to status message
   
2. **Backend changes**:
   - Implement `protocol.ts`: `encodeCommand()`, `decodeMessage()`
   - Add sensor decoding to `bridge.ts`
   - Validate ranges
   
3. **Tests**:
   - Decode real OSC packets
   - Validate sensor boundaries

**Timeline**: ~2–3 hours

---

## Debugging

**Logs**:
- Browser DevTools → Network tab → `/api/events` (SSE stream)
- Node.js console → server.js output

**OSC Inspection**:
- Bridge logs OSC messages (uncomment in bridge.js)
- Wireshark filter: `osc` (UDP 42101/42104)

**Type Errors**:
```bash
npm run typecheck
```

**All Tests**:
```bash
npm test
```

---

## Resources

- **[ARCHITECTURE.md](./ARCHITECTURE.md)** – design, phases, roadmap
- **[DEVELOPMENT.md](./DEVELOPMENT.md)** – dev workflow
- **[README.md](./README.md)** – user guide
- Firmware: `/tesi/v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/`
- Max/Pd v3 monitors: `/tesi/v3/software/{max,pd}/`
