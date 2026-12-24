#include <typeinfo>
#include <string_view>
using namespace std;

struct Shape { virtual ~Shape() {} };
struct Circle : Shape {};
CHECK("type_info") {
    Circle circle;
    Shape &shape = circle;
    const type_info &type = typeid(shape);
    return type == typeid(Circle) && type != typeid(Shape) && string_view(type.name()).contains("Circle") && type.hash_code() == typeid(Circle).hash_code() && whole(1);
}
CHECK("bad_cast") {
    Shape shape;
    Shape &any = shape;
    try { (void)dynamic_cast<Circle &>(any); } catch (const bad_cast &) { return whole(1); }
    return 0;
}
CHECK("bad_typeid") {
    Shape *none = (Shape *)whole(0);
    try { return typeid(*none) == typeid(Shape); } catch (const bad_typeid &) { return 1; }
}
