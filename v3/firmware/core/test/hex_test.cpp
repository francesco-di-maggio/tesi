#include <tesi/hex.h>

#include <assert.h>
#include <string.h>

int main() {
    const uint8_t colors[3][3] = {{255, 255, 255}, {0, 1, 0xab}, {0x10, 0, 0}};
    char out[19];
    assert(formatRgbHex(colors, 3, out, sizeof(out)));
    assert(strcmp(out, "ffffff0001ab100000") == 0);

    char tight[7];
    assert(formatRgbHex(colors, 1, tight, sizeof(tight)));
    assert(strcmp(tight, "ffffff") == 0);

    char small[6];
    small[0] = 'x';
    assert(!formatRgbHex(colors, 1, small, sizeof(small)));
    assert(small[0] == '\0');

    assert(!formatRgbHex(colors, 1, nullptr, 7));
    assert(!formatRgbHex(colors, 1, tight, 0));
    assert(!formatRgbHex(nullptr, 1, tight, sizeof(tight)));
    assert(formatRgbHex(colors, 0, tight, sizeof(tight)) && tight[0] == '\0');
}
