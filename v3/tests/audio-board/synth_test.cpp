#include "../../firmware/waveshare-esp32-s3-audio-board/tesi-node/src/synth.h"

#include <assert.h>
#include <math.h>

int main() {
    for (int p = 0; p < 10000; ++p) {
        float phase = p * 6.28318530718f / 10000.0f;
        assert(fabsf(synthSample(phase, 0.0f) - sinf(phase)) < 0.00001f);
        for (int t = 0; t <= 10; ++t) {
            assert(fabsf(synthSample(phase, t / 10.0f)) <= 1.00001f);
        }
    }
}
