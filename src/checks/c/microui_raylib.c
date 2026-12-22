#include "microui_raylib.h"

static mu_Context ui;
static bool pressed;
static char text[32];
static mu_Rect place;
static void frame(void) {
    mu_raylib_input(&ui);
    mu_begin(&ui);
    if (mu_begin_window_ex(&ui, "Test", mu_rect(0, 0, 200, 120), MU_OPT_NOTITLE)) {
        mu_layout_row(&ui, 1, (int[]){-1}, 30);
        if (mu_button(&ui, "Go")) pressed = true;
        mu_textbox(&ui, text, sizeof text);
        place = ui.last_rect;
        mu_end_window(&ui);
    }
    mu_end(&ui);
    BeginDrawing();
    ClearBackground(BLACK);
    mu_raylib_draw(&ui);
    EndDrawing();
}

CHECK("mu_raylib_init, mu_raylib_input") {
    // controls: {"x":60,"y":20,"keys":[],"buttons":1}
    mu_raylib_init(&ui);
    pressed = false;
    for (int i = 0; i < 6; i++) frame();
    return pressed && ui.text_height(0) == MU_RAYLIB_TEXT_SIZE && ui.text_width(0, "wide", -1) > ui.text_width(0, "wide", 2);
}
CHECK("mu_raylib_input: typed text") {
    // controls: {"x":60,"y":55,"keys":[],"buttons":1,"typed":"a\u00e9"}
    mu_raylib_init(&ui);
    text[0] = 0;
    for (int i = 0; i < 8; i++) frame();
    return text[0] == 'a' && (unsigned char)text[1] == 0xC3 && (unsigned char)text[2] == 0xA9;
}
CHECK("mu_raylib_draw") {
    // draws: [[6,0,0,0,0,"00000000",""],[5,0,0,40,30,"00000000",""],[2,1,2,3,4,"0a141eff",""],[4,5,6,14,0,"ffffffff","Hi"],[6,0,0,0,0,"00000000",""]]
    mu_raylib_init(&ui);
    mu_begin(&ui);
    mu_end(&ui);
    /* Drawing outside a window needs an area of its own. */
    ui.command_list.idx = 0;
    ui.clip_stack.items[ui.clip_stack.idx++] = mu_rect(0, 0, 100, 100);
    mu_set_clip(&ui, mu_rect(0, 0, 40, 30));
    mu_draw_rect(&ui, mu_rect(1, 2, 3, 4), mu_color(10, 20, 30, 255));
    mu_draw_text(&ui, 0, "Hi", -1, mu_vec2(5, 6), mu_color(255, 255, 255, 255));
    mu_raylib_draw(&ui);
    EndDrawing();
    return 1;
}
