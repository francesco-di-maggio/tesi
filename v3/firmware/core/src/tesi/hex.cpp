#include "hex.h"

bool formatRgbHex(const uint8_t (*colors)[3], size_t count, char *out, size_t outSize) {
    if (!out || outSize == 0) return false;
    size_t length = count * 6;
    if (!colors || outSize < length + 1) {
        out[0] = '\0';
        return false;
    }
    static const char digits[] = "0123456789abcdef";
    for (size_t i = 0; i < count; ++i) {
        for (size_t channel = 0; channel < 3; ++channel) {
            uint8_t value = colors[i][channel];
            out[i * 6 + channel * 2] = digits[value >> 4];
            out[i * 6 + channel * 2 + 1] = digits[value & 15];
        }
    }
    out[length] = '\0';
    return true;
}
