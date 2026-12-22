#include "kiss_fftr.h"
#include <math.h>

CHECK("kiss_fftr_alloc, kiss_fftr, kiss_fftri, kiss_fftr_free, kiss_fftr_cfg") {
    enum { SIZE = 32 };
    kiss_fftr_cfg plan = kiss_fftr_alloc(SIZE, 0, 0, 0), back = kiss_fftr_alloc(SIZE, 1, 0, 0);
    kiss_fft_scalar wave[SIZE], again[SIZE];
    kiss_fft_cpx tones[SIZE / 2 + 1];
    if (!plan || !back) return 0;
    for (int i = 0; i < SIZE; i++) wave[i] = cosf(2 * 3.14159265f * 5 * i / SIZE);
    kiss_fftr(plan, wave, tones);
    kiss_fftri(back, tones, again);
    kiss_fftr_free(plan);
    kiss_fftr_free(back);
    return fabsf(tones[5].r - SIZE / 2) < 1e-3f && fabsf(tones[4].r) < 1e-3f && fabsf(again[3] / SIZE - wave[3]) < 1e-5f;
}
CHECK("kiss_fftr_next_fast_size_real") {
    return kiss_fftr_next_fast_size_real(14) == 16 && kiss_fftr_next_fast_size_real(100) == 100;
}
