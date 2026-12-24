#include <fstream>
#include <string>
using namespace std;

CHECK("ofstream, ifstream, basic_ofstream, basic_ifstream") {
    {
        ofstream out("clover_f1.txt");
        out << "first " << whole(42) << "\nsecond\n";
    }
    {
        basic_ofstream<char> more("clover_f1.txt", ios::app);
        more << "third";
    }
    basic_ifstream<char> in("clover_f1.txt");
    string a, b, c;
    getline(in, a), getline(in, b), in >> c;
    return ifstream("clover_f1.txt").is_open() && a == "first 42" && b == "second" && c == "third" && !ifstream("clover_missing.txt");
}
CHECK("fstream, basic_fstream") {
    fstream both("clover_f2.txt", ios::in | ios::out | ios::trunc);
    both << "abcdef", both.seekp(2), both << 'X', both.seekg(0);
    string text;
    both >> text;
    static_assert(is_same_v<fstream, basic_fstream<char>>);
    return text == "abXdef";
}
CHECK("ofstream, ifstream: binary data") {
    int numbers[] = {1, 10, 13, (int)whole(-5)}, back[4] = {};
    ofstream("clover_f3.bin", ios::binary).write((char *)numbers, sizeof numbers);
    ifstream in("clover_f3.bin", ios::binary | ios::ate);
    bool size = in.tellg() == 16;
    in.seekg(0).read((char *)back, sizeof back);
    return size && back[2] == 13 && back[3] == -5 && in.gcount() == 16;
}
CHECK("filebuf, basic_filebuf") {
    filebuf file;
    basic_filebuf<char> other;
    bool open = file.open("clover_f4.txt", ios::out) && file.is_open();
    file.sputn("hi", 2), file.close();
    return open && other.open("clover_f4.txt", ios::in) && other.sbumpc() == 'h';
}
CHECK("wofstream, wifstream, wfstream, wfilebuf") {
    wofstream("clover_f5.txt") << L"wide " << 7;
    wifstream in("clover_f5.txt");
    wfstream again("clover_f5.txt", ios::in);
    wfilebuf file;
    wstring word, first;
    in >> word, again >> first;
    return word == L"wide" && first == word && file.open("clover_f5.txt", ios::in) && file.sgetc() == L'w';
}
