// Live editing helper. Sends the newest value of a control while keeping one request in flight:
// values pushed in the meantime replace each other, so only the latest waits and the last value
// pushed is always sent. `final` marks the value a drag ends on; send(value, final) can use it to
// ask for a read-back only then.
export function latestWins(send, onState = () => {}) {
  let busy = false;
  let waiting = null;

  async function drain(first) {
    busy = true;
    onState("pending");
    let failure = null;
    for (let current = first; current; current = waiting) {
      waiting = null;
      try {
        await send(current.value, current.final);
        failure = null;
      } catch (error) {
        failure = error;
      }
    }
    busy = false;
    onState(failure ? "error" : "idle", failure);
  }

  return {
    push(value, final = false) {
      if (busy) waiting = { value, final };
      else drain({ value, final });
    },
    get busy() {
      return busy;
    }
  };
}
