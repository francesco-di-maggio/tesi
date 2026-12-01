# TESI v3 Web IDE – Development Guide

## Quick Start

```bash
# Install dependencies
npm install

# Start development server (watches file changes)
npm run dev

# In another terminal, run tests
npm test

# Check types
npm run typecheck

# Format code
npm run format

# Build for production
npm run build
```

## Project Structure

```
tesi/v3/software/ide/
├── src/                        # Backend (Node.js)
│   ├── server.js              # HTTP server, API endpoints, SSE
│   ├── server.ts              # TypeScript version (in progress)
│   ├── bridge.js              # OSC communication, node discovery
│   ├── protocol.js            # OSC encoding/decoding (legacy)
│   ├── protocol.ts            # OSC protocol layer (new, TypeScript)
│   ├── state.ts               # Node & workspace state management
│   ├── network.js             # Network interface detection
│   └── __tests__/             # Backend tests
├── public/                      # Frontend (Browser)
│   ├── index.html             # HTML shell
│   ├── app.js                 # Main app (vanilla JS, to be migrated to React)
│   ├── style.css              # Styles
│   └── dist/                  # Built/minified assets
├── test/                       # Integration & e2e tests
│   ├── server.test.js
│   ├── protocol.test.js
│   └── bridge.test.js
├── ARCHITECTURE.md            # Design doc (phases, modules, roadmap)
├── README.md                  # User guide
├── tsconfig.json              # TypeScript config
├── build.mjs                  # ESBuild config
└── package.json
```

## Module Responsibilities

### Backend Modules (src/)

**server.js/ts**: HTTP & API
- Serves index.html, app.js, style.css
- POST /api/network – connect to network interface
- POST /api/command – send command to node
- GET /api/events – Server-Sent Events (SSE) stream
- Origin validation, security headers

**bridge.js**: OSC Communication
- UDP socket for discovery & commands
- Discovery (broadcast `/tesi/v3/discover`, collect `/tesi/v3/status`)
- Command encoding/sending
- RTT measurement
- Subscription to button press events

**protocol.js/ts**: OSC Encoding/Decoding
- OSC 1.0 binary format encoding
- Device command validation & ranges
- Status message decoding
- (v3) Sensor, firmware, peer info decoding

**state.ts**: State Management (NEW)
- Single source of truth for workspace & node state
- Node updates (from device status messages)
- Command result tracking
- Layout persistence
- Activity logging
- EventEmitter for state changes

**network.js**: Network Interfaces
- List available network interfaces
- Detect primary interface

### Frontend (public/)

**app.js** (vanilla JS → React, Phase 2)
- Network picker, connection UI
- Node discovery & list
- Spatial layout (drag-and-drop)
- Control panel (LED, sound, behavior)
- Activity stream

## Development Workflow

### Adding a New Backend Feature

1. **Define types** in `protocol.ts` or `state.ts`
2. **Implement logic** in appropriate module
3. **Write tests** in `src/__tests__/module.test.ts`
4. **Run tests**: `npm test`
5. **Type check**: `npm run typecheck`
6. **Commit**: `git commit -m "feat: description"`

### Adding UI Component

1. Create `.jsx` file in `src/ui/` (Phase 2 migration)
2. Use TypeScript props interface
3. Add to Storybook (Phase 2)
4. Test accessibility (keyboard, screen reader)
5. Test mobile responsiveness

### Testing

```bash
# Run all tests
npm test

# Run specific test file
npm test -- test/protocol.test.js

# Watch mode
npm run test:watch

# Check test coverage (future)
npm test -- --coverage
```

**Test Principles**:
- Unit tests for protocol, state, validation
- Mock OSC nodes for integration tests
- Real hardware tests documented in lab notes
- E2E tests for full flows (discovery → command → response)

## Common Tasks

### Debug OSC Messages

The bridge logs all OSC communication. Enable verbose logging:

```bash
# In src/bridge.js, uncomment logging
socket.on("message", (data, remote) => {
  console.log("OSC received:", remote.address, decodeMessage(data));
  if (this.socket === socket) this.receive(data, remote);
});
```

### Add a New Node Command

1. Update firmware to handle it (`tesi-node/src/main.cpp`)
2. Add to `DeviceCommand` type in `protocol.ts`
3. Add validation in `CONTROL_RANGES`
4. Add encoding in `encodeCommand()`
5. Add UI control in component (Phase 2)
6. Write test

### Profile Performance

```bash
# CPU profiling
node --prof src/server.js
# Then: node --prof-process isolate-*.log > profile.txt

# Memory usage
node --max-old-space-size=256 src/server.js
# Monitor: watch -n 1 'ps aux | grep node'
```

## Code Style

- **Formatting**: Prettier
  ```bash
  npm run format
  ```
- **Linting**: ESLint (configured for ES2020)
  ```bash
  npm run lint
  ```
- **TypeScript**: Strict mode enabled
  ```bash
  npm run typecheck
  ```

## Debugging

### Browser DevTools

1. Open http://127.0.0.1:8765
2. Network tab: watch /api/events (SSE stream)
3. Console: watch for errors
4. Application → Local Storage: layout, labels

### Node.js Inspector

```bash
node --inspect src/server.js
# Then open chrome://inspect
```

### OSC Wireshark Filter

```
osc
```

(OSC uses UDP; inspect on port 42101/42104)

## Git Workflow

Branch naming:
- `feat/xyz` – new feature
- `fix/xyz` – bug fix
- `refactor/xyz` – code quality, no behavior change
- `docs/xyz` – documentation
- `test/xyz` – test addition

Commit messages:
```
feat: add sensor telemetry to status message
fix: handle offline node gracefully
refactor: split protocol.js into typed modules
docs: update architecture diagram
test: add state validation tests
```

## Troubleshooting

**OSC messages not received?**
- Confirm network interface is correct (IP, broadcast enabled)
- Check firewall (UDP 42101/42104)
- Run bridge on same subnet as nodes
- Verify node firmware sends to broadcast address

**State not updating?**
- Check StateManager event emitter in server.js
- Verify POST /api/command receives response
- Check DevTools Network tab for SSE stream

**Tests failing?**
- Run `npm run typecheck` first
- Check mock server in test files
- Confirm Node.js version ≥ 20

**High CPU/Memory?**
- Check event log size (MAX_EVENTS = 50)
- Verify no infinite loops in discovery loop
- Profile with `node --prof`

## Resources

- **Firmware**: `tesi/v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/`
- **OSC Spec**: http://opensoundcontrol.org/spec-1_0.html
- **Max/Pd v3 monitors**: `tesi/v3/software/{max,pd}/`
- **Hardware**: Waveshare ESP32-S3-AUDIO-Board, ES7210 (mic), ES8311 (codec)
