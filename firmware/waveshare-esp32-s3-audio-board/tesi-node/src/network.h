#pragma once

void networkBegin(const char *ssid, const char *password);
bool networkPollPeerEvent();
void networkSendPeerEvent();
