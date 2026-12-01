# Host-side tests: build with the computer's C++ compiler, no hardware needed.
#   make test            run everything
#   make run-behavior    run one test
CXX ?= c++
OUT := build
CORE := core
CORE_SRC := $(CORE)/src/tesi
BOARD := boards/waveshare-esp32-s3-audio-board
NODE_SRC := $(BOARD)/tesi-node/src
BOARD_TEST := $(BOARD)/test
CPPFLAGS := -I $(CORE)/src

CORE_TESTS := behavior debounce hex osc_packet osc_vectors synth
BOARD_TESTS := led audio network
TESTS := $(CORE_TESTS) $(BOARD_TESTS)
VECTORS := ../protocol/vectors/osc-udp.tsv

.PHONY: test clean

test: $(addprefix run-,$(TESTS))

# Not .PHONY: make skips pattern rules for phony targets. No file named run-* exists, so these always run.
run-%: $(OUT)/%
	./$<

run-osc_vectors: $(OUT)/osc_vectors $(VECTORS)
	./$(OUT)/osc_vectors $(VECTORS)

$(OUT)/behavior: $(CORE)/test/behavior_test.cpp $(CORE_SRC)/behavior.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++11 $(CPPFLAGS) $^ -o $@

$(OUT)/debounce: $(CORE)/test/debounce_test.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++11 $(CPPFLAGS) $^ -o $@

$(OUT)/hex: $(CORE)/test/hex_test.cpp $(CORE_SRC)/hex.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++11 $(CPPFLAGS) $^ -o $@

$(OUT)/osc_packet: $(CORE)/test/osc_packet_test.cpp $(CORE_SRC)/osc_packet.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++11 $(CPPFLAGS) $^ -o $@

$(OUT)/osc_vectors: $(CORE)/test/osc_vectors_test.cpp $(CORE_SRC)/osc_packet.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++11 $(CPPFLAGS) $^ -o $@

$(OUT)/synth: $(CORE)/test/synth_test.cpp $(CORE_SRC)/synth.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++11 $(CPPFLAGS) $^ -o $@

$(OUT)/led: $(BOARD_TEST)/led_test.cpp $(NODE_SRC)/led.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++11 $(CPPFLAGS) -I $(BOARD_TEST)/stubs $^ -o $@

$(OUT)/audio: $(BOARD_TEST)/audio_test.cpp $(NODE_SRC)/audio.cpp $(CORE_SRC)/synth.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++17 $(CPPFLAGS) -I $(BOARD_TEST)/audio-stubs $^ -o $@

$(OUT)/network: $(BOARD_TEST)/network_test.cpp $(NODE_SRC)/network.cpp
	@mkdir -p $(OUT)
	$(CXX) -std=c++17 $(CPPFLAGS) -I $(BOARD_TEST)/network-stubs $^ -o $@

clean:
	rm -rf $(OUT)
