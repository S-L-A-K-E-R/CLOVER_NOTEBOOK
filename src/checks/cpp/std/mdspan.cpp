#include <mdspan>
#include <vector>
using namespace std;

CHECK("mdspan, extents, dextents") {
    vector<int> data = {1, 2, 3, 4, 5, (int)whole(6)};
    mdspan table(data.data(), 2, 3);
    mdspan<int, extents<int, 2, dynamic_extent>> mixed(data.data(), 3);
    mdspan<int, dextents<size_t, 2>> free(data.data(), 3, 2);
    table[1, 2] = 60;
    return table[0, 1] == 2 && table.extent(0) == 2 && table.rank() == 2 && table.size() == 6 && mixed[1, 0] == 4 && free[2, 1] == 60;
}
CHECK("layout_left, layout_right, layout_stride, default_accessor") {
    int data[] = {1, 2, 3, 4, 5, 6};
    using Shape = extents<int, 2, 3>;
    mdspan<int, Shape, layout_left> left(data);
    mdspan<int, Shape, layout_right, default_accessor<int>> right(data);
    mdspan<int, extents<int, 3>, layout_stride> even(data, layout_stride::mapping(extents<int, 3>(), array{2}));
    return left[1, 0] == 2 && right[1, 0] == 4 && even[2] == 5 && left.stride(1) == 2;
}
CHECK("dims, aligned_accessor") {
    // standard: c++26
    alignas(16) int data[] = {1, 2, 3, 4};
    mdspan<int, dims<2>, layout_right, aligned_accessor<int, 16>> table(data, 2, 2);
    return table[1, 0] == 3;
}
