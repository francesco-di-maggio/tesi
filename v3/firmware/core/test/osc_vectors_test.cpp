#include <tesi/osc_packet.h>

#include <stdint.h>
#include <stdlib.h>

#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

// Checks validOscPacket against the shared protocol/vectors/osc-udp.tsv.
int main(int argc, char **argv) {
    if (argc != 2) {
        std::cerr << "usage: osc_vectors_test <osc-udp.tsv>\n";
        return 2;
    }
    std::ifstream file(argv[1]);
    if (!file) {
        std::cerr << "cannot open " << argv[1] << "\n";
        return 2;
    }

    int checked = 0;
    int failed = 0;
    std::string line;
    while (std::getline(file, line)) {
        if (line.empty() || line[0] == '#') continue;
        std::istringstream fields(line);
        std::string name, valid, hex;
        std::getline(fields, name, '\t');
        std::getline(fields, valid, '\t');
        std::getline(fields, hex, '\t');
        if (hex.empty() || hex.size() % 2 != 0) {
            std::cerr << name << ": malformed hex\n";
            return 2;
        }
        std::vector<uint8_t> packet;
        for (size_t i = 0; i < hex.size(); i += 2) {
            packet.push_back(static_cast<uint8_t>(strtoul(hex.substr(i, 2).c_str(), nullptr, 16)));
        }
        bool accepted = validOscPacket(packet.data(), packet.size());
        if (accepted != (valid == "1")) {
            std::cerr << "FAIL " << name << ": expected " << (valid == "1" ? "accept" : "reject") << "\n";
            ++failed;
        }
        ++checked;
    }
    if (checked == 0) {
        std::cerr << "no vectors found\n";
        return 2;
    }
    return failed == 0 ? 0 : 1;
}
