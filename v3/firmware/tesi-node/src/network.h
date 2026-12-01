#pragma once

void networkBegin(const char *ssid, const char *password);
bool networkPoll();
void networkSendEvent();
