#include "kiss_fft.h"

CHECK("kiss_fft_alloc, kiss_fft, kiss_fft_free, kiss_fft_cfg, kiss_fft_cpx, kiss_fft_scalar") {
    kiss_fft_cfg plan = kiss_fft_alloc(4, 0, 0, 0), back = kiss_fft_alloc(4, 1, 0, 0);
    kiss_fft_scalar one = 1;
    kiss_fft_cpx in[4] = {{one, 0}, {2, 0}, {3, 0}, {4, 0}}, out[4], again[4];
    if (!plan || !back) return 0;
    kiss_fft(plan, in, out);
    kiss_fft(back, out, again);
    kiss_fft_free(plan);
    kiss_fft_free(back);
    return out[0].r == 10 && out[1].r == -2 && out[1].i == 2 && out[2].r == -2 && out[3].i == -2 && again[2].r == 12;
}
CHECK("kiss_fft_stride") {
    kiss_fft_cfg plan = kiss_fft_alloc(2, 0, 0, 0);
    kiss_fft_cpx in[4] = {{1, 0}, {50, 0}, {3, 0}, {50, 0}}, out[2];
    kiss_fft_stride(plan, in, out, 2);
    kiss_fft_free(plan);
    return out[0].r == 4 && out[1].r == -2;
}
CHECK("kiss_fft_next_fast_size") {
    return kiss_fft_next_fast_size(7) == 8 && kiss_fft_next_fast_size(11) == 12 && kiss_fft_next_fast_size(1000) == 1000;
}
CHECK("kiss_fft_cleanup") {
    kiss_fft_cleanup();
    return 1;
}
