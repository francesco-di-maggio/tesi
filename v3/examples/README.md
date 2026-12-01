# TESI v3 examples

Max and Pd patches that talk to nodes using the [TESI v3 protocol](../protocol/README.md).
They are examples of an OSC client, not the way to monitor or control nodes: the
[IDE](../ide/README.md) does that without Max or Pd.

## Monitor

Open either [`max/tesi-v3-monitor.maxpat`](max/tesi-v3-monitor.maxpat) or
[`pd/tesi-v3-monitor.pd`](pd/tesi-v3-monitor.pd), not both at once: both listen
on local UDP port **42102**. Connect the computer to the same network as the
nodes, enable polling and open the node list (`coll` in Max, `text define` in
Pd). The patches initially target `192.168.8.255`, the TESI test network's
broadcast address. Edit the host/connect message for another subnet or a
specific node's IP, then send it. Some networks block broadcasts.

Each list row is the last reply from a node, keyed by its MAC address. Rows do
not expire: use Clear and poll again for a fresh scan. The Max/Pd consoles also
print each reply.

## Controls

The basic [`max/tesi-v3-controls.maxpat`](max/tesi-v3-controls.maxpat) contains
editable examples. Replace the two placeholder messages with MACs from the
monitor: unlock the patch, edit the MACs, lock it and click one to select the
target. Then click a command; `$1` is a placeholder for the selected MAC. It
receives on port **42103** and can run alongside the monitor. In Pd, use
`oscformat` with the same addresses and explicit argument types.
