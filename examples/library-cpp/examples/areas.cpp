#include "shapes.hpp"

#include <iostream>
#include <stdexcept>

int main() {
    shapes::List list;
    shapes::add<shapes::Circle>(list, 2.0);
    shapes::add<shapes::Rectangle>(list, 3.0, 4.0);
    shapes::add<shapes::Rectangle>(list, 5.0, 5.0);

    for (const auto &shape : list) std::cout << shape->name() << ": " << shape->area() << '\n';
    std::cout << "Together: " << shapes::total_area(list) << '\n';

    try {
        shapes::Circle impossible(-1);
    } catch (const std::invalid_argument &problem) {
        std::cout << problem.what() << '\n';
    }
}
