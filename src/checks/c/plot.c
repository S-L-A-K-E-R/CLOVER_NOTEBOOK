#include "plot.h"
#include <stdlib.h>

CHECK("plot") {
    // exits: 0
    // plots: [{"name":"A","points":[[1,2],[3,4.5]]},{"name":"B","points":[[-1,0]]}]
    plot("A", 1, 2);
    plot("B", -1, 0);
    plot("A", 3, 4.5);
    plot("A", __builtin_nan(""), 1);
    exit(0);
}
CHECK("plot_chart") {
    // exits: 0
    // charts: [{"title":"Speed","x":"s","kind":"lines","series":[{"name":"A","points":[[1,2]]}]},{"kind":"lines","series":[{"name":"A","points":[[3,4]]}]}]
    plot_chart("Speed", "s", 0);
    plot("A", 1, 2);
    plot_chart(0, 0, 0);
    plot("A", 3, 4);
    exit(0);
}
CHECK("plot_bar") {
    // exits: 0
    // charts: [{"kind":"bars","labels":["x","y"],"series":[{"name":"A","values":[2,3]},{"name":"B","values":[null,-4]}]}]
    plot_bar("A", "x", 1);
    plot_bar("A", "y", 3);
    plot_bar("B", "y", -4);
    plot_bar("A", "x", 2);
    exit(0);
}
CHECK("plot_histogram, plot_bins") {
    // exits: 0
    // charts: [{"kind":"histogram","bins":4,"series":[{"name":"A","values":[1,2.5]},{"name":"B","values":[7]}]}]
    plot_histogram("A", 1);
    plot_histogram("B", 7);
    plot_histogram("A", 2.5);
    plot_bins(4);
    exit(0);
}
CHECK("plot_heatmap") {
    // exits: 0
    // charts: [{"kind":"heatmap","name":"A","columns":3,"values":[1,2,3,4,null,6]}]
    plot_heatmap("A", (const double[]){1, 2, 3, 4, __builtin_inf(), 6}, 2, 3);
    exit(0);
}
