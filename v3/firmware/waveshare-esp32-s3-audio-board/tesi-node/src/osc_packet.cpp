#include "osc_packet.h"

namespace {
bool readString(const uint8_t *packet, size_t length, size_t &offset, const char *&value) {
    if (offset >= length) return false;
    size_t start = offset;
    while (offset < length && packet[offset] != 0) ++offset;
    if (offset == length) return false;
    value = reinterpret_cast<const char *>(packet + start);
    ++offset;
    while (offset % 4 != 0) {
        if (offset >= length || packet[offset++] != 0) return false;
    }
    return true;
}
}

bool validOscPacket(const uint8_t *packet, size_t length) {
    if (!packet || length > 128 || length % 4 != 0) return false;
    size_t offset = 0;
    const char *address;
    const char *types;
    if (!readString(packet, length, offset, address) || address[0] != '/' ||
        !readString(packet, length, offset, types) || types[0] != ',') return false;
    for (const char *type = types + 1; *type; ++type) {
        if (type - types > 8) return false;
        if (*type == 'i' || *type == 'f') {
            if (length - offset < 4) return false;
            offset += 4;
        } else if (*type == 's') {
            const char *value;
            if (!readString(packet, length, offset, value)) return false;
        } else {
            return false;
        }
    }
    return offset == length;
}
