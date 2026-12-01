import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Bridge } from "./bridge.js";
import { interfaces } from "./network.js";

const port = Number(process.env.PORT ?? 8765);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PORT must be between 1024 and 65535");

const publicDir = new URL("../public/", import.meta.url);
const files = new Map(await Promise.all([
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/app.js", "app.js", "text/javascript; charset=utf-8"],
  ["/graph.js", "graph.js", "text/javascript; charset=utf-8"],
  ["/series.js", "series.js", "text/javascript; charset=utf-8"],
  ["/style.css", "style.css", "text/css; charset=utf-8"]
].map(async ([route, file, type]) => [route, { body: await readFile(fileURLToPath(new URL(file, publicDir))), type }])));

const bridge = new Bridge();
const clients = new Set();
let connecting = false;

function state() {
  return { ...bridge.snapshot(), interfaces: interfaces() };
}

function publish() {
  const message = `data: ${JSON.stringify(state())}\n\n`;
  for (const client of clients) client.write(message);
}
bridge.on("update", publish);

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
    response.writeHead(200, { "Content-Type": file.type, "Cache-Control": "no-store" });
    response.end(file.body);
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
      bridge.log(`${input.mac}: ${input.command} accepted`);
      let warning;
      if (["pitch", "timbre", "level"].includes(input.command)) {
        try {
          await bridge.command(input.mac, "sound-get");
        } catch (error) {
          warning = `Accepted, but sound state could not be refreshed: ${error.message}`;
          bridge.log(`Sound state unavailable: ${error.message}`);
        }
      }
      json(response, 200, { ok: true, ...(warning && { warning }) });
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
  bridge.close();
  for (const client of clients) client.end();
  server.close();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
