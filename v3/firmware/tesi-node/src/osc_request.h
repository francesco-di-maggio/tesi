#pragma once

#include <stddef.h>
#include <stdint.h>

bool parseOscDiscovery(const uint8_t *packet, size_t length, uint16_t &replyPort);
