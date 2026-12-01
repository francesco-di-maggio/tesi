#pragma once

#include <stdint.h>

void ledBegin();
void ledShowMode(uint8_t count);
bool ledSet(int32_t index, int32_t red, int32_t green, int32_t blue, int32_t brightness);
void ledFollowMode();
