#include <time.h>

CHECK("timegm") {
    struct tm date = {.tm_year = 2024 - 1900, .tm_mon = 11, .tm_mday = 14};
    return timegm(&date) == 1'734'134'400 && date.tm_wday == 6;
}
CHECK("gmtime_r, localtime_r") {
    time_t moment = 1'734'134'400;
    struct tm parts, local;
    return gmtime_r(&moment, &parts) == &parts && parts.tm_mday == 14 && parts.tm_wday == 6 && localtime_r(&moment, &local) == &local &&
           local.tm_year == 124;
}
CHECK("timespec_getres") {
    struct timespec step;
    return timespec_getres(&step, TIME_UTC) == TIME_UTC && step.tv_sec >= 0 && (step.tv_sec || step.tv_nsec > 0);
}
CHECK("strftime: %OB %Ob") {
    struct tm date = {.tm_mon = 11, .tm_mday = 14};
    char text[32];
    return strftime(text, sizeof text, "%OB %Ob", &date) && same(text, "December Dec");
}
CHECK("__STDC_VERSION_TIME_H__") { return __STDC_VERSION_TIME_H__ >= 202311L; }
