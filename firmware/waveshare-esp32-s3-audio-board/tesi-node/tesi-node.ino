#include <AudioBoard.h>
#include <math.h>

#include "src/audio.h"
#include "src/behavior.h"
#include "src/led.h"
#include "src/network.h"
#include "src/osc_service.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
constexpr char WIFI_SSID[] = "";
constexpr char WIFI_PASSWORD[] = "";
#endif

namespace {
constexpr unsigned long debounceMs = 100;
Behavior behavior;
bool muted = false;
float localPitch = 440.0f;
float soundTimbre = 0.0f;
float soundLevel = 1.0f;
unsigned long lastPress = 0;
bool hasPressed = false;
unsigned long lastMutePress = 0;
bool hasMutePress = false;
unsigned long lastModePress = 0;
bool hasModePress = false;

void play(float frequencyHz, bool remote) {
    if (!audioTrigger(frequencyHz, remote)) Serial.println("Audio unavailable or command queue full; event dropped");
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
    ledShowMode(count);
    Serial.printf("Mode: %s\n", name);
}

bool setMuted(bool nextMuted) {
    if (muted == nextMuted) return true;
    if (!audioSetMuted(nextMuted)) return false;
    muted = nextMuted;
    Serial.println(muted ? "Muted" : "Unmuted");
    return true;
}

OscResult applyControl(const OscControl &control) {
    switch (control.type) {
    case OscControlType::Mute:
        if (control.values[0] < 0 || control.values[0] > 1) return OscResult::InvalidValue;
        return setMuted(control.values[0] != 0) ? OscResult::Applied : OscResult::Unavailable;
    case OscControlType::Mode:
        if (control.values[0] < 0 || control.values[0] > 2) return OscResult::InvalidValue;
        behavior.setMode(static_cast<Behavior::Mode>(control.values[0]));
        showMode();
        return OscResult::Applied;
    case OscControlType::Led:
        return ledSet(control.values[0], control.values[1], control.values[2],
                      control.values[3], control.values[4])
            ? OscResult::Applied : OscResult::InvalidValue;
    case OscControlType::LedFollow:
        ledFollowMode();
        return OscResult::Applied;
    case OscControlType::Subscribe:
        return oscServiceSubscribe(control);
    case OscControlType::Pitch:
        if (!isfinite(control.value) || control.value < 80.0f || control.value > 2000.0f)
            return OscResult::InvalidValue;
        localPitch = control.value;
        return OscResult::Applied;
    case OscControlType::Timbre:
    case OscControlType::Level: {
        if (!isfinite(control.value) || control.value < 0.0f || control.value > 1.0f)
            return OscResult::InvalidValue;
        float nextTimbre = control.type == OscControlType::Timbre ? control.value : soundTimbre;
        float nextLevel = control.type == OscControlType::Level ? control.value : soundLevel;
        if (!audioSetSound(nextTimbre, nextLevel)) return OscResult::Unavailable;
        soundTimbre = nextTimbre;
        soundLevel = nextLevel;
        return OscResult::Applied;
    }
    case OscControlType::Trigger:
        return audioTrigger(localPitch, false) ? OscResult::Applied : OscResult::Unavailable;
    case OscControlType::PeerTrigger:
        if (!audioTrigger(localPitch, false)) return OscResult::Unavailable;
        return networkSendPeerEvent() ? OscResult::Applied : OscResult::Unavailable;
    case OscControlType::SoundGet:
        return oscServiceSoundState(control, localPitch, soundTimbre, soundLevel)
            ? OscResult::Applied : OscResult::Unavailable;
    }
    return OscResult::InvalidValue;
}
}

void setup() {
    Serial.begin(115200);
    ledBegin();
    showMode();
    if (!audioBegin()) {
        Serial.println("Audio initialization failed");
        while (true) delay(1000);
    }
    Serial.println("TESI node: Key1 sound, Key2 mute, Key3 mode. Starts silent.");
    networkBegin(WIFI_SSID, WIFI_PASSWORD);
}

void loop() {
    OscControl control{};
    if (oscServicePoll(behavior.mode(), muted, control)) {
        oscServiceReply(control, applyControl(control));
    }
    if (networkPollPeerEvent()) {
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
            oscServiceButtonPressed(1);
            Serial.println("Local event");
            play(localPitch, false);
            networkSendPeerEvent();
        }
    }
    if (AudioBoard.keyPressed(2)) {
        unsigned long now = millis();
        if (!hasMutePress || now - lastMutePress >= debounceMs) {
            hasMutePress = true;
            lastMutePress = now;
            oscServiceButtonPressed(2);
            if (!setMuted(!muted)) {
                Serial.println("Audio unavailable or command queue full; mute unchanged");
            }
        }
    }
    if (AudioBoard.keyPressed(3)) {
        unsigned long now = millis();
        if (!hasModePress || now - lastModePress >= debounceMs) {
            hasModePress = true;
            lastModePress = now;
            oscServiceButtonPressed(3);
            behavior.nextMode();
            showMode();
        }
    }
    delay(5);
}
