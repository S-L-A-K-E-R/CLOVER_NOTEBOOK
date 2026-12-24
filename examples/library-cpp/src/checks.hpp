#pragma once

// A private header. Programs can't include it, because it is not in include/.

#include <string>

namespace shapes {

// Returns the length, or throws std::invalid_argument if it is negative.
double checked(double length, const std::string &what);

} // namespace shapes
