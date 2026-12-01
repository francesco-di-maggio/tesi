#pragma once

#include <stddef.h>
#include <stdint.h>

// Writes each RGB triple as six lowercase hex digits followed by a NUL.
// Returns false, leaving out empty, if out cannot hold count * 6 + 1 characters.
bool formatRgbHex(const uint8_t (*colors)[3], size_t count, char *out, size_t outSize);
