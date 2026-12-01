#include "synth.h"

#include <math.h>

float synthSample(float phase, float timbre) {
    float fundamental = sinf(phase);
    if (timbre == 0.0f) return fundamental;
    return (fundamental + timbre * (0.5f * sinf(2.0f * phase) + 0.25f * sinf(3.0f * phase))) /
           (1.0f + 0.75f * timbre);
}
