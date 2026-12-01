#include "osc_service.h"
#include <tesi/hex.h>
#include <tesi/osc_packet.h>
#include "network.h"

#include <Arduino.h>
#include <OSCMessage.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <esp_timer.h>
#include <string.h>

namespace {
constexpr uint16_t listenPort = 42101;
constexpr unsigned long retryMs = 1000;
constexpr unsigned long replyIntervalMs = 200;
constexpr unsigned long controlIntervalMs = 20;
constexpr unsigned long subscriptionMs = 30000;
struct Subscriber {
    IPAddress address;
    uint16_t port = 0;
    unsigned long renewed = 0;
    bool active = false;
};
Subscriber subscribers[4];
WiFiUDP udp;
bool ready = false;
bool attempted = false;
bool replied = false;
bool controlled = false;
unsigned long lastAttempt = 0;
unsigned long lastReply = 0;
unsigned long lastControl = 0;

bool sendMessage(const IPAddress &destination, uint16_t port, OSCMessage &message) {
    if (message.hasError() || !udp.beginPacket(destination, port)) {
        Serial.println("OSC message preparation failed");
        return false;
    }
    message.send(udp);
    bool sent = udp.endPacket();
    if (message.hasError() || !sent) Serial.println("OSC send failed");
    return sent && !message.hasError();
}

// Calls send for each active subscriber and drops expired subscriptions.
template <typename Send>
void forEachSubscriber(Send send) {
    if (!ready || WiFi.status() != WL_CONNECTED) return;
    unsigned long now = millis();
    for (Subscriber &subscriber : subscribers) {
        if (!subscriber.active) continue;
        if (now - subscriber.renewed >= subscriptionMs) {
            subscriber.active = false;
            continue;
        }
        send(subscriber);
    }
}

bool sendLed(const IPAddress &destination, uint16_t port, const LedState &state) {
    char hex[ledPixelCount * 6 + 1];
    if (!formatRgbHex(state.colors, ledPixelCount, hex, sizeof(hex))) return false;
    const char *colors = hex;
    String mac = WiFi.macAddress();
    OSCMessage message("/tesi/v3/led");
    message.add(mac.c_str()).add(static_cast<int32_t>(state.manual)).add(static_cast<int32_t>(state.brightness));
    message.add(colors);
    return sendMessage(destination, port, message);
}

void sendStatus(const IPAddress &destination, uint16_t port, Behavior::Mode mode, bool muted) {
    String mac = WiFi.macAddress();
    String ip = WiFi.localIP().toString();
    OSCMessage response("/tesi/v3/status");
    response.add(mac.c_str()).add(ip.c_str()).add("v3-demo-osc6");
    response.add(static_cast<int32_t>(3));
    response.add(static_cast<int32_t>(WiFi.RSSI()));
    response.add(static_cast<int32_t>(mode));
    response.add(static_cast<int32_t>(muted));
    response.add(static_cast<int32_t>(esp_timer_get_time() / 1000000));
    sendMessage(destination, port, response);
}

bool hasTypes(OSCMessage &message, const char *types) {
    size_t count = strlen(types);
    if (message.size() != static_cast<int>(count)) return false;
    for (size_t i = 0; i < count; ++i) {
        if (message.getType(static_cast<int>(i)) != types[i]) return false;
    }
    return true;
}

bool replyPort(OSCMessage &message, int index, uint16_t &port) {
    int32_t value = message.getInt(index);
    if (value < 1024 || value > 65535) return false;
    port = static_cast<uint16_t>(value);
    return true;
}

bool parseControl(OSCMessage &message, const IPAddress &sender, OscControl &control) {
    const char *address = message.getAddress();
    const char *types;
    if (strcmp(address, "/tesi/v3/mute/set") == 0) {
        control.type = OscControlType::Mute;
        types = "siii";
    } else if (strcmp(address, "/tesi/v3/mode/set") == 0) {
        control.type = OscControlType::Mode;
        types = "siii";
    } else if (strcmp(address, "/tesi/v3/led/set") == 0) {
        control.type = OscControlType::Led;
        types = "siiiiiii";
    } else if (strcmp(address, "/tesi/v3/led/follow") == 0) {
        control.type = OscControlType::LedFollow;
        types = "sii";
    } else if (strcmp(address, "/tesi/v3/events/subscribe") == 0) {
        control.type = OscControlType::Subscribe;
        types = "siii";
    } else if (strcmp(address, "/tesi/v3/sound/pitch") == 0) {
        control.type = OscControlType::Pitch;
        types = "siif";
    } else if (strcmp(address, "/tesi/v3/sound/timbre") == 0) {
        control.type = OscControlType::Timbre;
        types = "siif";
    } else if (strcmp(address, "/tesi/v3/sound/level") == 0) {
        control.type = OscControlType::Level;
        types = "siif";
    } else if (strcmp(address, "/tesi/v3/sound/trigger") == 0) {
        control.type = OscControlType::Trigger;
        types = "sii";
    } else if (strcmp(address, "/tesi/v3/sound/get") == 0) {
        control.type = OscControlType::SoundGet;
        types = "sii";
    } else if (strcmp(address, "/tesi/v3/peer/trigger") == 0) {
        control.type = OscControlType::PeerTrigger;
        types = "sii";
    } else if (strcmp(address, "/tesi/v3/led/get") == 0) {
        control.type = OscControlType::LedGet;
        types = "sii";
    } else if (strcmp(address, "/tesi/v3/health/get") == 0) {
        control.type = OscControlType::HealthGet;
        types = "sii";
    } else {
        Serial.println("Ignoring unknown OSC address");
        return false;
    }
    if (!hasTypes(message, types)) {
        Serial.println("Ignoring OSC command with invalid types");
        return false;
    }
    char target[18] = {};
    if (message.getString(0, target, sizeof(target)) != sizeof(target) ||
        !WiFi.macAddress().equalsIgnoreCase(target)) return false;
    if (!replyPort(message, 1, control.replyPort)) {
        Serial.println("Ignoring OSC command with invalid reply port");
        return false;
    }
    control.sender = sender;
    control.requestId = message.getInt(2);
    int count = control.type == OscControlType::Led ? 5 :
                (control.type == OscControlType::Mute || control.type == OscControlType::Mode ||
                 control.type == OscControlType::Subscribe) ? 1 : 0;
    for (int i = 0; i < count; ++i) control.values[i] = message.getInt(i + 3);
    if (control.type == OscControlType::Pitch || control.type == OscControlType::Timbre ||
        control.type == OscControlType::Level) control.value = message.getFloat(3);
    return !message.hasError();
}
}

