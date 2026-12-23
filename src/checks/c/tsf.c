#include "tsf.h"
#include "soundfont.h"
#include <math.h>
#include <string.h>

/* A tiny SoundFont is hard to write by hand, so most checks use Clover's. */
enum { RATE = 22050, LENGTH = 2205 };
static float sound[2 * LENGTH];
static tsf *font(void) {
    tsf *f = tsf_load_clover();
    tsf_set_output(f, TSF_MONO, RATE, 0);
    return f;
}
static float loudness(tsf *f) {
    float sum = 0;
    tsf_render_float(f, sound, LENGTH, 0);
    for (int i = 0; i < LENGTH; i++) sum += sound[i] * sound[i];
    return sqrtf(sum / LENGTH);
}
static int read_nothing(void *data, void *to, unsigned int size) {
    (void)to, (void)size;
    ++*(int *)data;
    return 0;
}
static int skip_nothing(void *data, unsigned int count) {
    (void)data, (void)count;
    return 0;
}

CHECK("tsf_load_filename, tsf_load_memory, tsf_load, tsf_stream") {
    /* None of these is a SoundFont, and each loader has to notice. */
    int calls = 0;
    struct tsf_stream stream = {&calls, read_nothing, skip_nothing};
    return !tsf_load_filename("missing.sf2") && !tsf_load_memory("nothing", 7) && !tsf_load(&stream) && calls > 0;
}
CHECK("tsf_copy, tsf_close, tsf") {
    tsf *f = font(), *twin = tsf_copy(f);
    tsf_close(f);
    int right = twin && tsf_note_on(twin, 0, 60, 1) && loudness(twin) > 0.001f;
    tsf_close(twin);
    return right;
}
CHECK("tsf_reset, tsf_active_voice_count") {
    tsf *f = font();
    tsf_note_on(f, 0, 60, 1);
    int before = tsf_active_voice_count(f);
    tsf_reset(f);
    loudness(f);
    return before > 0 && tsf_active_voice_count(f) == 0;
}
CHECK("tsf_get_presetindex, tsf_get_presetcount, tsf_get_presetname, tsf_bank_get_presetname") {
    tsf *f = font();
    int drums = tsf_get_presetindex(f, 128, 0);
    return tsf_get_presetcount(f) == 129 && drums >= 0 && tsf_get_presetname(f, drums) &&
           same(tsf_get_presetname(f, drums), tsf_bank_get_presetname(f, 128, 0)) && tsf_get_presetindex(f, 77, 0) == -1;
}
CHECK("tsf_set_output, TSFOutputMode, TSF_STEREO_INTERLEAVED, TSF_STEREO_UNWEAVED, TSF_MONO") {
    static float woven[2 * LENGTH];
    tsf *f = font(), *g = font();
    enum TSFOutputMode mode = TSF_STEREO_INTERLEAVED;
    tsf_set_output(f, mode, RATE, 0);
    tsf_set_output(g, TSF_STEREO_UNWEAVED, RATE, 0);
    tsf_note_on(f, 0, 60, 1);
    tsf_note_on(g, 0, 60, 1);
    tsf_render_float(f, woven, LENGTH, 0);
    tsf_render_float(g, sound, LENGTH, 0);
    return woven[2 * 400] == sound[400] && woven[2 * 400 + 1] == sound[LENGTH + 400] && TSF_MONO == 2;
}
CHECK("tsf_set_volume") {
    tsf *f = font(), *g = font();
    tsf_set_volume(g, 0.5f);
    tsf_note_on(f, 0, 60, 1);
    tsf_note_on(g, 0, 60, 1);
    return fabsf(loudness(f) / loudness(g) - 2) < 0.05f;
}
CHECK("tsf_set_max_voices") {
    tsf *f = font();
    if (!tsf_set_max_voices(f, 2)) return 0;
    for (int key = 60; key < 70; key++) tsf_note_on(f, 0, key, 1);
    return tsf_active_voice_count(f) <= 2;
}
CHECK("tsf_note_on, tsf_note_off, tsf_note_off_all") {
    tsf *f = font();
    float quiet = loudness(f);
    int started = tsf_note_on(f, 48, 60, 1);
    float loud = loudness(f);
    tsf_note_off(f, 48, 60);
    for (int i = 0; i < 100; i++) loudness(f);
    int stopped = tsf_active_voice_count(f) == 0;
    tsf_note_on(f, 48, 60, 1);
    tsf_note_off_all(f);
    for (int i = 0; i < 100; i++) loudness(f);
    return quiet == 0 && started && loud > 0.001f && stopped && tsf_active_voice_count(f) == 0;
}
CHECK("tsf_bank_note_on, tsf_bank_note_off") {
    tsf *f = font();
    return tsf_bank_note_on(f, 0, 0, 60, 1) && !tsf_bank_note_on(f, 77, 0, 60, 1) && loudness(f) > 0.001f && tsf_bank_note_off(f, 0, 0, 60) &&
           !tsf_bank_note_off(f, 77, 0, 60);
}
CHECK("tsf_render_short, tsf_render_float") {
    static short small[LENGTH];
    tsf *f = font(), *g = font();
    tsf_note_on(f, 0, 60, 1);
    tsf_note_on(g, 0, 60, 1);
    tsf_render_short(f, small, LENGTH, 0);
    tsf_render_float(g, sound, LENGTH, 0);
    for (int i = 0; i < LENGTH; i++) if (fabsf(small[i] / 32767.0f - sound[i]) > 0.001f) return 0;
    return 1;
}
CHECK("tsf_channel_set_presetindex, tsf_channel_get_preset_index") {
    tsf *f = font();
    return tsf_channel_set_presetindex(f, 0, 5) && tsf_channel_get_preset_index(f, 0) == 5;
}
CHECK("tsf_channel_set_presetnumber, tsf_channel_get_preset_number") {
    tsf *f = font();
    return tsf_channel_set_presetnumber(f, 0, 40, 0) && tsf_channel_get_preset_number(f, 0) == 40;
}
CHECK("tsf_channel_set_bank, tsf_channel_get_preset_bank, tsf_channel_set_bank_preset") {
    tsf *f = font();
    int set = tsf_channel_set_bank_preset(f, 9, 128, 0) && tsf_channel_get_preset_bank(f, 9) == 128;
    return set && tsf_channel_set_bank(f, 1, 128) && tsf_channel_get_preset_bank(f, 1) == 128;
}
CHECK("tsf_channel_set_pan, tsf_channel_get_pan, tsf_channel_set_volume, tsf_channel_get_volume") {
    tsf *f = font();
    tsf_channel_set_pan(f, 0, 0.25f);
    tsf_channel_set_pan(f, 1, 0.75f);
    /* Version 0.9 returns the position minus 1, so compare two of them. */
    return near(tsf_channel_get_pan(f, 1) - tsf_channel_get_pan(f, 0), 0.5) && tsf_channel_set_volume(f, 0, 0.5f) &&
           fabsf(tsf_channel_get_volume(f, 0) - 0.5f) < 1e-4f;
}
CHECK("tsf_channel_set_pitchwheel, tsf_channel_get_pitchwheel, tsf_channel_set_pitchrange, tsf_channel_get_pitchrange, tsf_channel_set_tuning, tsf_channel_get_tuning") {
    tsf *f = font();
    return tsf_channel_set_pitchwheel(f, 0, 9000) && tsf_channel_get_pitchwheel(f, 0) == 9000 && tsf_channel_set_pitchrange(f, 0, 12) &&
           tsf_channel_get_pitchrange(f, 0) == 12 && tsf_channel_set_tuning(f, 0, 0.5f) && tsf_channel_get_tuning(f, 0) == 0.5f;
}
CHECK("tsf_channel_note_on, tsf_channel_note_off, tsf_channel_note_off_all, tsf_channel_sounds_off_all") {
    tsf *f = font();
    tsf_channel_set_presetindex(f, 0, 0);
    if (!tsf_channel_note_on(f, 0, 60, 1) || loudness(f) < 0.001f) return 0;
    tsf_channel_note_off(f, 0, 60);
    tsf_channel_note_on(f, 0, 64, 1);
    tsf_channel_note_off_all(f, 0);
    tsf_channel_sounds_off_all(f, 0);
    loudness(f);
    return tsf_active_voice_count(f) == 0;
}
CHECK("tsf_channel_midi_control") {
    tsf *f = font();
    /* Controller 10 is the position between left and right. */
    return tsf_channel_midi_control(f, 0, 10, 0) && tsf_channel_midi_control(f, 1, 10, 127) &&
           tsf_channel_get_pan(f, 1) - tsf_channel_get_pan(f, 0) > 0.95f;
}
