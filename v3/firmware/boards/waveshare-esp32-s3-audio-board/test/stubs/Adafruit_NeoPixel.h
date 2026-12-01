#pragma once

#include <stdint.h>

#define NEO_RGB 0
#define NEO_KHZ800 0

extern uint32_t testPixels[7];
extern uint8_t testBrightness;

class Adafruit_NeoPixel {
public:
    Adafruit_NeoPixel(int, int, int) {}
    void begin() {}
    void show() {}
    void clear() { for (uint32_t &pixel : testPixels) pixel = 0; }
    void setBrightness(uint8_t brightness) {
        testBrightness = brightness;
        if (brightness == 0) clear();
    }
    uint32_t Color(uint8_t red, uint8_t green, uint8_t blue) {
        return (static_cast<uint32_t>(red) << 16) | (static_cast<uint32_t>(green) << 8) | blue;
    }
    void setPixelColor(int index, uint32_t color) {
        testPixels[index] = testBrightness ? color : 0;
    }
};
