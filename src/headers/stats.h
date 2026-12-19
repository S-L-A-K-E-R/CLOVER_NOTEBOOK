#ifndef CLOVER_STATS_H
#define CLOVER_STATS_H
/* Streaming descriptive statistics. Start with Stats s = {0}. */
#include <stddef.h>
#include <math.h>

typedef struct Stats {
    size_t count;
    double mean, m2, min, max;
} Stats;

static inline void stats_push(Stats *s, double value) {
    if (!s->count || value < s->min) s->min = value;
    if (!s->count || value > s->max) s->max = value;
    double delta = value - s->mean;
    s->mean += delta / ++s->count;
    s->m2 += delta * (value - s->mean);
}

static inline double stats_mean(const Stats *s) {
    return s->count ? s->mean : NAN;
}

static inline double stats_variance(const Stats *s) {
    return s->count ? s->m2 / s->count : NAN;
}

static inline double stats_stddev(const Stats *s) {
    return sqrt(stats_variance(s));
}
#endif
