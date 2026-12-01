import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decode, encode } from "../src/protocol.js";

const file = new URL("../../protocol/vectors/osc-udp.tsv", import.meta.url);
const vectors = readFileSync(file, "utf8")
  .split("\n")
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => {
    const [name, valid, hex, address, types, args] = line.split("\t");
    return { name, valid: valid === "1", hex, address, types, args };
  });

const kinds = { i: "integer", f: "float", s: "string" };

function parseArgs(text) {
  return text.split(" ").map((token) => {
    const type = kinds[token[0]];
    const raw = token.slice(token.indexOf(":") + 1);
    return { type, value: type === "string" ? raw : Number(raw) };
  });
}

const bytes = (view) => Buffer.from(view.buffer, view.byteOffset, view.byteLength);

test("vector file has accepted and rejected packets", () => {
  assert.ok(vectors.some((vector) => vector.valid));
  assert.ok(vectors.some((vector) => !vector.valid));
});

for (const vector of vectors.filter((entry) => entry.valid)) {
  test(`vector ${vector.name}: client encodes and decodes the same bytes`, () => {
    const args = parseArgs(vector.args);
    assert.equal(args.map((arg) => arg.type).join(), [...vector.types].map((code) => kinds[code]).join());
    assert.equal(bytes(encode(vector.address, args)).toString("hex"), vector.hex);

    const packet = decode(Buffer.from(vector.hex, "hex"));
    assert.equal(packet.address, vector.address);
    assert.deepEqual(packet.args.map(({ type, value }) => ({ type, value })), args);
  });
}
