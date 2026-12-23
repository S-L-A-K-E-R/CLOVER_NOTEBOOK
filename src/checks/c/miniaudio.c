#include "miniaudio.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { RATE = 8000, LENGTH = 800 };
static float wave[2 * LENGTH], sound[2 * LENGTH];
static float loudness(const float *samples, int count) {
    float sum = 0;
    for (int i = 0; i < count; i++) sum += samples[i] * samples[i];
    return sqrtf(sum / count);
}
/* 100 ms of a 440 Hz tone, as samples and as a WAV file */
static const float *tone(void) {
    for (int i = 0; i < LENGTH; i++) wave[i] = 0.5f * sinf(2 * 3.14159265f * 440 * i / RATE);
    return wave;
}
static int save(ma_format format) {
    ma_encoder encoder;
    ma_encoder_config config = ma_encoder_config_init(ma_encoding_format_wav, format, 1, RATE);
    ma_uint64 written = 0;
    static short whole[LENGTH];
    const void *data = tone();
    if (format == ma_format_s16) ma_pcm_f32_to_s16(whole, data, LENGTH, ma_dither_mode_none), data = whole;
    if (ma_encoder_init_file("tone.wav", &config, &encoder) != MA_SUCCESS) return 0;
    ma_encoder_write_pcm_frames(&encoder, data, LENGTH, &written);
    ma_encoder_uninit(&encoder);
    return written == LENGTH;
}
/* An engine without a sound card: the program reads what it would play. */
static ma_engine engine;
static int start(void) {
    ma_engine_config config = ma_engine_config_init();
    config.noDevice = MA_TRUE;
    config.channels = 1;
    config.sampleRate = RATE;
    return ma_engine_init(&config, &engine) == MA_SUCCESS;
}
static float render(int frames) {
    memset(sound, 0, sizeof sound);
    ma_engine_read_pcm_frames(&engine, sound, frames, 0);
    return loudness(sound, frames);
}

