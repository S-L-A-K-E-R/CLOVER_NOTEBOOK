#include "raymath.h"

/* Compare vectors, quaternions and matrices number by number. */
static int equal(const float *value, const float *expected, int count) {
    for (int i = 0; i < count; i++)
        if (!(fabsf(value[i] - expected[i]) <= 2e-5f)) return 0;
    return 1;
}
#define EQUALS(type, call, ...) \
    ({ type result = call; float wanted[] = {__VA_ARGS__}; equal((float *)&result, wanted, sizeof wanted / sizeof *wanted) && \
       sizeof wanted == sizeof result; })
#define V2(call, ...) EQUALS(Vector2, call, __VA_ARGS__)
#define V3(call, ...) EQUALS(Vector3, call, __VA_ARGS__)
#define V4(call, ...) EQUALS(Vector4, call, __VA_ARGS__)
/* Expected matrices are written in rows, as in mathematics. */
#define M(call, ...) EQUALS(Matrix, call, __VA_ARGS__)
#define S 0.70710678f

static Vector2 v2(double x, double y) { return (Vector2){numf(x), numf(y)}; }
static Vector3 v3(double x, double y, double z) { return (Vector3){numf(x), numf(y), numf(z)}; }
static Vector4 v4(double x, double y, double z, double w) { return (Vector4){numf(x), numf(y), numf(z), numf(w)}; }
static const Vector3 X = {1, 0, 0}, Y = {0, 1, 0}, Z = {0, 0, 1};
static Matrix move(void) { return MatrixTranslate(1, 2, 3); }
/* A quarter turn around Z, as a quaternion. */
static Quaternion turn(void) { return v4(0, 0, S, S); }

CHECK("Clamp, Lerp, Normalize, Remap, Wrap, FloatEquals") {
    return Clamp(numf(9), 0, 5) == 5 && Clamp(numf(-9), 0, 5) == 0 && Lerp(numf(10), 20, 0.25f) == 12.5f && Normalize(numf(15), 10, 20) == 0.5f &&
           Remap(numf(5), 0, 10, 100, 200) == 150 && Wrap(numf(12), 0, 10) == 2 && Wrap(numf(-1), 0, 10) == 9 &&
           FloatEquals(numf(1), 1.0000001f) && !FloatEquals(numf(1), 1.1f);
}

/* Vector2 */
CHECK("Vector2, Vector2Zero, Vector2One") { return V2(Vector2Zero(), 0, 0) && V2(Vector2One(), 1, 1); }
CHECK("Vector2Add, Vector2AddValue, Vector2Subtract, Vector2SubtractValue") {
    return V2(Vector2Add(v2(1, 2), v2(3, 5)), 4, 7) && V2(Vector2AddValue(v2(1, 2), 3), 4, 5) && V2(Vector2Subtract(v2(1, 2), v2(3, 5)), -2, -3) &&
           V2(Vector2SubtractValue(v2(1, 2), 3), -2, -1);
}
CHECK("Vector2Length, Vector2LengthSqr, Vector2DotProduct, Vector2Distance, Vector2DistanceSqr") {
    return near(Vector2Length(v2(3, 4)), 5) && Vector2LengthSqr(v2(3, 4)) == 25 && Vector2DotProduct(v2(1, 2), v2(3, 4)) == 11 &&
           near(Vector2Distance(v2(1, 1), v2(4, 5)), 5) && Vector2DistanceSqr(v2(1, 1), v2(4, 5)) == 25;
}
CHECK("Vector2Angle, Vector2LineAngle") {
    return near(Vector2Angle(v2(1, 0), v2(0, 1)), PI / 2) && near(Vector2LineAngle(v2(1, 1), v2(2, 2)), -PI / 4);
}
CHECK("Vector2Scale, Vector2Multiply, Vector2Negate, Vector2Divide, Vector2Invert") {
    return V2(Vector2Scale(v2(1, 2), 3), 3, 6) && V2(Vector2Multiply(v2(1, 2), v2(3, 4)), 3, 8) && V2(Vector2Negate(v2(1, -2)), -1, 2) &&
           V2(Vector2Divide(v2(6, 8), v2(3, 2)), 2, 4) && V2(Vector2Invert(v2(2, 4)), 0.5f, 0.25f);
}
CHECK("Vector2Normalize") { return V2(Vector2Normalize(v2(3, 4)), 0.6f, 0.8f) && V2(Vector2Normalize(v2(0, 0)), 0, 0); }
CHECK("Vector2Transform, Vector2Rotate") {
    return V2(Vector2Transform(v2(5, 6), move()), 6, 8) && V2(Vector2Rotate(v2(1, 0), PI / 2), 0, 1);
}
CHECK("Vector2Lerp, Vector2MoveTowards") {
    return V2(Vector2Lerp(v2(0, 10), v2(10, 20), 0.5f), 5, 15) && V2(Vector2MoveTowards(v2(0, 0), v2(6, 8), 5), 3, 4) &&
           V2(Vector2MoveTowards(v2(0, 0), v2(6, 8), 50), 6, 8);
}
CHECK("Vector2Reflect, Vector2Refract") {
    return V2(Vector2Reflect(v2(1, -1), v2(0, 1)), 1, 1) && V2(Vector2Refract(v2(0, -1), v2(0, 1), 0.5f), 0, -1) &&
           V2(Vector2Refract(v2(S, -S), v2(0, 1), 2), 0, 0);
}
CHECK("Vector2Min, Vector2Max, Vector2Clamp, Vector2ClampValue") {
    return V2(Vector2Min(v2(1, 5), v2(3, 2)), 1, 2) && V2(Vector2Max(v2(1, 5), v2(3, 2)), 3, 5) &&
           V2(Vector2Clamp(v2(-1, 9), v2(0, 0), v2(5, 6)), 0, 6) && V2(Vector2ClampValue(v2(6, 8), 1, 5), 3, 4);
}
CHECK("Vector2Equals") { return Vector2Equals(v2(1, 2), v2(1, 2)) && !Vector2Equals(v2(1, 2), v2(1, 3)); }

