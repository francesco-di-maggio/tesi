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
UDP port, with `osc_packet` checking incoming packet bounds and format.
`behavior` defines peer relationships, `led` controls the ring, `synth`
generates the waveform, and `audio` owns the I2S output task.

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
arduino-cli compile --fqbn esp32:esp32:esp32s3:FlashMode=qio120,FlashSize=16M,PSRAM=opi,CDCOnBoot=cdc v3/firmware/waveshare-esp32-s3-audio-board/tesi-node
arduino-cli upload -p YOUR_PORT --fqbn esp32:esp32:esp32s3:FlashMode=qio120,FlashSize=16M,PSRAM=opi,CDCOnBoot=cdc v3/firmware/waveshare-esp32-s3-audio-board/tesi-node
```

Upload replaces the existing firmware. This sketch does not implement OTA.

To enable networking, copy `tesi-node/secrets.template.h` to
`tesi-node/secrets.h`, enter the same Wi-Fi credentials on both nodes,
and rebuild and upload. `secrets.h` is ignored by Git. Without it, the sketch
builds and runs in local-only mode.
Credentials are embedded in the resulting firmware binary; do not share it.

Nodes exchange unauthenticated UDP broadcasts on port 42100. Use a trusted,
private network; some access points block broadcasts or isolate clients. These
messages are not encrypted. There is no internet control or retransmission yet.

## OSC monitor

The optional [local web workspace](../../software/ide/README.md) discovers and
controls nodes without requiring Max or Pd.

The OSC interface uses UDP port **42101**, independently of peer
events. Open either [`tesi-v3-monitor.maxpat`](../../software/max/tesi-v3-monitor.maxpat)
or [`tesi-v3-monitor.pd`](../../software/pd/tesi-v3-monitor.pd), not both at once:
both listen on local UDP port **42102**. Connect the computer to the same
network as the nodes, enable polling and open the node list (`coll` in Max,
`text define` in Pd). The patches initially target `192.168.8.255`, the TESI
test network's broadcast address. Edit the host/connect message for another
subnet or a specific node's IP, then send it. Some networks block broadcasts.

Each list row is the last reply from a node, keyed by its MAC address. Rows do
not expire: use Clear and poll again for a fresh scan. The Max/Pd consoles
also print each reply. A missing reply can mean loss, disconnection, a blocked
port or a different subnet; it does not prove a node is offline.

This is a deliberately small, provisional OSC 1.0 subset, not V2-compatible:

| Direction | Address and types | Meaning |
|---|---|---|
| Client → node | `/tesi/v3/discover` `i` | Reply UDP port, 1024–65535. Send to port 42101; nodes reply to the requester's IP on that port. |
| Node → client | `/tesi/v3/status` `sssiiiii` | MAC/node ID, IP, firmware label, protocol version, Wi-Fi RSSI in dBm, mode, mute, uptime in seconds. Mode: 0 Echo, 1 Accumulate, 2 Independent. Mute: 0 off, 1 on. |
| Client → node | `/tesi/v3/ping` `ii` | Reply port and client-chosen sequence number. |
| Node → client | `/tesi/v3/pong` `si` | MAC and sequence. Measure RTT at the requester using a monotonic clock; a missing reply is a timeout. |

Packets must contain exactly one OSC message, up to 128 bytes and eight
arguments, with the specified types; bundles, wildcard dispatch and extra
arguments are not supported. Discovery and ping share a rate limit of one
reply per 200 ms per node; repeated requests may be dropped. RSSI describes the
node's link to its access point, not its distance from another node. Mode and
mute report the node's local state. The LED count currently indicates mode.
Use only a trusted private network: OSC is unauthenticated and unencrypted.

### OSC control

The basic [`tesi-v3-controls.maxpat`](../../software/max/tesi-v3-controls.maxpat)
contains editable examples. Replace the two placeholder messages with MACs
from the monitor: unlock the patch, edit the MACs,
lock it and click one to select the target. Then click a command. It receives
on port 42103 and can run alongside the monitor. In Pd, use `oscformat` with
the same addresses and explicit argument types.

Every command below starts with `sii`: target MAC string, reply port and
client-chosen request ID. The node only acts on its own MAC, even when a
command is broadcast. It replies to the requester's IP and chosen port with
`/tesi/v3/ack` `sii`: MAC, request ID, result (0 accepted, 1 invalid value,
2 unavailable). An audio command is accepted when queued, not when sound is
confirmed. UDP delivery is not guaranteed. Commands are limited to one every
20 ms per node; clients should handle timeouts rather than assume success.
After an I2S write failure stops the audio task, commands that need the audio
queue report unavailable until the node is restarted. An earlier accepted
command does not guarantee that the audio task completed it.

For example, `/tesi/v3/mode/set <MAC> 42103 1 1` selects Accumulate:
`<MAC>` identifies the target, `42103` is the Max reply port, the first `1`
is the request ID, and the final `1` is the mode. In the Max example, `$1`
is a placeholder for the selected MAC. The web workspace uses its own reply
port. `/v3` is this prototype's OSC namespace, not an OSC requirement; removing
it requires coordinated changes to the firmware and its clients.

| Address | Full types | Additional arguments |
|---|---|---|
| `/tesi/v3/mute/set` | `siii` | 0 unmute, 1 mute. |
| `/tesi/v3/mode/set` | `siii` | 0 Echo, 1 Accumulate, 2 Independent. |
| `/tesi/v3/led/set` | `siiiiiii` | Index 0–6, or -1 for all; red, green, blue 0–255; global brightness 0–32. |
| `/tesi/v3/led/follow` | `sii` | Restore the local mode indicator. |
| `/tesi/v3/sound/pitch` | `siif` | Local pitch in Hz, 80.0–2000.0. |
| `/tesi/v3/sound/timbre` | `siif` | Harmonic mix, 0.0–1.0. |
| `/tesi/v3/sound/level` | `siif` | Digital level relative to the existing low maximum, 0.0–1.0. |
| `/tesi/v3/sound/trigger` | `sii` | Play the local pitch without sending a peer event; respects mute. |
| `/tesi/v3/peer/trigger` | `sii` | Play the local pitch and send a peer event, as Key1 does (protocol 2). |
| `/tesi/v3/sound/get` | `sii` | Also returns `/tesi/v3/sound` `sifff`: MAC, request ID, pitch, timbre and level. |
| `/tesi/v3/events/subscribe` | `siii` | 1 subscribes or renews; 0 unsubscribes. |

Use OSC floats for pitch, timbre and level (for example `0.5`, not `0`).
Manual LED control overrides mode indication until `led/follow`; changing mode
still affects behavior while the indicator is overridden. Brightness applies
to the whole ring. Sound parameters and LED state reset on reboot. Timbre and
level are smoothed in the audio task; the normalized three-harmonic synth
does not exceed the previous fixed digital peak. Actual speaker loudness is
not calibrated. Peer responses retain their relationship-mode pitches.
Muting or retriggering an active tone fades it out over approximately 20 ms before
stopping or starting the latest requested tone. This reduces abrupt digital
transitions; it does not establish the cause of the reported crackling.
For a peer trigger, an unavailable acknowledgement can follow local playback
if the peer broadcast fails. A successful acknowledgement does not confirm
that peers received or played the event.

An event subscription lasts 30 seconds and is cleared on disconnect; renew it
before expiry. Each node supports up to four requester-IP/port pairs. Accepted
button presses produce `/tesi/v3/button` `si`: MAC and button number 1–3.
Release events and microphone monitoring/recording are not implemented.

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
c++ -std=c++11 v3/tests/audio-board/behavior_test.cpp v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/src/behavior.cpp -o /tmp/tesi-behavior-test && /tmp/tesi-behavior-test
c++ -std=c++11 v3/tests/audio-board/osc_packet_test.cpp v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/src/osc_packet.cpp -o /tmp/tesi-osc-test && /tmp/tesi-osc-test
c++ -std=c++11 v3/tests/audio-board/synth_test.cpp v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/src/synth.cpp -o /tmp/tesi-synth-test && /tmp/tesi-synth-test
c++ -std=c++11 -I v3/tests/audio-board/stubs v3/tests/audio-board/led_test.cpp v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/src/led.cpp -o /tmp/tesi-led-test && /tmp/tesi-led-test
c++ -std=c++11 v3/tests/audio-board/debounce_test.cpp -o /tmp/tesi-debounce-test && /tmp/tesi-debounce-test
c++ -std=c++17 -I v3/tests/audio-board/audio-stubs v3/tests/audio-board/audio_test.cpp v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/src/audio.cpp v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/src/synth.cpp -o /tmp/tesi-audio-test && /tmp/tesi-audio-test
c++ -std=c++17 -I v3/tests/audio-board/network-stubs v3/tests/audio-board/network_test.cpp v3/firmware/waveshare-esp32-s3-audio-board/tesi-node/src/network.cpp -o /tmp/tesi-network-test && /tmp/tesi-network-test
```
