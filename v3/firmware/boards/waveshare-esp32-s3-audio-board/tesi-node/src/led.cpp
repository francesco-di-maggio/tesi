#include "led.h"

#include <Adafruit_NeoPixel.h>
#include <string.h>

namespace {
constexpr uint8_t ledCount = ledPixelCount;
constexpr uint8_t modeBrightness = 8;
constexpr uint8_t maxBrightness = 32;
Adafruit_NeoPixel ring(ledCount, 38, NEO_RGB + NEO_KHZ800);
uint8_t colors[ledCount][3] = {};
uint8_t manualBrightness = modeBrightness;
uint8_t modeCount = 1;
bool overridden = false;
uint32_t revision = 0;

void showMode() {
    ring.setBrightness(modeBrightness);
    ring.clear();
    for (uint8_t i = 0; i < modeCount; ++i) ring.setPixelColor(i, ring.Color(255, 255, 255));
    ring.show();
}
}

void ledBegin() {
    ring.begin();
    showMode();
}

void ledShowMode(uint8_t count) {
    bool visible = !overridden && count != modeCount;
    modeCount = count;
    if (!overridden) showMode();
    if (visible) ++revision;
}

bool ledSet(int32_t index, int32_t red, int32_t green, int32_t blue, int32_t brightness) {
    if (index < -1 || index >= ledCount || red < 0 || red > 255 || green < 0 || green > 255 ||
        blue < 0 || blue > 255 || brightness < 0 || brightness > maxBrightness) return false;
    if (!overridden) memset(colors, 0, sizeof(colors));
    overridden = true;
    for (int i = 0; i < ledCount; ++i) {
        if (index == -1 || index == i) {
            colors[i][0] = static_cast<uint8_t>(red);
            colors[i][1] = static_cast<uint8_t>(green);
            colors[i][2] = static_cast<uint8_t>(blue);
        }
    }
    manualBrightness = static_cast<uint8_t>(brightness);
    ring.setBrightness(manualBrightness);
    for (int i = 0; i < ledCount; ++i) {
        ring.setPixelColor(i, ring.Color(colors[i][0], colors[i][1], colors[i][2]));
    }
    ring.show();
    ++revision;
    return true;
}

void ledFollowMode() {
    overridden = false;
    showMode();
    ++revision;
}

LedState ledState() {
    LedState state = {};
    state.manual = overridden;
    state.brightness = overridden ? manualBrightness : modeBrightness;
    for (uint8_t i = 0; i < ledCount; ++i) {
        if (overridden) {
            memcpy(state.colors[i], colors[i], 3);
        } else if (i < modeCount) {
            memset(state.colors[i], 255, 3);
        }
    }
    return state;
}

uint32_t ledRevision() {
    return revision;
}
