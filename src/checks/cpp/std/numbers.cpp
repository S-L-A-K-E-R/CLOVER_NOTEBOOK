#include <numbers>
using namespace std::numbers;

CHECK("pi, inv_pi, inv_sqrtpi, e, egamma, phi, sqrt2, sqrt3, inv_sqrt3, ln2, ln10, log2e, log10e") {
    double one = num(1);
    return near(pi * one, 3.14159265) && near(inv_pi * pi, one) && near(inv_sqrtpi * inv_sqrtpi * pi, one) && near(e * one, 2.71828183) && near(egamma * one, 0.57721566) && near(phi * phi, phi + one) &&
           near(sqrt2 * sqrt2, one + 1) && near(sqrt3 * sqrt3, one + 2) && near(sqrt3 * inv_sqrt3, one) && near(ln2 * log2e, one) && near(ln10 * log10e, one);
}
CHECK("pi_v, inv_pi_v, inv_sqrtpi_v, e_v, egamma_v, phi_v, sqrt2_v, sqrt3_v, inv_sqrt3_v, ln2_v, ln10_v, log2e_v, log10e_v") {
    float all = pi_v<float> + inv_pi_v<float> + inv_sqrtpi_v<float> + e_v<float> + egamma_v<float> + phi_v<float> + sqrt2_v<float> + sqrt3_v<float> + inv_sqrt3_v<float> + ln2_v<float> + ln10_v<float> +
                log2e_v<float> + log10e_v<float>;
    double same_sum = pi + inv_pi + inv_sqrtpi + e + egamma + phi + sqrt2 + sqrt3 + inv_sqrt3 + ln2 + ln10 + log2e + log10e;
    return near(all * numf(1) / same_sum, 1);
}
