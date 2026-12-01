# TESI V3

Early C++ experiment for the Waveshare ESP32-S3-AUDIO-Board. The same firmware
runs on each node: Key1 plays a short local sound and sends an event to other
nodes on the local network; Key2 toggles local mute. Key3 changes how this node
responds to other nodes. Nodes work locally without Wi-Fi.

See the [V3 plan](PLAN.md) for proposed OSC, monitoring, web and battery work.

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

The firmware starts silent and uses a low fixed digital level and codec volume.
Actual loudness depends on the speaker and enclosure. Keep speakers away from
ears and test gradually. A startup burst has been heard on both test boards;
its cause remains unconfirmed.

## Build and Install

The initial build uses Arduino-ESP32 4.0.0, Arduino CLI 1.6.0 and the ESP32S3
Dev Module. Install `AudioBoard` and `es8311` from
[void at revision b2df213](https://github.com/francesco-di-maggio/void/tree/b2df213a95632c46caeb7234823c099c601876be/audioboard/libraries),
TCA9555 0.4.4, and Adafruit NeoPixel 1.15.6. `AudioBoard`'s current library metadata also lists ESPdLib,
although its source does not use it.

Board options: QIO 120 MHz, 16 MB flash, OPI PSRAM, USB CDC On Boot enabled.
From the TESI repository:

```sh
arduino-cli compile --fqbn esp32:esp32:esp32s3:FlashMode=qio120,FlashSize=16M,PSRAM=opi,CDCOnBoot=cdc v3/firmware/tesi-node
arduino-cli upload -p YOUR_PORT --fqbn esp32:esp32:esp32s3:FlashMode=qio120,FlashSize=16M,PSRAM=opi,CDCOnBoot=cdc v3/firmware/tesi-node
```

Upload replaces the existing firmware. This sketch does not implement OTA.

To enable networking, copy `firmware/tesi-node/secrets.template.h` to
`firmware/tesi-node/secrets.h`, enter the same Wi-Fi credentials on both nodes,
and rebuild and upload. `secrets.h` is ignored by Git. Without it, the sketch
builds and runs in local-only mode.
Credentials are embedded in the resulting firmware binary; do not share it.

Nodes exchange unauthenticated UDP broadcasts on port 42100. Use a trusted,
private network; some access points block broadcasts or isolate clients. These
messages are not encrypted. There is no internet control, discovery interface,
or retransmission yet.

## Verify

Open each board's serial monitor at 115200 baud. Press Key1 on either board:
it should sound locally and the other should play a higher tone after a short
delay. Change the receiving board to Independent and confirm it no longer
responds; in Accumulate, press Key1 repeatedly on the sending board and listen
for pitch changes. Key2 silences that board until pressed again. Disconnect
Wi-Fi to check that local sound continues. Test loudness gradually; no specific
sound pressure level is claimed.

The behavior rules can also be checked without hardware:

```sh
c++ -std=c++11 v3/tests/behavior_test.cpp v3/firmware/tesi-node/src/behavior.cpp -o /tmp/tesi-behavior-test && /tmp/tesi-behavior-test
```
