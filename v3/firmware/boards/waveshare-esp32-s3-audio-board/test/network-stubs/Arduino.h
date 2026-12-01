#pragma once

#include <cstddef>
#include <string>

class String {
public:
    String(const char *value) : value_(value ? value : "") {}
    String(const std::string &value) : value_(value) {}

    String operator+(const String &other) const {
        return String(value_ + other.value_);
    }

    const char *c_str() const { return value_.c_str(); }
    size_t length() const { return value_.length(); }
    bool equalsIgnoreCase(const char *other) const;

private:
    std::string value_;
};

class TestSerial {
public:
    void println(const char *) {}

    template <typename... Args>
    void printf(const char *, Args...) {}
};

extern TestSerial Serial;
unsigned long millis();
