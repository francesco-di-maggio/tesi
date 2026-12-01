#include "../../firmware/waveshare-esp32-s3-audio-board/tesi-node/src/led.h"

#include <assert.h>
#include <stdint.h>

uint32_t testPixels[7] = {};
uint8_t testBrightness = 0;

int main() {
    ledBegin();
    assert(testPixels[0] == 0xffffff && testPixels[1] == 0);
    assert(ledSet(0, 100, 20, 10, 8));
    assert(ledSet(1, 0, 20, 30, 0));
    assert(ledSet(2, 1, 2, 3, 8));
    assert(testPixels[0] == 0x64140a && testPixels[1] == 0x00141e);
    ledShowMode(3);
    assert(testPixels[0] == 0x64140a);
    assert(!ledSet(7, 0, 0, 0, 8));
    assert(!ledSet(-2, 0, 0, 0, 8));
    assert(!ledSet(-1, 256, 0, 0, 8));
    assert(!ledSet(-1, 0, 0, 0, 33));
    assert(testPixels[0] == 0x64140a && testPixels[1] == 0x00141e);
    ledFollowMode();
    assert(testPixels[0] == 0xffffff && testPixels[2] == 0xffffff && testPixels[3] == 0);
    assert(ledSet(-1, 12, 34, 56, 32));
    for (uint32_t pixel : testPixels) assert(pixel == 0x0c2238);
    ledFollowMode();
    assert(ledSet(2, 3, 4, 5, 8));
    assert(testPixels[0] == 0 && testPixels[2] == 0x030405 && testPixels[3] == 0);
}