/* Vector3 */
CHECK("Vector3, Vector3Zero, Vector3One") { return V3(Vector3Zero(), 0, 0, 0) && V3(Vector3One(), 1, 1, 1); }
CHECK("Vector3Add, Vector3AddValue, Vector3Subtract, Vector3SubtractValue") {
    return V3(Vector3Add(v3(1, 2, 3), v3(4, 6, 8)), 5, 8, 11) && V3(Vector3AddValue(v3(1, 2, 3), 1), 2, 3, 4) &&
           V3(Vector3Subtract(v3(1, 2, 3), v3(4, 6, 8)), -3, -4, -5) && V3(Vector3SubtractValue(v3(1, 2, 3), 1), 0, 1, 2);
}
CHECK("Vector3Scale, Vector3Multiply, Vector3Negate, Vector3Divide, Vector3Invert") {
    return V3(Vector3Scale(v3(1, 2, 3), 2), 2, 4, 6) && V3(Vector3Multiply(v3(1, 2, 3), v3(4, 5, 6)), 4, 10, 18) &&
           V3(Vector3Negate(v3(1, -2, 3)), -1, 2, -3) && V3(Vector3Divide(v3(6, 8, 9), v3(3, 2, 9)), 2, 4, 1) &&
           V3(Vector3Invert(v3(1, 2, 4)), 1, 0.5f, 0.25f);
}
CHECK("Vector3CrossProduct, Vector3Perpendicular, Vector3DotProduct") {
    return V3(Vector3CrossProduct(X, Y), 0, 0, 1) && Vector3DotProduct(Vector3Perpendicular(v3(1, 2, 3)), v3(1, 2, 3)) == 0 &&
           Vector3Length(Vector3Perpendicular(v3(1, 2, 3))) > 0 && Vector3DotProduct(v3(1, 2, 3), v3(4, 5, 6)) == 32;
}
CHECK("Vector3Length, Vector3LengthSqr, Vector3Distance, Vector3DistanceSqr, Vector3Angle") {
    return near(Vector3Length(v3(2, 3, 6)), 7) && Vector3LengthSqr(v3(2, 3, 6)) == 49 && near(Vector3Distance(v3(1, 1, 1), v3(3, 4, 7)), 7) &&
           Vector3DistanceSqr(v3(1, 1, 1), v3(3, 4, 7)) == 49 && near(Vector3Angle(X, Y), PI / 2);
}
CHECK("Vector3Normalize, Vector3OrthoNormalize") {
    Vector3 a = v3(2, 0, 0), b = v3(3, 4, 0);
    Vector3OrthoNormalize(&a, &b);
    return V3(Vector3Normalize(v3(0, 3, 4)), 0, 0.6f, 0.8f) && V3(a, 1, 0, 0) && V3(b, 0, 1, 0);
}
CHECK("Vector3Project, Vector3Reject") {
    return V3(Vector3Project(v3(3, 4, 5), v3(2, 0, 0)), 3, 0, 0) && V3(Vector3Reject(v3(3, 4, 5), v3(2, 0, 0)), 0, 4, 5);
}
CHECK("Vector3Transform, Vector3RotateByQuaternion, Vector3RotateByAxisAngle") {
    return V3(Vector3Transform(v3(4, 5, 6), move()), 5, 7, 9) && V3(Vector3RotateByQuaternion(X, turn()), 0, 1, 0) &&
           V3(Vector3RotateByAxisAngle(X, Z, PI / 2), 0, 1, 0);
}
CHECK("Vector3MoveTowards, Vector3Lerp, Vector3CubicHermite") {
    return V3(Vector3MoveTowards(v3(0, 0, 0), v3(4, 6, 12), 7), 2, 3, 6) && V3(Vector3Lerp(v3(0, 0, 0), v3(2, 4, 6), 0.5f), 1, 2, 3) &&
           V3(Vector3CubicHermite(v3(0, 0, 0), X, v3(2, 0, 0), X, 0.5f), 1, 0, 0) && V3(Vector3CubicHermite(X, Y, Z, Y, 1), 0, 0, 1);
}
CHECK("Vector3Reflect, Vector3Refract") {
    return V3(Vector3Reflect(v3(1, -1, 2), Y), 1, 1, 2) && V3(Vector3Refract(v3(0, -1, 0), Y, 0.5f), 0, -1, 0);
}
CHECK("Vector3Min, Vector3Max, Vector3Clamp, Vector3ClampValue") {
    return V3(Vector3Min(v3(1, 5, 3), v3(3, 2, 4)), 1, 2, 3) && V3(Vector3Max(v3(1, 5, 3), v3(3, 2, 4)), 3, 5, 4) &&
           V3(Vector3Clamp(v3(-1, 9, 3), v3(0, 0, 0), v3(5, 6, 7)), 0, 6, 3) && V3(Vector3ClampValue(v3(4, 6, 12), 1, 7), 2, 3, 6);
}
CHECK("Vector3Barycenter") { return V3(Vector3Barycenter(v3(0.25, 0.25, 0), v3(0, 0, 0), X, Y), 0.5f, 0.25f, 0.25f); }
CHECK("Vector3Unproject") { return V3(Vector3Unproject(v3(5, 7, 9), MatrixIdentity(), move()), 4, 5, 6); }
CHECK("Vector3ToFloatV, Vector3ToFloat, float3") {
    return EQUALS(float3, Vector3ToFloatV(v3(1, 2, 3)), 1, 2, 3) && Vector3ToFloat(v3(1, 2, 3))[2] == 3;
}
CHECK("Vector3Equals") { return Vector3Equals(v3(1, 2, 3), v3(1, 2, 3)) && !Vector3Equals(v3(1, 2, 3), v3(1, 2, 4)); }

