#include <stacktrace>
using namespace std;

CHECK("stacktrace") {
    return stacktrace::current().size() > 0;
}
