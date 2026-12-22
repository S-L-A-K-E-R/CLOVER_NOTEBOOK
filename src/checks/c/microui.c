#include "microui.h"
#include <string.h>

/* A context where every letter is 8 wide and 10 high */
static mu_Context ui;
static int text_width(mu_Font font, const char *text, int length) {
    (void)font;
    return 8 * (length < 0 ? (int)strlen(text) : length);
}
static int text_height(mu_Font font) { return (void)font, 10; }
static mu_Context *start(void) {
    mu_init(&ui);
    ui.text_width = text_width;
    ui.text_height = text_height;
    return &ui;
}
static int count(mu_Context *ctx, int type) {
    mu_Command *command = 0;
    int found = 0;
    while (mu_next_command(ctx, &command)) found += command->type == type;
    return found;
}
static int pressed, on, changed;
static float value;
static char text[16];
typedef void Control(mu_Context *);
/* One frame with a window that holds a control */
static mu_Rect frame(mu_Context *ctx, Control *control) {
    mu_Rect place = {0};
    mu_begin(ctx);
    if (mu_begin_window(ctx, "Window", mu_rect(0, 0, 200, 200))) {
        control(ctx);
        place = ctx->last_rect;
        mu_end_window(ctx);
    }
    mu_end(ctx);
    return place;
}
static void click(mu_Context *ctx, Control *control) {
    frame(ctx, control);
    mu_Rect r = frame(ctx, control);
    int x = r.x + r.w / 2, y = r.y + r.h / 2;
    mu_input_mousemove(ctx, x, y);
    frame(ctx, control);
    mu_input_mousedown(ctx, x, y, MU_MOUSE_LEFT);
    frame(ctx, control);
    mu_input_mouseup(ctx, x, y, MU_MOUSE_LEFT);
    frame(ctx, control);
}
static void button(mu_Context *ctx) { pressed += !!mu_button(ctx, "Go"); }
static void checkbox(mu_Context *ctx) { changed |= mu_checkbox(ctx, "On", &on); }
static void slider(mu_Context *ctx) { changed |= mu_slider(ctx, &value, 0, 10); }
static void number(mu_Context *ctx) { changed |= mu_number(ctx, &value, 1); }
static void textbox(mu_Context *ctx) { changed |= mu_textbox(ctx, text, sizeof text); }
static void header(mu_Context *ctx) { on = mu_header(ctx, "More"); }
static void tree(mu_Context *ctx) {
    on = mu_begin_treenode(ctx, "Branch");
    if (on) mu_end_treenode(ctx);
}

