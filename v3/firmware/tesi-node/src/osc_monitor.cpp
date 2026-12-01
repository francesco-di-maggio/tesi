#include "osc_monitor.h"
#include "osc_request.h"

#include <Arduino.h>
#include <OSCMessage.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <esp_timer.h>

namespace {
constexpr uint16_t listenPort = 42101;
constexpr unsigned long retryMs = 1000;
constexpr unsigned long replyIntervalMs = 200;
WiFiUDP udp;
bool ready = false;
bool attempted = false;
bool replied = false;
unsigned long lastAttempt = 0;
unsigned long lastReply = 0;

bool localUnicast(const IPAddress &address) {
    IPAddress local = WiFi.localIP();
    IPAddress mask = WiFi.subnetMask();
    bool network = true;
    bool broadcast = true;
    for (int i = 0; i < 4; ++i) {
        if ((address[i] & mask[i]) != (local[i] & mask[i])) return false;
        uint8_t host = address[i] & static_cast<uint8_t>(~mask[i]);
        if (host != 0) network = false;
        if (host != static_cast<uint8_t>(~mask[i])) broadcast = false;
    }
    return !network && !broadcast && address != local;
}

void sendStatus(const IPAddress &destination, uint16_t port, Behavior::Mode mode, bool muted) {
    String mac = WiFi.macAddress();
    String ip = WiFi.localIP().toString();
    OSCMessage response("/tesi/v3/status");
    response.add(mac.c_str()).add(ip.c_str()).add("v3-demo-osc1");
    response.add(static_cast<int32_t>(1));
    response.add(static_cast<int32_t>(WiFi.RSSI()));
    response.add(static_cast<int32_t>(mode));
    response.add(static_cast<int32_t>(muted));
    response.add(static_cast<int32_t>(esp_timer_get_time() / 1000000));
    if (response.hasError()) {
        Serial.println("OSC status allocation failed");
        return;
    }
    if (!udp.beginPacket(destination, port)) {
        Serial.println("OSC status send failed");
        return;
    }
    response.send(udp);
    bool sent = udp.endPacket();
    if (response.hasError() || !sent) Serial.println("OSC status send failed");
}
}

void oscMonitorPoll(Behavior::Mode mode, bool muted) {
    if (WiFi.status() != WL_CONNECTED) {
        if (ready) {
            udp.stop();
            ready = false;
            Serial.println("OSC monitor disconnected");
        }
        attempted = false;
        return;
    }
    unsigned long now = millis();
    if (!ready) {
        if (attempted && now - lastAttempt < retryMs) return;
        attempted = true;
        lastAttempt = now;
        if (!udp.begin(listenPort)) {
            Serial.println("OSC monitor listen failed; retrying");
            return;
        }
        ready = true;
        Serial.printf("OSC monitor listening on %u\n", listenPort);
    }
    int size = udp.parsePacket();
    if (size <= 0) return;
    uint8_t packet[28];
    if (size != static_cast<int>(sizeof(packet)) ||
        udp.read(packet, sizeof(packet)) != static_cast<int>(sizeof(packet))) {
        udp.flush();
        Serial.println("Ignoring malformed OSC request");
        return;
    }
    uint16_t replyPort;
    IPAddress sender = udp.remoteIP();
    if (!parseOscDiscovery(packet, sizeof(packet), replyPort) || !localUnicast(sender)) {
        Serial.println("Ignoring invalid OSC request");
        return;
    }
    if (replied && now - lastReply < replyIntervalMs) return;
    replied = true;
    lastReply = now;
    sendStatus(sender, replyPort, mode, muted);
}
