# TESI local workspace

An experimental, optional computer-hosted monitor and controller for the
[AudioBoard node](../firmware/boards/waveshare-esp32-s3-audio-board/README.md).
The nodes continue to interact without it. It does not control Feather nodes.

The workspace is the monitoring and control layer for a possible future
design assistant. An assistant could propose node settings or firmware
changes for review, but is not implemented. Room recording and
proximity-based behaviour require capabilities the current node does not
provide.

## Start

Requires Node.js 20 or later. From this directory:

```sh
npm ci
npm start
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765). Select the computer's
interface connected to the TESI router (for example Ethernet `en4`) and click
Connect. Nodes on that subnet should appear within a few seconds. Select a
node in the list or diagram to control it. Stop the service with Ctrl-C.
Set `PORT` before starting if 8765 is already in use.

The diagram is a manually arranged workspace, not a location estimate or
observed peer topology. Drag nodes or use arrow keys. Positions and optional
labels are stored in this browser, not on the boards; Reset layout clears
saved positions. A subscribed button press briefly highlights its node; it
does not show peer delivery.

Discovery runs every three seconds. A node not seen for ten seconds is marked
as not seen, not definitively offline. Activity records when a node is no
longer seen and when it returns. RSSI is the last node-to-access-point
measurement in dBm, not a distance estimate; it may be stale when the node
is not seen. RTT is a local request/reply
measurement; a timeout may also be caused by packet loss or rate limits.
The Telemetry charts plot RSSI and RTT for every node over a sliding one or
five minute window. A red tick marks an RTT timeout and a break in a line marks
a node not seen. The service keeps about the last 7 minutes of samples in
memory, so a reload of the page keeps the history but stopping the service
clears it.
Button-press subscriptions are renewed automatically; button releases are not
reported. Sound settings are read from the node, while LED color and brightness
cannot currently be read back. Acknowledgements indicate acceptance, not
confirmed sound output. Microphone, battery and recording are not implemented.
Pitch, timbre and volume can be adjusted with sliders or number fields.
Click Set to send a value. Volume is 0–100% of the firmware's digital maximum,
not measured loudness or sound pressure. Read sound settings replaces unsent
sound edits. If a setting is accepted but its refresh fails, the workspace
reports the uncertainty and retains the edit. Show mode restores the LED mode
indicator after setting a manual color.
Trigger peer event plays locally and sends a peer event, like Key1. It requires
node protocol 2; already-flashed protocol 1 nodes need a firmware update.
An acknowledgement does not confirm peer reception or sound.
The workspace listens for OSC replies on UDP port 42104; it can run alongside
the Max/Pd monitor (42102) and Max controls (42103).

## Safety and networking

The HTTP service binds only to `127.0.0.1`, validates the browser origin, and
uses the chosen interface for OSC/UDP. Boards and computer must be on the
same subnet and the access point must permit local broadcasts. OSC is
unauthenticated and unencrypted: use a trusted private network. Do not expose
this service or OSC ports to the internet; remote deployment requires a
separate security design.

Sound output is not calibrated. Keep speakers away from ears and start
quietly. A startup burst has been heard on both test boards and remains
unexplained. Opening this workspace does not restart or reflash a board.

## Test

```sh
npm test
```

The tests simulate an OSC node; they do not replace listening, LED and
physical-button tests on hardware.
