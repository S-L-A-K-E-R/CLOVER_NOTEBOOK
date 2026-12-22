#include "stats.h"

static Stats sample(void) {
    Stats s = {0};
    double values[] = {2, 4, 4, 4, 5, 5, 7, 9};
    for (int i = 0; i < 8; i++) stats_push(&s, values[i]);
    return s;
}
CHECK("Stats, stats_push") {
    Stats s = sample();
    return s.count == 8 && s.min == 2 && s.max == 9;
}
CHECK("stats_mean") {
    Stats s = sample(), empty = {0};
    return near(stats_mean(&s), 5) && isnan(stats_mean(&empty));
}
CHECK("stats_variance") {
    Stats s = sample(), empty = {0};
    return near(stats_variance(&s), 4) && isnan(stats_variance(&empty));
}
CHECK("stats_stddev") {
    Stats s = sample();
    return near(stats_stddev(&s), 2);
}
