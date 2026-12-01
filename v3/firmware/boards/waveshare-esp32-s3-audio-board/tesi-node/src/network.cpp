#include "network.h"

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <ctype.h>
#include <string.h>

namespace {
constexpr uint16_t port = 42100;
WiFiUDP udp;
bool networkReady = false;
unsigned long lastUdpAttempt = 0;
unsigned long lastStatus = 0;
bool configured = false;
char lastPeerMac[18] = {};

bool validMacAddress(const char *address) {
    for (int i = 0; i < 17; ++i) {
        char value = address[i];
        if (i % 3 == 2) {
            if (value != ':') return false;
        } else if (!((value >= '0' && value <= '9') ||
                     (value >= 'A' && value <= 'F') ||
                     (value >= 'a' && value <= 'f'))) {
            return false;
        }
    }
    return address[17] == '\0';
}
}

bool networkIsLocalUnicast(const IPAddress &address) {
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

void networkBegin(const char *ssid, const char *password) {
    if (ssid[0] == '\0') {
        Serial.println("Wi-Fi not configured; local sound only");
        return;
    }
    if (!WiFi.mode(WIFI_STA)) {
        Serial.println("Wi-Fi initialization failed; local sound only");
        return;
    }
    configured = true;
    WiFi.begin(ssid, password);
    if (!WiFi.setSleep(false)) Serial.println("Could not disable Wi-Fi power saving");
    Serial.println("Connecting to Wi-Fi");
}

bool networkSendPeerEvent() {
    if (!networkReady || WiFi.status() != WL_CONNECTED) {
        Serial.println("Network unavailable; event not sent");
        return false;
    }
    IPAddress ip = WiFi.localIP();
    IPAddress mask = WiFi.subnetMask();
    IPAddress broadcast;
    for (int i = 0; i < 4; ++i) broadcast[i] = ip[i] | static_cast<uint8_t>(~mask[i]);
    String message = String("TESI1 ") + WiFi.macAddress();
    if (!udp.beginPacket(broadcast, port) ||
        udp.write(reinterpret_cast<const uint8_t *>(message.c_str()), message.length()) != message.length() ||
        !udp.endPacket()) {
        Serial.println("Network send failed");
        return false;
    } else {
        Serial.println("Network event sent");
        return true;
    }
}

bool networkPollPeerEvent() {
    if (!configured) return false;
    unsigned long now = millis();
    if (now - lastStatus >= 10000) {
        lastStatus = now;
        Serial.printf("Wi-Fi status: %d; UDP: %s\n", static_cast<int>(WiFi.status()),
                      networkReady ? "ready" : "not ready");
    }
    bool connected = WiFi.status() == WL_CONNECTED;
    if (!connected && networkReady) {
        udp.stop();
        networkReady = false;
        Serial.println("Wi-Fi disconnected; local sound remains available");
    }
    if (connected && !networkReady) {
        if (lastUdpAttempt != 0 && now - lastUdpAttempt < 1000) return false;
        lastUdpAttempt = now;
        if (!udp.begin(port)) {
            Serial.println("UDP listen failed; retrying");
            return false;
        }
        networkReady = true;
        Serial.printf("Wi-Fi connected: %s\n", WiFi.localIP().toString().c_str());
    }
    if (!networkReady) return false;

    int size = udp.parsePacket();
    if (size <= 0) return false;
    char message[24];
    if (size != 23) {
        udp.flush();
        Serial.println("Ignoring malformed network event");
        return false;
    }
    if (udp.read(message, 23) != 23) {
        udp.flush();
        Serial.println("Ignoring malformed network event");
        return false;
    }
    message[23] = '\0';
    if (strncmp(message, "TESI1 ", 6) != 0) {
        Serial.println("Ignoring unknown network event");
        return false;
    }
    IPAddress sender = udp.remoteIP();
    if (!networkIsLocalUnicast(sender) || !validMacAddress(message + 6)) {
        Serial.println("Ignoring invalid network event");
        return false;
    }
    if (WiFi.macAddress().equalsIgnoreCase(message + 6)) return false;
    for (int i = 0; i < 17; ++i) {
        lastPeerMac[i] = static_cast<char>(toupper(static_cast<unsigned char>(message[6 + i])));
    }
    lastPeerMac[17] = '\0';
    Serial.printf("Remote event from %s\n", message + 6);
    return true;
}

const char *networkLastPeerMac() {
    return lastPeerMac;
}