CHECK("mu_vec2, mu_rect, mu_color, mu_Vec2, mu_Rect, mu_Color") {
    mu_Vec2 v = mu_vec2(1, 2);
    mu_Rect r = mu_rect(1, 2, 3, 4);
    mu_Color c = mu_color(1, 2, 3, 255);
    return v.y == 2 && r.w == 3 && r.h == 4 && c.b == 3 && c.a == 255;
}
CHECK("mu_init, mu_begin, mu_end, mu_Context, mu_begin_window, mu_end_window, mu_next_command, mu_Command") {
    mu_Context *ctx = start();
    frame(ctx, button);
    mu_Command *command = 0;
    int all = 0;
    while (mu_next_command(ctx, &command)) all++;
    return all > 4 && ctx->frame == 1;
}
CHECK("mu_button, mu_button_ex, mu_input_mousemove, mu_input_mousedown, mu_input_mouseup, MU_MOUSE_LEFT") {
    pressed = 0;
    click(start(), button);
    return pressed == 1;
}
CHECK("mu_checkbox") {
    on = changed = 0;
    click(start(), checkbox);
    return on == 1 && changed == MU_RES_CHANGE;
}
CHECK("mu_slider, mu_slider_ex, MU_RES_CHANGE") {
    value = 0, changed = 0;
    click(start(), slider);
    return value > 4 && value < 6 && changed & MU_RES_CHANGE;
}
CHECK("mu_number, mu_number_ex") {
    mu_Context *ctx = start();
    value = 3;
    frame(ctx, number);
    mu_Rect r = frame(ctx, number);
    mu_input_mousemove(ctx, r.x + 5, r.y + 5);
    frame(ctx, number);
    mu_input_mousedown(ctx, r.x + 5, r.y + 5, MU_MOUSE_LEFT);
    frame(ctx, number);
    mu_input_mousemove(ctx, r.x + 9, r.y + 5);
    frame(ctx, number);
    return value == 7;
}
CHECK("mu_textbox, mu_textbox_ex, mu_textbox_raw, mu_input_text, mu_input_keydown, mu_input_keyup, MU_KEY_BACKSPACE, MU_KEY_RETURN, MU_RES_SUBMIT") {
    mu_Context *ctx = start();
    text[0] = 0;
    click(ctx, textbox);
    mu_input_text(ctx, "abc");
    frame(ctx, textbox);
    mu_input_keydown(ctx, MU_KEY_BACKSPACE);
    frame(ctx, textbox);
    mu_input_keyup(ctx, MU_KEY_BACKSPACE);
    changed = 0;
    mu_input_keydown(ctx, MU_KEY_RETURN);
    frame(ctx, textbox);
    return same(text, "ab") && changed & MU_RES_SUBMIT;
}
CHECK("mu_header, mu_header_ex") {
    on = 0;
    click(start(), header);
    frame(&ui, header);
    return on;
}
CHECK("mu_begin_treenode, mu_begin_treenode_ex, mu_end_treenode") {
    on = 0;
    click(start(), tree);
    frame(&ui, tree);
    return on;
}
static void labels(mu_Context *ctx) {
    mu_label(ctx, "One line");
    mu_text(ctx, "Several words that need more than a single line of the window");
}
CHECK("mu_label, mu_text, MU_COMMAND_TEXT") {
    mu_Context *ctx = start();
    frame(ctx, labels);
    return count(ctx, MU_COMMAND_TEXT) >= 4;
}
static mu_Rect cells[4];
static void layout(mu_Context *ctx) {
    mu_layout_row(ctx, 2, (int[]){50, -1}, 20);
    cells[0] = mu_layout_next(ctx);
    mu_layout_begin_column(ctx);
    mu_layout_row(ctx, 0, 0, 0);
    mu_layout_width(ctx, 30);
    mu_layout_height(ctx, 12);
    cells[1] = mu_layout_next(ctx);
    mu_layout_end_column(ctx);
    mu_layout_set_next(ctx, mu_rect(5, 6, 7, 8), 0);
    cells[2] = mu_layout_next(ctx);
}
CHECK("mu_layout_row, mu_layout_next, mu_layout_begin_column, mu_layout_end_column, mu_layout_width, mu_layout_height, mu_layout_set_next") {
    frame(start(), layout);
    return cells[0].w == 50 && cells[0].h == 20 && cells[1].x > cells[0].x + 49 && cells[1].w == 30 && cells[1].h == 12 && cells[2].x == 5 && cells[2].h == 8;
}
static void panel(mu_Context *ctx) {
    mu_layout_row(ctx, 1, (int[]){-1}, 60);
    mu_begin_panel(ctx, "Panel");
    mu_Container *inner = mu_get_current_container(ctx);
    mu_layout_row(ctx, 1, (int[]){-1}, 300);
    mu_label(ctx, "Tall");
    mu_end_panel(ctx);
    changed = inner->scroll.y;
}
CHECK("mu_begin_panel, mu_begin_panel_ex, mu_end_panel, mu_get_current_container, mu_Container, mu_input_scroll") {
    mu_Context *ctx = start();
    frame(ctx, panel);
    mu_input_mousemove(ctx, 60, 60);
    frame(ctx, panel);
    frame(ctx, panel);
    mu_input_scroll(ctx, 0, 30);
    frame(ctx, panel);
    frame(ctx, panel);
    return changed == 30;
}
static void popup(mu_Context *ctx) {
    if (!on++) mu_open_popup(ctx, "Popup");
    if (mu_begin_popup(ctx, "Popup")) {
        pressed = 1;
        mu_label(ctx, "Hello");
        mu_end_popup(ctx);
    }
}
CHECK("mu_open_popup, mu_begin_popup, mu_end_popup") {
    on = pressed = 0;
    frame(start(), popup);
    return pressed;
}
CHECK("mu_get_container, mu_bring_to_front, mu_begin_window_ex, MU_OPT_NOTITLE, MU_OPT_CLOSED") {
    mu_Context *ctx = start();
    mu_begin(ctx);
    int closed = !mu_begin_window_ex(ctx, "Closed", mu_rect(0, 0, 50, 50), MU_OPT_CLOSED);
    int open = mu_begin_window_ex(ctx, "Plain", mu_rect(0, 0, 100, 100), MU_OPT_NOTITLE);
    if (open) mu_end_window(ctx);
    mu_Container *plain = mu_get_container(ctx, "Plain");
    mu_bring_to_front(ctx, plain);
    mu_end(ctx);
    return closed && open && plain->rect.w == 100 && plain->zindex == ctx->last_zindex;
}
CHECK("mu_get_id, mu_push_id, mu_pop_id, mu_set_focus, mu_Id") {
    mu_Context *ctx = start();
    mu_begin(ctx);
    mu_Id plain = mu_get_id(ctx, "a", 1);
    mu_push_id(ctx, "b", 1);
    mu_Id inside = mu_get_id(ctx, "a", 1);
    mu_pop_id(ctx);
    mu_set_focus(ctx, plain);
    int right = plain != inside && ctx->focus == plain;
    mu_end(ctx);
    return right;
}
static void clipping(mu_Context *ctx) {
    mu_push_clip_rect(ctx, mu_rect(20, 40, 10, 10));
    on = mu_get_clip_rect(ctx).w == 10 && mu_check_clip(ctx, mu_rect(0, 0, 5, 5)) == MU_CLIP_ALL &&
         mu_check_clip(ctx, mu_rect(15, 35, 10, 10)) == MU_CLIP_PART && !mu_check_clip(ctx, mu_rect(22, 42, 2, 2));
    mu_set_clip(ctx, mu_get_clip_rect(ctx));
    mu_pop_clip_rect(ctx);
}
CHECK("mu_push_clip_rect, mu_pop_clip_rect, mu_get_clip_rect, mu_check_clip, mu_set_clip, MU_CLIP_PART, MU_CLIP_ALL") {
    on = 0;
    frame(start(), clipping);
    return on && count(&ui, MU_COMMAND_CLIP) >= 1;
}
static void drawing(mu_Context *ctx) {
    mu_Rect r = mu_layout_next(ctx);
    mu_draw_rect(ctx, r, mu_color(1, 2, 3, 4));
    mu_draw_box(ctx, r, mu_color(5, 6, 7, 8));
    mu_draw_text(ctx, 0, "Hi", -1, mu_vec2(r.x, r.y), mu_color(9, 9, 9, 9));
    mu_draw_icon(ctx, MU_ICON_CHECK, r, mu_color(9, 9, 9, 9));
    mu_draw_control_frame(ctx, 1, r, MU_COLOR_BUTTON, 0);
    mu_draw_control_text(ctx, "Label", r, MU_COLOR_TEXT, 0);
}
CHECK("mu_draw_rect, mu_draw_box, mu_draw_text, mu_draw_icon, mu_draw_control_frame, mu_draw_control_text, MU_COMMAND_RECT, MU_COMMAND_ICON, MU_ICON_CHECK") {
    mu_Context *ctx = start();
    frame(ctx, drawing);
    mu_Command *command = 0;
    int filled = 0, edges = 0, said = 0;
    while (mu_next_command(ctx, &command)) {
        if (command->type == MU_COMMAND_RECT) filled += command->rect.color.r == 1, edges += command->rect.color.r == 5;
        if (command->type == MU_COMMAND_TEXT) said += same(command->text.str, "Hi") || same(command->text.str, "Label");
    }
    return filled == 1 && edges == 4 && said == 2 && count(ctx, MU_COMMAND_ICON) >= 1;
}
CHECK("mu_push_command, MU_COMMAND_CLIP, MU_COMMAND_JUMP") {
    mu_Context *ctx = start();
    mu_begin(ctx);
    mu_Command *command = mu_push_command(ctx, MU_COMMAND_CLIP, sizeof(mu_ClipCommand));
    int right = command->type == MU_COMMAND_CLIP && command->base.size == sizeof(mu_ClipCommand) && MU_COMMAND_JUMP == 1;
    mu_end(ctx);
    return right;
}
static void control(mu_Context *ctx) {
    mu_Rect r = mu_layout_next(ctx);
    mu_update_control(ctx, 77, r, 0);
    on |= mu_mouse_over(ctx, r) && ctx->hover == 77;
}
CHECK("mu_mouse_over, mu_update_control") {
    on = 0;
    click(start(), control);
    return on;
}
CHECK("mu_pool_init, mu_pool_get, mu_pool_update, mu_PoolItem") {
    mu_Context *ctx = start();
    mu_PoolItem items[4] = {0};
    ctx->frame = 5;
    int at = mu_pool_init(ctx, items, 4, 42);
    ctx->frame = 6;
    mu_pool_update(ctx, items, at);
    return mu_pool_get(ctx, items, 4, 42) == at && items[at].last_update == 6 && mu_pool_get(ctx, items, 4, 43) == -1;
}
