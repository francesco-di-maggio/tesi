#include "../../firmware/waveshare-esp32-s3-audio-board/tesi-node/src/osc_packet.h"

#include <assert.h>

int main() {
    uint8_t request[] = "/tesi/v3/discover\0\0\0,i\0\0\0\0\xa4\x76";
    static_assert(sizeof(request) == 29, "OSC request plus C terminator");
    assert(validOscPacket(request, sizeof(request) - 1));
    assert(!validOscPacket(nullptr, sizeof(request) - 1));
    assert(!validOscPacket(request, sizeof(request) - 2));
    request[18] = 1;
    assert(!validOscPacket(request, sizeof(request) - 1));
    request[18] = 0;
    request[21] = 'b';
    assert(!validOscPacket(request, sizeof(request) - 1));
    request[21] = 's';
    assert(!validOscPacket(request, sizeof(request) - 1));
    request[21] = 'i';
    request[0] = '#';
    assert(!validOscPacket(request, sizeof(request) - 1));

    uint8_t control[] = "/led\0\0\0\0,sif\0\0\0\0node\0\0\0\0\0\0\0\1\x3f\x00\x00\x00";
    assert(validOscPacket(control, sizeof(control) - 1));
    control[21] = 1;
    assert(!validOscPacket(control, sizeof(control) - 1));
}
