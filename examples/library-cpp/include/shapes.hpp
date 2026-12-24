#pragma once

// The header is what programs include. It lists what the library can do.

#include <memory>
#include <string>
#include <vector>

namespace shapes {

// What every shape can do. Write a class of your own to add one.
class Shape {
  public:
    virtual ~Shape() = default;
    virtual std::string name() const = 0;
    virtual double area() const = 0;
};

class Circle : public Shape {
  public:
    // Throws std::invalid_argument if the radius is negative.
    explicit Circle(double radius);
    std::string name() const override;
    double area() const override;

  private:
    double radius;
};

class Rectangle : public Shape {
  public:
    Rectangle(double width, double height);
    std::string name() const override;
    double area() const override;

  private:
    double width, height;
};

using List = std::vector<std::unique_ptr<Shape>>;

// Adds a shape to a list: shapes::add<shapes::Circle>(list, 2.0). A template has
// its code in the header, because the compiler needs it in every program.
template <typename Kind, typename... Values>
Kind &add(List &list, Values... values) {
    auto shape = std::make_unique<Kind>(values...);
    Kind &added = *shape;
    list.push_back(std::move(shape));
    return added;
}

double total_area(const List &list);

} // namespace shapes
