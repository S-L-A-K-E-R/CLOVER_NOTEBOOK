#include "kann.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>

/* Learns y = 2a - b, or whether a > b when there are two outputs. */
enum { SAMPLES = 64 };
static float *in[SAMPLES], *out[SAMPLES];
static void samples(int classes) {
    kann_srand(11);
    for (int i = 0; i < SAMPLES; i++) {
        in[i] = (float *)malloc(2 * sizeof(float));
        out[i] = (float *)calloc(2, sizeof(float));
        in[i][0] = kann_drand();
        in[i][1] = kann_drand();
        if (classes) out[i][in[i][0] > in[i][1]] = 1;
        else out[i][0] = 2 * in[i][0] - in[i][1];
    }
}
static kann_t *network(int outputs, int cost) {
    kad_node_t *t = kann_layer_input(2);
    t = kad_relu(kann_layer_dense(t, 8));
    return kann_new(kann_layer_cost(t, outputs, cost), 0);
}
static kann_t *recurrent(kad_node_t *(*layer)(kad_node_t *, int, int), int flag) {
    return kann_new(kann_layer_cost(layer(kann_layer_input(2), 3, flag), 1, KANN_C_MSE), 0);
}
/* Computes a graph and returns the value at its root. */
static const float *eval(kad_node_t *root, int *length) {
    int n;
    kad_node_t **nodes = kad_compile(&n, 1, root);
    const float *value = kad_eval_at(n, nodes, n - 1);
    if (length) *length = kad_len(nodes[n - 1]);
    return value;
}
static int is(kad_node_t *root, int count, const float *expected) {
    int length;
    const float *value = eval(root, &length);
    if (length != count) return 0;
    for (int i = 0; i < count; i++) if (!near(value[i], expected[i])) return 0;
    return 1;
}
#define IS(root, ...) is(root, sizeof(float[]){__VA_ARGS__} / sizeof(float), (float[]){__VA_ARGS__})
#define V(...) kad_const(copy((float[]){__VA_ARGS__}, sizeof(float[]){__VA_ARGS__}), 1, (int)(sizeof(float[]){__VA_ARGS__} / sizeof(float)))
#define M(rows, columns, ...) kad_const(copy((float[]){__VA_ARGS__}, sizeof(float[]){__VA_ARGS__}), 2, rows, columns)
#define T3(a, b, c, ...) kad_const(copy((float[]){__VA_ARGS__}, sizeof(float[]){__VA_ARGS__}), 3, a, b, c)
#define T4(a, b, c, d, ...) kad_const(copy((float[]){__VA_ARGS__}, sizeof(float[]){__VA_ARGS__}), 4, a, b, c, d)
static float *copy(const float *from, size_t size) { return (float *)memcpy(malloc(size), from, size); }

