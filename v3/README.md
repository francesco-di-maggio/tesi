# TESI v3

The C++-first generation of TESI, built around the
[Waveshare ESP32-S3-AUDIO-Board](firmware/boards/waveshare-esp32-s3-audio-board/README.md),
where sound runs on the node. It is experimental and does not replace the v2
Feather workflow in the repository root.

| Folder | Contents |
|---|---|
| [`firmware/core/`](firmware/core) | Portable C++ with no board dependencies: peer behavior, synth, OSC packet validation, debouncing. Also an Arduino library (`TesiCore`). |
| [`firmware/boards/`](firmware/boards) | One folder per board: the Arduino sketch and the code tied to that hardware (Wi-Fi, audio, LEDs, OSC service). A new board gets its own folder and reuses `core/`. |
| [`protocol/`](protocol/README.md) | The wire contracts between nodes and clients, one document per binding, with conformance vectors. |
| [`ide/`](ide/README.md) | Local web app that discovers, monitors and controls nodes. |
| [`examples/`](examples/README.md) | Max and Pd patches as example OSC clients. |

How the parts fit, the dependency rules and the intended direction are in
[ARCHITECTURE.md](ARCHITECTURE.md).

## Common tasks

Run from this directory.

```sh
make -C firmware test                  # host-side firmware tests, no hardware
(cd ide && npm ci && npm test)         # IDE tests against a simulated node
(cd ide && npm start)                  # start the IDE
```

Building and flashing a board is described in its README, for example
[the AudioBoard](firmware/boards/waveshare-esp32-s3-audio-board/README.md#build-and-install).
The tests simulate nodes and hardware; they do not replace listening, LED and
physical-button tests on a board.
