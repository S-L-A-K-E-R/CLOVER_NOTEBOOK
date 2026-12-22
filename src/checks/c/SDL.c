#include <SDL3/SDL.h>

static SDL_Window *window;
static SDL_Renderer *renderer;
/* Every check opens its own window and closes it again. */
static int start(void) { return SDL_CreateWindowAndRenderer("Check", 100, 80, 0, &window, &renderer); }
static int finish(int result) {
    SDL_DestroyRenderer(renderer);
    SDL_DestroyWindow(window);
    return result;
}

CHECK("SDL_Init, SDL_InitFlags, SDL_INIT_VIDEO, SDL_Quit") {
    int ready = SDL_Init(SDL_INIT_VIDEO) && !SDL_Init(0x10u);
    SDL_Quit();
    return ready;
}
CHECK("SDL_GetError") { return SDL_GetError() && *SDL_GetError(); }
CHECK("SDL_Window, SDL_WindowFlags, SDL_CreateWindow, SDL_DestroyWindow") {
    SDL_WindowFlags none = 0;
    SDL_Window *first = SDL_CreateWindow("Check", 100, 80, none);
    int single = first && !SDL_CreateWindow("Second", 100, 80, none);
    SDL_DestroyWindow(first);
    first = SDL_CreateWindow("Again", 100, 80, none);
    SDL_DestroyWindow(first);
    return single && first && !SDL_CreateWindow("Large", 9000, 80, none);
}
CHECK("SDL_Renderer, SDL_CreateRenderer, SDL_DestroyRenderer") {
    window = SDL_CreateWindow("Check", 100, 80, 0);
    renderer = SDL_CreateRenderer(window, NULL);
    int made = renderer && !SDL_CreateRenderer(window, NULL) && !SDL_CreateRenderer(NULL, NULL);
    SDL_DestroyRenderer(renderer);
    return finish(made && !SDL_RenderClear(renderer));
}
CHECK("SDL_CreateWindowAndRenderer") { return finish(start() && window && renderer); }
CHECK("SDL_SetRenderDrawColor, SDL_RenderClear, SDL_RenderPresent") {
    // draws: [[0,0,0,0,0,"0a141eff",""]]
    return finish(start() && SDL_SetRenderDrawColor(renderer, 10, 20, 30, 255) && SDL_RenderClear(renderer) && SDL_RenderPresent(renderer));
}
CHECK("SDL_RenderLine") {
    // draws: [[3,1,2,3.5,4,"000000ff",""]]
    return finish(start() && SDL_RenderLine(renderer, 1, 2, 3.5f, 4) && SDL_RenderPresent(renderer));
}
CHECK("SDL_RenderPoint") {
    // draws: [[2,7,8,1,1,"000000ff",""]]
    return finish(start() && SDL_RenderPoint(renderer, 7, 8) && SDL_RenderPresent(renderer));
}
CHECK("SDL_RenderFillRect, SDL_FRect") {
    // draws: [[2,1,2,30,40,"000000ff",""],[2,0,0,100,80,"000000ff",""]]
    SDL_FRect area = {1, 2, 30, 40};
    return finish(start() && SDL_RenderFillRect(renderer, &area) && SDL_RenderFillRect(renderer, NULL) && SDL_RenderPresent(renderer));
}
CHECK("SDL_RenderRect") {
    // draws: [[3,1,2,31,2,"000000ff",""],[3,31,2,31,42,"000000ff",""],[3,31,42,1,42,"000000ff",""],[3,1,42,1,2,"000000ff",""]]
    SDL_FRect area = {1, 2, 30, 40};
    return finish(start() && SDL_RenderRect(renderer, &area) && SDL_RenderPresent(renderer));
}
CHECK("SDL_PollEvent, SDL_Event, SDL_EVENT_QUIT") {
    // controls: {"x":0,"y":0,"keys":[256],"buttons":0}
    SDL_Event event = {0};
    if (!start() || SDL_PollEvent(&event) || !SDL_RenderPresent(renderer)) return finish(0);
    return finish(SDL_PollEvent(&event) && event.type == SDL_EVENT_QUIT && !SDL_PollEvent(&event));
}
CHECK("SDL_GetTicks") {
    Uint64 before = SDL_GetTicks();
    if (!start()) return finish(0);
    for (int i = 0; i < 3; i++) SDL_RenderPresent(renderer);
    return finish(SDL_GetTicks() > before);
}
CHECK("Uint8, Uint32, Uint64") { return sizeof(Uint8) == 1 && sizeof(Uint32) == 4 && sizeof(Uint64) == 8; }
