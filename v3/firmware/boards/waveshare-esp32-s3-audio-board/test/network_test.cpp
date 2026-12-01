#include "../tesi-node/src/network.h"

#include <WiFi.h>
#include <WiFiUdp.h>

#include <assert.h>
#include <ctype.h>
#include <string.h>
#include <string>

TestSerial Serial;
WiFiClass WiFi;
unsigned long testMillis = 1001;

static bool sameAddress(const IPAddress &left, const IPAddress &right) {
    for (int i = 0; i < 4; ++i) {
        if (left[i] != right[i]) return false;
    }
    return true;
}

bool String::equalsIgnoreCase(const char *other) const {
    if (!other) return false;
    std::string lhs(c_str());
    std::string rhs(other);
    if (lhs.size() != rhs.size()) return false;
    for (size_t i = 0; i < lhs.size(); ++i) {
        if (tolower(static_cast<unsigned char>(lhs[i])) !=
            tolower(static_cast<unsigned char>(rhs[i]))) return false;
    }
    return true;
}

bool IPAddress::operator==(const IPAddress &other) const {
    return sameAddress(*this, other);
}

String IPAddress::toString() const {
    return String(std::to_string(octets_[0]) + "." + std::to_string(octets_[1]) + "." +
                  std::to_string(octets_[2]) + "." + std::to_string(octets_[3]));
}

unsigned long millis() {
    return testMillis;
}

std::deque<WiFiUDP::Datagram> WiFiUDP::pending_;
static size_t nextReadLimit = static_cast<size_t>(-1);

void WiFiUDP::queuePacket(const IPAddress &sender, const std::string &message) {
    Datagram packet;
    packet.sender = sender;
    packet.bytes.assign(message.begin(), message.end());
    pending_.push_back(packet);
}

void WiFiUDP::limitNextRead(size_t length) {
    nextReadLimit = length;
}

void WiFiUDP::reset() {
    pending_.clear();
    nextReadLimit = static_cast<size_t>(-1);
}

int WiFiUDP::parsePacket() {
    if (hasCurrent_ && offset_ < current_.bytes.size()) return 0;
    hasCurrent_ = false;
    offset_ = 0;
    if (pending_.empty()) return 0;
    current_ = pending_.front();
    pending_.pop_front();
    hasCurrent_ = true;
    return static_cast<int>(current_.bytes.size());
}

int WiFiUDP::read(char *buffer, size_t length) {
    if (!hasCurrent_) return 0;
    size_t available = current_.bytes.size() - offset_;
    size_t count = available < length ? available : length;
    if (count > nextReadLimit) count = nextReadLimit;
    nextReadLimit = static_cast<size_t>(-1);
    for (size_t i = 0; i < count; ++i) buffer[i] = static_cast<char>(current_.bytes[offset_ + i]);
    offset_ += count;
    return static_cast<int>(count);
}

void WiFiUDP::flush() {
    hasCurrent_ = false;
    offset_ = 0;
}

static void queueEvent(const IPAddress &sender, const char *mac) {
    WiFiUDP::queuePacket(sender, std::string("TESI1 ") + mac);
}

int main() {
    WiFi.currentStatus = WL_CONNECTED;
    WiFi.address = IPAddress(192, 168, 8, 100);
    WiFi.mask = IPAddress(255, 255, 255, 0);
    WiFi.mac = "12:34:56:78:9A:BC";
    networkBegin("ssid", "password");
    const IPAddress localPeer(192, 168, 8, 101);
    assert(networkIsLocalUnicast(localPeer));
    assert(!networkIsLocalUnicast(WiFi.address));
    assert(!networkIsLocalUnicast(IPAddress(192, 168, 8, 0)));
    assert(!networkIsLocalUnicast(IPAddress(192, 168, 8, 255)));
    assert(!networkIsLocalUnicast(IPAddress(192, 168, 9, 2)));

    queueEvent(IPAddress(192, 168, 9, 2), "AA:BB:CC:DD:EE:FF");
    assert(!networkPollPeerEvent());

    queueEvent(IPAddress(192, 168, 8, 255), "AA:BB:CC:DD:EE:FF");
    assert(!networkPollPeerEvent());

    queueEvent(localPeer, "AA:BB:CC:DD:EE:GG");
    assert(!networkPollPeerEvent());

    WiFiUDP::queuePacket(localPeer, "TESI1");
    assert(!networkPollPeerEvent());

    queueEvent(localPeer, "aa:bb:cc:dd:ee:ff");
    assert(networkPollPeerEvent());
    assert(strcmp(networkLastPeerMac(), "AA:BB:CC:DD:EE:FF") == 0);

    WiFiUDP::queuePacket(localPeer, "TESI1 AA:BB:CC:DD:EE:FF extra");
    assert(!networkPollPeerEvent());
    queueEvent(localPeer, "AA:BB:CC:DD:EE:01");
    assert(networkPollPeerEvent());
    assert(strcmp(networkLastPeerMac(), "AA:BB:CC:DD:EE:01") == 0);

    WiFiUDP::limitNextRead(8);
    queueEvent(localPeer, "AA:BB:CC:DD:EE:01");
    assert(!networkPollPeerEvent());
    queueEvent(localPeer, "AA:BB:CC:DD:EE:02");
    assert(networkPollPeerEvent());

    queueEvent(localPeer, "12:34:56:78:9a:bc");
    assert(!networkPollPeerEvent());
    assert(strcmp(networkLastPeerMac(), "AA:BB:CC:DD:EE:02") == 0);

    WiFi.currentStatus = 0;
    assert(!networkSendPeerEvent());
    WiFi.currentStatus = WL_CONNECTED;
    assert(networkSendPeerEvent());

    return 0;
}
