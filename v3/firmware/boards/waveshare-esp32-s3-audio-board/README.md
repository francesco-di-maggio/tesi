# TESI AudioBoard Node

Early C++ experiment for the Waveshare ESP32-S3-AUDIO-Board. The same firmware
runs on each node: Key1 plays a short local sound and sends an event to other
nodes on the local network; Key2 toggles local mute. Key3 changes how this node
responds to other nodes. Nodes work locally without Wi-Fi. An experimental
OSC interface can monitor and control individual nodes on a private network.

See the [audio-board plan](PLAN.md) for proposed OSC, monitoring, web and battery work.

## Firmware modules

The sketch connects local buttons, peer events and OSC commands. `network`
handles Wi-Fi and peer UDP events; `osc_service` handles OSC over a separate
UDP port. `led` controls the ring and `audio` owns the I2S output task. These
four are specific to this board and live in `tesi-node/src`.

The portable logic lives in the [`core`](../../core) library: `behavior`
defines peer relationships, `synth` generates the waveform, `osc_packet` checks
incoming packet bounds and format, and `debounce` filters button presses. The
[protocol](../../../protocol/README.md) describes the messages.

## Relationships

Each node has its own mode, shown by dim white LEDs on the back of the board
and reset to Echo on boot:

| LEDs | Mode | Response to another node |
|---|---|---|
| 1 | Echo | Play the same higher tone after a short delay. |
| 2 | Accumulate | Play a higher tone whose pitch rises with recent peer events and returns to its starting pitch after four seconds without events. |
| 3 | Independent | Ignore peer events. |

Key1 still plays locally and sends an event in every mode. Responses are not
retransmitted, so they cannot trigger a feedback loop. Modes are local to each
node and are not saved across restarts.

## Safety

The firmware generates digital silence until an event and uses a low fixed
digital level and codec volume. This does not guarantee acoustic silence.
Actual loudness depends on the speaker and enclosure. Keep speakers away from
ears and test gradually. A startup burst has been heard on both test boards;
its cause remains unconfirmed. Low-level crackling has also been reported;
its source and relationship to the startup burst are unknown. Separate
[AudioBoard isolation tests](https://github.com/francesco-di-maggio/void/blob/6088df4/audioboard/DEVELOPMENT.md#startup-pop-noise---ns4150b-ctrl-pin-transient)
observed an amplifier-enable transient without codec initialization. It is
not yet established whether that transient explains the burst in this demo.

## Build and Install

The initial build uses Arduino-ESP32 4.0.0, Arduino CLI 1.6.0 and the ESP32S3
Dev Module. Install `AudioBoard` and `es8311` from
[void at revision b2df213](https://github.com/francesco-di-maggio/void/tree/b2df213a95632c46caeb7234823c099c601876be/audioboard/libraries),
TCA9555 0.4.4, Adafruit NeoPixel 1.15.6 and CNMAT OSC 4.0.0.
`AudioBoard`'s current library metadata also lists ESPdLib,
although its source does not use it.

Board options: QIO 120 MHz, 16 MB flash, OPI PSRAM, USB CDC On Boot enabled.
From the TESI repository:

```sh
arduino-cli compile --library v3/firmware/core --fqbn esp32:esp32:esp32s3:FlashMode=qio120,FlashSize=16M,PSRAM=opi,CDCOnBoot=cdc v3/firmware/boards/waveshare-esp32-s3-audio-board/tesi-node
arduino-cli upload -p YOUR_PORT --fqbn esp32:esp32:esp32s3:FlashMode=qio120,FlashSize=16M,PSRAM=opi,CDCOnBoot=cdc v3/firmware/boards/waveshare-esp32-s3-audio-board/tesi-node
```

`--library` adds the portable `TesiCore` library from `v3/firmware/core`. In the
Arduino IDE, copy or symlink that folder into the sketchbook's `libraries`
folder instead.

Upload replaces the existing firmware. This sketch does not implement OTA.

To enable networking, copy `tesi-node/secrets.template.h` to
`tesi-node/secrets.h`, enter the same Wi-Fi credentials on both nodes,
and rebuild and upload. `secrets.h` is ignored by Git. Without it, the sketch
builds and runs in local-only mode.
Credentials are embedded in the resulting firmware binary; do not share it.

Nodes exchange unauthenticated UDP broadcasts on port 42100. Use a trusted,
private network; some access points block broadcasts or isolate clients. These
messages are not encrypted. There is no internet control or retransmission yet.

## Protocol and clients

Nodes speak the [TESI v3 protocol](../../../protocol/README.md): OSC over UDP
port 42101 for monitoring and control, and a separate broadcast on port 42100
for peer events. The [web IDE](../../../ide/README.md) discovers and controls
nodes without requiring Max or Pd; the
[Max and Pd examples](../../../examples/README.md) send the same messages from
patches.

## Verify

Open each board's serial monitor at 115200 baud. Press Key1 on either board:
it should sound locally and the other should play a higher tone after a short
delay. Change the receiving board to Independent and confirm it no longer
responds; in Accumulate, press Key1 repeatedly on the sending board and listen
for pitch changes. Key2 silences that board until pressed again. Disconnect
Wi-Fi to check that local sound continues. Test loudness gradually; no specific
sound pressure level is claimed.

The firmware logic can also be checked without hardware. From `v3/firmware`:

```sh
make test
```

This builds and runs the portable `core` tests and this board's tests, which
use stub headers in place of the Arduino, Wi-Fi, I2S and LED libraries.
