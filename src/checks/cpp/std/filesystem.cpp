#include <filesystem>
#include <fstream>
#include <set>
#include <string>
using namespace std;
namespace fs = std::filesystem;

/* Each check works in a new folder. */
struct Folder {
    fs::path path;
    Folder(const char *name) : path(name) { fs::remove_all(path), fs::create_directory(path); }
    fs::path file(const char *name, const char *text = "clover") const {
        ofstream(path / name) << text;
        return path / name;
    }
};

CHECK("path, hash_value, swap, u8path") {
    fs::path a = str("dir/sub/file.tar.gz"), b = "other";
    int parts = 0;
    for (fs::path part : a) parts += !part.empty();
    bool split = a.filename() == "file.tar.gz" && a.extension() == ".gz" && a.stem() == "file.tar" && a.parent_path() == "dir/sub" && parts == 3;
    fs::swap(a, b);
    return split && a == "other" && (a / "x").string() == "other/x" && b.replace_extension("txt") == "dir/sub/file.tar.txt" &&
           fs::path("a/./b/../c").lexically_normal() == "a/c" && fs::path("/a/b").is_absolute() && fs::hash_value(a) == fs::hash_value("other") && fs::u8path("x") == "x";
}
CHECK("exists, is_regular_file, is_directory, file_size, is_empty, create_directory, create_directories") {
    Folder folder("clover_fs1");
    auto file = folder.file("a.txt");
    return fs::exists(file) && !fs::exists("clover_nothing") && fs::is_regular_file(file) && fs::is_directory(folder.path) && fs::file_size(file) == 6 &&
           !fs::is_empty(folder.path) && fs::create_directories(folder.path / "x/y") && !fs::create_directory(folder.path / "x") && fs::is_empty(folder.path / "x/y");
}
CHECK("copy_file, copy, rename, remove, remove_all, copy_options") {
    Folder folder("clover_fs2");
    auto a = folder.file("a"), b = folder.path / "b", c = folder.path / "c";
    bool copied = fs::copy_file(a, b) && !fs::copy_file(a, b, fs::copy_options::skip_existing);
    fs::rename(b, c);
    fs::create_directory(folder.path / "from"), folder.file("from/x");
    fs::copy(folder.path / "from", folder.path / "to", fs::copy_options::recursive);
    return copied && !fs::exists(b) && fs::file_size(c) == 6 && fs::exists(folder.path / "to/x") && fs::remove(c) && !fs::remove(c) && fs::remove_all(folder.path) >= 6;
}
CHECK("directory_iterator, directory_entry, begin, end") {
    Folder folder("clover_fs3");
    folder.file("a"), folder.file("b"), fs::create_directory(folder.path / "c");
    set<string> names;
    for (const fs::directory_entry &entry : fs::directory_iterator(folder.path))
        names.insert(entry.path().filename().string() + (entry.is_directory() ? "/" : ""));
    fs::directory_iterator walk(folder.path);
    return names == set<string>{"a", "b", "c/"} && distance(fs::begin(walk), fs::end(walk)) == 3;
}
CHECK("recursive_directory_iterator, directory_options") {
    Folder folder("clover_fs4");
    fs::create_directories(folder.path / "x/y"), folder.file("x/y/deep");
    int count = 0, depth = 0;
    fs::recursive_directory_iterator walk(folder.path, fs::directory_options::skip_permission_denied);
    for (auto end = fs::end(walk); walk != end; ++walk) count++, depth = max(depth, walk.depth());
    return count == 3 && depth == 2;
}
CHECK("status, symlink_status, status_known, file_status, file_type, is_symlink, is_block_file, is_character_file, is_fifo, is_socket, is_other") {
    Folder folder("clover_fs5");
    auto file = folder.file("a");
    fs::file_status status = fs::status(file);
    return status.type() == fs::file_type::regular && fs::symlink_status(folder.path).type() == fs::file_type::directory && fs::status_known(status) &&
           !fs::is_symlink(file) && !fs::is_block_file(file) && !fs::is_character_file(file) && !fs::is_fifo(file) && !fs::is_socket(file) && !fs::is_other(file);
}
CHECK("current_path, absolute, canonical, weakly_canonical, relative, proximate, equivalent") {
    Folder folder("clover_fs6");
    auto file = folder.file("a");
    return fs::absolute(file).is_absolute() && fs::canonical(folder.path / "." / "a").filename() == "a" && fs::weakly_canonical(folder.path / "new").filename() == "new" &&
           fs::relative(file, folder.path) == "a" && fs::proximate(file, folder.path) == "a" && fs::equivalent(file, folder.path / "./a") && !fs::current_path().empty();
}
CHECK("resize_file") {
    Folder folder("clover_fs7");
    auto file = folder.file("a");
    fs::resize_file(file, whole(3));
    return fs::file_size(file) == 3;
}
CHECK("last_write_time, file_time_type") {
    Folder folder("clover_fs8");
    auto file = folder.file("a");
    fs::file_time_type before = fs::last_write_time(file);
    fs::last_write_time(file, before - chrono::hours(1));
    bool set = before - fs::last_write_time(file) == chrono::hours(1);
    ofstream(file, ios::app) << "more";
    auto age = chrono::file_clock::now() - fs::last_write_time(file);
    return set && fs::last_write_time(file) >= before && age >= chrono::seconds(0) && age < chrono::minutes(1);
}
CHECK("create_symlink, create_directory_symlink, read_symlink, copy_symlink") {
    Folder folder("clover_fs9");
    folder.file("a");
    fs::create_symlink("a", folder.path / "link"), fs::create_directory_symlink(".", folder.path / "loop");
    fs::copy_symlink(folder.path / "link", folder.path / "copy");
    return fs::read_symlink(folder.path / "copy") == "a";
}
CHECK("create_hard_link") {
    Folder folder("clover_fs10");
    auto file = folder.file("a");
    fs::create_hard_link(file, folder.path / "b");
    ofstream(file) << "changed";
    return fs::file_size(folder.path / "b") == 7;
}
CHECK("hard_link_count") {
    Folder folder("clover_fs12");
    auto file = folder.file("a");
    bool alone = fs::hard_link_count(file) == 1;
    fs::create_hard_link(file, folder.path / "b");
    bool both = fs::hard_link_count(file) == 2 && fs::hard_link_count(folder.path / "b") == 2;
    fs::remove(file);
    return alone && both && fs::hard_link_count(folder.path / "b") == 1;
}
CHECK("permissions, perms, perm_options") {
    Folder folder("clover_fs11");
    auto file = folder.file("a");
    fs::permissions(file, fs::perms::owner_write, fs::perm_options::remove);
    return (fs::status(file).permissions() & fs::perms::owner_write) == fs::perms::none;
}
CHECK("space, space_info") {
    fs::space_info room = fs::space(".");
    return room.capacity > 0;
}
CHECK("temp_directory_path") {
    fs::path file = fs::temp_directory_path() / "clover_fs13";
    ofstream(file) << "temporary";
    bool there = fs::is_directory(fs::temp_directory_path()) && fs::file_size(file) == 9;
    return there && fs::remove(file) && !fs::exists(file);
}
CHECK("filesystem_error") {
    try { fs::file_size("clover_nothing"); } catch (const fs::filesystem_error &e) {
        return e.path1() == "clover_nothing" && e.code() == errc::no_such_file_or_directory;
    }
    return 0;
}
CHECK("ranges::enable_view, ranges::enable_borrowed_range") {
    return ranges::enable_view<fs::directory_iterator> && ranges::enable_borrowed_range<fs::recursive_directory_iterator>;
}
