#include <string.h>
#include <time.h>

/* 2024-02-29 13:05:09 UTC, a Thursday */
static const time_t moment = 1709211909;

CHECK("time, time_t") {
    time_t stored = 0, now = time(&stored);
    return now == stored && now > 1700000000;
}
CHECK("difftime") { return difftime(moment + 90, moment) == 90; }
CHECK("gmtime, struct tm") {
    struct tm *t = gmtime(&moment);
    return t && t->tm_year == 124 && t->tm_mon == 1 && t->tm_mday == 29 && t->tm_hour == 13 && t->tm_min == 5 && t->tm_sec == 9 &&
           t->tm_wday == 4 && t->tm_yday == 59 && t->tm_isdst == 0;
}
CHECK("localtime") {
    struct tm *t = localtime(&moment);
    return t && t->tm_year == 124 && mktime(t) == moment;
}
CHECK("mktime") {
    struct tm t = {.tm_year = 124, .tm_mon = 0, .tm_mday = 60, .tm_hour = 12};
    return mktime(&t) != -1 && t.tm_mon == 1 && t.tm_mday == 29 && t.tm_wday == 4;
}
CHECK("asctime, ctime") {
    return same(asctime(gmtime(&moment)), "Thu Feb 29 13:05:09 2024\n") && same(ctime(&moment), asctime(localtime(&moment)));
}
CHECK("strftime") {
    char text[80];
    struct tm t = *gmtime(&moment);
    return strftime(text, sizeof text, "%Y-%m-%d %H:%M:%S", &t) == 19 && same(text, "2024-02-29 13:05:09") &&
           !strftime(text, 3, "%Y", &t);
}
CHECK("strftime: every C17 conversion") {
    char text[200];
    struct tm t = *gmtime(&moment);
    strftime(text, sizeof text, "%a|%A|%b|%B|%C|%d|%D|%e|%F|%g|%G|%h|%H|%I|%j|%m|%M|%p|%R|%S|%T|%u|%U|%V|%w|%W|%y|%Y|%%", &t);
    if (!same(text, "Thu|Thursday|Feb|February|20|29|02/29/24|29|2024-02-29|24|2024|Feb|13|01|060|02|05|PM|13:05|09|13:05:09|4|08|09|4|09|24|2024|%"))
        return 0;
    return strftime(text, sizeof text, "%c %x %X %r", &t) > 20 && strftime(text, sizeof text, "%n%t", &t) == 2 && same(text, "\n\t");
}
CHECK("timespec_get, struct timespec, TIME_UTC") {
    struct timespec now = {0};
    return timespec_get(&now, TIME_UTC) == TIME_UTC && now.tv_sec > 1700000000 && now.tv_nsec >= 0 && now.tv_nsec < 1000000000;
}
CHECK("size_t, NULL") { return (size_t)-1 > 0 && time(NULL) > 0; }
CHECK("clock_t, CLOCKS_PER_SEC") { return (clock_t)whole(5) == 5 && CLOCKS_PER_SEC > 0; }
CHECK("clock") { return clock() != (clock_t)-1; }
