# TESI IDE

An experimental, optional computer-hosted monitor and controller for the
[AudioBoard node](../firmware/boards/waveshare-esp32-s3-audio-board/README.md).
The nodes continue to interact without it. It does not control Feather nodes.

The IDE is the monitoring and control layer for a possible future design
assistant. An assistant could propose node settings or firmware changes for
review, but is not implemented. Room recording and proximity-based behaviour
require capabilities the current node does not provide.

## Start

Requires Node.js 20 or later. From this directory:

```sh
npm ci
npm start
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765). Choose the computer's
interface connected to the TESI router (for example Ethernet `en4`) in the
title bar and click Connect. Nodes on that subnet should appear within a few
seconds. Stop the service with Ctrl-C. Set `PORT` before starting if 8765 is
already in use.

## Workbench

The title bar carries the TESI mark with the part name, the views as tabs, the
network chooser, the command palette, the theme toggle and the shortcut list.

- **Explorer** (left) lists the discovered nodes with status, signal and
  address, and the network in use. Select a node to inspect and control it.
- **Views** (tabs in the title bar):
  - **Map** is a manually arranged layout. Drag nodes or use arrow keys;
    positions and labels are stored in this browser, not on the boards, and
    Reset layout clears them. Arrows show peer events the nodes have reported
    hearing, with a count; a link animates while it is live.
  - **Telemetry** plots RSSI, RTT, free heap and chip temperature for every
    node over a sliding one or five minute window. A red tick marks an RTT
    timeout and a break in a line marks a node not seen. The service keeps
    about the last 7 minutes of samples in memory: a page reload keeps them,
    stopping the service clears them.
  - **Interaction** is a timeline with one lane per node. It marks button
    presses, tones queued for playback and peer events heard, and joins each
    heard peer event to the tone its sender most likely triggered it with. The
    times are when this computer received each report, so delays are
    approximate. A table lists the observed links.
- **Inspector** (right) shows the selected node: a schematic digital twin,
  overview, relationship mode and mute, LED color, sound, health and a local
  label.
- **Activity** (bottom) lists button presses, tones, peer events, command
  results and system notices, with filters and a Clear button.

Drag the dividers between the panes, or focus one and use the arrow keys
(Shift for larger steps, Home and End for the limits). Double-click or press
Enter to restore the default size. Sizes and the chosen view are stored in this
browser.

### Commands and shortcuts

Press Ctrl K (⌘ K on a Mac) to open the command palette. It lists every action:
switch view, change theme, clear data, reset pane sizes, select a node, and for
the selected node play a sound, mute, set the mode, or send a peer event.
Type to filter and press Enter to run.

| Key | Action |
|---|---|
| Ctrl K or ⌘ K | Command palette |
| 1, 2, 3 | Map, Telemetry, Interaction |
| ? | Shortcut list |
| Arrow keys, Home, End | Move between tabs, or through the explorer |
| Esc | Close a dialog |

### Look

The IDE follows the TESI family style: the tokens in `public/tokens.css` are a
copy of `style/v1/tokens.css`, so it runs without internet. Orange marks only
what is on: the connected, current or live item. Light and dark themes follow
the system and can be switched with the title bar button.

## What the readings mean

Discovery runs every three seconds. A node not seen for ten seconds is marked
as not seen, not definitively offline. RSSI is the last node-to-access-point
measurement in dBm, not a distance estimate; it may be stale when the node is
not seen. RTT is a local request/reply measurement; a timeout may also be caused
by packet loss or rate limits.

The digital twin is a schematic, not to scale. It draws the LED colors, mode,
mute state and last tone that the node reports, and animates on reported key
presses and tones. The ring order is assumed clockwise from the top and has not
been checked against the board. Nodes on protocol 2 do not report LED state,
health, tones or peer events, so those parts stay empty for them. A tone event
means a tone was queued for playback: a muted node queues it but does not sound
it. Microphone and battery readings and recording are not implemented, and
button releases are not reported.

Acknowledgements indicate acceptance, not confirmed sound output. Pitch,
timbre and volume apply as you move a slider, and a typed number applies on
Enter. Sliders send at most one request at a time and the last value always
goes through. Mode and mute apply at once. Volume is 0–100% of the firmware's
digital maximum, not measured loudness or sound pressure. Read from node
replaces unsent sound edits. If a setting is accepted but its refresh fails,
the IDE reports the uncertainty and retains the edit.

The LED section is staged: choose a color on the wheel (or type a hex or RGB
value, or use a preset), a target LED and a brightness, then click Set color.
Turn on Live to apply every change as you make it. Show mode indicator
restores the LED mode indicator after setting a manual color. Trigger peer
event plays locally and sends a peer event, like Key1. It requires node
protocol 2, and an acknowledgement does not confirm peer reception or sound.

The IDE listens for OSC replies on UDP port 42104; it can run alongside the
Max/Pd monitor (42102) and Max controls (42103). See the
[protocol](../protocol/README.md) for the messages.

## Safety and networking

The HTTP service binds only to `127.0.0.1`, validates the browser origin, and
uses the chosen interface for OSC/UDP. Boards and computer must be on the
same subnet and the access point must permit local broadcasts. OSC is
unauthenticated and unencrypted: use a trusted private network. Do not expose
this service or OSC ports to the internet; remote deployment requires a
separate security design.

Sound output is not calibrated. Keep speakers away from ears and start
quietly. A startup burst has been heard on both test boards and remains
unexplained. Opening the IDE does not restart or reflash a board.

## Develop

The page is plain ES modules with no build step. `public/lib` holds the logic
that does not touch the DOM and is unit tested. `public/ui` holds one module per
view. The service serves every file under `public/` at its path and reads it on
each request, so a reload picks up frontend edits. Restart the service after
changing `src/` or adding a file.

`public/tokens.css` is copied unchanged from the `style` repository. Change the
shared tokens there, then copy the file again.

## Test

```sh
npm test
```

The tests simulate OSC nodes and run the shared
[protocol vectors](../protocol/README.md#conformance-vectors). A browser test
drives the real page in Chrome against a simulated node. It is skipped when
Chrome or `playwright-core` is missing, and `CHROME_PATH` points it at another
install. None of this replaces listening, LED and physical-button tests on
hardware.
