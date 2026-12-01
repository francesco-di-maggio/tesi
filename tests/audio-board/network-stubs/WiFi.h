#pragma once

#include "Arduino.h"

#include <stdint.h>

constexpr int WIFI_STA = 1;
constexpr int WL_CONNECTED = 3;

class IPAddress {
public:
    IPAddress() : octets_{0, 0, 0, 0} {}
    IPAddress(uint8_t a, uint8_t b, uint8_t c, uint8_t d) : octets_{a, b, c, d} {}

    uint8_t &operator[](int index) { return octets_[index]; }
    uint8_t operator[](int index) const { return octets_[index]; }
    String toString() const;
    bool operator==(const IPAddress &other) const;
    bool operator!=(const IPAddress &other) const { return !(*this == other); }

private:
    uint8_t octets_[4];
};

class WiFiClass {
public:
    bool mode(int) { return true; }
    void begin(const char *, const char *) {}
    bool setSleep(bool) { return true; }
    int status() const { return currentStatus; }
    IPAddress localIP() const { return address; }
    IPAddress subnetMask() const { return mask; }
    String macAddress() const { return String(mac); }

    int currentStatus = 0;
    IPAddress address;
    IPAddress mask;
    const char *mac = "";
};

extern WiFiClass WiFi;