CHECK("ma_encoder_config_init, ma_encoder_init_file, ma_encoder_write_pcm_frames, ma_encoder_uninit, ma_encoder, ma_encoding_format_wav") {
    FILE *file;
    if (!save(ma_format_s16)) return 0;
    file = fopen("tone.wav", "rb");
    fseek(file, 0, SEEK_END);
    return ftell(file) >= 44 + 2 * LENGTH;
}
CHECK("ma_decoder_init_file, ma_decoder_read_pcm_frames, ma_decoder_uninit, ma_decoder, ma_decoder_config_init, ma_result, MA_SUCCESS, MA_AT_END") {
    ma_decoder decoder;
    ma_uint64 read = 0;
    ma_decoder_config config = ma_decoder_config_init(ma_format_f32, 1, RATE);
    if (!save(ma_format_f32)) return 0;
    ma_result result = ma_decoder_init_file("tone.wav", &config, &decoder);
    if (result != MA_SUCCESS || ma_decoder_read_pcm_frames(&decoder, sound, LENGTH, &read) != MA_SUCCESS || read != LENGTH) return 0;
    int right = near(sound[100], wave[100]) && near(sound[LENGTH - 1], wave[LENGTH - 1]);
    return ma_decoder_read_pcm_frames(&decoder, sound, 10, &read) == MA_AT_END && ma_decoder_uninit(&decoder) == MA_SUCCESS && right;
}
CHECK("ma_decoder_seek_to_pcm_frame, ma_decoder_get_length_in_pcm_frames, ma_decoder_get_cursor_in_pcm_frames, ma_decoder_get_data_format, ma_decoder_init_memory") {
    static char bytes[8192];
    ma_decoder decoder;
    ma_uint64 length, cursor;
    ma_format format;
    ma_uint32 channels, rate;
    if (!save(ma_format_s16)) return 0;
    FILE *file = fopen("tone.wav", "rb");
    size_t size = fread(bytes, 1, sizeof bytes, file);
    fclose(file);
    if (ma_decoder_init_memory(bytes, size, 0, &decoder)) return 0;
    ma_decoder_get_length_in_pcm_frames(&decoder, &length);
    ma_decoder_seek_to_pcm_frame(&decoder, 100);
    ma_decoder_get_cursor_in_pcm_frames(&decoder, &cursor);
    ma_decoder_get_data_format(&decoder, &format, &channels, &rate, 0, 0);
    short sample;
    ma_decoder_read_pcm_frames(&decoder, &sample, 1, 0);
    return length == LENGTH && cursor == 100 && format == ma_format_s16 && channels == 1 && rate == RATE && fabsf(sample / 32767.0f - wave[100]) < 1e-3f;
}
CHECK("ma_decode_file, ma_free") {
    ma_uint64 frames;
    void *samples;
    ma_decoder_config config = ma_decoder_config_init(ma_format_f32, 2, 2 * RATE);
    if (!save(ma_format_s16) || ma_decode_file("tone.wav", &config, &frames, &samples)) return 0;
    int right = frames >= 2 * LENGTH - 20 && ((float *)samples)[600] == ((float *)samples)[601];
    ma_free(samples, 0);
    return right;
}
CHECK("ma_decoder: files that are not sounds") {
    ma_decoder decoder;
    return ma_decoder_init_file("missing.wav", 0, &decoder) == MA_DOES_NOT_EXIST && ma_decoder_init_memory("nothing here", 12, 0, &decoder) != MA_SUCCESS;
}
CHECK("ma_waveform_config_init, ma_waveform_init, ma_waveform_read_pcm_frames, ma_waveform_uninit, ma_waveform_type_sine, ma_waveform_type_square, ma_waveform_type_triangle, ma_waveform_type_sawtooth") {
    ma_waveform_type types[] = {ma_waveform_type_sine, ma_waveform_type_square, ma_waveform_type_triangle, ma_waveform_type_sawtooth};
    const float expected[] = {0.3535f, 0.5f, 0.2887f, 0.2887f};
    for (int i = 0; i < 4; i++) {
        ma_waveform generator;
        ma_waveform_config config = ma_waveform_config_init(ma_format_f32, 1, RATE, types[i], 0.5, 100);
        if (ma_waveform_init(&config, &generator) || ma_waveform_read_pcm_frames(&generator, sound, LENGTH, 0)) return 0;
        if (fabsf(loudness(sound, LENGTH) - expected[i]) > 0.01f) return 0;
        ma_waveform_uninit(&generator);
    }
    return 1;
}
CHECK("ma_waveform_set_frequency, ma_waveform_set_amplitude, ma_waveform_seek_to_pcm_frame") {
    ma_waveform generator;
    ma_waveform_config config = ma_waveform_config_init(ma_format_f32, 1, RATE, ma_waveform_type_sine, 1, 100);
    ma_waveform_init(&config, &generator);
    ma_waveform_set_amplitude(&generator, 0.25);
    ma_waveform_set_frequency(&generator, 1000);
    ma_waveform_seek_to_pcm_frame(&generator, 2);
    ma_waveform_read_pcm_frames(&generator, sound, 1, 0);
    return near(sound[0], 0.25);
}
CHECK("ma_noise_config_init, ma_noise_init, ma_noise_read_pcm_frames, ma_noise_uninit, ma_noise_type_white, ma_noise_type_pink, ma_noise_type_brownian") {
    ma_noise_type types[] = {ma_noise_type_white, ma_noise_type_pink, ma_noise_type_brownian};
    for (int i = 0; i < 3; i++) {
        ma_noise noise;
        ma_noise_config config = ma_noise_config_init(ma_format_f32, 1, types[i], 7, 0.5);
        if (ma_noise_init(&config, 0, &noise) || ma_noise_read_pcm_frames(&noise, sound, LENGTH, 0) || loudness(sound, LENGTH) < 0.01f) return 0;
        ma_noise_uninit(&noise, 0);
    }
    return 1;
}
CHECK("ma_engine_config_init, ma_engine_init, ma_engine_read_pcm_frames, ma_engine_uninit, ma_engine_get_channels, ma_engine_get_sample_rate, ma_engine_get_time_in_pcm_frames") {
    return save(ma_format_s16) && start() && render(100) == 0 && !ma_engine_play_sound(&engine, "tone.wav", 0) && render(100) > 0 && ma_engine_get_sample_rate(&engine) == RATE && ma_engine_get_channels(&engine) == 1 &&
           ma_engine_get_time_in_pcm_frames(&engine) == 100 && (ma_engine_uninit(&engine), 1);
}
CHECK("ma_engine_play_sound, ma_engine_set_volume, ma_engine_get_volume") {
    if (!save(ma_format_s16) || !start() || ma_engine_play_sound(&engine, "tone.wav", 0)) return 0;
    float loud = render(200);
    ma_engine_set_volume(&engine, 0.5f);
    render(100);
    float quiet = render(200);
    return loud > 0.2f && quiet > 0.1f && quiet < 0.7f * loud && ma_engine_get_volume(&engine) == 0.5f;
}
CHECK("ma_sound_init_from_file, ma_sound_start, ma_sound_stop, ma_sound_is_playing, ma_sound_at_end, ma_sound_uninit, ma_sound") {
    ma_sound player;
    if (!save(ma_format_s16) || !start() || ma_sound_init_from_file(&engine, "tone.wav", 0, 0, 0, &player)) return 0;
    if (render(100) != 0 || ma_sound_is_playing(&player)) return 0;
    ma_sound_start(&player);
    int plays = render(200) > 0.2f && ma_sound_is_playing(&player);
    ma_sound_stop(&player);
    int stops = render(200) == 0 && !ma_sound_is_playing(&player);
    ma_sound_start(&player);
    render(LENGTH), render(LENGTH);
    int ends = ma_sound_at_end(&player);
    ma_sound_uninit(&player);
    return plays && stops && ends;
}
CHECK("ma_sound_init_from_data_source, ma_sound_set_looping, ma_sound_is_looping, ma_sound_seek_to_pcm_frame, ma_sound_get_length_in_pcm_frames, ma_sound_get_cursor_in_pcm_frames") {
    ma_sound player;
    ma_audio_buffer buffer;
    ma_audio_buffer_config config = ma_audio_buffer_config_init(ma_format_f32, 1, LENGTH, tone(), 0);
    ma_uint64 length, cursor;
    config.sampleRate = RATE;
    if (!start() || ma_audio_buffer_init(&config, &buffer) || ma_sound_init_from_data_source(&engine, &buffer, 0, 0, &player)) return 0;
    ma_sound_get_length_in_pcm_frames(&player, &length);
    ma_sound_set_looping(&player, MA_TRUE);
    ma_sound_seek_to_pcm_frame(&player, 50);
    ma_sound_start(&player);
    render(100);
    ma_sound_get_cursor_in_pcm_frames(&player, &cursor);
    render(LENGTH), render(LENGTH);
    return length == LENGTH && cursor >= 150 && ma_sound_is_looping(&player) && render(200) > 0.2f;
}
CHECK("ma_sound_set_volume, ma_sound_set_pitch, ma_sound_set_fade_in_milliseconds, ma_sound_get_volume, ma_sound_get_pitch") {
    ma_sound player;
    if (!save(ma_format_s16) || !start() || ma_sound_init_from_file(&engine, "tone.wav", 0, 0, 0, &player)) return 0;
    ma_sound_set_volume(&player, 0.5f);
    ma_sound_set_pitch(&player, 2);
    ma_sound_set_fade_in_milliseconds(&player, 0, 1, 20);
    ma_sound_start(&player);
    float first = render(40), later = (render(120), render(100));
    render(LENGTH), render(10);
    /* At twice the speed, 800 frames are over well before 1200. */
    return first < later && later < 0.25f && ma_sound_at_end(&player) && ma_sound_get_volume(&player) == 0.5f && ma_sound_get_pitch(&player) == 2;
}
CHECK("ma_sound_set_position, ma_sound_set_pan, ma_engine_listener_set_position") {
    ma_sound player;
    if (!save(ma_format_s16) || !start() || ma_sound_init_from_file(&engine, "tone.wav", 0, 0, 0, &player)) return 0;
    ma_engine_listener_set_position(&engine, 0, 0, 0, 0);
    ma_sound_set_position(&player, 0, 0, 10);
    ma_sound_set_pan(&player, 0);
    ma_sound_start(&player);
    render(100);
    float far = render(300);
    return far > 0 && far < 0.1f;
}
CHECK("ma_sound_group_init, ma_sound_group_set_volume, ma_sound_group_uninit, ma_sound_group") {
    ma_sound player;
    ma_sound_group group;
    if (!save(ma_format_s16) || !start() || ma_sound_group_init(&engine, 0, 0, &group) || ma_sound_init_from_file(&engine, "tone.wav", 0, &group, 0, &player)) return 0;
    ma_sound_group_set_volume(&group, 0.1f);
    ma_sound_start(&player);
    render(100);
    float quiet = render(300);
    ma_sound_uninit(&player);
    ma_sound_group_uninit(&group);
    return quiet > 0.02f && quiet < 0.05f;
}
CHECK("ma_audio_buffer_config_init, ma_audio_buffer_init, ma_audio_buffer_read_pcm_frames, ma_audio_buffer_seek_to_pcm_frame, ma_audio_buffer_at_end, ma_audio_buffer_uninit, ma_audio_buffer") {
    ma_audio_buffer buffer;
    ma_audio_buffer_config config = ma_audio_buffer_config_init(ma_format_f32, 1, LENGTH, tone(), 0);
    if (ma_audio_buffer_init(&config, &buffer)) return 0;
    ma_audio_buffer_seek_to_pcm_frame(&buffer, 790);
    int right = ma_audio_buffer_read_pcm_frames(&buffer, sound, 20, MA_FALSE) == 10 && sound[0] == wave[790] && ma_audio_buffer_at_end(&buffer);
    ma_audio_buffer_uninit(&buffer);
    return right;
}
CHECK("ma_data_source_read_pcm_frames, ma_data_source_set_looping, ma_data_source_get_length_in_pcm_frames") {
    ma_waveform generator;
    ma_audio_buffer buffer;
    ma_uint64 read, length;
    ma_audio_buffer_config config = ma_audio_buffer_config_init(ma_format_f32, 1, 10, tone(), 0);
    ma_waveform_config shape = ma_waveform_config_init(ma_format_f32, 1, RATE, ma_waveform_type_sine, 1, 100);
    ma_waveform_init(&shape, &generator);
    ma_audio_buffer_init(&config, &buffer);
    ma_data_source_set_looping(&buffer, MA_TRUE);
    return !ma_data_source_read_pcm_frames(&buffer, sound, 25, &read) && read == 25 && sound[21] == wave[1] && !ma_data_source_get_length_in_pcm_frames(&buffer, &length) &&
           length == 10 && !ma_data_source_read_pcm_frames(&generator, sound, 5, &read);
}
CHECK("ma_convert_pcm_frames_format, ma_pcm_f32_to_s16, ma_pcm_s16_to_f32, ma_format_u8, ma_format_s16, ma_format_s24, ma_format_s32, ma_format_f32, ma_get_bytes_per_sample") {
    static const float in[] = {0, 0.5f, -1};
    short small[3];
    int large[3];
    float back[3];
    ma_pcm_f32_to_s16(small, in, 3, ma_dither_mode_none);
    ma_pcm_s16_to_f32(back, small, 3, ma_dither_mode_none);
    ma_convert_pcm_frames_format(large, ma_format_s32, in, ma_format_f32, 3, 1, ma_dither_mode_none);
    return abs(small[1] - 16384) < 2 && small[2] < -32760 && fabsf(back[1] - 0.5f) < 1e-3f && abs(large[1] - (1 << 30)) < 100000 && ma_get_bytes_per_sample(ma_format_s24) == 3 &&
           ma_get_bytes_per_sample(ma_format_u8) == 1;
}
CHECK("ma_convert_frames") {
    tone();
    /* From one channel at 8 kHz to two at 4 kHz */
    ma_uint64 frames = ma_convert_frames(sound, LENGTH, ma_format_f32, 2, RATE / 2, wave, LENGTH, ma_format_f32, 1, RATE);
    return frames >= LENGTH / 2 - 10 && frames <= LENGTH / 2 + 10 && sound[200] == sound[201] && loudness(sound, 700) > 0.3f;
}
CHECK("ma_resampler_config_init, ma_resampler_init, ma_resampler_process_pcm_frames, ma_resampler_uninit, ma_resample_algorithm_linear") {
    ma_resampler resampler;
    ma_resampler_config config = ma_resampler_config_init(ma_format_f32, 1, RATE, 2 * RATE, ma_resample_algorithm_linear);
    ma_uint64 in = 400, out = 1600;
    if (ma_resampler_init(&config, 0, &resampler) || ma_resampler_process_pcm_frames(&resampler, tone(), &in, sound, &out)) return 0;
    ma_resampler_uninit(&resampler, 0);
    return in == 400 && out >= 790 && out <= 810 && loudness(sound + 100, 600) > 0.3f;
}
/* How much of a 100 Hz and of a 3000 Hz tone a filter lets through */
#define FILTER(kind, low, high)                                                                   \
    for (int i = 0; i < LENGTH; i++) wave[i] = sinf(2 * 3.14159265f * 100 * i / RATE);           \
    kind##_process_pcm_frames(&filter, sound, wave, LENGTH);                                     \
    float low = loudness(sound + 200, 600);                                                       \
    for (int i = 0; i < LENGTH; i++) wave[i] = sinf(2 * 3.14159265f * 3000 * i / RATE);          \
    kind##_process_pcm_frames(&filter, sound, wave, LENGTH);                                     \
    float high = loudness(sound + 200, 600)
