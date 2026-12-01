#include <AudioBoard.h>
#include <Adafruit_NeoPixel.h>

#include "src/audio.h"
#include "src/behavior.h"
#include "src/network.h"
#include "src/osc_monitor.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
constexpr char WIFI_SSID[] = "";
constexpr char WIFI_PASSWORD[] = "";
#endif

namespace {
constexpr unsigned long debounceMs = 100;
Adafruit_NeoPixel ring(7, 38, NEO_RGB + NEO_KHZ800);
Behavior behavior;
bool muted = false;
unsigned long lastPress = 0;
bool hasPressed = false;
unsigned long lastModePress = 0;
bool hasModePress = false;

void play(float frequencyHz, bool remote) {
    if (!audioTrigger(frequencyHz, remote)) Serial.println("Audio command queue full; event dropped");
}

void showMode() {
    uint8_t count = 1;
    const char *name = "Echo";
    if (behavior.mode() == Behavior::Mode::Accumulate) {
        count = 2;
        name = "Accumulate";
    } else if (behavior.mode() == Behavior::Mode::Independent) {
        count = 3;
        name = "Independent";
    }
    ring.clear();
    for (uint8_t i = 0; i < count; ++i) ring.setPixelColor(i, ring.Color(255, 255, 255));
    ring.show();
    Serial.printf("Mode: %s\n", name);
}
}

void setup() {
    Serial.begin(115200);
    ring.begin();
    ring.setBrightness(8);
    showMode();
    if (!audioBegin()) {
        Serial.println("Audio initialization failed");
        while (true) delay(1000);
    }
    Serial.println("TESI node: Key1 sound, Key2 mute, Key3 mode. Starts silent.");
    networkBegin(WIFI_SSID, WIFI_PASSWORD);
}

void loop() {
    oscMonitorPoll(behavior.mode(), muted);
    if (networkPoll()) {
        float frequencyHz;
        if (behavior.onPeerEvent(static_cast<uint32_t>(millis()), frequencyHz)) {
            Serial.printf("Response: %.0f Hz\n", frequencyHz);
            play(frequencyHz, true);
        }
    }
    if (AudioBoard.keyPressed(1)) {
        unsigned long now = millis();
        if (!hasPressed || now - lastPress >= debounceMs) {
            hasPressed = true;
            lastPress = now;
            Serial.println("Local event");
            play(440.0f, false);
            networkSendEvent();
        }
    }
    if (AudioBoard.keyPressed(2)) {
        bool nextMuted = !muted;
        if (audioSetMuted(nextMuted)) {
            muted = nextMuted;
            Serial.println(muted ? "Muted" : "Unmuted");
        } else {
            Serial.println("Audio command queue full; mute unchanged");
        }
    }
    if (AudioBoard.keyPressed(3)) {
        unsigned long now = millis();
        if (!hasModePress || now - lastModePress >= debounceMs) {
            hasModePress = true;
            lastModePress = now;
            behavior.nextMode();
            showMode();
        }
    }
    delay(5);
}
