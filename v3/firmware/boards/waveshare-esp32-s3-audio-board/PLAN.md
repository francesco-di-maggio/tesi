# TESI AudioBoard: OSC, monitoring and battery plan

Status: early implementation and research proposal. The two-node demo uses a
small private UDP peer-event format plus a separate experimental OSC interface
for discovery, status and selected controls. Its relationship modes were
exercised on two boards.
Keep that demo working while developing this plan; the startup audio burst
remains unexplained. See the [README](README.md) for what works today.

## Direction

Make each node independently useful in a distributed sound system, with Max,
Pure Data and a local web interface as optional ways to observe and shape it.
The computer must not become a required coordinator for nodes to interact.
Keep the sound engine and behavior independent of OSC, so controls can also
come from buttons, sensors or future interfaces.

TESI V2 already has OSC control in [`arduino/tesi/src/osc.cpp`](../../../../arduino/tesi/src/osc.cpp)
and Max/Pd work in this repository. Study their address patterns and workflows
before choosing compatibility or a versioned V3 mapping; do not assume V2
messages already work with V3.

## 1. OSC and a first Max/Pd monitor

OSC monitoring now uses a **separate port** from the current peer-event port.
The implemented subset is documented in the README; the wider capabilities
below remain proposals, not a finalized address contract:

| Capability | Initial behavior |
|---|---|
| Discovery | Request identification; each node responds by unicast with a stable node ID, optional human label, IP, MAC, firmware and protocol versions. Allow manual IP entry where broadcast is blocked. |
| Status | Request current mode, mute, LED state, uptime and connection status. Return explicit unavailable/error states rather than fabricated values. |
| Network health | RSSI and correlated ping/pong are implemented; an RTT display and timeout/loss reporting are still needed. RSSI is to the access point, not distance or peer-to-peer RSSI. |
| Controls | Mute, relationship mode, LED override and basic sound controls are implemented; see the README for bounds and acknowledgement semantics. Broader state queries remain to be designed. |
| Events | Opt-in button-press events are implemented; releases, peer observations and timestamps/sequence numbers remain to be designed. Define the clock and its limits; don't imply clocks are synchronized. |

