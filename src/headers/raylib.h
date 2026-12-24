#ifndef CLOVER_RAYLIB_H
#define CLOVER_RAYLIB_H
/* CLOVER's canvas adapter for a subset of raylib's 2D C API.
   This independent implementation uses browser drawing primitives. */
#include <stdbool.h>
#include <math.h>
#ifndef RL_VECTOR2_TYPE
#define RL_VECTOR2_TYPE
typedef struct Vector2 { float x, y; } Vector2;
#endif
typedef struct Color { unsigned char r, g, b, a; } Color;
typedef struct Rectangle { float x, y, width, height; } Rectangle;
#define LIGHTGRAY ((Color){200,200,200,255})
#define GRAY ((Color){130,130,130,255})
#define DARKGRAY ((Color){80,80,80,255})
#define YELLOW ((Color){253,249,0,255})
#define GOLD ((Color){255,203,0,255})
#define ORANGE ((Color){255,161,0,255})
#define PINK ((Color){255,109,194,255})
#define RED ((Color){230,41,55,255})
#define MAROON ((Color){190,33,55,255})
#define GREEN ((Color){0,228,48,255})
#define LIME ((Color){0,158,47,255})
#define DARKGREEN ((Color){0,117,44,255})
#define SKYBLUE ((Color){102,191,255,255})
#define BLUE ((Color){0,121,241,255})
#define DARKBLUE ((Color){0,82,172,255})
#define PURPLE ((Color){200,122,255,255})
#define VIOLET ((Color){135,60,190,255})
#define DARKPURPLE ((Color){112,31,126,255})
#define BEIGE ((Color){211,176,131,255})
#define BROWN ((Color){127,106,79,255})
#define DARKBROWN ((Color){76,63,47,255})
#define WHITE ((Color){255,255,255,255})
#define BLACK ((Color){0,0,0,255})
#define BLANK ((Color){0,0,0,0})
#define MAGENTA ((Color){255,0,255,255})
#define RAYWHITE ((Color){245,245,245,255})
enum {KEY_SPACE=32, KEY_A=65, KEY_D=68, KEY_S=83, KEY_W=87, KEY_ESCAPE=256,
      KEY_ENTER=257, KEY_BACKSPACE=259, KEY_RIGHT=262, KEY_LEFT, KEY_DOWN, KEY_UP,
      KEY_LEFT_SHIFT=340, KEY_LEFT_CONTROL, KEY_LEFT_ALT,
      MOUSE_BUTTON_LEFT=0, MOUSE_BUTTON_RIGHT=1};
#define CL_IMPORT(name) __attribute__((import_module("clover"), import_name(#name)))
CL_IMPORT(InitWindow) void InitWindow(int width, int height, const char *title);
CL_IMPORT(CloseWindow) void CloseWindow(void);
CL_IMPORT(WindowShouldClose) bool WindowShouldClose(void);
CL_IMPORT(SetTargetFPS) void SetTargetFPS(int fps);
CL_IMPORT(EndDrawing) void EndDrawing(void);
CL_IMPORT(GetTime) double GetTime(void);
CL_IMPORT(GetFrameTime) float GetFrameTime(void);
CL_IMPORT(GetScreenWidth) int GetScreenWidth(void);
CL_IMPORT(GetScreenHeight) int GetScreenHeight(void);
CL_IMPORT(GetMouseX) int GetMouseX(void);
CL_IMPORT(GetMouseY) int GetMouseY(void);
CL_IMPORT(IsKeyDown) bool IsKeyDown(int key);
CL_IMPORT(IsMouseButtonDown) bool IsMouseButtonDown(int button);
CL_IMPORT(GetMouseWheelMove) float GetMouseWheelMove(void);
CL_IMPORT(GetCharPressed) int GetCharPressed(void);
CL_IMPORT(MeasureText) int MeasureText(const char *text, int fontSize);
CL_IMPORT(canvas) void cl_draw(int op,float x,float y,float a,float b,unsigned rgba,const char *label);
#undef CL_IMPORT
static inline unsigned cl_pack(Color c) {
    return (unsigned)c.r << 24 | (unsigned)c.g << 16 | (unsigned)c.b << 8 | c.a;
}
static inline void BeginDrawing(void) {}
static inline void ClearBackground(Color c) {cl_draw(0,0,0,0,0,cl_pack(c),0);}
static inline void DrawCircle(int x,int y,float r,Color c) {cl_draw(1,x,y,r,0,cl_pack(c),0);}
static inline void DrawCircleV(Vector2 p,float r,Color c) {cl_draw(1,p.x,p.y,r,0,cl_pack(c),0);}
static inline void DrawRectangle(int x,int y,int w,int h,Color c) {cl_draw(2,x,y,w,h,cl_pack(c),0);}
static inline void DrawRectangleRec(Rectangle r,Color c) {cl_draw(2,r.x,r.y,r.width,r.height,cl_pack(c),0);}
static inline void DrawLine(int x,int y,int x2,int y2,Color c) {cl_draw(3,x,y,x2,y2,cl_pack(c),0);}
static inline void DrawText(const char *s,int x,int y,int size,Color c) {cl_draw(4,x,y,size,0,cl_pack(c),s);}
/* Limits drawing to a rectangle until EndScissorMode or the end of the frame. */
static inline void BeginScissorMode(int x,int y,int w,int h) {cl_draw(5,x,y,w,h,0,0);}
static inline void EndScissorMode(void) {cl_draw(6,0,0,0,0,0,0);}
static inline Vector2 GetMousePosition(void) {return (Vector2){(float)GetMouseX(),(float)GetMouseY()};}
#endif
