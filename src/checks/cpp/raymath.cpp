#include "raymath.h"

/* What the header adds for C++. c/raymath.c has the functions. */
static bool equal(Vector2 a, float x, float y) { return a.x == x && a.y == y; }
static bool equal(Vector3 a, float x, float y, float z) { return a.x == x && a.y == y && a.z == z; }
static bool equal(Vector4 a, float x, float y, float z, float w) {
    return a.x == x && a.y == y && a.z == z && a.w == w;
}

CHECK("Vector2 operators, Vector2Zeros, Vector2Ones, Vector2UnitX, Vector2UnitY") {
    Vector2 a = {numf(6), 8}, b = {2, 4}, c = a;
    c += b, c -= Vector2UnitX, c *= 2.0f, c *= b, c /= 2.0f, c /= b;
    return equal(a + b, 8, 12) && equal(a - b, 4, 4) && equal(a * b, 12, 32) && equal(a * 2.0f, 12, 16) &&
           equal(a / b, 3, 2) && equal(a / 2.0f, 3, 4) && equal(c, 7, 12) && a == a && a != b &&
           equal(Vector2Zeros + Vector2Ones * Vector2UnitY, 0, 1) && equal(a * MatrixTranslate(1, 2, 0), 7, 10);
}
CHECK("Vector3 operators, Vector3Zeros, Vector3Ones, Vector3UnitX, Vector3UnitY, Vector3UnitZ") {
    Vector3 a = {numf(6), 8, 10}, b = {2, 4, 5}, c = a;
    c += b, c -= Vector3UnitX, c *= 2.0f, c *= b, c /= 2.0f, c /= b;
    return equal(a + b, 8, 12, 15) && equal(a - b, 4, 4, 5) && equal(a * b, 12, 32, 50) && equal(a * 2.0f, 12, 16, 20) &&
           equal(a / b, 3, 2, 2) && equal(a / 2.0f, 3, 4, 5) && equal(c, 7, 12, 15) && a == a && a != b &&
           equal(Vector3Zeros + Vector3Ones * Vector3UnitY + Vector3UnitZ, 0, 1, 1) &&
           equal(a * MatrixTranslate(1, 2, 3), 7, 10, 13);
}
CHECK("Vector4 operators, Vector4Zeros, Vector4Ones, Vector4UnitX, Vector4UnitY, Vector4UnitZ, Vector4UnitW") {
    Vector4 a = {numf(6), 8, 10, 12}, b = {2, 4, 5, 3}, c = a;
    c += b, c -= Vector4UnitX, c *= 2.0f, c *= b, c /= 2.0f, c /= b;
    return equal(a + b, 8, 12, 15, 15) && equal(a - b, 4, 4, 5, 9) && equal(a * b, 12, 32, 50, 36) &&
           equal(a / b, 3, 2, 2, 4) && equal(a / 2.0f, 3, 4, 5, 6) && equal(c, 7, 12, 15, 15) && a == a && a != b &&
           equal(Vector4Zeros + Vector4Ones * Vector4UnitY + Vector4UnitZ + Vector4UnitW, 0, 1, 1, 1);
}
CHECK("Quaternion operators, QuaternionZeros, QuaternionOnes, QuaternionUnitX") {
    Quaternion turn = QuaternionFromAxisAngle(Vector3UnitZ, numf(PI / 2));
    Quaternion twice = turn * MatrixIdentity();
    return near(twice.z, turn.z) && near(twice.w, turn.w) && equal(QuaternionZeros, 0, 0, 0, 0) &&
           equal(QuaternionOnes, 1, 1, 1, 1) && QuaternionUnitX.w == 1;
}
CHECK("Matrix operators") {
    Matrix move = MatrixTranslate(numf(1), 2, 3), sum = move + move, both = move * move, same = move;
    same += move, same -= move, same *= MatrixIdentity();
    return sum.m12 == 2 && sum.m0 == 2 && both.m12 == 2 && both.m0 == 1 && (sum - move).m13 == 2 && same.m14 == 3;
}
