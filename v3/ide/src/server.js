import http from "node:http";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Bridge } from "./bridge.js";
import { interfaces } from "./network.js";

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

const port = Number(process.env.PORT ?? 8765);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PORT must be between 1024 and 65535");

// Every HTML, JS, CSS and SVG file under public/ is served at its relative path. The route list is
// fixed at startup, so only these exact files are reachable; contents are read per request.
const publicRoot = fileURLToPath(new URL("../public/", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml"
};
const names = (await readdir(publicRoot, { recursive: true }))
  .filter((name) => types[path.extname(name)] && !name.split(path.sep).some((part) => part.startsWith(".")));
const files = new Map(names.map((name) => [
  name === "index.html" ? "/" : `/${name.split(path.sep).join("/")}`,
  { path: path.join(publicRoot, name), type: types[path.extname(name)] }
]));

const bridge = new Bridge();
const clients = new Set();
let connecting = false;

function state() {
  return { ...bridge.snapshot(), interfaces: interfaces(), version };
}

const PUBLISH_INTERVAL_MS = 200;
let publishTimer = null;

// Coalesces bursts of updates into at most one state push per interval.
function publish() {
  if (publishTimer) return;
  publishTimer = setTimeout(() => {
    publishTimer = null;
    const message = `data: ${JSON.stringify(state())}\n\n`;
    for (const client of clients) client.write(message);
  }, PUBLISH_INTERVAL_MS);
}
bridge.on("update", publish);
bridge.on("interaction", (interaction) => {
  const message = `event: interaction\ndata: ${JSON.stringify(interaction)}\n\n`;
  for (const client of clients) client.write(message);
});
// Replaces the interaction list on every page, used when it is cleared.
bridge.on("interactions", (interactions) => {
  const message = `event: interactions\ndata: ${JSON.stringify(interactions)}\n\n`;
  for (const client of clients) client.write(message);
});

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

async function body(request) {
  if (!request.headers["content-type"]?.startsWith("application/json")) throw new Error("Expected JSON");
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= 4096) chunks.push(chunk);
  }
  if (length > 4096) throw new Error("Request too large");
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = http.createServer(async (request, response) => {
  const host = request.headers.host;
  const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!allowedHosts.includes(host) ||
      (request.headers.origin && request.headers.origin !== `http://${host}`) ||
      (request.method === "POST" && request.headers.origin !== `http://${host}`)) {
    json(response, 403, { error: "Local origin required" });
    return;
  }
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  const pathname = new URL(request.url, `http://${host}`).pathname;
  if (request.method === "GET" && files.has(pathname)) {
    const file = files.get(pathname);
    try {
      const body = await readFile(file.path);
      response.writeHead(200, { "Content-Type": file.type, "Cache-Control": "no-store" });
      response.end(body);
    } catch (error) {
      json(response, 500, { error: `Could not read ${pathname}` });
    }
    return;
  }
  if (request.method === "GET" && pathname === "/api/events") {
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive"
    });
    clients.add(response);
    response.write(`data: ${JSON.stringify(state())}\n\n`);
    response.write(`event: interactions\ndata: ${JSON.stringify(bridge.interactions)}\n\n`);
    request.on("close", () => clients.delete(response));
    return;
  }
  if (request.method === "POST" && pathname === "/api/network") {
    if (connecting) return json(response, 409, { error: "Network connection already in progress" });
    connecting = true;
    try {
      const input = await body(request);
      const network = interfaces().find((entry) => entry.name === input.name && entry.address === input.address);
      if (!network) return json(response, 400, { error: "Network interface is no longer available" });
      await bridge.connect(network);
      json(response, 200, { ok: true });
    } catch (error) {
      json(response, 400, { error: error.message });
    } finally {
      connecting = false;
    }
    return;
  }
  if (request.method === "POST" && pathname === "/api/command") {
    try {
      const input = await body(request);
      if (typeof input.mac !== "string" || typeof input.command !== "string") {
        return json(response, 400, { error: "Select a node and command" });
      }
      await bridge.command(input.mac, input.command, input.value);
      bridge.log(`${input.mac}: ${input.command} accepted`, { kind: "command", mac: input.mac });
      let warning;
      // Live edits send refresh: false for intermediate values and ask for it once, with the last one.
      if (["pitch", "timbre", "level"].includes(input.command) && input.refresh !== false) {
        try {
          await bridge.command(input.mac, "sound-get");
        } catch (error) {
          warning = `Accepted, but sound state could not be refreshed: ${error.message}`;
          bridge.log(`Sound state unavailable: ${error.message}`, { kind: "system", mac: input.mac });
        }
      }
      json(response, 200, { ok: true, ...(warning && { warning }) });
    } catch (error) {
      json(response, 400, { error: error.message });
    }
    return;
  }
  if (request.method === "POST" && pathname === "/api/clear") {
    try {
      bridge.clear((await body(request)).scope);
      json(response, 200, { ok: true });
    } catch (error) {
      json(response, 400, { error: error.message });
    }
    return;
  }
  json(response, 404, { error: "Not found" });
});

server.on("error", (error) => {
  console.error(`Workspace server failed: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, "127.0.0.1", () => console.log(`TESI workspace: http://127.0.0.1:${port}`));
const heartbeat = setInterval(() => {
  for (const client of clients) client.write(": heartbeat\n\n");
}, 15000);

function shutdown() {
  clearInterval(heartbeat);
  clearTimeout(publishTimer);
  bridge.close();
  for (const client of clients) client.end();
  server.close();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
