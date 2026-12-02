import assert from "node:assert/strict";
import test from "node:test";
import { rankCommands } from "../public/lib/palette.js";

const commands = [
  { title: "Go to Map", group: "View", keywords: ["nodes", "graph"] },
  { title: "Go to Telemetry", group: "View", keywords: ["charts", "rssi"] },
  { title: "Clear telemetry history", group: "Data" },
  { title: "Switch theme", group: "Appearance", keywords: ["dark", "light"] }
];
const titles = (query) => rankCommands(commands, query).map((command) => command.title);

test("an empty query lists every command in order", () => {
  assert.deepEqual(titles(""), commands.map((command) => command.title));
  assert.deepEqual(titles("   "), commands.map((command) => command.title));
});

test("every word must match, in any order", () => {
  assert.deepEqual(titles("telemetry go"), ["Go to Telemetry"]);
  assert.deepEqual(titles("zzz"), []);
});

test("title prefixes rank before word starts, substrings and keyword matches", () => {
  assert.deepEqual(titles("tele"), ["Go to Telemetry", "Clear telemetry history"]);
  assert.deepEqual(titles("lemetry"), ["Go to Telemetry", "Clear telemetry history"]);
  assert.deepEqual(titles("clear"), ["Clear telemetry history"]);
  assert.deepEqual(titles("rssi"), ["Go to Telemetry"]);
  assert.deepEqual(titles("view"), ["Go to Map", "Go to Telemetry"]);
});

test("matching ignores case", () => {
  assert.deepEqual(titles("DARK"), ["Switch theme"]);
});