/* Vector4 */
CHECK("Vector4, Vector4Zero, Vector4One") { return V4(Vector4Zero(), 0, 0, 0, 0) && V4(Vector4One(), 1, 1, 1, 1); }
CHECK("Vector4Add, Vector4AddValue, Vector4Subtract, Vector4SubtractValue") {
    return V4(Vector4Add(v4(1, 2, 3, 4), v4(5, 6, 7, 8)), 6, 8, 10, 12) && V4(Vector4AddValue(v4(1, 2, 3, 4), 1), 2, 3, 4, 5) &&
           V4(Vector4Subtract(v4(5, 6, 7, 8), v4(1, 2, 3, 5)), 4, 4, 4, 3) && V4(Vector4SubtractValue(v4(1, 2, 3, 4), 1), 0, 1, 2, 3);
}
CHECK("Vector4Length, Vector4LengthSqr, Vector4DotProduct, Vector4Distance, Vector4DistanceSqr") {
    return near(Vector4Length(v4(1, 1, 1, 1)), 2) && Vector4LengthSqr(v4(1, 1, 1, 1)) == 4 && Vector4DotProduct(v4(1, 2, 3, 4), v4(5, 6, 7, 8)) == 70 &&
           near(Vector4Distance(v4(1, 1, 1, 1), v4(2, 2, 2, 2)), 2) && Vector4DistanceSqr(v4(1, 1, 1, 1), v4(2, 2, 2, 2)) == 4;
}
CHECK("Vector4Scale, Vector4Multiply, Vector4Negate, Vector4Divide, Vector4Invert") {
    return V4(Vector4Scale(v4(1, 2, 3, 4), 2), 2, 4, 6, 8) && V4(Vector4Multiply(v4(1, 2, 3, 4), v4(5, 6, 7, 8)), 5, 12, 21, 32) &&
           V4(Vector4Negate(v4(1, -2, 3, 4)), -1, 2, -3, -4) && V4(Vector4Divide(v4(4, 6, 8, 9), v4(2, 3, 4, 9)), 2, 2, 2, 1) &&
           V4(Vector4Invert(v4(1, 2, 4, 5)), 1, 0.5f, 0.25f, 0.2f);
}
CHECK("Vector4Normalize, Vector4Lerp, Vector4MoveTowards") {
    return V4(Vector4Normalize(v4(2, 2, 2, 2)), 0.5f, 0.5f, 0.5f, 0.5f) && V4(Vector4Lerp(v4(0, 0, 0, 0), v4(2, 4, 6, 8), 0.5f), 1, 2, 3, 4) &&
           V4(Vector4MoveTowards(v4(0, 0, 0, 0), v4(2, 2, 2, 2), 2), 1, 1, 1, 1);
}
CHECK("Vector4Min, Vector4Max, Vector4Equals") {
    return V4(Vector4Min(v4(1, 5, 3, 8), v4(3, 2, 4, 7)), 1, 2, 3, 7) && V4(Vector4Max(v4(1, 5, 3, 8), v4(3, 2, 4, 7)), 3, 5, 4, 8) &&
           Vector4Equals(v4(1, 2, 3, 4), v4(1, 2, 3, 4)) && !Vector4Equals(v4(1, 2, 3, 4), v4(1, 2, 3, 5));
}

