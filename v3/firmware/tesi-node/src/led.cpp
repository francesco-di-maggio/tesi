#include "led.h"

#include <Adafruit_NeoPixel.h>
#include <string.h>

namespace {
constexpr uint8_t ledCount = 7;
constexpr uint8_t modeBrightness = 8;
constexpr uint8_t maxBrightness = 32;
Adafruit_NeoPixel ring(ledCount, 38, NEO_RGB + NEO_KHZ800);
uint8_t colors[ledCount][3] = {};
uint8_t modeCount = 1;
bool overridden = false;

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
    modeCount = count;
    if (!overridden) showMode();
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
    ring.setBrightness(static_cast<uint8_t>(brightness));
    for (int i = 0; i < ledCount; ++i) {
        ring.setPixelColor(i, ring.Color(colors[i][0], colors[i][1], colors[i][2]));
    }
    ring.show();
    return true;
}

void ledFollowMode() {
    overridden = false;
    showMode();
}
