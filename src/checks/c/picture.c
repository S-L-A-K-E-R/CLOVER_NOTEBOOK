#include "picture.h"

CHECK("show_picture") {
    // pictures: [["Dots",2,2,"ff000000ff000000ff0a141e"],["Gray",3,1,"00807f"],["",1,1,"01020304"],["Alpha",1,2,"01020304"]]
    static const unsigned char colors[] = {255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30};
    show_picture("Dots", colors, 2, 2, 3);
    show_picture("Gray", (const unsigned char[]){0, 128, 127}, 3, 1, 1);
    show_picture(0, (const unsigned char[]){1, 2, 3, 4}, 1, 1, 4);
    show_picture("Alpha", (const unsigned char[]){1, 2, 3, 4}, 1, 2, 2);
    return 1;
}
