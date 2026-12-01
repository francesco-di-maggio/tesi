#include "../firmware/tesi-node/src/osc_request.h"

#include <assert.h>
#include <string.h>

int main() {
    uint8_t request[] = "/tesi/v3/discover\0\0\0,i\0\0\0\0\xa4\x76";
    static_assert(sizeof(request) == 29, "OSC request plus C terminator");
    uint16_t port = 0;
    assert(parseOscDiscovery(request, sizeof(request) - 1, port) && port == 42102);
    assert(!parseOscDiscovery(nullptr, sizeof(request) - 1, port));
    assert(!parseOscDiscovery(request, sizeof(request) - 2, port));
    request[18] = 1;
    assert(!parseOscDiscovery(request, sizeof(request) - 1, port));
    request[18] = 0;
    request[21] = 'f';
    assert(!parseOscDiscovery(request, sizeof(request) - 1, port));
    request[21] = 'i';
    request[26] = 0;
    request[27] = 1;
    assert(!parseOscDiscovery(request, sizeof(request) - 1, port));
    request[24] = 1;
    assert(!parseOscDiscovery(request, sizeof(request) - 1, port));
}
