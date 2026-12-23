#include "soundfont.h"

CHECK("tsf_load_clover") {
    static float sound[4410];
    tsf *f = tsf_load_clover();
    if (!f || tsf_get_presetcount(f) != 129) return 0;
    tsf_set_output(f, TSF_MONO, 44100, 0);
    /* Every instrument and the drums make a sound. */
    for (int program = 0; program <= 128; program++) {
        int bank = program == 128 ? 128 : 0;
        float highest = 0;
        tsf_reset(f);
        tsf_render_float(f, sound, 4410, 0);
        if (!tsf_bank_note_on(f, bank, program % 128, bank ? 38 : 60, 1)) return 0;
        tsf_render_float(f, sound, 4410, 0);
        for (int i = 0; i < 4410; i++) if (sound[i] > highest) highest = sound[i];
        if (highest < 0.005f || highest > 1) return 0;
    }
    tsf_close(f);
    return 1;
}
