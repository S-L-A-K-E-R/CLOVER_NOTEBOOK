#include <algorithm>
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
    volatile unsigned work = 0;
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
CHECK("time zones: zoned_time, zoned_traits, zoned_seconds, choose") {
    zoned_time paris("Europe/Paris", sys_days(2026y / 7 / 1));
    zoned_seconds tokyo("Asia/Tokyo", sys_seconds(paris.get_sys_time()));
    zoned_time twice("Europe/Paris", local_days(2026y / 10 / 25) + 2h + minutes(whole(30)), choose::latest);
    static_assert(is_same_v<decltype(zoned_traits<const time_zone *>::default_zone()), const time_zone *>);
    return paris.get_local_time() == local_days(2026y / 7 / 1) + 2h && format("{:%F %T %Z}", tokyo) == "2026-07-01 09:00:00 JST" && twice.get_info().abbrev == "CET" && twice.get_sys_time() == sys_days(2026y / 10 / 25) + 1h + 30min;
}
CHECK("time zones: time_zone, locate_zone, current_zone, time_zone_link") {
    const time_zone *paris = locate_zone(str("Europe/Paris"));
    sys_info summer = paris->get_info(sys_days(2026y / July / 1));
    // Kolkata was called Calcutta.
    const time_zone *old = locate_zone("Asia/Calcutta");
    bool unknown = false;
    try { (void)locate_zone(str("Nowhere/Town")); } catch (const runtime_error &) { unknown = true; }
    return summer.offset == 2h && summer.save == 1h && summer.abbrev == "CEST" && summer.begin == sys_days(2026y / 3 / 29) + 1h && old->name() == "Asia/Kolkata" && current_zone() && unknown && is_same_v<time_zone_link, remove_cvref_t<decltype(get_tzdb().links[0])>>;
}
CHECK("time zones: the past, rules for the future and the southern half") {
    auto hours_at = [](const char *zone, sys_days day) { return format("{:%z %Z}", zoned_time(zone, day)); };
    return hours_at("America/New_York", 1974y / 1 / 15) == "-0400 EDT" && hours_at("Europe/London", 1970y / 1 / 1) == "+0100 BST" && hours_at("Australia/Sydney", 2026y / 1 / 1) == "+1100 AEDT" && hours_at("Europe/Paris", 2500y / 7 / 1) == "+0200 CEST" && hours_at("Asia/Kathmandu", 2026y / 1 / 1) == "+0545 +0545" && hours_at("Europe/Dublin", 2026y / 7 / 1) == "+0100 IST";
}
CHECK("time zones: tzdb, tzdb_list, get_tzdb, get_tzdb_list, reload_tzdb, remote_version, leap_second") {
    const tzdb &all = get_tzdb();
    const leap_second &last = all.leap_seconds.back();
    return !all.version.empty() && remote_version() == all.version && &reload_tzdb() == &all && &get_tzdb_list().front() == &all && all.zones.size() > 300 && is_sorted(all.zones.begin(), all.zones.end()) && all.leap_seconds.size() == 27 && last == sys_days(2017y / 1 / 1) && last.value() == 1s;
}
CHECK("time zones: a time that is skipped or comes twice") {
    const time_zone *paris = locate_zone("Europe/Paris");
    local_seconds gap = local_days(2026y / 3 / 29) + 2h + minutes(whole(30)), both = local_days(2026y / 10 / 25) + 2h + 30min;
    bool skipped = false, twice = false;
    try { (void)paris->to_sys(gap); } catch (const nonexistent_local_time &e) { skipped = string(e.what()).contains("CEST"); }
    try { (void)paris->to_sys(both); } catch (const ambiguous_local_time &e) { twice = string(e.what()).contains("CEST"); }
    return skipped && twice && paris->get_info(gap).result == local_info::nonexistent && paris->get_info(both).result == local_info::ambiguous && paris->to_sys(both, choose::earliest) + 1h == paris->to_sys(both, choose::latest);
}
CHECK("chrono: parse, from_stream") {
    istringstream in(str("2026-12-24 18:05:09.250 +0100 CET rest"));
    sys_time<milliseconds> moment;
    string zone, after;
    minutes offset;
    in >> parse("%F %T %z %Z", moment, zone, offset) >> after;
    istringstream wrong(str("2026-02-30"));
    sys_days day;
    from_stream(wrong, "%F", day);
    return moment == sys_days(2026y / 12 / 24) + 17h + 5min + 9s + 250ms && zone == "CET" && offset == 60min && after == "rest" && wrong.fail();
}
CHECK("chrono: parse every kind of value") {
    auto read = [](const char *text, const char *format, auto value) {
        istringstream in(str(text));
        in >> parse(format, value);
        return in.fail() ? decltype(value){} : value;
    };
    return read("1:30", "%H:%M", 0min) == 90min && read("Thu 24 dec 26", "%a %d %b %y", sys_days()) == sys_days(2026y / 12 / 24) && read("2026-W52-4", "%G-W%V-%u", year_month_day()) == 2026y / 12 / 24 && read("2024 366", "%Y %j", local_days()) == local_days(2024y / 12 / 31) && read("11:15 PM", "%I:%M %p", 0min) == 1395min && read("Friday", "%A", weekday()) == Friday && read("March", "%B", month()) == March && read("7", "%d", day()) == day(7) && read("1999", "%Y", year()) == 1999y && read("02/29", "%m/%d", month_day()) == February / 29 && read("2026-12", "%Y-%m", year_month()) == 2026y / 12;
}
CHECK("utc_clock, utc_time, utc_seconds, leap_second_info, get_leap_second_info") {
    istringstream in(str("2016-12-31 23:59:60"));
    utc_seconds extra;
    in >> parse("%F %T", extra);
    leap_second_info info = get_leap_second_info(extra);
    return utc_clock::now() > extra && info.is_leap_second && info.elapsed == 27s && format("{:%F %T}", extra) == "2016-12-31 23:59:60" && utc_clock::to_sys(extra + 1s) == sys_days(2017y / 1 / 1);
}
CHECK("tai_clock, tai_time, tai_seconds, gps_clock, gps_time, gps_seconds, clock_cast, clock_time_conversion") {
    sys_seconds noon = sys_days(2026y / 12 / 24) + hours(whole(12));
    tai_seconds tai = clock_cast<tai_clock>(noon);
    gps_seconds gps = clock_cast<gps_clock>(tai);
    static_assert(is_same_v<decltype(clock_time_conversion<utc_clock, system_clock>{}(noon)), utc_seconds>);
    return tai_clock::now() > tai && gps_clock::now() > gps_seconds() && format("{:%T} {:%T}", tai, gps) == "12:00:37 12:00:18" && clock_cast<system_clock>(gps) == noon && clock_cast<file_clock>(gps) == clock_cast<file_clock>(noon);
}
CHECK("local_time_format") {
    string name = str("XYZ");
    seconds offset = 5h + 30min;
    local_seconds evening = local_days(2026y / 12 / 24) + 18h;
    return format("{:%F %R %Z %z}", local_time_format(evening, &name, &offset)) == "2026-12-24 18:00 XYZ +0530";
}
