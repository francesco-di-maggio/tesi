#include <AudioBoard.h>

#include "src/audio.h"
#include "src/network.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
constexpr char WIFI_SSID[] = "";
constexpr char WIFI_PASSWORD[] = "";
#endif

namespace {
constexpr unsigned long debounceMs = 100;
bool muted = false;
unsigned long lastPress = 0;
bool hasPressed = false;

void play(bool remote) {
    if (!audioTrigger(remote)) Serial.println("Audio command queue full; event dropped");
}

}

void setup() {
    Serial.begin(115200);
    if (!audioBegin()) {
        Serial.println("Audio initialization failed");
        while (true) delay(1000);
    }
    Serial.println("TESI node: Key1 sound, Key2 mute. Starts silent.");
    networkBegin(WIFI_SSID, WIFI_PASSWORD);
}

void loop() {
    if (networkPoll()) play(true);
    if (AudioBoard.keyPressed(1)) {
        unsigned long now = millis();
        if (!hasPressed || now - lastPress >= debounceMs) {
            hasPressed = true;
            lastPress = now;
            Serial.println("Local event");
            play(false);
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
    delay(5);
}
