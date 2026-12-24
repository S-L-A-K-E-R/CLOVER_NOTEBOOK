#include <stack>
#include <vector>
using namespace std;

CHECK("stack") {
    stack<int> a;
    for (int i = 0; i < 5; i++) a.push(i);
    a.emplace(whole(9)), a.pop();
    stack<int> b = a;
    b.top() = 7, a.swap(b);
    return a.top() == 7 && b.top() == 4 && a.size() == 5 && !a.empty() && a != b;
}
CHECK("stack: another container") {
    stack<int, vector<int>> a(vector{1, 2, 3});
    return a.top() == 3;
}
