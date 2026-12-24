#ifndef CLOVER_SDL3_H
#define CLOVER_SDL3_H
/* Clover's independent, single-canvas implementation of selected SDL3 calls.
   Only video, immediate 2D drawing and the Escape quit event are supported. */
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef uint8_t Uint8;
typedef uint32_t Uint32;
typedef uint64_t Uint64;
typedef Uint32 SDL_InitFlags;
typedef Uint64 SDL_WindowFlags;
#define SDL_INIT_VIDEO 0x20u
#define SDL_EVENT_QUIT 0x100u
typedef union SDL_Event { Uint32 type; } SDL_Event;
typedef struct SDL_FRect { float x, y, w, h; } SDL_FRect;
typedef struct SDL_Window { int width, height; bool open, quit; } SDL_Window;
typedef struct SDL_Renderer { SDL_Window *window; Uint32 color; } SDL_Renderer;

#define CLOVER_SDL_IMPORT(name) __attribute__((import_module("clover"), import_name(#name)))
CLOVER_SDL_IMPORT(InitWindow) void cl_sdl_open(int w, int h, const char *title);
CLOVER_SDL_IMPORT(CloseWindow) void cl_sdl_close(void);
CLOVER_SDL_IMPORT(WindowShouldClose) bool cl_sdl_escape(void);
CLOVER_SDL_IMPORT(GetTime) double cl_sdl_time(void);
CLOVER_SDL_IMPORT(EndDrawing) void cl_sdl_present(void);
CLOVER_SDL_IMPORT(canvas) void cl_sdl_draw(int op, float x, float y, float a, float b, Uint32 color, const char *text);
#undef CLOVER_SDL_IMPORT

static SDL_Window cl_sdl_window;
static SDL_Renderer cl_sdl_renderer;
static inline bool SDL_Init(SDL_InitFlags flags) {
    return (flags & ~SDL_INIT_VIDEO) == 0;
}
static inline const char *SDL_GetError(void) {
    return "Clover supports one video canvas (up to 2560 x 1600), default flags and renderer.";
}
static inline SDL_Window *SDL_CreateWindow(const char *title, int w, int h, SDL_WindowFlags flags) {
    if (cl_sdl_window.open || flags || w <= 0 || w > 2560 || h <= 0 || h > 1600) return NULL;
    cl_sdl_open(w, h, title ? title : "");
    cl_sdl_window = (SDL_Window){w, h, true, false};
    return &cl_sdl_window;
}
static inline SDL_Renderer *SDL_CreateRenderer(SDL_Window *window, const char *name) {
    if (!window || !window->open || name || cl_sdl_renderer.window) return NULL;
    cl_sdl_renderer = (SDL_Renderer){window, 255};
    return &cl_sdl_renderer;
}
static inline void SDL_DestroyRenderer(SDL_Renderer *renderer) {
    if (renderer) renderer->window = NULL;
}
static inline void SDL_DestroyWindow(SDL_Window *window) {
    if (window && window->open) {
        window->open = false;
        cl_sdl_renderer.window = NULL;
        cl_sdl_close();
    }
}
static inline bool SDL_CreateWindowAndRenderer(const char *title, int width, int height,
        SDL_WindowFlags window_flags, SDL_Window **window, SDL_Renderer **renderer) {
    if (!window || !renderer) return false;
    *window = SDL_CreateWindow(title, width, height, window_flags);
    *renderer = SDL_CreateRenderer(*window, NULL);
    if (!*renderer) {
        SDL_DestroyWindow(*window);
        *window = NULL;
        return false;
    }
    return true;
}
static inline bool SDL_PollEvent(SDL_Event *event) {
    if (!cl_sdl_window.open || cl_sdl_window.quit || !cl_sdl_escape()) return false;
    if (event) {
        event->type = SDL_EVENT_QUIT;
        cl_sdl_window.quit = true;
    }
    return true;
}
static inline Uint64 SDL_GetTicks(void) { return (Uint64)(cl_sdl_time() * 1000); }
static inline bool SDL_SetRenderDrawColor(SDL_Renderer *renderer, Uint8 r, Uint8 g, Uint8 b, Uint8 a) {
    if (!renderer || !renderer->window) return false;
    renderer->color = ((Uint32)r << 24) | ((Uint32)g << 16) | ((Uint32)b << 8) | a;
    return true;
}
static inline bool SDL_RenderClear(SDL_Renderer *renderer) {
    if (!renderer || !renderer->window) return false;
    cl_sdl_draw(0, 0, 0, 0, 0, renderer->color, NULL);
    return true;
}
static inline bool SDL_RenderLine(SDL_Renderer *renderer, float x1, float y1, float x2, float y2) {
    if (!renderer || !renderer->window) return false;
    cl_sdl_draw(3, x1, y1, x2, y2, renderer->color, NULL);
    return true;
}
static inline bool SDL_RenderFillRect(SDL_Renderer *renderer, const SDL_FRect *rect) {
    if (!renderer || !renderer->window) return false;
    SDL_FRect full = {0, 0, (float)renderer->window->width, (float)renderer->window->height};
    if (!rect) rect = &full;
    cl_sdl_draw(2, rect->x, rect->y, rect->w, rect->h, renderer->color, NULL);
    return true;
}
static inline bool SDL_RenderPoint(SDL_Renderer *renderer, float x, float y) {
    SDL_FRect point = {x, y, 1, 1};
    return SDL_RenderFillRect(renderer, &point);
}
static inline bool SDL_RenderRect(SDL_Renderer *renderer, const SDL_FRect *rect) {
    if (!renderer || !renderer->window) return false;
    SDL_FRect full = {0, 0, (float)renderer->window->width, (float)renderer->window->height};
    if (!rect) rect = &full;
    float x = rect->x, y = rect->y, right = x + rect->w, bottom = y + rect->h;
    SDL_RenderLine(renderer, x, y, right, y);
    SDL_RenderLine(renderer, right, y, right, bottom);
    SDL_RenderLine(renderer, right, bottom, x, bottom);
    return SDL_RenderLine(renderer, x, bottom, x, y);
}
static inline bool SDL_RenderPresent(SDL_Renderer *renderer) {
    if (!renderer || !renderer->window) return false;
    cl_sdl_present();
    return true;
}
static inline void SDL_Quit(void) { SDL_DestroyWindow(&cl_sdl_window); }
#endif
