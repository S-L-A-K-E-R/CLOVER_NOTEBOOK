#include <iostream>
#include <string>
using namespace std;

CHECK("cout") {
    // prints: clover 42 1.5 1\nx
    cout << "clover " << whole(42) << ' ' << num(1.5) << ' ' << true << endl << 'x' << flush;
    return cout.good();
}
CHECK("cin") {
    // input: 12 3.5 word\nthe whole line
    int a = 0;
    double b = 0;
    string word, line;
    cin >> a >> b >> word;
    getline(cin >> ws, line);
    return a == 12 && b == 3.5 && word == "word" && line == "the whole line";
}
CHECK("cin: text where a number should be") {
    // input: abc 7
    int a = 1, b = 0;
    cin >> a;
    bool failed = cin.fail() && a == 0;
    cin.clear();
    string word;
    cin >> word >> b;
    return failed && word == "abc" && b == 7;
}
CHECK("cerr, clog") {
    // errors: wrong 1 noted 2
    cerr << "wrong " << whole(1) << ' ';
    clog << "noted " << 2 << flush;
    return cerr.good() && (cerr.flags() & ios::unitbuf);
}
CHECK("wcout, wcin, wcerr, wclog") {
    return wcout.rdbuf() && wcin.rdbuf() && wcerr.rdbuf() && wclog.rdbuf() && wcin.tie() == &wcout;
}
