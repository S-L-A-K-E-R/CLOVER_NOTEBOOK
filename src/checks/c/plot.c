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