/* Matrix */
CHECK("Matrix, MatrixIdentity, MatrixTranslate, MatrixScale") {
    return M(MatrixIdentity(), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1) && M(move(), 1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3, 0, 0, 0, 1) &&
           M(MatrixScale(2, 3, 4), 2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1);
}
CHECK("MatrixDeterminant, MatrixTrace, MatrixTranspose, MatrixInvert") {
    return MatrixDeterminant(MatrixScale(2, 3, 4)) == 24 && MatrixTrace(MatrixScale(2, 3, 4)) == 10 &&
           M(MatrixTranspose(move()), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1) &&
           M(MatrixInvert(move()), 1, 0, 0, -1, 0, 1, 0, -2, 0, 0, 1, -3, 0, 0, 0, 1);
}
CHECK("MatrixAdd, MatrixSubtract, MatrixMultiply") {
    return M(MatrixAdd(MatrixIdentity(), move()), 2, 0, 0, 1, 0, 2, 0, 2, 0, 0, 2, 3, 0, 0, 0, 2) &&
           M(MatrixSubtract(move(), MatrixIdentity()), 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 0) &&
           M(MatrixMultiply(MatrixScale(2, 2, 2), move()), 2, 0, 0, 1, 0, 2, 0, 2, 0, 0, 2, 3, 0, 0, 0, 1);
}
CHECK("MatrixRotate, MatrixRotateX, MatrixRotateY, MatrixRotateZ") {
    float quarter = PI / 2;
    return V3(Vector3Transform(X, MatrixRotate(Z, quarter)), 0, 1, 0) && V3(Vector3Transform(Y, MatrixRotateX(quarter)), 0, 0, 1) &&
           V3(Vector3Transform(Z, MatrixRotateY(quarter)), 1, 0, 0) && V3(Vector3Transform(X, MatrixRotateZ(quarter)), 0, 1, 0);
}
CHECK("MatrixRotateXYZ, MatrixRotateZYX") {
    return V3(Vector3Transform(X, MatrixRotateXYZ(v3(0, 0, PI / 2))), 0, 1, 0) && V3(Vector3Transform(Y, MatrixRotateXYZ(v3(PI / 2, 0, 0))), 0, 0, 1) &&
           V3(Vector3Transform(X, MatrixRotateZYX(v3(0, 0, PI / 2))), 0, 1, 0) && V3(Vector3Transform(Y, MatrixRotateZYX(v3(PI / 2, 0, 0))), 0, 0, 1);
}
CHECK("MatrixFrustum, MatrixPerspective, MatrixOrtho") {
    return M(MatrixFrustum(-1, 1, -1, 1, 1, 3), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -2, -3, 0, 0, -1, 0) &&
           M(MatrixPerspective(PI / 2, 2, 1, 3), 0.5f, 0, 0, 0, 0, 1, 0, 0, 0, 0, -2, -3, 0, 0, -1, 0) &&
           M(MatrixOrtho(0, 4, 0, 2, 1, 3), 0.5f, 0, 0, -1, 0, 1, 0, -1, 0, 0, -1, -2, 0, 0, 0, 1);
}
CHECK("MatrixLookAt") { return V3(Vector3Transform(v3(0, 0, 0), MatrixLookAt(v3(0, 0, 5), v3(0, 0, 0), Y)), 0, 0, -5); }
CHECK("MatrixToFloatV, MatrixToFloat, float16") {
    return EQUALS(float16, MatrixToFloatV(move()), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1) && MatrixToFloat(move())[14] == 3;
}
CHECK("MatrixDecompose") {
    Vector3 translation, scale;
    Quaternion rotation;
    MatrixDecompose(MatrixMultiply(MatrixScale(2, 3, 4), move()), &translation, &rotation, &scale);
    return V3(translation, 1, 2, 3) && V3(scale, 2, 3, 4) && V4(rotation, 0, 0, 0, 1);
}

