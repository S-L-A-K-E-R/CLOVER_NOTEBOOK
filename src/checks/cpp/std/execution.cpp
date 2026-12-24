#include <execution>
#include <algorithm>
#include <numeric>
#include <vector>
using namespace std;

CHECK("execution::seq, execution::sequenced_policy") {
    vector<int> a = {3, 1, (int)whole(2)};
    sort(execution::seq, a.begin(), a.end());
    return a[0] == 1 && a[2] == 3 && is_same_v<remove_cvref_t<decltype(execution::seq)>, execution::sequenced_policy>;
}
CHECK("execution::par, execution::par_unseq, execution::unseq, execution::parallel_policy, execution::parallel_unsequenced_policy, execution::unsequenced_policy") {
    vector<int> a(1000, whole(2));
    static_assert(is_same_v<remove_cvref_t<decltype(execution::par)>, execution::parallel_policy> && is_same_v<remove_cvref_t<decltype(execution::unseq)>, execution::unsequenced_policy> &&
                  is_same_v<remove_cvref_t<decltype(execution::par_unseq)>, execution::parallel_unsequenced_policy>);
    for_each(execution::unseq, a.begin(), a.end(), [](int &x) { x++; });
    return reduce(execution::par, a.begin(), a.end()) == 3000 && count(execution::par_unseq, a.begin(), a.end(), 3) == 1000;
}
CHECK("is_execution_policy, is_execution_policy_v") {
    return is_execution_policy<execution::parallel_policy>::value && !is_execution_policy_v<int> && whole(1);
}
