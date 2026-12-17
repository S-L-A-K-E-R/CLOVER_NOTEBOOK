#ifndef CLOVER_PLOT_H
#define CLOVER_PLOT_H
/* Each call appends a point to the named series in the current cell. */
__attribute__((import_module("clover"), import_name("plot")))
void plot(const char *series, double x, double y);
#endif
