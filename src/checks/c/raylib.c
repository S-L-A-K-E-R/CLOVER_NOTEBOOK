#include "raylib.h"

CHECK("InitWindow, GetScreenWidth, GetScreenHeight, CloseWindow") {
    InitWindow(320, 200, "Check");
    int sized = GetScreenWidth() == 320 && GetScreenHeight() == 200 && !WindowShouldClose();
    CloseWindow();
    return sized && WindowShouldClose();
}
CHECK("WindowShouldClose") {
    // controls: {"x":0,"y":0,"keys":[256],"buttons":0}
    InitWindow(320, 200, "Check");
    int open = !WindowShouldClose();
    EndDrawing();
    return open && WindowShouldClose();
}
CHECK("BeginDrawing, ClearBackground, EndDrawing") {
    // draws: [[0,0,0,0,0,"0a141eff",""]]
    BeginDrawing();
    ClearBackground((Color){10, 20, 30, 255});
    EndDrawing();
    return 1;
}
CHECK("DrawCircle, DrawCircleV, Vector2") {
    // draws: [[1,10,20,5,0,"e62937ff",""],[1,1.5,2.5,3.5,0,"0079f1ff",""]]
    DrawCircle(10, 20, 5, RED);
    DrawCircleV((Vector2){1.5f, 2.5f}, 3.5f, BLUE);
    EndDrawing();
    return 1;
}
CHECK("DrawRectangle, DrawRectangleRec, Rectangle") {
    // draws: [[2,1,2,30,40,"00e430ff",""],[2,1.5,2.5,3.5,4.5,"000000ff",""]]
    DrawRectangle(1, 2, 30, 40, GREEN);
    DrawRectangleRec((Rectangle){1.5f, 2.5f, 3.5f, 4.5f}, BLACK);
    EndDrawing();
    return 1;
}
CHECK("DrawLine") {
    // draws: [[3,1,2,30,40,"ffffffff",""]]
    DrawLine(1, 2, 30, 40, WHITE);
    EndDrawing();
    return 1;
}
CHECK("DrawText") {
    // draws: [[4,5,6,20,0,"f5f5f5ff","Clover \u00e9"]]
    DrawText("Clover \u00e9", 5, 6, 20, RAYWHITE);
    EndDrawing();
    return 1;
}
CHECK("GetMouseX, GetMouseY, GetMousePosition") {
    // controls: {"x":12,"y":34,"keys":[],"buttons":0}
    EndDrawing();
    Vector2 mouse = GetMousePosition();
    return GetMouseX() == 12 && GetMouseY() == 34 && mouse.x == 12 && mouse.y == 34;
}
CHECK("IsMouseButtonDown, MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT") {
    // controls: {"x":0,"y":0,"keys":[],"buttons":2}
    EndDrawing();
    return IsMouseButtonDown(MOUSE_BUTTON_RIGHT) && !IsMouseButtonDown(MOUSE_BUTTON_LEFT);
}
CHECK("IsKeyDown, KEY_SPACE, KEY_A, KEY_D, KEY_S, KEY_W, KEY_ESCAPE, KEY_ENTER, KEY_RIGHT, KEY_LEFT, KEY_DOWN, KEY_UP") {
    // controls: {"x":0,"y":0,"keys":[32,65,68,83,87,257,262,263,264,265],"buttons":0}
    EndDrawing();
    return IsKeyDown(KEY_SPACE) && IsKeyDown(KEY_A) && IsKeyDown(KEY_D) && IsKeyDown(KEY_S) && IsKeyDown(KEY_W) &&
           IsKeyDown(KEY_ENTER) && IsKeyDown(KEY_RIGHT) && IsKeyDown(KEY_LEFT) && IsKeyDown(KEY_DOWN) && IsKeyDown(KEY_UP) &&
           !IsKeyDown(KEY_ESCAPE);
}
CHECK("SetTargetFPS, GetFrameTime, GetTime") {
    SetTargetFPS(100);
    EndDrawing();
    double before = GetTime();
    EndDrawing();
    return before > 0 && GetTime() > before && GetFrameTime() > 0 && GetFrameTime() < 5;
}
#define IS(color, red, green, blue, alpha) (color.r == red && color.g == green && color.b == blue && color.a == alpha)
CHECK("Color, LIGHTGRAY, GRAY, DARKGRAY, YELLOW, GOLD, ORANGE, PINK, RED, MAROON, GREEN, LIME, DARKGREEN, SKYBLUE, BLUE, DARKBLUE, PURPLE, VIOLET, DARKPURPLE, BEIGE, BROWN, DARKBROWN, WHITE, BLACK, BLANK, MAGENTA, RAYWHITE") {
    return IS(LIGHTGRAY, 200, 200, 200, 255) && IS(GRAY, 130, 130, 130, 255) && IS(DARKGRAY, 80, 80, 80, 255) &&
           IS(YELLOW, 253, 249, 0, 255) && IS(GOLD, 255, 203, 0, 255) && IS(ORANGE, 255, 161, 0, 255) && IS(PINK, 255, 109, 194, 255) &&
           IS(RED, 230, 41, 55, 255) && IS(MAROON, 190, 33, 55, 255) && IS(GREEN, 0, 228, 48, 255) && IS(LIME, 0, 158, 47, 255) &&
           IS(DARKGREEN, 0, 117, 44, 255) && IS(SKYBLUE, 102, 191, 255, 255) && IS(BLUE, 0, 121, 241, 255) &&
           IS(DARKBLUE, 0, 82, 172, 255) && IS(PURPLE, 200, 122, 255, 255) && IS(VIOLET, 135, 60, 190, 255) &&
           IS(DARKPURPLE, 112, 31, 126, 255) && IS(BEIGE, 211, 176, 131, 255) && IS(BROWN, 127, 106, 79, 255) &&
           IS(DARKBROWN, 76, 63, 47, 255) && IS(WHITE, 255, 255, 255, 255) && IS(BLACK, 0, 0, 0, 255) && IS(BLANK, 0, 0, 0, 0) &&
           IS(MAGENTA, 255, 0, 255, 255) && IS(RAYWHITE, 245, 245, 245, 255);
}
CHECK("BeginScissorMode, EndScissorMode") {
    // draws: [[5,1,2,30,40,"00000000",""],[6,0,0,0,0,"00000000",""]]
    BeginScissorMode(1, 2, 30, 40);
    EndScissorMode();
    EndDrawing();
    return 1;
}
CHECK("MeasureText") {
    int one = MeasureText("Clover", 20);
    return one > 20 && one < 200 && MeasureText("Clover Clover", 20) > 2 * one - 5 && MeasureText("Clover", 40) > one && MeasureText("", 20) == 0;
}
CHECK("GetMouseWheelMove") {
    // controls: {"x":0,"y":0,"keys":[],"buttons":0,"wheel":-2}
    EndDrawing();
    return GetMouseWheelMove() == -2;
}
CHECK("GetCharPressed") {
    // controls: {"x":0,"y":0,"keys":[],"buttons":0,"typed":"A\u00e9"}
    int before = GetCharPressed();
    EndDrawing();
    return !before && GetCharPressed() == 'A' && GetCharPressed() == 0xE9 && !GetCharPressed();
}
CHECK("KEY_BACKSPACE, KEY_LEFT_SHIFT, KEY_LEFT_CONTROL, KEY_LEFT_ALT") {
    // controls: {"x":0,"y":0,"keys":[259,340,341],"buttons":0}
    EndDrawing();
    return IsKeyDown(KEY_BACKSPACE) && IsKeyDown(KEY_LEFT_SHIFT) && IsKeyDown(KEY_LEFT_CONTROL) && !IsKeyDown(KEY_LEFT_ALT);
}