CHECK("ma_lpf_config_init, ma_lpf_init, ma_lpf_process_pcm_frames, ma_lpf_uninit") {
    ma_lpf filter;
    ma_lpf_config config = ma_lpf_config_init(ma_format_f32, 1, RATE, 500, 4);
    if (ma_lpf_init(&config, 0, &filter)) return 0;
    FILTER(ma_lpf, low, high);
    ma_lpf_uninit(&filter, 0);
    return low > 0.65f && high < 0.05f;
}
CHECK("ma_hpf_config_init, ma_hpf_init, ma_hpf_process_pcm_frames, ma_hpf_uninit") {
    ma_hpf filter;
    ma_hpf_config config = ma_hpf_config_init(ma_format_f32, 1, RATE, 500, 4);
    if (ma_hpf_init(&config, 0, &filter)) return 0;
    FILTER(ma_hpf, low, high);
    ma_hpf_uninit(&filter, 0);
    return low < 0.05f && high > 0.65f;
}
CHECK("ma_bpf_config_init, ma_bpf_init, ma_bpf_process_pcm_frames, ma_bpf_uninit") {
    ma_bpf filter;
    ma_bpf_config config = ma_bpf_config_init(ma_format_f32, 1, RATE, 3000, 4);
    if (ma_bpf_init(&config, 0, &filter)) return 0;
    FILTER(ma_bpf, low, high);
    ma_bpf_uninit(&filter, 0);
    return low < high / 5;
}
CHECK("ma_delay_config_init, ma_delay_init, ma_delay_process_pcm_frames, ma_delay_uninit") {
    ma_delay delay;
    ma_delay_config config = ma_delay_config_init(1, RATE, 100, 0.5f);
    if (ma_delay_init(&config, 0, &delay)) return 0;
    memset(wave, 0, sizeof wave);
    wave[0] = 1;
    ma_delay_process_pcm_frames(&delay, sound, wave, 300);
    ma_delay_uninit(&delay, 0);
    /* An echo comes back after 100 frames. */
    return sound[0] == 1 && sound[50] == 0 && sound[100] > 0.2f && sound[200] > 0 && sound[200] < sound[100];
}
CHECK("ma_volume_db_to_linear, ma_volume_linear_to_db, ma_apply_volume_factor_f32, ma_mix_pcm_frames_f32") {
    float pair[] = {1, -1}, other[] = {1, 1};
    ma_apply_volume_factor_f32(pair, 2, 0.5f);
    ma_mix_pcm_frames_f32(pair, other, 2, 1, 0.25f);
    return fabsf(ma_volume_db_to_linear(-6.0206f) - 0.5f) < 1e-3f && fabsf(ma_volume_linear_to_db(0.5f) + 6.0206f) < 1e-3f && pair[0] == 0.75f && pair[1] == -0.25f;
}
CHECK("ma_result_description, ma_version_string, MA_VERSION_STRING") {
    return ma_result_description(MA_DOES_NOT_EXIST)[0] && same(ma_version_string(), MA_VERSION_STRING);
}
CHECK("ma_device_config_init, ma_device_init, ma_device_start, ma_device_stop, ma_device_uninit, ma_context_init, ma_context_get_devices") {
    ma_context context;
    ma_device device;
    ma_device_info *devices;
    ma_uint32 count;
    ma_device_config config = ma_device_config_init(ma_device_type_playback);
    if (ma_context_init(0, 0, 0, &context) || ma_context_get_devices(&context, &devices, &count, 0, 0) || !count) return 0;
    if (ma_device_init(&context, &config, &device) || ma_device_start(&device) || ma_device_stop(&device)) return 0;
    ma_device_uninit(&device);
    return 1;
}
