#include <typeindex>
#include <map>
#include <unordered_map>
using namespace std;

CHECK("type_index") {
    map<type_index, int> a = {{typeid(int), 1}, {typeid(double), (int)whole(2)}};
    unordered_map<type_index, int> b = {{typeid(char), 3}};
    return a[typeid(double)] == 2 && b.at(typeid(char)) == 3 && type_index(typeid(int)) == typeid(int) && same(type_index(typeid(int)).name(), typeid(int).name());
}
