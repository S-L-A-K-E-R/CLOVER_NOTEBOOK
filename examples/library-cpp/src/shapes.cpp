#include "shapes.hpp"
#include "checks.hpp"

#include <numbers>

namespace shapes {

Circle::Circle(double radius) : radius(checked(radius, "radius")) {}
std::string Circle::name() const { return "circle"; }
double Circle::area() const { return std::numbers::pi * radius * radius; }

Rectangle::Rectangle(double width, double height)
    : width(checked(width, "width")), height(checked(height, "height")) {}
std::string Rectangle::name() const { return width == height ? "square" : "rectangle"; }
double Rectangle::area() const { return width * height; }

double total_area(const List &list) {
    double total = 0;
    for (const auto &shape : list) total += shape->area();
    return total;
}

} // namespace shapes
