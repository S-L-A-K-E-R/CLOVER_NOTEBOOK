#ifndef CLOVER_MICROUI_RAYLIB_H
#define CLOVER_MICROUI_RAYLIB_H
/* Connects microui to CLOVER's raylib window. Call mu_raylib_init once instead
   of mu_init. In each frame call mu_raylib_input before mu_begin, and
   mu_raylib_draw after mu_end, between BeginDrawing and EndDrawing. */
#include "microui.h"
#include "raylib.h"
#define MU_RAYLIB_TEXT_SIZE 14

static inline int mu_raylib_text_width(mu_Font font, const char *text, int length) {
    char line[1024];
    int i = 0;
    (void)font;
    while (i < (int)sizeof line - 1 && (length < 0 || i < length) && text[i]) {
        line[i] = text[i];
        i++;
    }
    line[i] = 0;
    return i ? MeasureText(line, MU_RAYLIB_TEXT_SIZE) : 0;
}
static inline int mu_raylib_text_height(mu_Font font) {
    (void)font;
    return MU_RAYLIB_TEXT_SIZE;
}
/* How many frames each mouse button has been down, up to 3 */
static int mu_raylib_held[2];
static inline void mu_raylib_init(mu_Context *ctx) {
    mu_raylib_held[0] = mu_raylib_held[1] = 0;
    mu_init(ctx);
    ctx->text_width = mu_raylib_text_width;
    ctx->text_height = mu_raylib_text_height;
}

static inline void mu_raylib_input(mu_Context *ctx) {
    static const struct { int raylib, microui; } keys[] = {
        {KEY_LEFT_SHIFT, MU_KEY_SHIFT}, {KEY_LEFT_CONTROL, MU_KEY_CTRL},
        {KEY_LEFT_ALT, MU_KEY_ALT}, {KEY_BACKSPACE, MU_KEY_BACKSPACE},
        {KEY_ENTER, MU_KEY_RETURN}};
    static const struct { int raylib, microui; } buttons[] = {
        {MOUSE_BUTTON_LEFT, MU_MOUSE_LEFT}, {MOUSE_BUTTON_RIGHT, MU_MOUSE_RIGHT}};
    int x = GetMouseX(), y = GetMouseY();
    mu_input_mousemove(ctx, x, y);
    mu_input_scroll(ctx, 0, (int)(-30 * GetMouseWheelMove()));
    /* A control must see the pointer above it before the press. A tap moves and
       presses at once, so every press starts two frames late. */
    int *held = mu_raylib_held;
    for (int i = 0; i < 2; i++) {
        if (IsMouseButtonDown(buttons[i].raylib) || held[i] == 1 || held[i] == 2) held[i] += held[i] < 3;
        else held[i] = 0;
        bool down = held[i] == 3;
        bool before = ctx->mouse_down & buttons[i].microui;
        if (down && !before) mu_input_mousedown(ctx, x, y, buttons[i].microui);
        if (!down && before) mu_input_mouseup(ctx, x, y, buttons[i].microui);
    }
    for (int i = 0; i < 5; i++) {
        bool down = IsKeyDown(keys[i].raylib);
        bool before = ctx->key_down & keys[i].microui;
        if (down && !before) mu_input_keydown(ctx, keys[i].microui);
        if (!down && before) mu_input_keyup(ctx, keys[i].microui);
    }
    /* microui keeps up to 31 bytes of text per frame. */
    char text[32];
    int length = 0;
    for (int c; length < 28 && (c = GetCharPressed());) {
        if (c < 0x80) text[length++] = (char)c;
        else if (c < 0x800) {
            text[length++] = (char)(0xC0 | c >> 6);
            text[length++] = (char)(0x80 | (c & 63));
        } else {
            if (c < 0x10000) text[length++] = (char)(0xE0 | c >> 12);
            else {
                text[length++] = (char)(0xF0 | c >> 18);
                text[length++] = (char)(0x80 | (c >> 12 & 63));
            }
            text[length++] = (char)(0x80 | (c >> 6 & 63));
            text[length++] = (char)(0x80 | (c & 63));
        }
    }
    text[length] = 0;
    if (length) mu_input_text(ctx, text);
}

static inline Color mu_raylib_color(mu_Color c) {
    return (Color){c.r, c.g, c.b, c.a};
}
static inline void mu_raylib_icon(int id, mu_Rect r, Color color) {
    int x = r.x + r.w / 2, y = r.y + r.h / 2;
    switch (id) {
    case MU_ICON_CLOSE:
        DrawLine(x - 4, y - 4, x + 4, y + 4, color);
        DrawLine(x - 4, y + 4, x + 4, y - 4, color);
        break;
    case MU_ICON_CHECK:
        DrawLine(x - 4, y, x - 1, y + 4, color);
        DrawLine(x - 1, y + 4, x + 5, y - 4, color);
        break;
    case MU_ICON_COLLAPSED:
        DrawLine(x - 2, y - 4, x + 2, y, color);
        DrawLine(x + 2, y, x - 2, y + 4, color);
        break;
    case MU_ICON_EXPANDED:
        DrawLine(x - 4, y - 2, x, y + 2, color);
        DrawLine(x, y + 2, x + 4, y - 2, color);
        break;
    }
}
static inline void mu_raylib_draw(mu_Context *ctx) {
    mu_Command *command = 0;
    while (mu_next_command(ctx, &command)) {
        switch (command->type) {
        case MU_COMMAND_TEXT:
            DrawText(command->text.str, command->text.pos.x, command->text.pos.y,
                     MU_RAYLIB_TEXT_SIZE, mu_raylib_color(command->text.color));
            break;
        case MU_COMMAND_RECT:
            DrawRectangle(command->rect.rect.x, command->rect.rect.y, command->rect.rect.w,
                          command->rect.rect.h, mu_raylib_color(command->rect.color));
            break;
        case MU_COMMAND_ICON:
            mu_raylib_icon(command->icon.id, command->icon.rect,
                           mu_raylib_color(command->icon.color));
            break;
        case MU_COMMAND_CLIP: {
            mu_Rect r = command->clip.rect;
            EndScissorMode();
            BeginScissorMode(r.x, r.y, r.w, r.h);
            break;
        }
        }
    }
    EndScissorMode();
}
#endif
