#include <queue>
#include <string>
using namespace std;

CHECK("queue") {
    queue<string> a;
    a.push("a"), a.emplace(3, 'b'), a.push(str("c")), a.pop();
    return a.front() == "bbb" && a.back() == "c" && a.size() == 2 && !a.empty();
}
CHECK("priority_queue") {
    priority_queue<int> a;
    priority_queue<int, vector<int>, greater<>> b;
    for (int x : {5, 1, 9, 3, (int)whole(7)}) a.push(x), b.push(x);
    string down, up;
    for (; !a.empty(); a.pop(), b.pop()) down += to_string(a.top()), up += to_string(b.top());
    return down == "97531" && up == "13579";
}
