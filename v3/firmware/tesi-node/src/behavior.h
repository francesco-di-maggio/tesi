#pragma once

#include <stdint.h>

class Behavior {
public:
    enum class Mode : uint8_t { Echo, Accumulate, Independent };

    Mode mode() const { return mode_; }
    void setMode(Mode mode);
    Mode nextMode();
    bool onPeerEvent(uint32_t nowMs, float &frequencyHz);

private:
    Mode mode_ = Mode::Echo;
    float energy_ = 0.0f;
    uint32_t lastEventMs_ = 0;
    bool hasEvent_ = false;
};
