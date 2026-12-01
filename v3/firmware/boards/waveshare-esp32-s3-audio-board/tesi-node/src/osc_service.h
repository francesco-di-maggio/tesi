#pragma once

#include <tesi/behavior.h>
#include <IPAddress.h>
#include <stdint.h>

enum class OscControlType : uint8_t {
    Mute, Mode, Led, LedFollow, Subscribe, Pitch, Timbre, Level, Trigger, SoundGet, PeerTrigger
};
enum class OscResult : int32_t { Applied = 0, InvalidValue = 1, Unavailable = 2 };

struct OscControl {
    OscControlType type;
    IPAddress sender;
    uint16_t replyPort;
    int32_t requestId;
    int32_t values[5];
    float value;
};

bool oscServicePoll(Behavior::Mode mode, bool muted, OscControl &control);
void oscServiceReply(const OscControl &control, OscResult result);
OscResult oscServiceSubscribe(const OscControl &control);
void oscServiceButtonPressed(uint8_t button);
bool oscServiceSoundState(const OscControl &control, float pitch, float timbre, float level);
