#include "../../firmware/waveshare-esp32-s3-audio-board/tesi-node/src/behavior.h"

#include <assert.h>
#include <math.h>
#include <stdint.h>

static bool near(float actual, float expected) {
    return fabsf(actual - expected) < 0.01f;
}

int main() {
    Behavior behavior;
    float frequency = 0.0f;
    assert(behavior.onPeerEvent(100, frequency) && near(frequency, 660.0f));

    assert(behavior.nextMode() == Behavior::Mode::Accumulate);
    assert(behavior.onPeerEvent(1000, frequency) && near(frequency, 660.0f));
    behavior.setMode(Behavior::Mode::Accumulate);
    assert(behavior.onPeerEvent(1000, frequency) && near(frequency, 770.0f));
    assert(behavior.onPeerEvent(1000, frequency) && near(frequency, 880.0f));
    assert(behavior.onPeerEvent(1000, frequency) && near(frequency, 990.0f));
    assert(behavior.onPeerEvent(1000, frequency) && near(frequency, 990.0f));
    assert(behavior.onPeerEvent(5000, frequency) && near(frequency, 660.0f));

    assert(behavior.nextMode() == Behavior::Mode::Independent);
    assert(!behavior.onPeerEvent(5001, frequency));
    assert(behavior.nextMode() == Behavior::Mode::Echo);
    assert(behavior.onPeerEvent(5002, frequency) && near(frequency, 660.0f));

    behavior.nextMode();
    assert(behavior.onPeerEvent(UINT32_MAX - 499, frequency) && near(frequency, 660.0f));
    assert(behavior.onPeerEvent(500, frequency) && near(frequency, 660.0f));
}
