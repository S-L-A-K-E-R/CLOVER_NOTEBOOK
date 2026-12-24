#include <random>
#include <cmath>
#include <vector>
using namespace std;

/* The mean of many values, from a generator that always starts the same. */
template <class Distribution> static double mean(Distribution how, int count = 20000) {
    mt19937 random(whole(7));
    double sum = 0;
    for (int i = 0; i < count; i++) sum += how(random);
    return sum / count;
}
static bool about(double value, double expected, double error = 0.05) { return fabs(value - expected) < error; }
template <class Engine> static auto after(int count) {
    Engine engine;
    engine.discard(count - 1);
    return engine();
}

CHECK("mt19937, mt19937_64, mersenne_twister_engine") {
    static_assert(is_same_v<mt19937, mersenne_twister_engine<uint_fast32_t, 32, 624, 397, 31, 0x9908b0df, 11, 0xffffffff, 7, 0x9d2c5680, 15, 0xefc60000, 18, 1812433253>>);
    return after<mt19937>(whole(10000)) == 4123659995 && after<mt19937_64>(10000) == 9981545732273789042ull;
}
CHECK("minstd_rand, minstd_rand0, linear_congruential_engine") {
    static_assert(is_same_v<minstd_rand, linear_congruential_engine<uint_fast32_t, 48271, 0, 2147483647>>);
    return after<minstd_rand0>(whole(10000)) == 1043618065 && after<minstd_rand>(10000) == 399268537;
}
CHECK("ranlux24, ranlux48, ranlux24_base, ranlux48_base, knuth_b, default_random_engine") {
    default_random_engine any;
    return after<ranlux24_base>(whole(10000)) == 7937952 && after<ranlux48_base>(10000) == 61839128582725 && after<ranlux24>(10000) == 9901578 && after<ranlux48>(10000) == 249142670248501 &&
           after<knuth_b>(10000) == 1112339016 && any() <= any.max();
}
CHECK("subtract_with_carry_engine, discard_block_engine, shuffle_order_engine, independent_bits_engine") {
    static_assert(is_same_v<ranlux24_base, subtract_with_carry_engine<uint_fast32_t, 24, 10, 24>> && is_same_v<ranlux24, discard_block_engine<ranlux24_base, 223, 23>> &&
                  is_same_v<knuth_b, shuffle_order_engine<minstd_rand0, 256>>);
    independent_bits_engine<mt19937, 4, unsigned> four((unsigned)whole(3));
    unsigned all = 0;
    for (int i = 0; i < 100; i++) all |= four();
    return all == 15;
}
CHECK("uniform_random_bit_generator") {
    static_assert(uniform_random_bit_generator<mt19937> && !uniform_random_bit_generator<int>);
    return whole(1);
}
CHECK("random_device") {
    random_device random;
    unsigned a = random(), b = random(), c = random();
    return a != b || b != c;
}
CHECK("seed_seq") {
    seed_seq seeds = {1, 2, (int)whole(3)}, again = {1, 2, 3};
    mt19937 a(seeds), b(again), c;
    return a() == b() && a() != c() && seeds.size() == 3;
}
CHECK("generate_canonical") {
    mt19937 random;
    double x = generate_canonical<double, 53>(random);
    return x >= 0 && x < 1;
}
CHECK("uniform_int_distribution, uniform_real_distribution") {
    mt19937 random(whole(1));
    uniform_int_distribution<int> dice(1, 6);
    uniform_real_distribution<double> part(2, 4);
    int seen = 0;
    for (int i = 0; i < 1000; i++) {
        double x = part(random);
        if (x < 2 || x >= 4) return 0;
        seen |= 1 << dice(random);
    }
    return seen == 0b1111110 && about(mean(dice), 3.5) && about(mean(part), 3);
}
CHECK("bernoulli_distribution, binomial_distribution, geometric_distribution, negative_binomial_distribution, poisson_distribution") {
    return about(mean(bernoulli_distribution(0.25)), 0.25) && about(mean(binomial_distribution<int>(10, 0.3)), 3) && about(mean(geometric_distribution<int>(0.5)), 1) &&
           about(mean(negative_binomial_distribution<int>(3, 0.5)), 3) && about(mean(poisson_distribution<int>(4)), 4);
}
CHECK("normal_distribution, lognormal_distribution, exponential_distribution, gamma_distribution, weibull_distribution, extreme_value_distribution") {
    return about(mean(normal_distribution<double>(5, 1)), 5) && about(mean(lognormal_distribution<double>(0, 0.5)), exp(0.125)) && about(mean(exponential_distribution<double>(2)), 0.5) &&
           about(mean(gamma_distribution<double>(2, 1)), 2) && about(mean(weibull_distribution<double>(1, 1)), 1) && about(mean(extreme_value_distribution<double>(0, 1)), 0.5772);
}
CHECK("chi_squared_distribution, student_t_distribution, fisher_f_distribution, cauchy_distribution") {
    mt19937 random;
    cauchy_distribution<double> wide(0, 1);
    int below = 0;
    for (int i = 0; i < 10000; i++) below += wide(random) < 0;
    return about(mean(chi_squared_distribution<double>(3)), 3, 0.1) && about(mean(student_t_distribution<double>(10)), 0) && about(mean(fisher_f_distribution<double>(5, 12)), 1.2, 0.1) && about(below / 1e4, 0.5);
}
CHECK("discrete_distribution, piecewise_constant_distribution, piecewise_linear_distribution") {
    vector<double> limits = {0, 1, 3}, weights = {1, 1}, slopes = {0, 1, 0};
    return about(mean(discrete_distribution<int>{1, 0, 3}), 1.5) && about(mean(piecewise_constant_distribution<double>(limits.begin(), limits.end(), weights.begin())), 1.25) &&
           about(mean(piecewise_linear_distribution<double>(limits.begin(), limits.end(), slopes.begin())), 4 / 3.0);
}
