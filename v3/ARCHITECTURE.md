# TESI v3 architecture

The rules that keep v3 a kit of interchangeable parts: boards, bindings,
clients. Sections say whether something exists or is only direction.

## Parts and dependency rules

| Part | Folder | May depend on |
|---|---|---|
| Portable logic | [`firmware/core`](firmware/core) | Nothing: plain C++ |
| Board | [`firmware/boards/<board>`](firmware/boards) | `core` and that board's hardware libraries |
| Protocol | [`protocol`](protocol/README.md) | Nothing |
| IDE | [`ide`](ide/README.md) | The protocol, over the wire only |
| Examples | [`examples`](examples/README.md) | The protocol, over the wire only |

1. Firmware and clients meet only at the protocol. No client imports firmware code.
2. `core` builds with a plain `c++` and no board headers; `make -C firmware test`
   enforces this by compiling its tests that way.
3. Logic goes in `core` with a host test. Board code stays thin glue to hardware.
4. A protocol change starts in `protocol/` (document and vectors), then the
   implementations follow until both test suites pass.

## Direction (not implemented)

The aim is to mix and match: different boards, transports and behaviors in one
distributed system, monitored and edited from the IDE. OSC over UDP comes first.
Others, such as MIDI (including ESP-NOW-MIDI) and MQTT, would be added as
separate bindings. Choices already made to keep that open:

- Each binding has its own document and conformance vectors.
- Management traffic (discovery, status, commands, acknowledgements) and musical
  data (notes, controllers, sensor streams) are different jobs. MIDI carries the
  second well; short MIDI messages and SysEx without acknowledgements (as
  ESP-NOW-MIDI documents) do not suit the first, which stays on an OSC- or
  MQTT-style binding.
- Not built yet, deliberately. With one board there is no basis for a hardware
  abstraction, so the shared ESP32 services (Wi-Fi, OSC service) stay in the
  board folder until a second board shows what is common.

### Where the next seams are

- **Several transports.** The sketch already consumes a transport-neutral command
  (`OscControl` and `OscResult` in `osc_service.h`) and does the hardware work.
  It carries UDP reply addressing (IP and port), so a second transport needs an
  opaque reply route. Move the command type into `core` then, with `osc_service`
  as one codec. Add host tests for its parsing first: it has none, and boards
  run it.
- **Different nodes.** The status message does not describe what a node has.
  Once nodes differ, it should list capabilities so the IDE can build views per
  node instead of assuming an AudioBoard.

### Before integrating ESP-NOW-MIDI

From its README; check each on TESI hardware.

- It is LGPL-3.0 and TESI is MIT. Decide how to handle that before distributing
  firmware binaries.
- It needs Arduino-ESP32 3.3.0 or later; the AudioBoard build uses 4.0.0.
- Its USB dongle role needs a TinyUSB-capable ESP32-S2/S3 in USB-OTG mode. The
  AudioBoard build uses USB CDC for serial and flashing, so the dongle is
  probably a separate board.
- ESP-NOW shares the radio with Wi-Fi; its behavior alongside the router
  connection is unverified.

### Flashing and generated firmware from the IDE

An idea, not a design. If built, keep these requirements:

- The local server only (it binds to 127.0.0.1 and checks the origin today).
- Generated code targets a small node API. The board layer enforces volume and
  LED limits, so generated code never touches the amplifier directly.
- Explicit confirmation before flashing, and a known-good firmware that can
  always be restored.
- Each iteration is a compile and flash. If research needs faster iteration, a
  layer on the node that runs without reflashing, such as Pd patches, may fit
  better than generated C++.

## Adding things

- **A message:** the binding document, then vectors, then the firmware parser and
  board action, then the IDE's `control()` in `ide/src/protocol.js`.
- **A binding:** `protocol/<name>.md` and `protocol/vectors/<name>.tsv`; the
  codec in `core` if it is portable; the transport in the board layer; an IDE
  bridge only if the browser cannot speak it.
- **A board:** `firmware/boards/<name>/` with its sketch, board-specific code,
  `test/` stubs and README; add its tests to `firmware/Makefile` and list it in
  the [v3 README](README.md).
- **A Max or Pd package:** these live in `examples/` today. Move one to
  `packages/` once it has help patches and package metadata.
