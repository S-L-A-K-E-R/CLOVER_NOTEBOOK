export const libraries = [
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
