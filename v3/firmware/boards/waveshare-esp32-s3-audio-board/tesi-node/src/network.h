#pragma once

class IPAddress;

void networkBegin(const char *ssid, const char *password);
bool networkPollPeerEvent();
bool networkSendPeerEvent();
// MAC of the sender of the last accepted peer event, uppercase.
const char *networkLastPeerMac();
bool networkIsLocalUnicast(const IPAddress &address);
