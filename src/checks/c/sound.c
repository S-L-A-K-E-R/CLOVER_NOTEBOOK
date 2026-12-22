#include "sound.h"

CHECK("play_sound") {
    // sounds: [["Beep",0.001,[0,16384,32767,-32767,32767,0,0,0]],["Both sides",0.00025,[8192,-8192,0,32767]]]
    play_sound("Beep", (const float[8]){0, 0.5f, 1, -1, 2, __builtin_nanf("")}, 8, 1, 8000);
    play_sound("Both sides", (const float[]){0.25f, -0.25f, 0, 1}, 2, 2, 8000);
    return 1;
}
