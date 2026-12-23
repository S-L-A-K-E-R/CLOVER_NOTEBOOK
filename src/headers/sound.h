#ifndef CLOVER_SOUND_H
#define CLOVER_SOUND_H
/* Adds a sound with a player next to the program's output. Samples go from -1
   to 1. With 2 channels, left and right alternate and a frame is one of each.
   The rate is the number of frames per second, such as 44100. */
__attribute__((import_module("clover"), import_name("sound")))
void play_sound(const char *title, const float *samples, int frames, int channels, int rate);
#endif
