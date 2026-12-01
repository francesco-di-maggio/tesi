#pragma once

#include <stddef.h>
#include <stdint.h>

constexpr float PI = 3.14159265358979323846f;
constexpr int pdTRUE = 1;
constexpr int pdPASS = 1;
constexpr int portMAX_DELAY = -1;
using QueueHandle_t = void *;
using TaskFunction_t = void (*)(void *);

template <typename T> T min(T a, T b) { return a < b ? a : b; }

struct TestSerial {
    template <typename... Args> void printf(const char *, Args...) {}
};
extern TestSerial Serial;

QueueHandle_t xQueueCreate(int, size_t);
int xQueueReceive(QueueHandle_t, void *, int);
int xQueueSend(QueueHandle_t, const void *, int);
int xTaskCreatePinnedToCore(TaskFunction_t, const char *, int, void *, int, void *, int);
void vTaskDelete(void *);