bool oscServicePoll(Behavior::Mode mode, bool muted, OscControl &control) {
    if (WiFi.status() != WL_CONNECTED) {
        if (ready) {
            udp.stop();
            ready = false;
            for (Subscriber &subscriber : subscribers) subscriber.active = false;
            Serial.println("OSC service disconnected");
        }
        attempted = false;
        return false;
    }
    unsigned long now = millis();
    if (!ready) {
        if (attempted && now - lastAttempt < retryMs) return false;
        attempted = true;
        lastAttempt = now;
        if (!udp.begin(listenPort)) {
            Serial.println("OSC service listen failed; retrying");
            return false;
        }
        ready = true;
        Serial.printf("OSC service listening on %u\n", listenPort);
    }
    int size = udp.parsePacket();
    if (size <= 0) return false;
    uint8_t packet[128];
    if (size > static_cast<int>(sizeof(packet)) ||
        udp.read(packet, size) != size) {
        udp.flush();
        Serial.println("Ignoring oversized or incomplete OSC packet");
        return false;
    }
    IPAddress sender = udp.remoteIP();
    if (!networkIsLocalUnicast(sender) || !validOscPacket(packet, size)) {
        Serial.println("Ignoring invalid OSC packet");
        return false;
    }
    OSCMessage message;
    message.fill(packet, size);
    if (message.hasError()) {
        Serial.println("OSC decoding failed");
        return false;
    }
    const char *address = message.getAddress();
    if (strcmp(address, "/tesi/v3/discover") == 0) {
        uint16_t port;
        if (!hasTypes(message, "i") || !replyPort(message, 0, port)) {
            Serial.println("Ignoring invalid OSC discovery");
            return false;
        }
        if (replied && now - lastReply < replyIntervalMs) return false;
        replied = true;
        lastReply = now;
        sendStatus(sender, port, mode, muted);
        return false;
    }
    if (strcmp(address, "/tesi/v3/ping") == 0) {
        uint16_t port;
        if (!hasTypes(message, "ii") || !replyPort(message, 0, port)) {
            Serial.println("Ignoring invalid OSC ping");
            return false;
        }
        if (replied && now - lastReply < replyIntervalMs) return false;
        replied = true;
        lastReply = now;
        OSCMessage response("/tesi/v3/pong");
        String mac = WiFi.macAddress();
        response.add(mac.c_str()).add(message.getInt(1));
        sendMessage(sender, port, response);
        return false;
    }
    if (!parseControl(message, sender, control)) return false;
    if (controlled && now - lastControl < controlIntervalMs) {
        Serial.println("OSC command rate limit exceeded");
        return false;
    }
    controlled = true;
    lastControl = now;
    return true;
}