Use the [OSC 1.0 specification](https://opensoundcontrol.stanford.edu/spec-1_0.html):
document exact addresses, direction, argument types, units, ranges, reply
destination, version and supported features before calling the interface
stable. Decide explicitly whether bundles, timetags and address patterns are
supported; test the implemented subset against real Max and Pd clients. OSC
over UDP can lose, duplicate or reorder packets: use idempotent set commands,
correlated replies, timeouts and explicit refresh; do not equate send success
with application success.

Recommended first vertical slice:

1. List two to four nodes in Max **and** Pd, with IP, MAC, RSSI and age/online
   status; test reconnect, node restart and IP changes. The first patches
   retain last-known rows but do not yet calculate age or online status.
2. Set and query one node's LED and mode; confirm another node is unchanged.
   Define LED ownership so remote colors and local mode indicators do not
   silently overwrite each other.
3. Add a request/reply RTT probe and observe packet timeouts under load. Keep
   telemetry rates bounded and configurable.
4. Verify peer sounds and local controls still work with no monitor connected,
   with Wi-Fi lost, and under OSC traffic. Check audio for dropouts and unsafe
   volume changes.

Initially use a trusted private network. OSC/UDP is not encrypted or
authenticated; avoid exposing control ports to the internet. Bound packet
sizes, validate addresses/types/ranges, rate-limit replies and discovery, and
avoid amplification or executing reboot/update commands from arbitrary
packets. Plan authentication and secure updates separately before remote or
public-network control. Treat MAC addresses and network traces as potentially
identifying research data.

## 2. Local web workspace

Recommend a small **optional computer-hosted** local service: it speaks
OSC/UDP to nodes and offers a browser interface through a local HTTP/WebSocket
API. Browsers cannot directly act as general OSC/UDP sockets; see
[MDN WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket).
Bind the service to localhost by default, validate browser origins and
commands, and don't expose it remotely by accident. Max and Pd remain
independent OSC clients rather than depending on the web service.

Begin with a calm, minimal device list: label, online/last seen, IP, RSSI,
mode, mute and LEDs. Surface unknown/offline states and command failures.
Later explore spatial layouts, relationships, mappings, presets and timelines;
make the system's behavior legible without implying that network measurements
are physical location.

The existing [`site/`](../../../../site/) is an Astro documentation website, not a live
node controller. Keep it as the public toolkit/research documentation for now;
the local workspace can complement it. Decide later whether to integrate their
presentation or replace anything, after prototyping and preserving existing
content and links. No framework or new repository is required yet.

## 3. Battery voltage: evidence and safe validation

**Not yet supported in V3; do not modify hardware based only on this note.**

* Waveshare's support screenshot provided by the researcher shows specific
  R78 and R53 resistor positions. Support says BAT_ADC connects to GPIO6, with
  a 200kΩ/100kΩ divider and a 3× conversion from ADC voltage to battery voltage.
  The email date and exact board revision were not provided.
* The published [board schematic, stored in void at b2df213](https://github.com/francesco-di-maggio/void/blob/b2df213a95632c46caeb7234823c099c601876be/audioboard/resources/ESP32-S3-AUDIO-Board-Schematics.pdf)
  independently shows R2=200kΩ and R11=100kΩ around BAT_ADC: nominally 1/3.
  Its divider is connected through R43 to BAT_OUT; R1 to BAT is marked NC.
  R78 selects the BAT_ADC/GPIO6 path; R53 is associated with camera HREF and
  GPIO1. The screenshot's physical selector positions need checking against
  the exact board revision and fitted components.
* An [older BatteryMonitor experiment](https://github.com/francesco-di-maggio/void/blob/b2df213a95632c46caeb7234823c099c601876be/audioboard/espdlib/BatteryMonitor/BatteryMonitor.ino)
  claims a 12× ratio from R4/R7. That interpretation is inconsistent with the
  schematic's BAT_ADC divider; do **not** rely on its voltage or percentage.
  The inspected ESPd BSP used 2×, also inconsistent with this schematic.
  Neither alternative has been validated against these physical boards.
* GPIO6 is also brought out on the LCD/header, so reserve it for battery
  sensing when enabled. The effect of the R53/R78 arrangement on camera use
  needs confirmation. BAT_OUT and battery-terminal voltage may differ with
  switch, USB and charging conditions; do not assume they are interchangeable.

Before any soldering, inspect the actual board and obtain the revision and
clear photos of both selectors. Confirm the exact modification and camera
trade-off with Waveshare if uncertain. Disconnect USB and battery before any
hardware work; use appropriate ESD and LiPo precautions and avoid shorting
the cell. Only proceed with the user's approval and suitable equipment.

After confirming the circuit, compare a multimeter reading at the battery
terminals with BAT_OUT and the calibrated GPIO6 ADC voltage under documented
conditions (battery power, switch position and USB/charging state). Use the
appropriate ADC attenuation for the expected input, take repeated samples,
and compare at more than one known battery voltage if practical. Arduino's
[`analogReadMilliVolts`](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html)
returns calibrated millivolts; calibration and divider tolerances still
require measurement. Record board revision, resistor values, sample method,
measurement uncertainty and results. Do not connect a battery directly to
GPIO6.

Initially expose measured voltage with a validity/status flag only after
validation. Battery percentage, charging state and remaining runtime require
additional evidence: voltage changes with load and charging, and voltage alone
is not a reliable fuel gauge. Treat absent/unmodified hardware as unavailable,
not as an empty battery. Revisit energy cost of the divider and reporting rate.

## 4. Research and next decisions

Record firmware and protocol versions, topology, router settings, node modes,
placement, message rates, sound settings, timing definitions and observation
conditions for each study. Measure delivery/loss and latency separately from
perceived sound and participant experience. Record failures as well as
successful demonstrations; avoid claims of emergence or spatial inference
without suitable observations. Keep personally identifying network data out
of public research records.

Open design decisions: V2 OSC compatibility, identity and naming, discovery
method and ports, LED ownership, subscription model and rate limits, secure
pairing, and whether presets persist locally or on the computer. Choose these
through small experiments with Max/Pd and actual 2–4-node use, rather than
freezing a large API prematurely.

## 5. Toward a general sounding node

Keep one approachable Arduino sketch with focused modules underneath. Develop
the current node rather than a separate all-in-one diagnostic firmware:

1. Exercise the bounded LED, button-event and correlated ping interface with
   Max and Pd, including disconnects and subscription expiry. The requester
   still needs an RTT display.
2. Evaluate the initial bounded three-harmonic synthesizer and its pitch,
   timbre and level controls. Compare approaches by listening, CPU load and
   expressiveness before choosing a longer-term engine. Keep relationship
   behaviors independent of sound generation.
3. Investigate microphone input and level metering, then explicitly armed
   recording/playback if useful. Define buffer duration and memory limits,
   sample rate, dB reference and calibration before reporting levels.
   Consider acoustic feedback, speaker/mic isolation and safe output limits.
   Microphone capture and streaming should be explicit and off by default;
   make recording state visible and handle stored audio as sensitive data.
   The separate [mic test](https://github.com/francesco-di-maggio/void/blob/6088df4/audioboard/DEVELOPMENT.md#es7210-mic-input---working-real-mclk-required)
   used 16 kHz input only. An earlier ESPdLib real-MCLK experiment was
   abandoned after sensitivity to concurrent I2C and serial activity; that
   does not establish how this C++ firmware will behave. Validate the shared
   clock and simultaneous input/output on hardware before integrating capture.
4. Test parameter changes, monitoring and recording under network load without
   blocking the audio task or interrupting autonomous node behavior.

[Clessidra](https://github.com/francesco-di-maggio/clessidra) is a useful
reference for separating audio core, hardware and UI, and for measuring
audio CPU load. Its Daisy-specific implementation should not be assumed to
transfer directly to the ESP32.
