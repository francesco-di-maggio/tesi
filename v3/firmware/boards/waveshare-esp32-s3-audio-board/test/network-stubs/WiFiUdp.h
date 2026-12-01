#pragma once

#include "WiFi.h"

#include <deque>
#include <string>
#include <vector>

class WiFiUDP {
public:
    struct Datagram {
        IPAddress sender;
        std::vector<uint8_t> bytes;
    };

    bool begin(uint16_t) { return true; }
    void stop() {}
    int parsePacket();
    int read(char *buffer, size_t length);
    IPAddress remoteIP() const { return current_.sender; }
    void flush();
    bool beginPacket(const IPAddress &, uint16_t) { return true; }
    size_t write(const uint8_t *, size_t length) { return length; }
    bool endPacket() { return true; }

    static void queuePacket(const IPAddress &sender, const std::string &message);
    static void limitNextRead(size_t length);
    static void reset();

private:
    static std::deque<Datagram> pending_;
    Datagram current_{};
    size_t offset_ = 0;
    bool hasCurrent_ = false;
};
