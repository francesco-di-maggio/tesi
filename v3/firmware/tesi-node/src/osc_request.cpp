#include "osc_request.h"

#include <string.h>

bool parseOscDiscovery(const uint8_t *packet, size_t length, uint16_t &replyPort) {
    static const char header[] = "/tesi/v3/discover\0\0\0,i\0\0";
    constexpr size_t headerLength = sizeof(header) - 1;
    if (!packet || length != headerLength + 4 || memcmp(packet, header, headerLength) != 0) {
        return false;
    }
    const uint8_t *argument = packet + headerLength;
    uint32_t port = (static_cast<uint32_t>(argument[0]) << 24) |
                    (static_cast<uint32_t>(argument[1]) << 16) |
                    (static_cast<uint32_t>(argument[2]) << 8) | argument[3];
    if (port < 1024 || port > 65535) return false;
    replyPort = static_cast<uint16_t>(port);
    return true;
}
