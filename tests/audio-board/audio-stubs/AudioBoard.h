#pragma once

constexpr int AUDIOBOARD_SAMPLE_RATE_HZ = 48000;
constexpr int AUDIOBOARD_PIN_I2S_BCLK = 13;
constexpr int AUDIOBOARD_PIN_I2S_WS = 14;
constexpr int AUDIOBOARD_PIN_I2S_DOUT = 16;

struct TestAudioBoard {
    bool beginResult = true;
    int volume = -1;
    bool beginSpeaker() { return beginResult; }
    void setVolume(int value) { volume = value; }
};
extern TestAudioBoard AudioBoard;
