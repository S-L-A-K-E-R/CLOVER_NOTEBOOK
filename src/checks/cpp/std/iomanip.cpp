#include <iomanip>
#include <sstream>
#include <string>
using namespace std;

CHECK("setw, setfill, setprecision, setbase") {
    ostringstream out;
    out << setw(5) << whole(42) << '|' << setfill('0') << setw(4) << 7 << '|' << setprecision(3) << num(3.14159) << '|' << setbase(16) << 255;
    return out.str() == "   42|0007|3.14|ff";
}
CHECK("setiosflags, resetiosflags") {
    ostringstream out;
    out << setiosflags(ios::showpos | ios::hex) << whole(5) << resetiosflags(ios::showpos) << 5;
    return out.str() == "+55";
}
CHECK("quoted") {
    stringstream both;
    string back;
    both << quoted(str("say \"hi\" \\")), both >> quoted(back);
    return both.str() == R"("say \"hi\" \\")" && back == "say \"hi\" \\";
}
CHECK("put_time, get_time") {
    tm date = {};
    istringstream in(str("24.12.2026 18:30"));
    ostringstream out;
    in >> get_time(&date, "%d.%m.%Y %H:%M"), out << put_time(&date, "%Y-%m-%d %H:%M");
    return !in.fail() && out.str() == "2026-12-24 18:30";
}
CHECK("put_money, get_money") {
    ostringstream out;
    istringstream in(str("250"));
    long double value = 0;
    out << put_money(string("123")), in >> get_money(value);
    return out.str() == "123" && value == 250;
}
