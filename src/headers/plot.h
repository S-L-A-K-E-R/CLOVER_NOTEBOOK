#ifndef CLOVER_PLOT_H
#define CLOVER_PLOT_H
/* Charts for the program's output, or for the current notebook cell. Data goes
   to the latest chart. A different kind of data starts another chart. */
#define CL_IMPORT(name) __attribute__((import_module("clover"), import_name(#name)))
/* Appends a point to a line. */
CL_IMPORT(plot) void plot(const char *series, double x, double y);
/* Starts a chart with a title and axis names. Any of them can be NULL. */
CL_IMPORT(plot_chart) void plot_chart(const char *title, const char *x_axis, const char *y_axis);
/* Sets the bar of a series above a label. */
CL_IMPORT(plot_bar) void plot_bar(const char *series, const char *label, double value);
/* Adds one value to a histogram, which counts how often values occur. */
CL_IMPORT(plot_histogram) void plot_histogram(const char *series, double value);
/* Chooses the number of histogram bins. 0 lets Clover choose. */
CL_IMPORT(plot_bins) void plot_bins(int count);
/* Shows a table of numbers as colors, row by row from the top. */
CL_IMPORT(plot_heatmap) void plot_heatmap(const char *name, const double *values, int rows, int columns);
#undef CL_IMPORT
#endif
