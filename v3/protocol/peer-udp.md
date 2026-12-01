# Peer events over UDP

How one node tells the others that something happened, for example a Key1
press. It is a separate binding from [OSC/UDP](osc-udp.md): the payload is plain
ASCII, not OSC, and clients do not use it.

A peer event is a 23-byte payload: `TESI1 ` followed by the sender's MAC as
`AA:BB:CC:DD:EE:FF`. It is broadcast to UDP port 42100 on the local subnet.

A receiver ignores events from its own MAC, from senders outside its local
subnet, and with a malformed MAC or length. Responses to an event are not
retransmitted, so they cannot trigger a feedback loop.

Messages are unauthenticated and unencrypted, and there is no retransmission.
Some access points block broadcasts or isolate clients.
