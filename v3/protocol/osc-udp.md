# OSC/UDP binding

How clients talk to nodes: the [IDE](../ide/README.md), the
[Max and Pd examples](../examples/README.md), or anything else that can send
UDP. It is board-independent; the [AudioBoard firmware](../firmware/boards/waveshare-esp32-s3-audio-board/README.md)
is the only implementation so far. Byte-exact examples that firmware and IDE
both check are in [`vectors/osc-udp.tsv`](vectors/osc-udp.tsv).

This is a deliberately small, provisional OSC 1.0 subset, not V2-compatible.
`/v3` is this prototype's OSC namespace, not an OSC requirement; removing it
requires coordinated changes to the firmware and its clients. The status message
reports the protocol version (currently 3). `peer/trigger` requires version 2;
`led/get`, `health/get` and the messages under
[State and events](#state-and-events-protocol-3) require version 3.

OSC is unauthenticated and unencrypted. Use only a trusted private network.

## Transport

| Port (UDP) | Used by | Purpose |
|---|---|---|
| 42100 | Node ↔ node | Peer events, a separate binding: see [peer-udp.md](peer-udp.md). |
| 42101 | Client → node | OSC requests. May be sent to a node's IP or the subnet broadcast address. |
| client's choice, 1024–65535 | Node → client | OSC replies. Each request names the reply port; the node replies to the requester's IP. The examples use 42102 (Max/Pd monitor) and 42103 (Max controls); the IDE uses 42104. |

Some access points block broadcasts or isolate clients.

## OSC packets

Packets must contain exactly one OSC message, up to 128 bytes and eight
arguments, with the specified types; bundles, wildcard dispatch and extra
arguments are not supported. Discovery and ping share a rate limit of one reply
per 200 ms per node; repeated requests may be dropped.

## Discovery and status

| Direction | Address and types | Meaning |
|---|---|---|
| Client → node | `/tesi/v3/discover` `i` | Reply UDP port, 1024–65535. Send to port 42101; nodes reply to the requester's IP on that port. |
| Node → client | `/tesi/v3/status` `sssiiiii` | MAC/node ID, IP, firmware label, protocol version, Wi-Fi RSSI in dBm, mode, mute, uptime in seconds. Mode: 0 Echo, 1 Accumulate, 2 Independent. Mute: 0 off, 1 on. |
| Client → node | `/tesi/v3/ping` `ii` | Reply port and client-chosen sequence number. |
| Node → client | `/tesi/v3/pong` `si` | MAC and sequence. Measure RTT at the requester using a monotonic clock; a missing reply is a timeout. |

RSSI describes the node's link to its access point, not its distance from
another node. Mode and mute report the node's local state. The LED count
currently indicates mode. A missing reply can mean loss, disconnection, a
blocked port or a different subnet; it does not prove a node is offline.

## Commands

Every command below starts with `sii`: target MAC string, reply port and
client-chosen request ID. The node only acts on its own MAC, even when a command
is broadcast. It replies to the requester's IP and chosen port with
`/tesi/v3/ack` `sii`: MAC, request ID, result (0 accepted, 1 invalid value,
2 unavailable). An audio command is accepted when queued, not when sound is
confirmed. UDP delivery is not guaranteed. Commands are limited to one every
20 ms per node; clients should handle timeouts rather than assume success.
After an I2S write failure stops the audio task, commands that need the audio
queue report unavailable until the node is restarted. An earlier accepted
command does not guarantee that the audio task completed it.

For example, `/tesi/v3/mode/set <MAC> 42103 1 1` selects Accumulate: `<MAC>`
identifies the target, `42103` is the reply port, the first `1` is the request
ID, and the final `1` is the mode.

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
| `/tesi/v3/led/get` | `sii` | Also sends `/tesi/v3/led` to the requester (protocol 3). |
| `/tesi/v3/health/get` | `sii` | Also sends `/tesi/v3/health` to the requester (protocol 3). |
| `/tesi/v3/events/subscribe` | `siii` | 1 subscribes or renews; 0 unsubscribes. |

Use OSC floats for pitch, timbre and level (for example `0.5`, not `0`).
Manual LED control overrides mode indication until `led/follow`; changing mode
still affects behavior while the indicator is overridden. Brightness applies to
the whole ring. Sound parameters and LED state reset on reboot. Timbre and level
are smoothed in the audio task; the normalized three-harmonic synth does not
exceed the previous fixed digital peak. Actual speaker loudness is not
calibrated. Peer responses retain their relationship-mode pitches. Muting or
retriggering an active tone fades it out over approximately 20 ms before
stopping or starting the latest requested tone. This reduces abrupt digital
transitions; it does not establish the cause of the reported crackling. For a
peer trigger, an unavailable acknowledgement can follow local playback if the
peer broadcast fails. A successful acknowledgement does not confirm that peers
received or played the event.

## Events

An event subscription lasts 30 seconds and is cleared on disconnect; renew it
before expiry. Each node supports up to four requester-IP/port pairs. Accepted
button presses produce `/tesi/v3/button` `si`: MAC and button number 1–3.
Release events and microphone monitoring/recording are not implemented.

## State and events (protocol 3)

Nodes with protocol 3 send these messages. Each row says when and to whom.
The event messages (`led`, `play`, `peer`) go to event subscribers.

| Address | Types | Meaning |
|---|---|---|
| `/tesi/v3/led` | `siis` | MAC, manual (0 the LEDs show the mode indicator, 1 a manual color is set), global brightness 0–32, and the colors of LEDs 0–6 as 42 lowercase hex digits (`rrggbb` each). Sent to subscribers whenever the LED state changes, and to the requester of `led/get`. |
| `/tesi/v3/health` | `siiif` | MAC, free heap in bytes, lowest free heap since boot in bytes, Wi-Fi channel, chip temperature in °C. The temperature is the chip's internal sensor, not ambient. Sent only to the requester of `health/get`. |
| `/tesi/v3/play` | `sfii` | MAC, frequency in Hz, source (0 button, 1 peer response, 2 command), muted (0 or 1). Sent when a tone is queued for playback. A muted node queues the tone but does not sound it, and a peer response sounds after a short delay. |
| `/tesi/v3/peer` | `ss` | MAC, sender MAC. Sent when the node accepts a [peer event](peer-udp.md), before any response. |
