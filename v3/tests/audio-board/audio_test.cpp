#include "../../firmware/waveshare-esp32-s3-audio-board/tesi-node/src/audio.h"
#include <Arduino.h>
#include <AudioBoard.h>
#include <driver/i2s_std.h>
#include <assert.h>
#include <string.h>

#include <deque>
#include <vector>

TestSerial Serial;
TestAudioBoard AudioBoard;
TaskFunction_t task = nullptr;
bool createTask = false;
esp_err_t writeResult = 1;
bool simulateShortWrite = false;
int sends = 0;
int stopAfterWrites = 0;
std::vector<std::vector<int16_t>> writtenBlocks;
i2s_chan_config_t lastChannelConfig{};
i2s_std_config_t lastStdConfig{};
bool stdModeInitialized = false;
bool channelEnabled = false;
int preloadCalls = 0;

namespace {
struct TestQueue {
    size_t itemSize = 0;
    std::deque<std::vector<unsigned char>> items;
} queue;
struct StopAudioTask {};
}

QueueHandle_t xQueueCreate(int, size_t itemSize) {
    queue.itemSize = itemSize;
    queue.items.clear();
    return &queue;
}
int xQueueReceive(QueueHandle_t handle, void *item, int) {
    TestQueue *testQueue = static_cast<TestQueue *>(handle);
    if (testQueue->items.empty()) {
        if (static_cast<int>(writtenBlocks.size()) >= stopAfterWrites) throw StopAudioTask{};
        return 0;
    }
    memcpy(item, testQueue->items.front().data(), testQueue->itemSize);
    testQueue->items.pop_front();
    return pdTRUE;
}
int xQueueSend(QueueHandle_t handle, const void *item, int) {
    TestQueue *testQueue = static_cast<TestQueue *>(handle);
    if (testQueue->items.size() >= 8) return 0;
    std::vector<unsigned char> copy(testQueue->itemSize);
    memcpy(copy.data(), item, testQueue->itemSize);
    testQueue->items.push_back(copy);
    ++sends;
    return pdTRUE;
}
int xTaskCreatePinnedToCore(TaskFunction_t function, const char *, int, void *, int, void *, int) {
    task = function;
    return createTask ? pdPASS : 0;
}
void vTaskDelete(void *) {}
esp_err_t i2s_new_channel(const i2s_chan_config_t *config, i2s_chan_handle_t *channel, void *) {
    lastChannelConfig = *config;
    *channel = &queue;
    return ESP_OK;
}
esp_err_t i2s_channel_init_std_mode(i2s_chan_handle_t, const i2s_std_config_t *config) {
    lastStdConfig = *config;
    stdModeInitialized = true;
    return ESP_OK;
}
esp_err_t i2s_channel_preload_data(i2s_chan_handle_t, const void *, size_t, size_t *loaded) {
    ++preloadCalls;
    *loaded = 0;
    return ESP_OK;
}
esp_err_t i2s_channel_enable(i2s_chan_handle_t) {
    channelEnabled = true;
    return ESP_OK;
}
esp_err_t i2s_channel_write(i2s_chan_handle_t, const void *data, size_t bytes, size_t *written, int) {
    *written = 0;
    if (writeResult == ESP_OK) {
        if (simulateShortWrite) {
            *written = bytes - sizeof(int16_t);
        } else {
            const int16_t *samples = static_cast<const int16_t *>(data);
            writtenBlocks.emplace_back(samples, samples + bytes / sizeof(int16_t));
            *written = bytes;
            size_t block = writtenBlocks.size() - 1;
            if (block == 0) assert(audioTrigger(440.0f, false));
            if (block == 2) assert(audioSetMuted(true));
            if (block == 3) assert(audioSetMuted(false));
            if (block == 13) assert(audioTrigger(660.0f, false));
            if (block == 14) assert(audioTrigger(880.0f, false));
            if (block == 15) assert(audioTrigger(990.0f, false));
            if (block == 36) assert(audioTrigger(523.0f, false));
            if (block == 37) assert(audioSetMuted(true));
        }
    }
    return writeResult;
}
const char *esp_err_to_name(esp_err_t) { return "test error"; }

int main() {
    assert(!audioTrigger(440.0f, false));
    AudioBoard.beginResult = false;
    assert(!audioBegin());
    assert(!audioSetMuted(true));

    AudioBoard.beginResult = true;
    createTask = false;
    assert(!audioBegin());
    assert(!audioTrigger(440.0f, false));

    createTask = true;
    assert(audioBegin());
    assert(AudioBoard.volume == 50);
    assert(lastChannelConfig.auto_clear_after_cb);
    assert(stdModeInitialized && channelEnabled && preloadCalls > 0);
    assert(lastStdConfig.clk_cfg == AUDIOBOARD_SAMPLE_RATE_HZ);
    assert(lastStdConfig.gpio_cfg.bclk == AUDIOBOARD_PIN_I2S_BCLK);
    assert(lastStdConfig.gpio_cfg.ws == AUDIOBOARD_PIN_I2S_WS);
    assert(lastStdConfig.gpio_cfg.dout == AUDIOBOARD_PIN_I2S_DOUT);
    assert(lastStdConfig.gpio_cfg.mclk == I2S_GPIO_UNUSED);
    assert(lastStdConfig.gpio_cfg.din == I2S_GPIO_UNUSED);

    stopAfterWrites = 48;
    writeResult = ESP_OK;
    try {
        task(nullptr);
        assert(false);
    } catch (const StopAudioTask &) {
    }
    assert(writtenBlocks.size() == 48);
    for (int16_t sample : writtenBlocks[0]) assert(sample == 0);
    for (int16_t sample : writtenBlocks.back()) assert(sample == 0);
    bool toneContinuesAfterUnmute = false;
    for (int16_t sample : writtenBlocks[12]) toneContinuesAfterUnmute |= sample != 0;
    assert(toneContinuesAfterUnmute);

    int risingCrossings = 0;
    int16_t previousCrossingSample = writtenBlocks[31][0];
    for (int block = 31; block <= 35; ++block) {
        for (size_t i = 0; i < writtenBlocks[block].size(); i += 2) {
            int16_t sample = writtenBlocks[block][i];
            if (previousCrossingSample <= 0 && sample > 0) ++risingCrossings;
            previousCrossingSample = sample;
        }
    }
    assert(risingCrossings >= 13);

    int maximumStep = 0;
    int16_t previous = 0;
    for (const auto &block : writtenBlocks) {
        for (size_t i = 0; i < block.size(); i += 2) {
            int step = static_cast<int>(block[i]) - previous;
            if (step < 0) step = -step;
            if (step > maximumStep) maximumStep = step;
            assert(block[i] == block[i + 1]);
            previous = block[i];
        }
    }
    assert(maximumStep < 250);
    assert(sends == 8);

    stopAfterWrites = 100;
    writeResult = 1;
    task(nullptr);
    assert(!audioTrigger(440.0f, false));
    assert(!audioSetMuted(false));
    assert(!audioSetSound(0.5f, 0.5f));

    writeResult = ESP_OK;
    simulateShortWrite = true;
    assert(audioBegin());
    task(nullptr);
    assert(!audioTrigger(440.0f, false));
    assert(!audioSetMuted(false));
    assert(!audioSetSound(0.5f, 0.5f));
}
