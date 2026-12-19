export const libraries = [
  {
    name: "SDL3 Canvas",
    header: "SDL3/SDL.h",
    description:
      "Clover’s SDL3 subset for one canvas. Draw lines, points and rectangles. Escape sends a quit event. No textures, audio or other events.",
    file: "bounce.c",
    example: `#include <SDL3/SDL.h>
#include <math.h>

int main(void) {
    SDL_Window *window;
    SDL_Renderer *renderer;
    if (!SDL_Init(SDL_INIT_VIDEO) ||
        !SDL_CreateWindowAndRenderer("Bounce", 480, 240, 0, &window, &renderer))
        return 1;

    bool playing = true;
    while (playing) {
        SDL_Event event;
        while (SDL_PollEvent(&event))
            if (event.type == SDL_EVENT_QUIT) playing = false;

        float t = SDL_GetTicks() / 1000.0f;
        SDL_FRect player = {224 + 188 * sinf(2 * t), 176 - 142 * fabsf(sinf(4 * t)), 32, 32};
        SDL_SetRenderDrawColor(renderer, 18, 24, 35, 255);
        SDL_RenderClear(renderer);
        SDL_SetRenderDrawColor(renderer, 116, 153, 212, 255);
        SDL_RenderLine(renderer, 28, 209, 452, 209);
        SDL_SetRenderDrawColor(renderer, 104, 232, 183, 255);
        SDL_RenderFillRect(renderer, &player);
        SDL_RenderPresent(renderer);
    }
    SDL_DestroyRenderer(renderer);
    SDL_DestroyWindow(window);
    SDL_Quit();
    return 0;
}
`,
  },
  {
    name: "stb_ds",
    header: "stb_ds.h",
    description:
      "Dynamic arrays and hash tables. Clover links the implementation automatically. Use arrfree or hmfree when done.",
    file: "arrays.c",
    example: `#include <stdio.h>
#include "stb_ds.h"

int main(void) {
    int *values = NULL;
    for (int i = 0; i < 10; ++i) arrput(values, i * i);
    printf("Count: %td, last: %d\\n", arrlen(values), arrlast(values));
    arrfree(values);
    return 0;
}
`,
  },
  {
    name: "Clover Stats",
    header: "stats.h",
    description:
      "Streaming mean, minimum, maximum, population variance and standard deviation. Start with Stats s = {0}.",
    file: "statistics.c",
    example: `#include <stdio.h>
#include "stats.h"

int main(void) {
    Stats s = {0};
    double scores[] = {2, 4, 4, 4, 5, 5, 7, 9};
    for (size_t i = 0; i < 8; ++i) stats_push(&s, scores[i]);
    printf("Mean %.2f, SD %.2f\\n", stats_mean(&s), stats_stddev(&s));
    return 0;
}
`,
  },
  {
    name: "Clover Plot",
    header: "plot.h",
    description: "Interactive series with point inspection and PNG export.",
    file: "chart.c",
    example: `#include <math.h>
#include "plot.h"

int main(void) {
    for (int i = 0; i <= 200; ++i) {
        double x = i / 20.0;
        plot("Decay", x, exp(-x / 4) * cos(4 * x));
    }
    return 0;
}
`,
  },
  {
    name: "Raylib 2D",
    header: "raylib.h",
    description:
      "Clover’s Canvas adapter for a subset of the Raylib API. Shapes, text, frame timing, mouse and keys.",
    file: "canvas.c",
    example: `#include "raylib.h"

int main(void) {
    InitWindow(640, 320, "Orbit");
    SetTargetFPS(60);
    while (!WindowShouldClose()) {
        double t = GetTime();
        BeginDrawing();
        ClearBackground((Color){22, 24, 33, 255});
        for (int i = 0; i < 36; ++i) {
            double angle = t - i * 0.06;
            DrawCircle(320 + 160 * cos(angle), 160 + 88 * sin(angle * 2),
                       15 - i * 0.39, (Color){97, 226, 172, 255 - i * 6});
        }
        DrawText("Orbit", 18, 18, 20, RAYWHITE);
        DrawText("Esc to exit", 18, 285, 14, GRAY);
        EndDrawing();
    }
    CloseWindow();
    return 0;
}
`,
  },
  {
    name: "raymath",
    header: "raymath.h",
    description: "Raylib 5.5 vector, matrix and quaternion math.",
    file: "vectors.c",
    example: `#include <stdio.h>
#include "raymath.h"

int main(void) {
    Vector2 a = {3, 4};
    Vector2 b = Vector2Normalize(a);
    printf("Unit vector: %.2f, %.2f\\n", b.x, b.y);
    return 0;
}
`,
  },
  {
    name: "cJSON",
    header: "cJSON.h",
    description: "Parse, create and serialize JSON in C. Version 1.7.19.",
    file: "data.c",
    example: `#include <stdio.h>
#include "cJSON.h"

int main(void) {
    cJSON *item = cJSON_Parse("{\\"value\\":42}");
    if (!item) return 1;
    printf("Value: %d\\n", cJSON_GetObjectItem(item, "value")->valueint);
    cJSON_Delete(item);
    return 0;
}
`,
  },
  {
    name: "Math",
    header: "math.h",
    description:
      "Trigonometric, logarithmic and exponential functions from the C library.",
    file: "math.c",
    example: `#include <stdio.h>
#include <math.h>

int main(void) {
    printf("Distance: %.2f\\n", hypot(5, 12));
    return 0;
}
`,
  },
];