CHECK("kann_layer_input, kann_layer_dense, kann_layer_cost, kann_new, kann_delete, kann_t, kad_node_t, KANN_C_MSE") {
    kann_t *net = network(1, KANN_C_MSE);
    if (!net) return 0;
    int sizes = kann_dim_in(net) == 2 && kann_dim_out(net) == 1 && kann_size_var(net) == 2 * 8 + 8 + 8 + 1;
    kann_delete(net);
    return sizes;
}
CHECK("kann_train_fnn1, kann_apply1, kann_cost_fnn1") {
    samples(0);
    kann_t *net = network(1, KANN_C_MSE);
    float before = kann_cost_fnn1(net, SAMPLES, in, out);
    if (!kann_train_fnn1(net, 0.01f, 8, 200, 20, 0.2f, SAMPLES, in, out)) return 0;
    float y = kann_apply1(net, (float[]){0.5f, 0.25f})[0];
    return kann_cost_fnn1(net, SAMPLES, in, out) < before / 10 && fabsf(y - 0.75f) < 0.2f;
}
CHECK("kann_train_fnn1b, KANN_C_CEM, kann_class_error, kann_apply1_to") {
    samples(1);
    kann_t *net = network(2, KANN_C_CEM);
    kann_train_fnn1b(net, 0.01f, 8, 150, 20, 20, 0.2f, SAMPLES, in, out);
    const float *y = kann_apply1_to(net, (float[]){0.9f, 0.1f}, KANN_F_OUT, 0);
    if (y[1] < 0.8f) return 0;
    float *x1 = in[0], *y1 = out[0];
    int base;
    kann_feed_bind(net, KANN_F_IN, 0, &x1);
    kann_feed_bind(net, KANN_F_TRUTH, 0, &y1);
    kann_cost(net, 0, 0);
    int errors = kann_class_error(net, &base);
    return base == 1 && errors >= 0 && errors <= 1;
}
CHECK("kann_cost, kann_feed_bind, kann_RMSprop, kann_grad_clip, kann_size_var, kann_size_const, kann_set_batch_size, KANN_F_IN, KANN_F_OUT, KANN_F_TRUTH, KANN_F_COST") {
    kann_srand(3);
    kann_t *net = network(1, KANN_C_MSE);
    float x[4] = {1, 2, 3, 4}, y[2] = {1, 3}, *px = x, *py = y;
    if (kann_feed_bind(net, KANN_F_IN, 0, &px) != 1 || kann_feed_bind(net, KANN_F_TRUTH, 0, &py) != 1) return 0;
    kann_set_batch_size(net, 2);
    int count = kann_size_var(net);
    float *memory = (float *)calloc(count, sizeof(float)), first = kann_cost(net, 0, 1), last = first;
    for (int i = 0; i < 200; i++) {
        kann_grad_clip(5, count, net->g);
        kann_RMSprop(count, 0.01f, 0, 0.9f, net->g, net->x, memory);
        last = kann_cost(net, 0, 1);
    }
    return last < first / 5 && kann_size_const(net) >= 0 && KANN_F_OUT == 2 && KANN_F_COST == 8;
}
CHECK("KANN_C_CEB, KANN_C_CEB_NEG, KANN_C_CEM") {
    int costs[] = {KANN_C_CEB, KANN_C_CEB_NEG, KANN_C_CEM};
    for (int i = 0; i < 3; i++) {
        kann_t *net = network(2, costs[i]);
        if (!net || !kann_apply1(net, (float[]){1, 2})) return 0;
        kann_delete(net);
    }
    return 1;
}
CHECK("kann_eval, kann_eval_out, kann_find, kann_feed_dim, kann_dim_in, kann_dim_out") {
    kann_t *net = network(1, KANN_C_MSE);
    float x[2] = {1, 2}, *px = x;
    int at = kann_find(net, KANN_F_OUT, 0);
    kann_feed_bind(net, KANN_F_IN, 0, &px);
    if (at < 0 || kann_eval(net, KANN_F_OUT, 0) != 1) return 0;
    float y = net->v[at]->x[0];
    return kann_eval_out(net) == 1 && net->v[at]->x[0] == y && kann_find(net, KANN_F_IN, 9) == -1 &&
           kann_feed_dim(net, KANN_F_IN, 0) == 2 && kann_dim_in(net) == 2 && kann_dim_out(net) == 1;
}
CHECK("kann_clone") {
    kann_t *net = network(1, KANN_C_MSE), *twin = kann_clone(net, 1);
    float x[2] = {1, 2}, first = kann_apply1(net, x)[0];
    return twin && kann_apply1(twin, x)[0] == first;
}
CHECK("kann_save, kann_load") {
    kann_t *net = network(1, KANN_C_MSE);
    float x[2] = {1, 2}, first = kann_apply1(net, x)[0];
    kann_save("model.kan", net);
    kann_t *again = kann_load("model.kan");
    return again && kann_apply1(again, x)[0] == first;
}
CHECK("kann_save_fp, kann_load_fp") {
    kann_t *net = network(1, KANN_C_MSE);
    float x[2] = {1, 2}, first = kann_apply1(net, x)[0];
    FILE *file = fopen("model.kan", "wb");
    kann_save_fp(file, net);
    fclose(file);
    file = fopen("model.kan", "rb");
    kann_t *again = kann_load_fp(file);
    return again && kann_apply1(again, x)[0] == first;
}
CHECK("kann_layer_rnn, kann_layer_lstm, kann_layer_gru, KANN_RNN_NORM, KANN_RNN_VAR_H0") {
    kad_node_t *(*layers[])(kad_node_t *, int, int) = {kann_layer_rnn, kann_layer_lstm, kann_layer_gru};
    for (int i = 0; i < 3; i++) {
        kann_t *net = recurrent(layers[i], i ? KANN_RNN_NORM : KANN_RNN_VAR_H0);
        if (!net || !kad_n_pivots(net->n, net->v)) return 0;
        kann_delete(net);
    }
    return 1;
}
CHECK("kann_rnn_start, kann_rnn_end") {
    kann_t *net = recurrent(kann_layer_rnn, 0);
    float x[2] = {1, 2};
    kann_rnn_start(net);
    float first = kann_apply1(net, x)[0], second = kann_apply1(net, x)[0];
    kann_rnn_end(net);
    kann_rnn_start(net);
    float again = kann_apply1(net, x)[0];
    kann_rnn_end(net);
    /* The network remembers its last step until it starts again. */
    return first != second && again == first;
}
CHECK("kann_unroll, kann_unroll_array, kann_delete_unrolled") {
    kann_t *net = recurrent(kann_layer_gru, 0);
    int length = 4;
    kann_t *three = kann_unroll(net, 3), *four = kann_unroll_array(net, &length);
    float x[2] = {1, 2}, y = 0, *px[4] = {x, x, x, x}, *py[4] = {&y, &y, &y, &y};
    int right = three && four && kann_feed_bind(three, KANN_F_IN, 0, px) == 3 && kann_feed_bind(three, KANN_F_TRUTH, 0, py) == 3 &&
                kann_feed_bind(four, KANN_F_IN, 0, px) == 4 && kann_cost(three, 0, 1) >= 0;
    kann_delete_unrolled(three);
    kann_delete_unrolled(four);
    return right;
}
CHECK("kann_switch, kann_layer_dropout, kann_layer_layernorm") {
    kad_node_t *t = kann_layer_layernorm(kann_layer_dense(kann_layer_input(2), 16));
    kann_t *net = kann_new(kann_layer_cost(kann_layer_dropout(t, 0.5f), 1, KANN_C_MSE), 0);
    float x[2] = {1, 2};
    kann_switch(net, 0);
    float first = kann_apply1(net, x)[0];
    int steady = kann_apply1(net, x)[0] == first;
    kann_switch(net, 1);
    int changes = 0;
    for (int i = 0; i < 5; i++) changes += kann_apply1(net, x)[0] != first;
    return steady && changes;
}
CHECK("kann_layer_conv2d, kad_feed, kad_max2d") {
    kad_node_t *t = kad_feed(4, 1, 1, 8, 8);
    t->ext_flag |= KANN_F_IN;
    t = kad_max2d(kad_relu(kann_layer_conv2d(t, 4, 3, 3, 1, 1, 0, 0)), 2, 2, 2, 2, 0, 0);
    kann_t *net = kann_new(kann_layer_cost(t, 2, KANN_C_CEM), 0);
    float image[64] = {1};
    const float *y = net ? kann_apply1(net, image) : 0;
    return y && near(y[0] + y[1], 1);
}
CHECK("kann_layer_conv1d") {
    kad_node_t *t = kad_feed(3, 1, 1, 16);
    t->ext_flag |= KANN_F_IN;
    kann_t *net = kann_new(kann_layer_cost(kad_relu(kann_layer_conv1d(t, 4, 3, 1, 0)), 1, KANN_C_MSE), 0);
    float line[16] = {1};
    return net && kann_apply1(net, line);
}
CHECK("kann_shuffle, kann_srand, kann_drand") {
    int order[8] = {0, 1, 2, 3, 4, 5, 6, 7}, seen = 0;
    kann_shuffle(8, order);
    for (int i = 0; i < 8; i++) seen |= 1 << order[i];
    kann_srand(5);
    double first = kann_drand();
    kann_srand(5);
    return seen == 255 && first >= 0 && first < 1 && kann_drand() == first;
}
CHECK("kann_mt") {
    /* Asking for threads changes nothing, so programs written for them work. */
    kann_t *net = network(1, KANN_C_MSE);
    float x[2] = {1, 2}, first = kann_apply1(net, x)[0];
    kann_mt(net, 4, 8);
    return kann_apply1(net, x)[0] == first;
}
CHECK("kann_copy_mt") {
    kann_copy_mt(network(1, KANN_C_MSE), 1, 0);
    return 1;
}
CHECK("kann_new_leaf, kann_new_scalar, kann_new_weight, kann_new_bias, kann_new_weight_conv2d, kann_new_weight_conv1d, KAD_VAR, KAD_CONST") {
    kad_node_t *leaf = kann_new_leaf(KAD_VAR, 0.5f, 1, 3), *scalar = kann_new_scalar(KAD_CONST, 7);
    return leaf->x[2] == 0.5f && kad_is_var(leaf) && scalar->x[0] == 7 && kad_is_const(scalar) && kad_len(kann_new_weight(2, 3)) == 6 &&
           kann_new_bias(4)->x[3] == 0 && kad_len(kann_new_weight_conv2d(2, 3, 4, 5)) == 120 && kad_len(kann_new_weight_conv1d(2, 3, 4)) == 24;
}
CHECK("kann_new_leaf2, kann_layer_dense2, kann_layer_dropout2, kann_layer_layernorm2, kann_layer_rnn2, kann_layer_gru2") {
    /* The same parameters can be shared by two layers. */
    kad_node_p shared[32] = {0};
    int first = 0, second = 0;
    kad_node_t *a = kann_layer_dense2(&first, shared, kann_layer_input(2), 3), *b = kann_layer_dense2(&second, shared, kann_layer_input(2), 3);
    int same_weights = a && b && first == second && first > 0;
    int at = first;
    kad_node_t *h = kann_new_leaf2(&at, shared, KAD_CONST, 0, 2, 1, 3);
    kad_node_t *t = kann_layer_layernorm2(&at, shared, a);
    t = kann_layer_rnn2(&at, shared, t, h, 0);
    t = kann_layer_gru2(&at, shared, t, h, 0);
    t = kann_layer_dropout2(&at, shared, t, 0.1f);
    return same_weights && t && kad_len(t) == 3;
}
CHECK("kad_const, kad_add, kad_sub, kad_mul") {
    return IS(kad_add(V(1, 2), V(3, 5)), 4, 7) && IS(kad_sub(V(1, 2), V(3, 5)), -2, -3) && IS(kad_mul(V(1, 2), V(3, 5)), 3, 10);
}
CHECK("kad_matmul, kad_cmul") {
    return IS(kad_matmul(M(2, 2, 1, 2, 3, 4), M(2, 1, 5, 6)), 17, 39) && IS(kad_cmul(M(2, 2, 1, 2, 3, 4), M(1, 2, 5, 6)), 17, 39);
}
CHECK("kad_mse, kad_ce_bin, kad_ce_bin_neg, kad_ce_multi, kad_ce_multi_weighted") {
    return IS(kad_mse(V(1, 2), V(1, 4)), 2) && IS(kad_ce_bin(V(0.5f), V(1)), logf(2)) && IS(kad_ce_bin_neg(V(0), V(1)), logf(2)) &&
           IS(kad_ce_multi(M(1, 2, 0.5f, 0.5f), M(1, 2, 0, 1)), logf(2)) &&
           IS(kad_ce_multi_weighted(M(1, 2, 0.5f, 0.5f), M(1, 2, 0, 1), V(1, 3)), 3 * logf(2));
}
CHECK("kad_square, kad_sigm, kad_tanh, kad_relu, kad_softmax, kad_1minus, kad_exp, kad_log, kad_sin") {
    return IS(kad_square(V(3)), 9) && IS(kad_sigm(V(0)), 0.5f) && IS(kad_tanh(V(1)), tanhf(1)) && IS(kad_relu(V(-1, 2)), 0, 2) &&
           IS(kad_softmax(M(1, 2, 1, 1)), 0.5f, 0.5f) && IS(kad_1minus(V(0.25f)), 0.75f) && IS(kad_exp(V(1)), expf(1)) &&
           IS(kad_log(V(2)), logf(2)) && IS(kad_sin(V(1)), sinf(1));
}
CHECK("kad_stdnorm") {
    return IS(kad_stdnorm(M(1, 2, 1, 3)), -1, 1);
}
CHECK("kad_conv2d, kad_conv1d, KAD_PAD_NONE, KAD_PAD_SAME") {
    return IS(kad_conv2d(T4(1, 1, 2, 2, 1, 2, 3, 4), T4(1, 1, 2, 2, 1, 1, 1, 1), 1, 1, KAD_PAD_NONE, KAD_PAD_NONE), 10) &&
           IS(kad_conv1d(T3(1, 1, 3, 1, 2, 3), T3(1, 1, 3, 1, 1, 1), 1, KAD_PAD_SAME), 3, 6, 5);
}
CHECK("kad_max1d, kad_avg1d") {
    return IS(kad_max1d(T3(1, 1, 4, 1, 5, 2, 3), 2, 2, 0), 5, 3) && IS(kad_avg1d(T3(1, 1, 4, 1, 5, 2, 3), 2, 2, 0), 3, 2.5f);
}
CHECK("kad_dropout, kad_sample_normal") {
    const float *y = eval(kad_dropout(kad_square(V(1, 1, 1, 1)), kad_const(copy((float[]){0.5f}, 4), 0)), 0);
    for (int i = 0; i < 4; i++) if (y[i] != 0 && y[i] != 2) return 0;
    y = eval(kad_sample_normal(kad_square(V(1, 1))), 0);
    return y[0] != y[1] && fabsf(y[0]) < 9;
}
CHECK("kad_avg, kad_max, kad_stack, kad_select") {
    kad_node_t *pair[] = {V(1, 8), V(3, 4)}, *other[] = {V(1, 8), V(3, 4)}, *third[] = {V(1, 8), V(3, 4)}, *last[] = {V(1, 8), V(3, 4)};
    return IS(kad_avg(2, pair), 2, 6) && IS(kad_max(2, other), 3, 8) && IS(kad_stack(2, third), 1, 8, 3, 4) && IS(kad_select(2, last, -1), 3, 4);
}
CHECK("kad_reduce_sum, kad_reduce_mean") {
    return IS(kad_reduce_sum(M(2, 2, 1, 2, 3, 4), 0), 4, 6) && IS(kad_reduce_mean(M(2, 2, 1, 2, 3, 4), 1), 1.5f, 3.5f);
}
CHECK("kad_slice, kad_concat, kad_concat_array, kad_reshape, kad_reverse, kad_switch") {
    kad_node_t *parts[] = {V(1), V(2, 3)}, *choice[] = {V(1), V(9)};
    return IS(kad_slice(V(1, 2, 3), 0, 1, 3), 2, 3) && IS(kad_concat(0, 2, V(1), V(2)), 1, 2) && IS(kad_concat_array(0, 2, parts), 1, 2, 3) &&
           kad_reshape(V(1, 2, 3, 4), 2, (int[]){2, 2})->n_d == 2 && IS(kad_reverse(V(1, 2, 3), 0), 3, 2, 1) && IS(kad_switch(2, choice), 1);
}
CHECK("kad_var, kad_compile, kad_grad, kad_eval_at, kad_delete, kad_len, kad_size_var, kad_size_const") {
    float *x = copy((float[]){3}, 4), *g = (float *)calloc(1, 4);
    int n;
    kad_node_t **nodes = kad_compile(&n, 1, kad_reduce_sum(kad_square(kad_var(x, g, 1, 1)), 0));
    if (kad_eval_at(n, nodes, n - 1)[0] != 9) return 0;
    kad_grad(n, nodes, n - 1);
    int right = g[0] == 6 && kad_size_var(n, nodes) == 1 && kad_size_const(n, nodes) == 0;
    kad_delete(n, nodes);
    return right;
}
CHECK("kad_compile_array, kad_eval_marked, kad_eval_enable, kad_eval_disable, kad_sync_dim") {
    kad_node_t *root = kad_exp(V(0));
    int n;
    kad_node_t **nodes = kad_compile_array(&n, 1, &root);
    for (int i = 0; i < n; i++) nodes[i]->tmp = 0;
    kad_eval_disable(nodes[n - 1]);
    kad_eval_enable(nodes[n - 1]);
    kad_eval_marked(n, nodes);
    return nodes[n - 1]->x[0] == 1 && kad_sync_dim(n, nodes, -1) >= 0;
}
CHECK("kad_unroll, kad_n_pivots, kad_clone") {
    kann_t *net = recurrent(kann_layer_rnn, 0);
    int pivots = kad_n_pivots(net->n, net->v), length = 2, n;
    kad_node_t **copyOf = kad_clone(net->n, net->v, 1), **unrolled = kad_unroll(net->n, net->v, &n, &length);
    return pivots == 1 && copyOf && copyOf[0] != net->v[0] && unrolled && n > net->n;
}
CHECK("kad_save, kad_load, kad_print_graph") {
    int n, m;
    kad_node_t **nodes = kad_compile(&n, 1, kad_add(V(1), V(2)));
    FILE *file = fopen("graph", "wb");
    kad_save(file, n, nodes);
    fclose(file);
    kad_node_t **again = kad_load(fopen("graph", "rb"), &m);
    file = fopen("graph.txt", "w");
    kad_print_graph(file, n, nodes);
    long size = ftell(file);
    fclose(file);
    return again && m == n && kad_len(again[0]) == 1 && size > 20;
}
CHECK("kad_rng, kad_rand") {
    void *numbers = kad_rng();
    return numbers && kad_rand(numbers) != kad_rand(numbers);
}
CHECK("kad_srand, kad_drand, kad_drand_normal, kad_saxpy") {
    kad_srand(0, 4);
    double first = kad_drand(0);
    kad_srand(0, 4);
    float y[5] = {1, 1, 1, 1, 1};
    kad_saxpy(5, 2, (float[]){1, 2, 3, 4, 5}, y);
    return kad_drand(0) == first && fabs(kad_drand_normal(0)) < 9 && y[0] == 3 && y[4] == 11;
}
CHECK("kad_check_grad, kad_trap_fe") {
    int n;
    float *x = copy((float[]){3}, 4), *g = (float *)calloc(1, 4);
    kad_node_t **nodes = kad_compile(&n, 1, kad_reduce_sum(kad_square(kad_var(x, g, 1, 1)), 0));
    kad_trap_fe();
    kad_check_grad(n, nodes, n - 1);
    return 1;
}
