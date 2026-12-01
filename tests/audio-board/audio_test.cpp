#include "../../firmware/waveshare-esp32-s3-audio-board/tesi-node/src/audio.h"
#include <Arduino.h>
#include <AudioBoard.h>
#include <driver/i2s_std.h>
#include <assert.h>

TestSerial Serial;
TestAudioBoard AudioBoard;
TaskFunction_t task = nullptr;
bool createTask = false;
esp_err_t writeResult = 1;
int sends = 0;

QueueHandle_t xQueueCreate(int, size_t) { return &sends; }
int xQueueReceive(QueueHandle_t, void *, int) { return 0; }
int xQueueSend(QueueHandle_t, const void *, int) { ++sends; return pdTRUE; }
int xTaskCreatePinnedToCore(TaskFunction_t function, const char *, int, void *, int, void *, int) {
    task = function;
    return createTask ? pdPASS : 0;
}
void vTaskDelete(void *) {}
esp_err_t i2s_new_channel(const i2s_chan_config_t *, i2s_chan_handle_t *channel, void *) {
    *channel = &sends;
    return ESP_OK;
}
esp_err_t i2s_channel_init_std_mode(i2s_chan_handle_t, const i2s_std_config_t *) { return ESP_OK; }
esp_err_t i2s_channel_preload_data(i2s_chan_handle_t, const void *, size_t, size_t *loaded) {
    *loaded = 0;
    return ESP_OK;
}
esp_err_t i2s_channel_enable(i2s_chan_handle_t) { return ESP_OK; }
esp_err_t i2s_channel_write(i2s_chan_handle_t, const void *, size_t, size_t *written, int) {
    *written = 0;
    return writeResult;
}
const char *esp_err_to_name(esp_err_t) { return "test error"; }

int main() {
    assert(!audioTrigger(440.0f, false));
    assert(!audioBegin());
    assert(!audioSetMuted(true));
    createTask = true;
    assert(audioBegin());
    assert(audioTrigger(440.0f, false));
    assert(audioSetMuted(true));
    assert(audioSetSound(0.5f, 0.5f));
    assert(sends == 3);
    task(nullptr);
    assert(!audioTrigger(440.0f, false));
    assert(!audioSetMuted(false));
    assert(!audioSetSound(0.5f, 0.5f));
    assert(sends == 3);

    writeResult = ESP_OK;
    assert(audioBegin());
    task(nullptr);
    assert(!audioTrigger(440.0f, false));
    assert(sends == 3);
}
