#include "audio.h"
#include <tesi/synth.h>

#include <Arduino.h>
#include <AudioBoard.h>
#include <driver/i2s_std.h>
#include <math.h>
#include <atomic>

namespace {
constexpr int sampleRate = AUDIOBOARD_SAMPLE_RATE_HZ;
constexpr int blockSize = 128;
constexpr int soundSamples = sampleRate / 5;
constexpr int fadeSamples = sampleRate / 50;
constexpr float transitionGainStep = 1.0f / fadeSamples;
constexpr float outputLevel = 0.05f;
constexpr int codecVolume = 50;

enum class CommandType : uint8_t { Local, Remote, Mute, Unmute, Sound };
struct Command {
    CommandType type;
    float frequencyHz;
    float timbre;
    float level;
};
QueueHandle_t commands;
i2s_chan_handle_t tx;
std::atomic<bool> audioRunning{false};

void audioTask(void *) {
    int16_t samples[blockSize * 2];
    int position = soundSamples;
    int waitSamples = 0;
    float phase = 0.0f;
    float frequency = 440.0f;
    float timbre = 0.0f;
    float targetTimbre = 0.0f;
    float level = 1.0f;
    float targetLevel = 1.0f;
    float transitionGain = 1.0f;
    float pendingFrequency = 440.0f;
    int pendingWaitSamples = 0;
    bool restartPending = false;
    bool mutePending = false;
    bool muted = false;

    while (true) {
        Command command;
        while (xQueueReceive(commands, &command, 0) == pdTRUE) {
            if (command.type == CommandType::Mute) {
                restartPending = false;
                if (!muted && waitSamples == 0 && position < soundSamples && transitionGain > 0.0f) {
                    mutePending = true;
                } else {
                    muted = true;
                    mutePending = false;
                    position = soundSamples;
                    waitSamples = 0;
                    transitionGain = 0.0f;
                }
            } else if (command.type == CommandType::Unmute) {
                muted = false;
                mutePending = false;
            } else if (command.type == CommandType::Sound) {
                targetTimbre = command.timbre;
                targetLevel = command.level;
            } else if (!muted && !mutePending) {
                int nextWaitSamples = command.type == CommandType::Remote ? sampleRate / 4 : 0;
                if (waitSamples == 0 && position < soundSamples && transitionGain > 0.0f) {
                    pendingFrequency = command.frequencyHz;
                    pendingWaitSamples = nextWaitSamples;
                    restartPending = true;
                } else {
                    frequency = command.frequencyHz;
                    waitSamples = nextWaitSamples;
                    position = 0;
                    phase = 0.0f;
                    transitionGain = 1.0f;
                }
            }
        }

        for (int i = 0; i < blockSize; ++i) {
            timbre += (targetTimbre - timbre) * 0.001f;
            level += (targetLevel - level) * 0.001f;
            if (restartPending || mutePending) {
                transitionGain = transitionGain <= transitionGainStep
                    ? 0.0f : transitionGain - transitionGainStep;
            } else if (transitionGain < 1.0f) {
                transitionGain = transitionGain + transitionGainStep >= 1.0f
                    ? 1.0f : transitionGain + transitionGainStep;
            }
            if (transitionGain == 0.0f) {
                if (restartPending) {
                    frequency = pendingFrequency;
                    waitSamples = pendingWaitSamples;
                    position = 0;
                    phase = 0.0f;
                    restartPending = false;
                    transitionGain = 1.0f;
                } else if (mutePending) {
                    muted = true;
                    mutePending = false;
                    position = soundSamples;
                    waitSamples = 0;
                }
            }

            float value = 0.0f;
            if (waitSamples > 0) {
                --waitSamples;
            } else if (!muted && position < soundSamples) {
                float fadeIn = min(1.0f, static_cast<float>(position) / fadeSamples);
                float fadeOut = min(1.0f, static_cast<float>(soundSamples - 1 - position) / fadeSamples);
                value = synthSample(phase, timbre) * outputLevel * level *
                        min(fadeIn, fadeOut) * transitionGain;
                phase += 2.0f * PI * frequency / sampleRate;
                if (phase >= 2.0f * PI) phase -= 2.0f * PI;
                ++position;
            }
            int16_t sample = static_cast<int16_t>(value * 32767.0f);
            samples[2 * i] = sample;
            samples[2 * i + 1] = sample;
        }

        size_t written = 0;
        esp_err_t error = i2s_channel_write(tx, samples, sizeof(samples), &written, portMAX_DELAY);
        if (error != ESP_OK || written != sizeof(samples)) {
            audioRunning.store(false);
            Serial.printf("Audio write failed: %s (%u/%u bytes)\n",
                          esp_err_to_name(error), static_cast<unsigned>(written),
                          static_cast<unsigned>(sizeof(samples)));
            vTaskDelete(nullptr);
            return;
        }
    }
}
}

bool audioBegin() {
    if (!AudioBoard.beginSpeaker()) return false;
    AudioBoard.setVolume(codecVolume);

    i2s_chan_config_t channel = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
    channel.auto_clear_after_cb = true;
    if (i2s_new_channel(&channel, &tx, nullptr) != ESP_OK) return false;

    i2s_std_config_t config = {
        .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(sampleRate),
        .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO),
        .gpio_cfg = {
            .mclk = I2S_GPIO_UNUSED,
            .bclk = static_cast<gpio_num_t>(AUDIOBOARD_PIN_I2S_BCLK),
            .ws = static_cast<gpio_num_t>(AUDIOBOARD_PIN_I2S_WS),
            .dout = static_cast<gpio_num_t>(AUDIOBOARD_PIN_I2S_DOUT),
            .din = I2S_GPIO_UNUSED,
            .invert_flags = { .mclk_inv = false, .bclk_inv = false, .ws_inv = false },
        },
    };
    if (i2s_channel_init_std_mode(tx, &config) != ESP_OK) return false;

    int16_t silence[blockSize * 2] = {};
    size_t loaded;
    do {
        loaded = 0;
        if (i2s_channel_preload_data(tx, silence, sizeof(silence), &loaded) != ESP_OK) return false;
    } while (loaded == sizeof(silence));
    if (i2s_channel_enable(tx) != ESP_OK) return false;

    commands = xQueueCreate(8, sizeof(Command));
    if (!commands) return false;
    audioRunning.store(true);
    if (xTaskCreatePinnedToCore(audioTask, "tesi-audio", 4096, nullptr, 5, nullptr, 1) != pdPASS) {
        audioRunning.store(false);
        return false;
    }
    return true;
}

bool audioTrigger(float frequencyHz, bool remote) {
    Command command{remote ? CommandType::Remote : CommandType::Local, frequencyHz, 0.0f, 0.0f};
    return audioRunning.load() && xQueueSend(commands, &command, 0) == pdTRUE;
}

bool audioSetMuted(bool muted) {
    Command command{muted ? CommandType::Mute : CommandType::Unmute, 0.0f, 0.0f, 0.0f};
    return audioRunning.load() && xQueueSend(commands, &command, 0) == pdTRUE;
}

bool audioSetSound(float timbre, float level) {
    Command command{CommandType::Sound, 0.0f, timbre, level};
    return audioRunning.load() && xQueueSend(commands, &command, 0) == pdTRUE;
}
