import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import net from "node:net";
import test from "node:test";
import { mac, other, s, startFakeNode, waitFor } from "./helpers/fake-node.js";

// Drives the real page in Chrome against a simulated node, so no hardware is needed. Skipped when
// playwright-core or a Chrome/Chromium install is missing; set CHROME_PATH to point at one.
const chrome = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].find((candidate) => candidate && existsSync(candidate));
let chromium = null;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  chromium = null;
}
const skip = !chromium || !chrome ? "needs playwright-core and a Chrome or Chromium install" : false;

async function startServer(t) {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(process.execPath, ["src/server.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port), TESI_ALLOW_LOOPBACK: "1" },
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

test("workbench: connect, live edits, clear and keyboard use, against a simulated node", { skip }, async (t) => {
  const node = await startFakeNode({ port: 42101, latencyMs: 30 });
  t.after(() => node.close());
  const url = await startServer(t);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const pitchCommands = () => node.commands.filter((command) => command.address === "/tesi/v3/sound/pitch");

  await t.test("Connect gives clear feedback at every step", async () => {
    await page.goto(url);
    await page.waitForSelector("#network option[value*='127.0.0.1']", { state: "attached" });
    assert.equal(await page.textContent("#connect"), "Connect");
    await page.click("#connect");
    assert.match(await page.textContent("#connect-note"), /Choose a network interface/);
    await page.selectOption("#network", { index: (await page.$$eval("#network option", (options) => options.findIndex((option) => option.value.includes("127.0.0.1")))) });
    assert.equal(await page.textContent("#connect-note"), "");
    await page.click("#connect");
    await page.waitForFunction(() => document.querySelector("#connect").textContent === "Connected");
    assert.equal(await page.isDisabled("#connect"), true);
    await page.waitForSelector(".node-row");
    assert.equal(await page.$$eval(".node-row", (rows) => rows.length), 2);
    assert.equal(await page.$eval("#network", (select) => select.parentElement.classList.contains("select")), true);
  });

  await t.test("selecting a node shows it in the inspector with its reported LEDs", async () => {
    await page.click(`.node-row:has-text("${mac.slice(-8)}")`);
    await page.waitForSelector("#inspector-body:not([hidden])");
    await page.waitForFunction(() => document.querySelector("#twin .led").style.fill !== "");
    assert.equal(await page.$$eval("#twin .led", (leds) => leds.filter((led) => led.style.fill !== "").length), 1);
  });

  await t.test("dragging a slider applies live, coalesced, with a read-back only at the end", async () => {
    const before = pitchCommands().length;
    await page.$eval("#pitch-slider", async (slider) => {
      for (let value = 100; value <= 1900; value += 45) {
        slider.value = String(value);
        slider.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 4));
      }
      slider.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await waitFor(() => pitchCommands().at(-1)?.values[3] === 1900);
    const sent = pitchCommands().slice(before);
    assert.ok(sent.length >= 2 && sent.length < 41, `${sent.length} requests for 41 slider steps`);
    assert.equal(sent.at(-1).values[3], 1900);
    await waitFor(() => node.commands.at(-1).address === "/tesi/v3/sound/get");
  });

  await t.test("a typed value applies once, on Enter", async () => {
    const before = pitchCommands().length;
    await page.fill("#pitch", "52");
    await page.fill("#pitch", "523");
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(pitchCommands().length, before);
    await page.press("#pitch", "Enter");
    await waitFor(() => pitchCommands().length === before + 1);
    assert.equal(pitchCommands().at(-1).values[3], 523);
  });

  await t.test("the mute switch responds at once and the mode select applies on change", async () => {
    await page.click("#mute");
    assert.equal(await page.getAttribute("#mute", "aria-checked"), "true");
    await waitFor(() => node.commands.some((command) => command.address === "/tesi/v3/mute/set" && command.values[3] === 1));
    await page.waitForSelector(".node-row:has-text('muted')");
    await page.selectOption("#mode", "2");
    await waitFor(() => node.commands.some((command) => command.address === "/tesi/v3/mode/set" && command.values[3] === 2));
  });

  await t.test("LED: edits are staged until Set, Live applies them as you go, and the wheel picks colors", async () => {
    const ledCommands = () => node.commands.filter((command) => command.address === "/tesi/v3/led/set");
    const before = ledCommands().length;
    await page.fill(".cp-hex", "#ff8000");
    await page.press(".cp-hex", "Enter");
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(ledCommands().length, before, "nothing is sent until Set");
    assert.deepEqual(await page.$$eval(".cp-rgb input", (inputs) => inputs.map((input) => input.value)), ["255", "128", "0"]);
    await page.click("#led-set");
    await waitFor(() => ledCommands().length === before + 1);
    assert.deepEqual(ledCommands().at(-1).values.slice(3), [-1, 255, 128, 0, 8]);

    await page.click("#led-live");
    assert.equal(await page.getAttribute("#led-live", "aria-checked"), "true");
    await page.fill(".cp-hex", "#0000ff");
    await page.press(".cp-hex", "Enter");
    await waitFor(() => ledCommands().length === before + 2);
    assert.deepEqual(ledCommands().at(-1).values.slice(3), [-1, 0, 0, 255, 8]);
    await page.click("#led-live");

    const wheel = await page.locator(".cp-wheel").boundingBox();
    await page.mouse.click(wheel.x + wheel.width - 3, wheel.y + wheel.height / 2);
    const [red, green, blue] = (await page.inputValue(".cp-hex")).match(/[0-9a-f]{2}/g).map((channel) => parseInt(channel, 16));
    assert.ok(red > 200 && green < 60 && blue < 60, `the right edge of the wheel is red, got ${await page.inputValue(".cp-hex")}`);

    await page.selectOption("#led-index", "2");
    assert.equal(await page.inputValue(".cp-hex"), "#000000", "choosing LED 2 shows its current color");
    await page.press(".cp-hex", "Escape");
  });

  await t.test("peer events appear as an observed link and Clear forgets them", async () => {
    node.push("/tesi/v3/peer", [s(mac), s(other)]);
    await page.click("#tab-interaction");
    await page.waitForFunction(() => document.querySelector("#link-rows").textContent.includes("→"));
    await page.click("#clear-interaction");
    await page.waitForFunction(() => document.querySelector("#link-rows").textContent.includes("No peer events observed"));
  });

  await t.test("Clear empties the activity log and the telemetry history", async () => {
    assert.ok(await page.$$eval("#events li:not(.empty)", (rows) => rows.length) > 0);
    await page.click("#clear-activity");
    await page.waitForFunction(() => document.querySelectorAll("#events li:not(.empty)").length === 0);
    await page.click("#tab-telemetry");
    await page.click("#clear-telemetry");
    await page.waitForFunction(() => document.querySelector("#read-rssi").textContent.length > 0);
  });

  await t.test("tabs work from the keyboard and every control has an accessible name", async () => {
    await page.focus("#tab-telemetry");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.getAttribute("#tab-interaction", "aria-selected"), "true");
    await page.keyboard.press("Home");
    assert.equal(await page.getAttribute("#tab-map", "aria-selected"), "true");
    const unnamed = await page.$$eval("button, select, input", (controls) => controls
      .filter((control) => !control.hidden && !control.closest("[hidden]"))
      .filter((control) => !(control.getAttribute("aria-label") || control.getAttribute("aria-labelledby") || control.labels?.length || control.textContent.trim() || control.title))
      .map((control) => control.id || control.outerHTML.slice(0, 60)));
    assert.deepEqual(unnamed, []);
  });

  await t.test("the command palette finds and runs commands, and shortcuts switch views", async () => {
    await page.click("#tab-map");
    await page.keyboard.press("Control+k");
    assert.equal(await page.evaluate(() => document.querySelector("#palette").open), true);
    await page.keyboard.type("telemetry");
    assert.equal(await page.textContent(".palette-item[aria-selected='true'] .palette-title"), "Go to Telemetry");
    await page.keyboard.press("Enter");
    assert.equal(await page.getAttribute("#tab-telemetry", "aria-selected"), "true");
    assert.equal(await page.evaluate(() => document.querySelector("#palette").open), false);

    // The mute switch was turned on above, so the palette offers the opposite action.
    await page.keyboard.press("Control+k");
    await page.keyboard.type("unmute");
    await page.keyboard.press("Enter");
    await waitFor(() => node.commands.filter((command) => command.address === "/tesi/v3/mute/set").at(-1)?.values[3] === 0);

    await page.keyboard.press("Control+k");
    await page.keyboard.type("zzzz");
    assert.equal(await page.isVisible("#palette-empty"), true);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.querySelector("#palette").open), false);

    await page.keyboard.press("3");
    assert.equal(await page.getAttribute("#tab-interaction", "aria-selected"), "true");
    await page.keyboard.press("1");
    assert.equal(await page.getAttribute("#tab-map", "aria-selected"), "true");
    await page.keyboard.press("?");
    assert.equal(await page.evaluate(() => document.querySelector("#help").open), true);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#help").open);
    await page.focus("#mode");
    await page.keyboard.press("2");
    assert.equal(await page.getAttribute("#tab-map", "aria-selected"), "true", "typing in a field does not switch views");
  });

  await t.test("the theme toggle switches and is remembered", async () => {
    const before = await page.getAttribute("html", "data-theme");
    await page.click("#theme-toggle");
    const after = await page.getAttribute("html", "data-theme");
    assert.notEqual(after, before);
    assert.equal(await page.getAttribute("#theme-toggle", "aria-label"), `Switch to ${before} theme`);
    const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    assert.equal(await background(), after === "dark" ? "rgb(11, 11, 12)" : "rgb(242, 242, 240)");
    await page.reload();
    assert.equal(await page.getAttribute("html", "data-theme"), after);
  });

  await t.test("panes resize from the keyboard and the pointer, persist, and reset", async () => {
    const width = () => page.evaluate(() => document.querySelector("#inspector").getBoundingClientRect().width);
    const start = await width();
    await page.focus("#split-inspector");
    await page.keyboard.press("Shift+ArrowLeft");
    assert.equal(await width(), start + 64);
    assert.equal(await page.getAttribute("#split-inspector", "aria-valuenow"), String(start + 64));

    const handle = await page.locator("#split-inspector").boundingBox();
    await page.mouse.move(handle.x + 4, handle.y + 200);
    await page.mouse.down();
    await page.mouse.move(handle.x + 4 + 40, handle.y + 200, { steps: 4 });
    await page.mouse.up();
    assert.equal(await width(), start + 64 - 40);

    await page.reload();
    await page.waitForSelector("#split-inspector");
    assert.equal(await width(), start + 24, "the size is restored after a reload");

    await page.keyboard.press("Control+k");
    await page.keyboard.type("reset pane");
    await page.keyboard.press("Enter");
    assert.equal(await width(), start);

    await page.focus("#split-inspector");
    await page.keyboard.press("End");
    assert.ok(await width() <= 560, "the inspector stops at its largest size");
    await page.keyboard.press("Enter");
    assert.equal(await width(), start, "Enter restores the default size");
  });

  assert.deepEqual(errors, []);
});
