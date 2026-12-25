// The C++ example of every library, by header. They need C++17, or the standard
// that their header came with, and show what
// C++ adds: containers for the data and objects that free what C opened.
// libraries.ts has the same for C.
export const cppExamples: Record<string, { file: string; example: string }> = {
  "SDL3/SDL.h": {
    file: "bounce.cpp",
    example: `#include <SDL3/SDL.h>
#include <cmath>
#include <vector>

struct Ball {
    float x, y, dx, dy;
    Uint8 red, green, blue;

    void move(float seconds) {
        x += dx * seconds;
        y += dy * seconds;
        if (x < 0 || x > 456) dx = -dx;
        if (y < 0 || y > 216) dy = -dy;
    }
    void draw(SDL_Renderer *renderer) const {
        SDL_FRect square = {x, y, 24, 24};
        SDL_SetRenderDrawColor(renderer, red, green, blue, 255);
        SDL_RenderFillRect(renderer, &square);
    }
};

int main() {
    SDL_Window *window;
    SDL_Renderer *renderer;
    if (!SDL_Init(SDL_INIT_VIDEO) ||
        !SDL_CreateWindowAndRenderer("Bounce", 480, 240, 0, &window, &renderer))
        return 1;

    std::vector<Ball> balls = {
        {40, 30, 130, 90, 104, 232, 183},
        {200, 100, -90, 140, 116, 153, 212},
        {320, 60, 160, -70, 240, 190, 110},
    };
    Uint64 before = SDL_GetTicks();
    for (bool playing = true; playing;) {
        SDL_Event event;
        while (SDL_PollEvent(&event))
            if (event.type == SDL_EVENT_QUIT) playing = false;

        Uint64 now = SDL_GetTicks();
        SDL_SetRenderDrawColor(renderer, 18, 24, 35, 255);
        SDL_RenderClear(renderer);
        for (Ball &ball : balls) {
            ball.move(std::fmin(now - before, 50) / 1000);
            ball.draw(renderer);
        }
        SDL_RenderPresent(renderer);
        before = now;
    }
    SDL_DestroyRenderer(renderer);
    SDL_DestroyWindow(window);
    SDL_Quit();
}
`,
  },
  "stb_ds.h": {
    file: "arrays.cpp",
    example: `#include <iostream>
#include "stb_ds.h"

struct Age {
    char *key;
    int value;
};

int main() {
    // For new C++ code, std::vector and std::unordered_map do the same.
    int *squares = nullptr;
    for (int i = 0; i < 10; ++i) arrput(squares, i * i);
    std::cout << "Count: " << arrlen(squares) << ", last: " << arrlast(squares) << '\\n';
    arrfree(squares);

    Age *ages = nullptr;
    sh_new_strdup(ages);
    shput(ages, "Ada", 36);
    shput(ages, "Alan", 41);
    std::cout << "Ada: " << shget(ages, "Ada") << '\\n';
    shfree(ages);
}
`,
  },
  "stats.h": {
    file: "statistics.cpp",
    example: `#include <iostream>
#include <vector>
#include "stats.h"

int main() {
    std::vector<double> scores = {2, 4, 4, 4, 5, 5, 7, 9};
    Stats stats{};
    for (double score : scores) stats_push(&stats, score);
    std::cout << "Mean " << stats_mean(&stats) << ", SD " << stats_stddev(&stats) << '\\n';
}
`,
  },
  "plot.h": {
    file: "chart.cpp",
    example: `#include <cmath>
#include <map>
#include <random>
#include <string>
#include <vector>
#include "plot.h"

int main() {
    plot_chart("Damped wave", "seconds", "height");
    for (double x = 0; x <= 10; x += 0.05) {
        plot("Wave", x, std::exp(-x / 4) * std::cos(4 * x));
        plot("Limit", x, std::exp(-x / 4));
    }

    std::map<std::string, double> july = {{"Paris", 20}, {"Oslo", 18}, {"Cairo", 28}};
    plot_chart("Average temperature", nullptr, "°C");
    for (const auto &[city, degrees] : july) plot_bar("July", city.c_str(), degrees);

    std::mt19937 random(7);
    std::normal_distribution<> height(170, 8);
    plot_chart("Heights", "cm", "people");
    for (int i = 0; i < 2000; ++i) plot_histogram("People", height(random));

    std::vector<double> hills;
    for (int row = 0; row < 24; ++row)
        for (int column = 0; column < 48; ++column)
            hills.push_back(std::sin(column / 6.0) * std::cos(row / 4.0));
    plot_chart("Hills", "column", "row");
    plot_heatmap("height", hills.data(), 24, 48);
}
`,
  },
  "raylib.h": {
    file: "canvas.cpp",
    example: `#include <cmath>
#include <cstdlib>
#include <vector>
#include "raylib.h"

struct Star {
    float angle, distance, speed;

    void draw(double time) const {
        double turn = angle + time * speed;
        DrawCircle(320 + distance * 1.8 * std::cos(turn), 160 + distance * std::sin(turn),
                   1 + distance / 50, Color{97, 226, 172, (unsigned char)(90 + distance)});
    }
};

int main() {
    std::vector<Star> stars;
    for (int i = 0; i < 300; ++i) {
        float distance = 10 + std::rand() % 140;
        stars.push_back({std::rand() % 628 / 100.0f, distance, 12 / distance});
    }

    InitWindow(640, 320, "Galaxy");
    SetTargetFPS(60);
    while (!WindowShouldClose()) {
        BeginDrawing();
        ClearBackground(Color{22, 24, 33, 255});
        for (const Star &star : stars) star.draw(GetTime());
        DrawText("Esc to exit", 18, 285, 14, GRAY);
        EndDrawing();
    }
    CloseWindow();
}
`,
  },
  "raymath.h": {
    file: "vectors.cpp",
    example: `#include <iostream>
#include "raymath.h"

std::ostream &operator<<(std::ostream &out, Vector2 v) {
    return out << '(' << v.x << ", " << v.y << ')';
}

int main() {
    Vector2 position = {0, 0}, direction = Vector2Normalize({3, 4});
    for (int step = 0; step < 3; ++step) {
        // In C++, raymath has operators for its functions.
        position += direction * 5.0f;
        std::cout << position << '\\n';
    }
}
`,
  },
  "cJSON.h": {
    file: "data.cpp",
    example: `#include <iostream>
#include <memory>
#include "cJSON.h"

// Deletes the JSON by itself, however main ends.
struct Delete {
    void operator()(cJSON *json) const { cJSON_Delete(json); }
};
using Json = std::unique_ptr<cJSON, Delete>;

int main() {
    Json order(cJSON_Parse(R"({"name": "Ada", "items": [3, 4, 5]})"));
    if (!order) return 1;

    std::cout << cJSON_GetObjectItem(order.get(), "name")->valuestring << ':';
    int sum = 0;
    cJSON *item;
    cJSON_ArrayForEach(item, cJSON_GetObjectItem(order.get(), "items")) {
        std::cout << ' ' << item->valueint;
        sum += item->valueint;
    }
    std::cout << "\\nSum: " << sum << '\\n';
}
`,
  },
  "picture.h": {
    file: "mandelbrot.cpp",
    example: `#include <algorithm>
#include <complex>
#include <vector>
#include "picture.h"

// The Mandelbrot set: how fast does z = z * z + c escape?
int steps(std::complex<double> c) {
    std::complex<double> z = 0;
    int count = 0;
    while (std::norm(z) < 4 && count < 255) {
        z = z * z + c;
        count++;
    }
    return count;
}

int main() {
    const int width = 480, height = 320;
    std::vector<unsigned char> pixels;
    for (int y = 0; y < height; y++)
        for (int x = 0; x < width; x++) {
            int count = steps({x / 160.0 - 2.1, y / 160.0 - 1});
            bool inside = count == 255;
            for (int color : {count * 9, count * 3, 60 + count * 5})
                pixels.push_back(inside ? 0 : std::min(color, 255));
        }
    show_picture("Mandelbrot", pixels.data(), width, height, 3);
}
`,
  },
  "sound.h": {
    file: "tone.cpp",
    example: `#include <cmath>
#include <vector>
#include "sound.h"

const int rate = 44100;

void add_note(std::vector<float> &song, double frequency, double seconds) {
    for (int i = 0; i < seconds * rate; i++) {
        double t = i / double(rate);
        song.push_back(0.4 * std::sin(2 * 3.14159265 * frequency * t) * std::exp(-6 * t));
    }
}

int main() {
    std::vector<float> song;
    for (double frequency : {261.63, 329.63, 392.00, 523.25}) add_note(song, frequency, 0.25);
    play_sound("Four notes", song.data(), song.size(), 1, rate);
}
`,
  },
  "soundfont.h": {
    file: "melody.cpp",
    example: `#include <memory>
#include <vector>
#include "sound.h"
#include "soundfont.h"

const int rate = 44100, beat = rate / 2;

int main() {
    // Closes the instruments by itself.
    std::unique_ptr<tsf, decltype(&tsf_close)> band(tsf_load_clover(), tsf_close);
    if (!band) return 1;
    tsf_set_output(band.get(), TSF_STEREO_INTERLEAVED, rate, -3);
    tsf_channel_set_presetnumber(band.get(), 0, 0, 0);  // piano
    tsf_channel_set_bank_preset(band.get(), 9, 128, 0); // drums

    // Middle C is 60. 0 is a pause.
    std::vector<int> melody = {64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62, 0};
    std::vector<float> song(melody.size() * beat * 2);
    float *part = song.data();
    bool strong = true;
    for (int note : melody) {
        tsf_channel_note_off_all(band.get(), 0);
        if (note) tsf_channel_note_on(band.get(), 0, note, 0.8f);
        tsf_channel_note_on(band.get(), 9, strong ? 36 : 38, 0.6f);
        tsf_render_float(band.get(), part, beat, 0);
        part += beat * 2;
        strong = !strong;
    }
    play_sound("Ode to Joy", song.data(), song.size() / 2, 2, rate);
}
`,
  },
  "stb_image.h": {
    file: "photo.cpp",
    example: `#include <iostream>
#include <stdexcept>
#include <string>
#include "picture.h"
#include "stb_image.h"
#include "stb_image_write.h"

class Photo {
public:
    explicit Photo(const std::string &name) {
        int channels;
        pixels = stbi_load(name.c_str(), &width, &height, &channels, 3);
        if (!pixels) throw std::runtime_error(name + ": " + stbi_failure_reason());
    }
    ~Photo() { stbi_image_free(pixels); }
    Photo(const Photo &) = delete;
    Photo &operator=(const Photo &) = delete;

    unsigned char *begin() { return pixels; }
    unsigned char *end() { return pixels + width * height * 3; }
    void show(const char *title) { show_picture(title, pixels, width, height, 3); }

private:
    unsigned char *pixels;
    int width, height;
};

int main() {
    // Make a picture first. Import a photo and use its name instead.
    static unsigned char made[200][300][3];
    for (int y = 0; y < 200; y++)
        for (int x = 0; x < 300; x++) {
            made[y][x][0] = x * 255 / 300;
            made[y][x][1] = y * 255 / 200;
            made[y][x][2] = (x / 25 + y / 25) % 2 * 90 + 80;
        }
    stbi_write_png("photo.png", 300, 200, 3, made, 0);

    try {
        Photo photo("photo.png");
        photo.show("Original");
        for (unsigned char &value : photo) value = 255 - value;
        photo.show("Negative");
    } catch (const std::exception &error) {
        std::cerr << "Cannot load the photo. " << error.what() << '\\n';
        return 1;
    }
}
`,
  },
  "stb_image_write.h": {
    file: "save-picture.cpp",
    example: `#include <cmath>
#include <iostream>
#include <vector>
#include "stb_image_write.h"

int main() {
    const int size = 256;
    std::vector<unsigned char> rings;
    for (int y = 0; y < size; y++)
        for (int x = 0; x < size; x++)
            rings.push_back(128 + 127 * std::sin(std::hypot(x - 128, y - 128) / 5));

    // The files appear in the Files panel when the program ends.
    if (!stbi_write_png("rings.png", size, size, 1, rings.data(), 0)) return 1;
    if (!stbi_write_jpg("rings.jpg", size, size, 1, rings.data(), 85)) return 1;
    std::cout << "Saved rings.png and rings.jpg\\n";
}
`,
  },
  "stb_image_resize2.h": {
    file: "resize.cpp",
    example: `#include <string>
#include <vector>
#include "picture.h"
#include "stb_image_resize2.h"

int main() {
    const std::vector<std::string> art = {
        "..####..", ".#....#.", "#.#..#.#", "#......#",
        "#.#..#.#", "#..##..#", ".#....#.", "..####.."};
    std::vector<unsigned char> small, large(256 * 256);
    for (const std::string &row : art)
        for (char mark : row) small.push_back(mark == '#' ? 20 : 235);

    show_picture("8 x 8 pixels", small.data(), 8, 8, 1);
    stbir_resize_uint8_srgb(small.data(), 8, 8, 0, large.data(), 256, 256, 0, STBIR_1CHANNEL);
    show_picture("Smooth", large.data(), 256, 256, 1);
    stbir_resize(small.data(), 8, 8, 0, large.data(), 256, 256, 0, STBIR_1CHANNEL,
                 STBIR_TYPE_UINT8_SRGB, STBIR_EDGE_CLAMP, STBIR_FILTER_POINT_SAMPLE);
    show_picture("Sharp", large.data(), 256, 256, 1);
}
`,
  },
  "kann.h": {
    file: "learn.cpp",
    example: `#include <iostream>
#include <memory>
#include <vector>
#include "kann.h"
#include "plot.h"

struct Point {
    float position[2], inside[1];
};

// Teaches a small neural network which points are inside a circle.
int main() {
    kann_srand(1);
    std::vector<Point> points(400);
    for (Point &point : points) {
        float x = 2 * kann_drand() - 1, y = 2 * kann_drand() - 1;
        point = {{x, y}, {x * x + y * y < 0.5f ? 1.0f : 0.0f}};
    }

    kad_node_t *layer = kann_layer_input(2);
    for (int i = 0; i < 2; i++) layer = kad_tanh(kann_layer_dense(layer, 16));
    std::unique_ptr<kann_t, decltype(&kann_delete)> net(
        kann_new(kann_layer_cost(layer, 1, KANN_C_CEB), 0), kann_delete);

    // Learn from one point at a time.
    int size = kann_size_var(net.get());
    std::vector<float> memory(size);
    plot_chart("Learning", "round", "error");
    for (int round = 0; round < 40; round++) {
        float error = 0;
        for (Point &point : points) {
            float *in = point.position, *out = point.inside;
            kann_feed_bind(net.get(), KANN_F_IN, 0, &in);
            kann_feed_bind(net.get(), KANN_F_TRUTH, 0, &out);
            error += kann_cost(net.get(), 0, 1) / points.size();
            kann_RMSprop(size, 0.002f, nullptr, 0.9f, net->g, net->x, memory.data());
        }
        plot("Error", round, error);
    }

    std::vector<double> map;
    for (int row = 0; row < 40; row++)
        for (int column = 0; column < 40; column++) {
            float point[] = {column / 20.0f - 1, row / 20.0f - 1};
            map.push_back(kann_apply1(net.get(), point)[0]);
        }
    plot_chart("What the network learned", nullptr, nullptr);
    plot_heatmap("inside the circle", map.data(), 40, 40);
    std::cout << "Center: " << map[20 * 40 + 20] << ", corner: " << map[0] << '\\n';
}
`,
  },
  "miniaudio.h": {
    file: "effects.cpp",
    example: `#include <iostream>
#include <vector>
#include "miniaudio.h"
#include "sound.h"

const int rate = 44100;

// Adds an echo to a sound.
std::vector<float> with_echo(const std::vector<float> &sound, float strength) {
    std::vector<float> result(sound.size());
    ma_delay delay;
    ma_delay_config room = ma_delay_config_init(1, rate, rate / 5, strength);
    ma_delay_init(&room, nullptr, &delay);
    ma_delay_process_pcm_frames(&delay, result.data(), sound.data(), sound.size());
    ma_delay_uninit(&delay, nullptr);
    return result;
}

int main() {
    std::vector<float> notes(2 * rate);
    ma_waveform wave;
    ma_waveform_config shape = ma_waveform_config_init(
        ma_format_f32, 1, rate, ma_waveform_type_triangle, 0.4, 220);
    ma_waveform_init(&shape, &wave);
    // Four rising notes, each with a short pause after it
    for (int note = 0; note < 4; note++) {
        ma_waveform_set_frequency(&wave, 220 + 55 * note);
        ma_waveform_read_pcm_frames(&wave, notes.data() + note * rate / 4, rate / 8, nullptr);
    }

    std::vector<float> song = with_echo(notes, 0.5f);
    play_sound("Four notes in a large room", song.data(), song.size(), 1, rate);

    ma_encoder file;
    ma_encoder_config wav = ma_encoder_config_init(ma_encoding_format_wav, ma_format_f32, 1, rate);
    if (ma_encoder_init_file("notes.wav", &wav, &file) != MA_SUCCESS) return 1;
    ma_encoder_write_pcm_frames(&file, song.data(), song.size(), nullptr);
    ma_encoder_uninit(&file);
    std::cout << "Saved notes.wav\\n";
}
`,
  },
  "tsf.h": {
    file: "instruments.cpp",
    example: `#include <iostream>
#include <memory>
#include <vector>
#include "sound.h"
#include "soundfont.h"
#include "tsf.h"

const int rate = 44100, length = rate / 2;

int main() {
    // Import a SoundFont and use tsf_load_filename("name.sf2") instead.
    std::unique_ptr<tsf, decltype(&tsf_close)> font(tsf_load_clover(), tsf_close);
    if (!font) return 1;
    tsf_set_output(font.get(), TSF_MONO, rate, -3);

    std::vector<float> tour(16 * length);
    for (int family = 0; family < 16; family++) {
        int program = family * 8;
        std::cout << program << ' ' << tsf_bank_get_presetname(font.get(), 0, program) << '\\n';
        tsf_bank_note_on(font.get(), 0, program, 60, 0.8f);
        tsf_render_float(font.get(), tour.data() + family * length, length, 0);
        tsf_bank_note_off(font.get(), 0, program, 60);
    }
    play_sound("One note from every family", tour.data(), tour.size(), 1, rate);
}
`,
  },
  "tml.h": {
    file: "midi.cpp",
    example: `#include <iostream>
#include <memory>
#include <vector>
#include "sound.h"
#include "soundfont.h"
#include "tml.h"

const int rate = 44100;

// A very short MIDI file: a rising chord on a guitar. Import a MIDI file and
// use tml_load_filename("name.mid") instead.
const unsigned char midi[] = {
    'M', 'T', 'h', 'd', 0, 0, 0, 6, 0, 0, 0, 1, 0, 96,
    'M', 'T', 'r', 'k', 0, 0, 0, 40,
    0, 0xC0, 24,
    0, 0x90, 48, 100, 48, 0x90, 52, 100, 48, 0x90, 55, 100, 48, 0x90, 60, 100,
    0x81, 0x40, 0x80, 48, 0, 0, 0x80, 52, 0, 0, 0x80, 55, 0, 0, 0x80, 60, 0,
    0, 0xFF, 0x2F, 0};

int main() {
    std::unique_ptr<tsf, decltype(&tsf_close)> font(tsf_load_clover(), tsf_close);
    std::unique_ptr<tml_message, decltype(&tml_free)> first(
        tml_load_memory(midi, sizeof midi), tml_free);
    if (!font || !first) return 1;
    tsf_set_output(font.get(), TSF_MONO, rate, 0);

    std::vector<float> song;
    // Appends the sound of the notes that are playing.
    auto play_until = [&](size_t end) {
        size_t start = song.size();
        if (end <= start) return;
        song.resize(end);
        tsf_render_float(font.get(), song.data() + start, end - start, 0);
    };
    for (tml_message *m = first.get(); m; m = m->next) {
        play_until(m->time * (rate / 1000.0));
        if (m->type == TML_PROGRAM_CHANGE)
            tsf_channel_set_presetnumber(font.get(), m->channel, m->program, m->channel == 9);
        else if (m->type == TML_NOTE_ON)
            tsf_channel_note_on(font.get(), m->channel, m->key, m->velocity / 127.0f);
        else if (m->type == TML_NOTE_OFF)
            tsf_channel_note_off(font.get(), m->channel, m->key);
    }
    std::cout << "Played " << song.size() / double(rate) << " seconds\\n";
    play_until(song.size() + 2 * rate);
    play_sound("Chord", song.data(), song.size(), 1, rate);
}
`,
  },
  "sqlite3.h": {
    file: "database.cpp",
    example: `#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>
#include "sqlite3.h"

class Database {
public:
    explicit Database(const std::string &name) {
        if (sqlite3_open(name.c_str(), &db) != SQLITE_OK) fail();
    }
    ~Database() { sqlite3_close(db); }
    Database(const Database &) = delete;
    Database &operator=(const Database &) = delete;

    void run(const std::string &sql) {
        if (sqlite3_exec(db, sql.c_str(), nullptr, nullptr, nullptr) != SQLITE_OK) fail();
    }
    using Query = std::unique_ptr<sqlite3_stmt, decltype(&sqlite3_finalize)>;
    Query prepare(const std::string &sql) {
        sqlite3_stmt *statement;
        if (sqlite3_prepare_v2(db, sql.c_str(), -1, &statement, nullptr) != SQLITE_OK) fail();
        return Query(statement, sqlite3_finalize);
    }

private:
    [[noreturn]] void fail() { throw std::runtime_error(sqlite3_errmsg(db)); }
    sqlite3 *db = nullptr;
};

int main() {
    try {
        // Use a name such as "library.db" to keep the database as a file.
        Database library(":memory:");
        library.run(R"(
            CREATE TABLE book(title TEXT, author TEXT, year INTEGER);
            INSERT INTO book VALUES
                ('Dune', 'Herbert', 1965),
                ('Emma', 'Austen', 1815),
                ('Persuasion', 'Austen', 1817);
        )");

        // A ? keeps values apart from the SQL text.
        auto books = library.prepare("SELECT title, year FROM book WHERE author = ? ORDER BY year");
        sqlite3_bind_text(books.get(), 1, "Austen", -1, SQLITE_STATIC);
        while (sqlite3_step(books.get()) == SQLITE_ROW)
            std::cout << sqlite3_column_text(books.get(), 0) << " ("
                      << sqlite3_column_int(books.get(), 1) << ")\\n";
    } catch (const std::exception &error) {
        std::cerr << "SQL error: " << error.what() << '\\n';
        return 1;
    }
}
`,
  },
  "unity.h": {
    file: "tests.cpp",
    example: `#include <algorithm>
#include <string>
#include <vector>
#include "unity.h"

// The code to test
std::string reversed(std::string text) {
    std::reverse(text.begin(), text.end());
    return text;
}

// These run before and after every test.
void setUp() {}
void tearDown() {}

void test_reverses_a_word() {
    TEST_ASSERT_EQUAL_STRING("revolc", reversed("clover").c_str());
}
void test_keeps_an_empty_text() {
    TEST_ASSERT_TRUE(reversed("").empty());
}
void test_twice_changes_nothing() {
    for (const std::string word : {"a", "stressed", "C++"})
        TEST_ASSERT_EQUAL_STRING(word.c_str(), reversed(reversed(word)).c_str());
}

int main() {
    UNITY_BEGIN();
    RUN_TEST(test_reverses_a_word);
    RUN_TEST(test_keeps_an_empty_text);
    RUN_TEST(test_twice_changes_nothing);
    return UNITY_END();
}
`,
  },
  "kiss_fft.h": {
    file: "fourier.cpp",
    example: `#include <complex>
#include <iostream>
#include <memory>
#include <vector>
#include "kiss_fft.h"

using Complex = std::complex<float>;

std::vector<Complex> transform(const std::vector<Complex> &in) {
    std::unique_ptr<kiss_fft_state, decltype(&free)> plan(
        kiss_fft_alloc(in.size(), 0, nullptr, nullptr), free);
    std::vector<Complex> out(in.size());
    // Both kinds of complex number are two floats side by side.
    kiss_fft(plan.get(), reinterpret_cast<const kiss_fft_cpx *>(in.data()),
             reinterpret_cast<kiss_fft_cpx *>(out.data()));
    return out;
}

int main() {
    for (Complex value : transform({1, 1, 1, 1, 0, 0, 0, 0})) std::cout << value << '\\n';
}
`,
  },
  "kiss_fftr.h": {
    file: "spectrum.cpp",
    example: `#include <cmath>
#include <iostream>
#include <vector>
#include "kiss_fftr.h"
#include "plot.h"

const double pi = 3.14159265358979, rate = 1024; // samples per second

int main() {
    // Two tones that are hard to tell apart in the signal
    std::vector<float> signal(1024);
    plot_chart("Signal", "seconds", nullptr);
    for (size_t i = 0; i < signal.size(); i++) {
        double t = i / rate;
        signal[i] = std::sin(2 * pi * 50 * t) + 0.5 * std::sin(2 * pi * 120 * t);
        if (i < 200) plot("Signal", t, signal[i]);
    }

    std::vector<kiss_fft_cpx> tones(signal.size() / 2 + 1);
    kiss_fftr_cfg plan = kiss_fftr_alloc(signal.size(), 0, nullptr, nullptr);
    kiss_fftr(plan, signal.data(), tones.data());
    kiss_fftr_free(plan);

    plot_chart("Spectrum", "Hz", "strength");
    for (int i = 0; i < 200; i++) {
        double frequency = i * rate / signal.size();
        double strength = 2 * std::hypot(tones[i].r, tones[i].i) / signal.size();
        plot("Strength", frequency, strength);
        if (strength > 0.1) std::cout << frequency << " Hz: " << strength << '\\n';
    }
}
`,
  },
  "microui.h": {
    file: "counter.cpp",
    example: `#include <string>
#include "microui.h"
#include "microui_raylib.h"

int main() {
    static mu_Context ui;
    int count = 0;
    InitWindow(480, 240, "Counter");
    mu_raylib_init(&ui);
    while (!WindowShouldClose()) {
        mu_raylib_input(&ui);
        mu_begin(&ui);
        if (mu_begin_window(&ui, "Counter", mu_rect(120, 50, 240, 120))) {
            const int one[] = {-1}, two[] = {105, -1};
            mu_layout_row(&ui, 1, one, 24);
            mu_label(&ui, ("Pressed " + std::to_string(count) + " times").c_str());
            mu_layout_row(&ui, 2, two, 28);
            if (mu_button(&ui, "Add one")) count++;
            if (mu_button(&ui, "Start again")) count = 0;
            mu_end_window(&ui);
        }
        mu_end(&ui);

        BeginDrawing();
        ClearBackground(Color{22, 24, 33, 255});
        mu_raylib_draw(&ui);
        EndDrawing();
    }
    CloseWindow();
}
`,
  },
  "microui_raylib.h": {
    file: "controls.cpp",
    example: `#include <string>
#include <vector>
#include "microui_raylib.h"

struct Slider {
    std::string label;
    float value, low, high;
};

int main() {
    static mu_Context ui;
    static char name[32] = "Clover";
    std::vector<Slider> sliders = {
        {"Size", 60, 10, 120}, {"Red", 104, 0, 255}, {"Green", 232, 0, 255}, {"Blue", 183, 0, 255}};
    int outline = 0;

    InitWindow(640, 360, "Controls");
    SetTargetFPS(60);
    mu_raylib_init(&ui);
    while (!WindowShouldClose()) {
        mu_raylib_input(&ui);
        mu_begin(&ui);
        if (mu_begin_window(&ui, "Circle", mu_rect(20, 20, 260, 220))) {
            const int row[] = {60, -1}, last[] = {110, -1};
            mu_layout_row(&ui, 2, row, 0);
            mu_label(&ui, "Name");
            mu_textbox(&ui, name, sizeof name);
            for (Slider &slider : sliders) {
                mu_label(&ui, slider.label.c_str());
                mu_slider(&ui, &slider.value, slider.low, slider.high);
            }
            mu_layout_row(&ui, 2, last, 0);
            mu_checkbox(&ui, "Hollow", &outline);
            if (mu_button(&ui, "Reset")) sliders[0].value = 60;
            mu_end_window(&ui);
        }
        mu_end(&ui);

        float size = sliders[0].value;
        auto color = [&](int i) { return (unsigned char)sliders[i].value; };
        BeginDrawing();
        ClearBackground(Color{22, 24, 33, 255});
        DrawCircle(460, 180, size, Color{color(1), color(2), color(3), 255});
        if (outline) DrawCircle(460, 180, size * 0.8f, Color{22, 24, 33, 255});
        DrawText(name, 460 - MeasureText(name, 20) / 2, 320, 20, RAYWHITE);
        mu_raylib_draw(&ui);
        EndDrawing();
    }
    CloseWindow();
}
`,
  },
  "math.h": {
    file: "math.cpp",
    example: `#include <cmath>
#include <iostream>

int main() {
    std::cout << "Distance: " << std::hypot(5, 12) << '\\n';
}
`,
  },
  vector: {
    file: "scores.cpp",
    example: `#include <iostream>
#include <vector>

int main() {
    std::vector<int> scores = {72, 88, 95};
    scores.push_back(61);

    int sum = 0;
    for (int score : scores) sum += score;
    std::cout << scores.size() << " scores, average " << double(sum) / scores.size() << '\\n';
}
`,
  },
  string: {
    file: "words.cpp",
    example: `#include <iostream>
#include <string>

int main() {
    std::string text = "clover notebook";
    text[0] = 'C';
    text.insert(text.find(' '), "'s");
    text += ", " + std::to_string(text.size()) + " characters";
    std::cout << text << '\\n';
}
`,
  },
  map: {
    file: "inventory.cpp",
    example: `#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock = {{"screws", 120}, {"bolts", 40}};
    stock["nuts"] = 75;
    stock["bolts"] -= 12;

    // The keys are always in order.
    for (const auto &item : stock) std::cout << item.first << ": " << item.second << '\\n';
}
`,
  },
  unordered_map: {
    file: "count_words.cpp",
    example: `#include <iostream>
#include <sstream>
#include <string>
#include <unordered_map>

int main() {
    std::istringstream text("the cat and the dog and the bird");
    std::unordered_map<std::string, int> count;
    for (std::string word; text >> word;) count[word]++;
    std::cout << "the: " << count["the"] << ", and: " << count["and"] << '\\n';
}
`,
  },
  algorithm: {
    file: "sorting.cpp",
    example: `#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Track {
    std::string title;
    int seconds;
};

int main() {
    std::vector<Track> tracks = {{"Rain", 214}, {"Embers", 187}, {"Tides", 305}};
    std::sort(tracks.begin(), tracks.end(), [](const Track &a, const Track &b) { return a.seconds < b.seconds; });
    for (const Track &track : tracks) std::cout << track.title << "  " << track.seconds << " s\\n";

    auto longest = std::max_element(tracks.begin(), tracks.end(), [](const Track &a, const Track &b) { return a.seconds < b.seconds; });
    std::cout << "Longest: " << longest->title << '\\n';
}
`,
  },
  iostream: {
    file: "hello.cpp",
    example: `#include <iostream>
#include <string>

int main() {
    std::cout << "Your name: ";
    std::string name;
    std::getline(std::cin, name);
    std::cout << "Hello, " << name << "!\\n";
}
`,
  },
  fstream: {
    file: "notes_file.cpp",
    example: `#include <fstream>
#include <iostream>
#include <string>

int main() {
    {
        std::ofstream file("notes.txt");
        file << "First note\\nSecond note\\n";
    }
    std::ifstream file("notes.txt");
    int number = 0;
    for (std::string line; std::getline(file, line);) std::cout << ++number << "  " << line << '\\n';
}
`,
  },
  memory: {
    file: "ownership.cpp",
    example: `#include <iostream>
#include <memory>
#include <vector>

struct Shape {
    virtual ~Shape() = default;
    virtual double area() const = 0;
};
struct Square : Shape {
    double side;
    explicit Square(double side) : side(side) {}
    double area() const override { return side * side; }
};
struct Circle : Shape {
    double radius;
    explicit Circle(double radius) : radius(radius) {}
    double area() const override { return 3.14159265 * radius * radius; }
};

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Square>(3));
    shapes.push_back(std::make_unique<Circle>(1.5));
    // Every shape is deleted together with the vector.
    for (const auto &shape : shapes) std::cout << shape->area() << '\\n';
}
`,
  },
  random: {
    file: "dice.cpp",
    example: `#include <iostream>
#include <random>

int main() {
    std::mt19937 generator(std::random_device{}());
    std::uniform_int_distribution<int> dice(1, 6);

    int count[7] = {};
    for (int i = 0; i < 6000; i++) count[dice(generator)]++;
    for (int face = 1; face <= 6; face++) std::cout << face << ": " << count[face] << '\\n';
}
`,
  },
  regex: {
    file: "dates.cpp",
    example: `#include <iostream>
#include <regex>
#include <string>

int main() {
    std::string text = "Released on 2026-03-14, updated on 2026-11-02.";
    std::regex date(R"((\\d{4})-(\\d{2})-(\\d{2}))");
    for (std::sregex_iterator match(text.begin(), text.end(), date), end; match != end; ++match)
        std::cout << (*match)[3] << '/' << (*match)[2] << '/' << (*match)[1] << '\\n';
}
`,
  },
  chrono: {
    file: "timing.cpp",
    example: `#include <chrono>
#include <cmath>
#include <iostream>

int main() {
    auto start = std::chrono::steady_clock::now();
    double sum = 0;
    for (int i = 1; i <= 5000000; i++) sum += std::sqrt(i);
    auto time = std::chrono::steady_clock::now() - start;

    std::cout << "Sum " << sum << " in " << std::chrono::duration_cast<std::chrono::milliseconds>(time).count() << " ms\\n";
}
`,
  },
  filesystem: {
    file: "folders.cpp",
    example: `#include <filesystem>
#include <fstream>
#include <iostream>

namespace fs = std::filesystem;

int main() {
    fs::create_directories("report/data");
    std::ofstream("report/summary.txt") << "All good";
    std::ofstream("report/data/values.csv") << "1,2,3";

    for (const auto &entry : fs::recursive_directory_iterator("report")) {
        std::cout << entry.path().string();
        if (entry.is_regular_file()) std::cout << "  " << entry.file_size() << " bytes";
        std::cout << '\\n';
    }
}
`,
  },
  optional: {
    file: "settings.cpp",
    example: `#include <iostream>
#include <map>
#include <optional>
#include <string>

std::optional<int> read(const std::map<std::string, int> &settings, const std::string &name) {
    auto found = settings.find(name);
    if (found == settings.end()) return std::nullopt;
    return found->second;
}

int main() {
    std::map<std::string, int> settings = {{"width", 800}};
    if (auto width = read(settings, "width")) std::cout << "Width: " << *width << '\\n';
    std::cout << "Height: " << read(settings, "height").value_or(600) << '\\n';
}
`,
  },
  variant: {
    file: "values.cpp",
    example: `#include <iostream>
#include <string>
#include <variant>
#include <vector>

int main() {
    std::vector<std::variant<int, double, std::string>> values = {42, 2.5, "text"};
    for (const auto &value : values) {
        std::visit([](const auto &inside) { std::cout << inside; }, value);
        if (std::holds_alternative<std::string>(value)) std::cout << "  (a string)";
        std::cout << '\\n';
    }
}
`,
  },
  ranges: {
    file: "pipeline.cpp",
    example: `#include <iostream>
#include <ranges>
#include <vector>

int main() {
    std::vector<int> numbers = {5, 8, 13, 21, 34, 55};
    auto squares = numbers
        | std::views::filter([](int n) { return n % 2; })
        | std::views::transform([](int n) { return n * n; });
    // Nothing is computed before the loop asks for it.
    for (int n : squares) std::cout << n << '\\n';
}
`,
  },
  format: {
    file: "table.cpp",
    example: `#include <format>
#include <iostream>
#include <string>
#include <vector>

struct Item {
    std::string name;
    double price;
};

int main() {
    std::vector<Item> items = {{"Lamp", 24.9}, {"Desk", 189}, {"Chair", 74.5}};
    for (const auto &[name, price] : items) std::cout << std::format("{:<10}{:>9.2f}\\n", name, price);
}
`,
  },
  print: {
    file: "report.cpp",
    example: `#include <print>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> steps = {"compile", "link", "run"};
    for (int number = 1; const auto &step : steps) std::println("{}. {}", number++, step);
    std::println("All of them: {}", steps);
}
`,
  },
  expected: {
    file: "parse_number.cpp",
    example: `#include <charconv>
#include <expected>
#include <print>
#include <string>

std::expected<int, std::string> parse(const std::string &text) {
    int value = 0;
    auto [end, error] = std::from_chars(text.data(), text.data() + text.size(), value);
    if (error != std::errc() || end != text.data() + text.size()) return std::unexpected("not a number: " + text);
    return value;
}

int main() {
    for (std::string text : {"42", "4x2"}) {
        auto number = parse(text);
        if (number) std::println("{}", *number + 1);
        else std::println("{}", number.error());
    }
}
`,
  },
  coroutine: {
    file: "sequence.cpp",
    example: `#include <coroutine>
#include <exception>
#include <iostream>

// A function that gives one value at a time and continues where it stopped.
struct Sequence {
    struct promise_type {
        int value = 0;
        Sequence get_return_object() { return Sequence{std::coroutine_handle<promise_type>::from_promise(*this)}; }
        std::suspend_always initial_suspend() { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        std::suspend_always yield_value(int next) { value = next; return {}; }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };
    std::coroutine_handle<promise_type> handle;
    explicit Sequence(std::coroutine_handle<promise_type> handle) : handle(handle) {}
    Sequence(const Sequence &) = delete;
    ~Sequence() { handle.destroy(); }

    bool next() { handle.resume(); return !handle.done(); }
    int value() const { return handle.promise().value; }
};

Sequence fibonacci(int count) {
    for (int a = 0, b = 1; count--; b += a, a = b - a) co_yield a;
}

int main() {
    Sequence numbers = fibonacci(10);
    while (numbers.next()) std::cout << numbers.value() << ' ';
    std::cout << '\\n';
}
`,
  },
  mdspan: {
    file: "grid.cpp",
    example: `#include <mdspan>
#include <print>
#include <vector>

int main() {
    std::vector<int> values = {1, 2, 3, 4, 5, 6};
    std::mdspan table(values.data(), 2, 3);
    for (std::size_t row = 0; row < table.extent(0); row++) {
        for (std::size_t column = 0; column < table.extent(1); column++) std::print("{:4}", table[row, column]);
        std::println();
    }
}
`,
  },
  thread: {
    file: "workers.cpp",
    example: `#include <mutex>
#include <print>
#include <string>
#include <thread>
#include <vector>

std::mutex printing;

void bake(const std::string &cake, int minutes) {
    // One minute takes 10 ms here.
    std::this_thread::sleep_for(std::chrono::milliseconds(minutes * 10));
    std::lock_guard hold(printing);
    std::println("{} is ready after {} minutes", cake, minutes);
}

int main() {
    std::vector<std::jthread> ovens;
    ovens.emplace_back(bake, "Cheesecake", 60);
    ovens.emplace_back(bake, "Brownie", 25);
    ovens.emplace_back(bake, "Muffin", 18);
    std::println("All three are in the oven");
    // Each jthread waits for its function when it is destroyed.
}
`,
  },
  future: {
    file: "tasks.cpp",
    example: `#include <future>
#include <numeric>
#include <print>
#include <stdexcept>
#include <vector>

double average(const std::vector<double> &values) {
    if (values.empty()) throw std::invalid_argument("no values");
    return std::accumulate(values.begin(), values.end(), 0.0) / values.size();
}

int main() {
    auto warm = std::async(std::launch::async, average, std::vector{21.5, 23.0, 24.4});
    auto none = std::async(std::launch::async, average, std::vector<double>{});
    std::println("{:.1f}", warm.get());
    try {
        std::println("{:.1f}", none.get());
    } catch (const std::exception &error) {
        // An exception of the task arrives where its result is asked for.
        std::println("failed: {}", error.what());
    }
}
`,
  },
  condition_variable: {
    file: "queue.cpp",
    example: `#include <condition_variable>
#include <mutex>
#include <print>
#include <queue>
#include <thread>

std::queue<int> jobs;
std::mutex queueLock;
std::condition_variable_any arrived;

void work(std::stop_token stop) {
    for (;;) {
        std::unique_lock hold(queueLock);
        // Sleeps until there is a job, or until the program asks it to stop.
        if (!arrived.wait(hold, stop, [] { return !jobs.empty(); })) return;
        int job = jobs.front();
        jobs.pop();
        std::println("job {} done", job);
    }
}

int main() {
    std::jthread worker(work);
    for (int job = 1; job <= 3; job++) {
        {
            std::lock_guard hold(queueLock);
            jobs.push(job);
        }
        arrived.notify_one();
        std::this_thread::sleep_for(std::chrono::milliseconds(5));
    }
}
`,
  },
  generator: {
    file: "tree.cpp",
    example: `#include <generator>
#include <memory>
#include <print>
#include <ranges>
#include <string>

struct Folder {
    std::string name;
    std::unique_ptr<Folder> first, second;

    std::generator<const std::string &> names() const {
        co_yield name;
        for (const Folder *inner : {first.get(), second.get()})
            if (inner) co_yield std::ranges::elements_of(inner->names());
    }
};

int main() {
    Folder project{"project", std::make_unique<Folder>("src", std::make_unique<Folder>("ui")), std::make_unique<Folder>("tests")};
    for (const std::string &name : project.names()) std::println("{}", name);
    for (const std::string &name : project.names() | std::views::take(2)) std::print("{} ", name);
    std::println();
}
`,
  },
  stacktrace: {
    file: "who_called.cpp",
    example: `#include <print>
#include <stacktrace>

void check(int level) {
    if (level > 2) std::println("Too deep, called from:\\n{}", std::stacktrace::current(1, 4));
}

void descend(int level) {
    check(level);
    if (level < 3) descend(level + 1);
}

int main() { descend(1); }
`,
  },
};
