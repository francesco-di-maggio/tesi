import os from "node:os";

// Tests only: also list the loopback interface, so the IDE can talk to a simulated node on 127.0.0.1.
const allowLoopback = process.env.TESI_ALLOW_LOOPBACK === "1";

function ipv4Number(address) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    throw new Error("Invalid IPv4 address");
  }
  return parts.reduce((value, part) => ((value << 8) | part) >>> 0, 0);
}

export function interfaces() {
  return Object.entries(os.networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses ?? []).filter((entry) => entry.family === "IPv4" && (allowLoopback || !entry.internal)).map((entry) => {
      const broadcastNumber = (ipv4Number(entry.address) | ~ipv4Number(entry.netmask)) >>> 0;
      const computed = [24, 16, 8, 0].map((shift) => (broadcastNumber >>> shift) & 255).join(".");
      return { name, address: entry.address, netmask: entry.netmask, broadcast: entry.internal ? entry.address : computed };
    })
  );
}
