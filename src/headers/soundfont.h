#ifndef CLOVER_SOUNDFONT_H
#define CLOVER_SOUNDFONT_H
/* CLOVER's built-in instruments for TinySoundFont, so music plays without a
   SoundFont file. The 128 General MIDI programs share 16 simple synthesized
   sounds, one per family, and bank 128 holds a drum kit.
   Free the result with tsf_close. It is NULL when memory runs out. */
#include "tsf.h"
#ifdef __cplusplus
extern "C" {
#endif
tsf *tsf_load_clover(void);
#ifdef __cplusplus
}
#endif
#endif
