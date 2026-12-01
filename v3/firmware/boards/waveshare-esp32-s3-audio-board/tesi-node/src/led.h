#pragma once

#include <stdint.h>

constexpr uint8_t ledPixelCount = 7;

struct LedState {
    bool manual;
    uint8_t brightness;
    uint8_t colors[ledPixelCount][3];
};

void ledBegin();
void ledShowMode(uint8_t count);
bool ledSet(int32_t index, int32_t red, int32_t green, int32_t blue, int32_t brightness);
void ledFollowMode();

// What the ring currently shows: manual colors, or the white mode indicator while following.
LedState ledState();
// Changes whenever ledState() would return something different.
uint32_t ledRevision();
