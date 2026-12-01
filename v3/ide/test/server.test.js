import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { spawn } from "node:child_process";
import { once } from "node:events";

async function startServer(t) {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(process.execPath, ["src/server.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await once(child, "exit");
    }
  });
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => { throw new Error("Server exited before starting"); })
  ]);
  return `http://127.0.0.1:${port}`;
}

test("serves every file under public/ at its path and nothing else", async (t) => {
  const url = await startServer(t);
  const page = await fetch(url);
  assert.match(page.headers.get("content-type"), /text\/html/);
  const module = await fetch(`${url}/lib/series.js`);
  assert.equal(module.status, 200);
  assert.match(module.headers.get("content-type"), /text\/javascript/);
  assert.match(await module.text(), /export function splitSegments/);
  assert.equal((await fetch(`${url}/style.css`)).status, 200);
  for (const route of ["/index.html", "/../package.json", "/lib", "/lib/", "/missing.js", "/%2e%2e/package.json"]) {
    assert.equal((await fetch(`${url}${route}`)).status, 404, route);
  }
});

test("event stream sends state, then the interaction backlog", async (t) => {
  const url = await startServer(t);
  const controller = new AbortController();
  t.after(() => controller.abort());
  const response = await fetch(`${url}/api/events`, { signal: controller.signal });
  assert.match(response.headers.get("content-type"), /text\/event-stream/);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (!text.includes("event: interactions")) {
    const { value, done } = await reader.read();
    assert.equal(done, false);
    text += decoder.decode(value);
  }
  assert.match(text, /^data: \{/);
  assert.match(text, /event: interactions\ndata: \[\]/);
});

test("workspace serves locally and rejects cross-origin commands", async (t) => {
  const url = await startServer(t);
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /default-src 'self'/);
  const denied = await fetch(`${url}/api/network`, {
    method: "POST",
    headers: { Origin: "https://example.com", "Content-Type": "application/json" },
    body: "{}"
  });
  assert.equal(denied.status, 403);
  const invalid = await fetch(`${url}/api/network`, {
    method: "POST",
    headers: { Origin: url, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "missing", address: "127.0.0.1" })
  });
  assert.equal(invalid.status, 400);
  const tooLarge = await fetch(`${url}/api/network`, {
    method: "POST",
    headers: { Origin: url, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "é".repeat(2048), address: "127.0.0.1" })
  });
  assert.equal(tooLarge.status, 400);
  assert.match((await tooLarge.json()).error, /Request too large/);

  const partial = http.request(`${url}/api/network`, {
    method: "POST", headers: { Origin: url, "Content-Type": "application/json" }
  });
  const partialResponse = once(partial, "response");
  partial.write("{");
  await new Promise((resolve) => setTimeout(resolve, 50));
  const overlapping = await fetch(`${url}/api/network`, {
    method: "POST",
    headers: { Origin: url, "Content-Type": "application/json" },
    body: "{}"
  });
  assert.equal(overlapping.status, 409);
  partial.end("}");
  const [response] = await partialResponse;
  assert.equal(response.statusCode, 400);
  response.resume();
});
