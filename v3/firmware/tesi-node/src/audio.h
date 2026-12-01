#pragma once

bool audioBegin();
bool audioTrigger(float frequencyHz, bool remote);
bool audioSetMuted(bool muted);
bool audioSetSound(float timbre, float level);
