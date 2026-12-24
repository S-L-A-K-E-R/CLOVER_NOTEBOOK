#include "checks.hpp"

#include <stdexcept>

namespace shapes {

double checked(double length, const std::string &what) {
    if (length < 0) throw std::invalid_argument("The " + what + " can't be negative.");
    return length;
}

} // namespace shapes