/* Quaternion */
CHECK("Quaternion, QuaternionIdentity, QuaternionAdd, QuaternionAddValue, QuaternionSubtract, QuaternionSubtractValue") {
    return V4(QuaternionIdentity(), 0, 0, 0, 1) && V4(QuaternionAdd(v4(1, 2, 3, 4), v4(5, 6, 7, 8)), 6, 8, 10, 12) &&
           V4(QuaternionAddValue(v4(1, 2, 3, 4), 1), 2, 3, 4, 5) && V4(QuaternionSubtract(v4(5, 6, 7, 8), v4(1, 2, 3, 5)), 4, 4, 4, 3) &&
           V4(QuaternionSubtractValue(v4(1, 2, 3, 4), 1), 0, 1, 2, 3);
}
CHECK("QuaternionLength, QuaternionNormalize, QuaternionInvert") {
    return near(QuaternionLength(v4(1, 1, 1, 1)), 2) && V4(QuaternionNormalize(v4(2, 2, 2, 2)), 0.5f, 0.5f, 0.5f, 0.5f) &&
           V4(QuaternionInvert(turn()), 0, 0, -S, S);
}
CHECK("QuaternionMultiply, QuaternionScale, QuaternionDivide") {
    return V4(QuaternionMultiply(turn(), turn()), 0, 0, 1, 0) && V4(QuaternionScale(v4(1, 2, 3, 4), 2), 2, 4, 6, 8) &&
           V4(QuaternionDivide(v4(2, 4, 6, 8), v4(1, 2, 3, 4)), 2, 2, 2, 2);
}
CHECK("QuaternionLerp, QuaternionNlerp, QuaternionSlerp") {
    Quaternion start = QuaternionIdentity(), end = v4(0, 0, 1, 0);
    return V4(QuaternionLerp(start, end, 0.5f), 0, 0, 0.5f, 0.5f) && V4(QuaternionNlerp(start, end, 0.5f), 0, 0, S, S) &&
           V4(QuaternionSlerp(start, end, 0.5f), 0, 0, S, S);
}
CHECK("QuaternionCubicHermiteSpline") {
    Quaternion start = QuaternionIdentity(), end = turn(), still = v4(0, 0, 0, 0);
    return V4(QuaternionCubicHermiteSpline(start, still, end, still, 0), 0, 0, 0, 1) && V4(QuaternionCubicHermiteSpline(start, still, end, still, 1), 0, 0, S, S);
}
CHECK("QuaternionFromVector3ToVector3, QuaternionFromMatrix, QuaternionToMatrix") {
    return V4(QuaternionFromVector3ToVector3(X, Y), 0, 0, S, S) && V4(QuaternionFromMatrix(MatrixRotateZ(PI / 2)), 0, 0, S, S) &&
           M(QuaternionToMatrix(turn()), 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
}
CHECK("QuaternionFromAxisAngle, QuaternionToAxisAngle") {
    Vector3 axis;
    float angle;
    QuaternionToAxisAngle(turn(), &axis, &angle);
    return V4(QuaternionFromAxisAngle(Z, PI / 2), 0, 0, S, S) && V3(axis, 0, 0, 1) && fabsf(angle - PI / 2) < 1e-3f;
}
CHECK("QuaternionFromEuler, QuaternionToEuler") {
    Vector3 angles = QuaternionToEuler(QuaternionFromEuler(numf(0.1f), 0.2f, 0.3f));
    return V4(QuaternionFromEuler(numf(PI / 2), 0, 0), S, 0, 0, S) && V3(angles, 0.1f, 0.2f, 0.3f);
}
CHECK("QuaternionTransform, QuaternionEquals") {
    return V4(QuaternionTransform(v4(1, 1, 1, 1), move()), 2, 3, 4, 1) && QuaternionEquals(turn(), turn()) && QuaternionEquals(turn(), v4(0, 0, -S, -S)) &&
           !QuaternionEquals(turn(), QuaternionIdentity());
}
