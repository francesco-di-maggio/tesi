# TESI v3 protocol

What nodes and clients say to each other, one document per binding (a binding is
one way of carrying messages on the wire).

| Binding | Between | Status |
|---|---|---|
| [OSC/UDP](osc-udp.md) | Clients and nodes: discovery, status, commands, events | Implemented by the AudioBoard firmware and the IDE |
| [Peer events over UDP](peer-udp.md) | Node to node | Implemented by the AudioBoard firmware |

The protocol is provisional and changes together with the firmware and its
clients; the OSC/UDP status message reports the protocol version.

## Conformance vectors

[`vectors/`](vectors) holds byte-exact packets that every implementation of a
binding must agree on: which packets a node accepts, which it rejects, and the
exact bytes a client must send. The firmware's validator
(`make -C v3/firmware test`) and the IDE's codec (`npm test` in `v3/ide`) both
check [`vectors/osc-udp.tsv`](vectors/osc-udp.tsv). To add a message, change the
binding document, add vectors, then update the implementations until both tests
pass. A new binding gets its own document and its own vectors file.
