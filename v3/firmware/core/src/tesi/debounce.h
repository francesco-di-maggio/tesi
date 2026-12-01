#pragma once

#include <stdint.h>

class Debounce {
public:
    explicit Debounce(uint32_t intervalMs) : intervalMs_(intervalMs) {}

    bool accept(uint32_t nowMs) {
        if (hasPress_ && nowMs - lastPressMs_ < intervalMs_) return false;
        hasPress_ = true;
        lastPressMs_ = nowMs;
        return true;
    }

private:
    uint32_t intervalMs_;
    uint32_t lastPressMs_ = 0;
    bool hasPress_ = false;
};