void oscServiceReply(const OscControl &control, OscResult result) {
    String mac = WiFi.macAddress();
    OSCMessage response("/tesi/v3/ack");
    response.add(mac.c_str()).add(control.requestId).add(static_cast<int32_t>(result));
    sendMessage(control.sender, control.replyPort, response);
}

OscResult oscServiceSubscribe(const OscControl &control) {
    if (control.values[0] < 0 || control.values[0] > 1) return OscResult::InvalidValue;
    unsigned long now = millis();
    Subscriber *available = nullptr;
    for (Subscriber &subscriber : subscribers) {
        if (subscriber.active && now - subscriber.renewed >= subscriptionMs) subscriber.active = false;
        if (subscriber.active && subscriber.address == control.sender && subscriber.port == control.replyPort) {
            if (control.values[0] == 0) subscriber.active = false;
            else subscriber.renewed = now;
            return OscResult::Applied;
        }
        if (!subscriber.active && !available) available = &subscriber;
    }
    if (control.values[0] == 0) return OscResult::Applied;
    if (!available) return OscResult::Unavailable;
    available->address = control.sender;
    available->port = control.replyPort;
    available->renewed = now;
    available->active = true;
    return OscResult::Applied;
}

void oscServiceButtonPressed(uint8_t button) {
    forEachSubscriber([button](const Subscriber &subscriber) {
        String mac = WiFi.macAddress();
        OSCMessage message("/tesi/v3/button");
        message.add(mac.c_str()).add(static_cast<int32_t>(button));
        sendMessage(subscriber.address, subscriber.port, message);
    });
}

bool oscServiceSoundState(const OscControl &control, float pitch, float timbre, float level) {
    String mac = WiFi.macAddress();
    OSCMessage response("/tesi/v3/sound");
    response.add(mac.c_str()).add(control.requestId).add(pitch).add(timbre).add(level);
    return sendMessage(control.sender, control.replyPort, response);
}

bool oscServiceLedState(const OscControl &control, const LedState &state) {
    return sendLed(control.sender, control.replyPort, state);
}

bool oscServiceHealth(const OscControl &control) {
    String mac = WiFi.macAddress();
    OSCMessage response("/tesi/v3/health");
    response.add(mac.c_str());
    response.add(static_cast<int32_t>(ESP.getFreeHeap()));
    response.add(static_cast<int32_t>(ESP.getMinFreeHeap()));
    response.add(static_cast<int32_t>(WiFi.channel()));
    response.add(temperatureRead());
    return sendMessage(control.sender, control.replyPort, response);
}

void oscServiceLedChanged(const LedState &state) {
    forEachSubscriber([&state](const Subscriber &subscriber) {
        sendLed(subscriber.address, subscriber.port, state);
    });
}

void oscServicePlayed(float frequencyHz, uint8_t source, bool muted) {
    forEachSubscriber([=](const Subscriber &subscriber) {
        String mac = WiFi.macAddress();
        OSCMessage message("/tesi/v3/play");
        message.add(mac.c_str()).add(frequencyHz);
        message.add(static_cast<int32_t>(source)).add(static_cast<int32_t>(muted));
        sendMessage(subscriber.address, subscriber.port, message);
    });
}

void oscServicePeerReceived(const char *senderMac) {
    forEachSubscriber([senderMac](const Subscriber &subscriber) {
        String mac = WiFi.macAddress();
        OSCMessage message("/tesi/v3/peer");
        message.add(mac.c_str()).add(senderMac);
        sendMessage(subscriber.address, subscriber.port, message);
    });
}
