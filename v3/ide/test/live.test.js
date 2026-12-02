import assert from "node:assert/strict";
import test from "node:test";
import { latestWins } from "../public/lib/live.js";

// A send that stays in flight until the test releases it.
function gatedSend() {
  const sent = [];
  const gates = [];
  const send = (value, final) => new Promise((resolve, reject) => {
    sent.push([value, final]);
    gates.push({ resolve, reject });
  });
  return { send, sent, release: (index = 0) => gates[index].resolve(), fail: (index, error) => gates[index].reject(error) };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("the first value is sent at once and values pushed meanwhile are coalesced to the latest", async () => {
  const { send, sent, release } = gatedSend();
  const control = latestWins(send);
  control.push(1);
  control.push(2);
  control.push(3);
  control.push(4);
  assert.deepEqual(sent, [[1, false]]);
  release(0);
  await tick();
  assert.deepEqual(sent, [[1, false], [4, false]]);
  release(1);
  await tick();
  assert.deepEqual(sent.map(([value]) => value), [1, 4]);
  assert.equal(control.busy, false);
});

test("the last value pushed is always sent, with its own final flag", async () => {
  const { send, sent, release } = gatedSend();
  const control = latestWins(send);
  control.push(10);
  control.push(11);
  control.push(12, true);
  release(0);
  await tick();
  assert.deepEqual(sent, [[10, false], [12, true]]);
  release(1);
});

test("state goes pending then idle, and reports a failure only if the last send failed", async () => {
  const states = [];
  const { send, release, fail } = gatedSend();
  const control = latestWins(send, (state, error) => states.push([state, error?.message]));
  control.push(1);
  control.push(2);
  fail(0, new Error("first failed"));
  await tick();
  release(1);
  await tick();
  assert.deepEqual(states, [["pending", undefined], ["idle", undefined]]);

  const failing = gatedSend();
  const failedStates = [];
  const other = latestWins(failing.send, (state, error) => failedStates.push([state, error?.message]));
  other.push(1);
  failing.fail(0, new Error("no reply"));
  await tick();
  assert.deepEqual(failedStates, [["pending", undefined], ["error", "no reply"]]);
});

test("a new value after the control went idle starts a new send", async () => {
  const { send, sent, release } = gatedSend();
  const control = latestWins(send);
  control.push("a");
  release(0);
  await tick();
  control.push("b");
  assert.deepEqual(sent.map(([value]) => value), ["a", "b"]);
  release(1);
});
