#include "../../firmware/waveshare-esp32-s3-audio-board/tesi-node/src/debounce.h"
#include <assert.h>
#include <stdint.h>

int main() {
    Debounce key1(100), key2(100);
    assert(key1.accept(0));
    assert(!key1.accept(1));
    assert(!key1.accept(99));
    assert(key2.accept(99));
    assert(key1.accept(100));
    assert(!key1.accept(101));

    Debounce wrapping(100);
    assert(wrapping.accept(UINT32_MAX - 49));
    assert(!wrapping.accept(49));
    assert(wrapping.accept(50));
}
