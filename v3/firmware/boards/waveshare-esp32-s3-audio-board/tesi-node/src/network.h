#pragma once

class IPAddress;

void networkBegin(const char *ssid, const char *password);
bool networkPollPeerEvent();
bool networkSendPeerEvent();
bool networkIsLocalUnicast(const IPAddress &address);
