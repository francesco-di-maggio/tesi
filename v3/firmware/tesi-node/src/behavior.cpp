#include "behavior.h"

Behavior::Mode Behavior::nextMode() {
    switch (mode_) {
    case Mode::Echo: mode_ = Mode::Accumulate; break;
    case Mode::Accumulate: mode_ = Mode::Independent; break;
    case Mode::Independent: mode_ = Mode::Echo; break;
    }
    energy_ = 0.0f;
    hasEvent_ = false;
    return mode_;
}

bool Behavior::onPeerEvent(uint32_t nowMs, float &frequencyHz) {
    if (mode_ == Mode::Independent) return false;
    if (mode_ == Mode::Echo) {
        frequencyHz = 660.0f;
        return true;
    }

    if (hasEvent_) {
        float elapsedSeconds = static_cast<uint32_t>(nowMs - lastEventMs_) / 1000.0f;
        energy_ -= elapsedSeconds / 4.0f;
        if (energy_ < 0.0f) energy_ = 0.0f;
    }
    energy_ += 0.25f;
    if (energy_ > 1.0f) energy_ = 1.0f;
    lastEventMs_ = nowMs;
    hasEvent_ = true;
    frequencyHz = 550.0f + 440.0f * energy_;
    return true;
}
