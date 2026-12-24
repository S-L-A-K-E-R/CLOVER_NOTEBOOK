#include <chrono>
#include <format>
#include <sstream>
#include <string>
using namespace std;
using namespace std::chrono;

CHECK("duration, duration_cast, hours, minutes, seconds, milliseconds, microseconds, nanoseconds") {
    seconds a = 1h + 2min + seconds(whole(3));
    return a.count() == 3723 && duration_cast<minutes>(a) == 62min && a > hours(1) && milliseconds(1500) + microseconds(5) == nanoseconds(1500005000) && duration<double>(1500ms).count() == 1.5 && 90min % 1h == 30min;
}
CHECK("days, weeks, months, years") {
    return weeks(whole(2)) == days(14) && years(4) == months(48) && days(1) == 24h;
}
CHECK("floor, ceil, round, abs, duration_values, treat_as_floating_point, treat_as_floating_point_v") {
    milliseconds a(whole(2700));
    static_assert(treat_as_floating_point<double>::value && !treat_as_floating_point_v<int>);
    return floor<seconds>(a) == 2s && ceil<seconds>(a) == 3s && round<seconds>(a) == 3s && chrono::abs(-a) == a && duration_values<int>::zero() == 0;
}
CHECK("system_clock, time_point, time_point_cast, sys_time, sys_seconds, sys_days") {
    system_clock::time_point now = system_clock::now();
    sys_seconds rounded = time_point_cast<seconds>(now);
    sys_time<hours> hour = floor<hours>(now);
    return now > sys_days(2024y / 1 / 1) && now - rounded < 1s && now >= hour && system_clock::from_time_t(system_clock::to_time_t(now)) <= now;
}
CHECK("steady_clock, high_resolution_clock, is_clock, is_clock_v") {
    auto start = steady_clock::now();
    auto other = high_resolution_clock::now();
    volatile int work = 0;
    for (int i = 0; i < 100000; i++) work = work + i;
    static_assert(steady_clock::is_steady && is_clock<system_clock>::value && !is_clock_v<int>);
    return steady_clock::now() >= start && high_resolution_clock::now() >= other;
}
CHECK("file_clock, file_time") {
    file_time<file_clock::duration> now = file_clock::now();
    return file_clock::to_sys(now) > sys_days(2024y / 1 / 1);
}
CHECK("local_t, local_time, local_days, local_seconds") {
    local_days day(2026y / December / 24);
    local_seconds evening = day + 18h;
    static_assert(is_same_v<local_seconds, local_time<seconds>> && is_same_v<local_seconds::clock, local_t>);
    return evening - day == hours(whole(18));
}
CHECK("day, month, year, year_month_day, weekday, sys_days") {
    year_month_day date(year(whole(2026)), December, day(24));
    weekday name = sys_days(date);
    return date.ok() && !(2026y / 2 / 30).ok() && year(2024).is_leap() && !date.year().is_leap() && name == Thursday && name.iso_encoding() == 4 && year_month_day(sys_days(date) + days(8)) == 2027y / 1 / 1;
}
CHECK("last, last_spec, month_day, month_day_last, year_month, year_month_day_last") {
    year_month_day_last end = year(whole(2024)) / February / last;
    year_month start = 2026y / January;
    month_day birthday = March / 5;
    month_day_last anyway = April / last;
    static_assert(is_same_v<decltype(last), const last_spec>);
    return end.day() == 29d && start + months(13) == 2027y / 2 && birthday.ok() && anyway.month() == month(4);
}
CHECK("weekday_indexed, weekday_last, month_weekday, month_weekday_last, year_month_weekday, year_month_weekday_last") {
    weekday_indexed second = Tuesday[2];
    weekday_last final = Friday[last];
    month_weekday a = May / second;
    month_weekday_last b = May / final;
    year_month_weekday c = year(whole(2026)) / May / second;
    year_month_weekday_last d = 2026y / May / final;
    return a.ok() && b.ok() && year_month_day(sys_days(c)) == 2026y / 5 / 12 && year_month_day(sys_days(d)) == 2026y / 5 / 29;
}
CHECK("January, February, March, April, May, June, July, August, September, October, November, December") {
    unsigned sum = 0, at = 0;
    for (month m : {January, February, March, April, May, June, July, August, September, October, November, December}) sum += unsigned(m) == ++at;
    return sum == whole(12);
}
CHECK("Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday") {
    unsigned sum = 0, at = 0;
    for (weekday w : {Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday}) sum += w.iso_encoding() == ++at;
    return sum == whole(7) && Monday - Sunday == days(1);
}
CHECK("hh_mm_ss, is_am, is_pm, make12, make24") {
    hh_mm_ss time(milliseconds(whole(49530250)));
    return time.hours() == 13h && time.minutes() == 45min && time.seconds() == 30s && time.subseconds() == 250ms && is_pm(13h) && is_am(1h) && make12(13h) == 1h && make24(1h, true) == 13h;
}
CHECK("chrono: format and output") {
    ostringstream out;
    out << 5ms << ' ' << 2026y / 12 / 24;
    return format("{:%Y-%m-%d %H:%M}", sys_days(2026y / 12 / 24) + hours(whole(18))) == "2026-12-24 18:00" && format("{:%A}", Thursday) == "Thursday" && out.str() == "5ms 2026-12-24";
}
CHECK("local_info, sys_info, nonexistent_local_time, ambiguous_local_time") {
    sys_info info = {};
    info.abbrev = "UTC", info.offset = seconds(whole(3600));
    local_info both = {local_info::unique, info, {}};
    static_assert(is_base_of_v<runtime_error, nonexistent_local_time> && is_base_of_v<runtime_error, ambiguous_local_time>);
    return both.first.offset == 1h && both.result == local_info::unique;
}
CHECK("time zones") {
    zoned_time paris("Europe/Paris", sys_days(2026y / 7 / 1));
    return paris.get_local_time() == local_days(2026y / 7 / 1) + 2h && locate_zone("UTC") && current_zone();
}
CHECK("chrono: parse") {
    istringstream in(str("2026-12-24"));
    sys_days day;
    in >> parse("%F", day);
    return day == sys_days(2026y / 12 / 24);
}
CHECK("utc_clock, tai_clock, gps_clock") {
    return utc_clock::now() > utc_clock::time_point() && tai_clock::now() > tai_clock::time_point() && gps_clock::now() > gps_clock::time_point();
}
