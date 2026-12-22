#include "cJSON.h"
#include <stdlib.h>
#include <string.h>

/* Compare the compact form, then free both the text and the item. */
static int prints(cJSON *item, const char *expected) {
    char *text = cJSON_PrintUnformatted(item);
    int equal = same(text, expected);
    free(text);
    cJSON_Delete(item);
    return equal;
}
static cJSON *parse(const char *text) { return cJSON_Parse(str(text)); }
static int allocations;
static void *counted_malloc(size_t size) {
    allocations++;
    return malloc(size);
}
static void counted_free(void *memory) {
    if (memory) allocations--;
    free(memory);
}

CHECK("cJSON_Version, CJSON_VERSION_MAJOR, CJSON_VERSION_MINOR, CJSON_VERSION_PATCH") {
    return same(cJSON_Version(), "1.7.19") && CJSON_VERSION_MAJOR == 1 && CJSON_VERSION_MINOR == 7 && CJSON_VERSION_PATCH == 19;
}
CHECK("cJSON, cJSON_Parse, cJSON_Delete") {
    cJSON *item = parse("{\"a\":[1,2.5,\"\\u00e9\",true,null]}");
    return item && item->child && prints(item, "{\"a\":[1,2.5,\"\u00e9\",true,null]}") && !parse("{broken");
}
CHECK("cJSON_ParseWithLength") { return prints(cJSON_ParseWithLength(str("[1,2]garbage"), 5), "[1,2]"); }
CHECK("cJSON_ParseWithOpts, cJSON_ParseWithLengthOpts") {
    const char *text = str("[1] x"), *end = 0;
    if (!prints(cJSON_ParseWithOpts(text, &end, 0), "[1]") || end != text + 3 || cJSON_ParseWithOpts(text, 0, 1)) return 0;
    return prints(cJSON_ParseWithLengthOpts(text, 6, &end, 0), "[1]") && end == text + 3;
}
CHECK("cJSON_GetErrorPtr") {
    const char *text = str("[1,?]");
    return !cJSON_Parse(text) && cJSON_GetErrorPtr() == text + 3;
}
CHECK("cJSON_Print, cJSON_PrintUnformatted") {
    cJSON *item = parse("{ \"a\" : 1 }");
    char *text = cJSON_Print(item);
    int equal = same(text, "{\n\t\"a\":\t1\n}");
    free(text);
    return equal && prints(item, "{\"a\":1}");
}
CHECK("cJSON_PrintBuffered, cJSON_PrintPreallocated") {
    char space[32];
    cJSON *item = parse("[1,2]");
    char *text = cJSON_PrintBuffered(item, 1, 0);
    int equal = same(text, "[1,2]") && cJSON_PrintPreallocated(item, space, sizeof space, 0) && same(space, "[1,2]") &&
                !cJSON_PrintPreallocated(item, space, 3, 0);
    free(text);
    cJSON_Delete(item);
    return equal;
}
CHECK("cJSON_GetArraySize, cJSON_GetArrayItem") {
    cJSON *item = parse("[5,6,7]");
    int found = cJSON_GetArraySize(item) == 3 && cJSON_GetArrayItem(item, 1)->valueint == 6 && !cJSON_GetArrayItem(item, 3);
    cJSON_Delete(item);
    return found;
}
CHECK("cJSON_GetObjectItem, cJSON_GetObjectItemCaseSensitive, cJSON_HasObjectItem") {
    cJSON *item = parse("{\"Key\":5}");
    int found = cJSON_GetObjectItem(item, "key")->valueint == 5 && !cJSON_GetObjectItemCaseSensitive(item, "key") &&
                cJSON_GetObjectItemCaseSensitive(item, "Key") && cJSON_HasObjectItem(item, "Key") && !cJSON_HasObjectItem(item, "no");
    cJSON_Delete(item);
    return found;
}
CHECK("cJSON_GetStringValue, cJSON_GetNumberValue") {
    cJSON *item = parse("[\"text\",2.5]");
    int found = same(cJSON_GetStringValue(item->child), "text") && cJSON_GetNumberValue(item->child->next) == 2.5 &&
                !cJSON_GetStringValue(item->child->next);
    cJSON_Delete(item);
    return found;
}
CHECK("cJSON_IsInvalid, cJSON_IsFalse, cJSON_IsTrue, cJSON_IsBool, cJSON_IsNull, cJSON_IsNumber, cJSON_IsString, cJSON_IsArray, cJSON_IsObject, cJSON_IsRaw") {
    cJSON *list = parse("[false,true,null,1,\"s\",[],{}]"), invalid = {0}, *raw = cJSON_CreateRaw("1");
#define AT(index) cJSON_GetArrayItem(list, index)
    int right = cJSON_IsInvalid(&invalid) && !cJSON_IsInvalid(list) && cJSON_IsFalse(AT(0)) && !cJSON_IsFalse(AT(1)) &&
                cJSON_IsTrue(AT(1)) && !cJSON_IsTrue(AT(0)) && cJSON_IsBool(AT(0)) && !cJSON_IsBool(AT(2)) && cJSON_IsNull(AT(2)) &&
                !cJSON_IsNull(AT(3)) && cJSON_IsNumber(AT(3)) && !cJSON_IsNumber(AT(4)) && cJSON_IsString(AT(4)) &&
                !cJSON_IsString(AT(5)) && cJSON_IsArray(AT(5)) && !cJSON_IsArray(AT(6)) && cJSON_IsObject(AT(6)) &&
                !cJSON_IsObject(AT(5)) && cJSON_IsRaw(raw) && !cJSON_IsRaw(list);
    cJSON_Delete(list);
    cJSON_Delete(raw);
    return right;
}
CHECK("cJSON_Invalid, cJSON_False, cJSON_True, cJSON_NULL, cJSON_Number, cJSON_String, cJSON_Array, cJSON_Object, cJSON_Raw") {
    cJSON *list = parse("[false,true,null,1,\"s\",[],{}]"), *item;
    int types[] = {cJSON_False, cJSON_True, cJSON_NULL, cJSON_Number, cJSON_String, cJSON_Array, cJSON_Object}, i = 0, right = 1;
    cJSON_ArrayForEach(item, list) right &= item->type == types[i++];
    cJSON_Delete(list);
    item = cJSON_CreateRaw("1");
    right &= item->type == cJSON_Raw && !cJSON_Invalid;
    cJSON_Delete(item);
    return right;
}
CHECK("cJSON_CreateNull, cJSON_CreateTrue, cJSON_CreateFalse, cJSON_CreateBool") {
    return prints(cJSON_CreateNull(), "null") && prints(cJSON_CreateTrue(), "true") && prints(cJSON_CreateFalse(), "false") &&
           prints(cJSON_CreateBool(0), "false") && prints(cJSON_CreateBool(1), "true");
}
CHECK("cJSON_CreateNumber, cJSON_CreateString, cJSON_CreateRaw") {
    return prints(cJSON_CreateNumber(num(-2.5)), "-2.5") && prints(cJSON_CreateString("a\"b\n"), "\"a\\\"b\\n\"") &&
           prints(cJSON_CreateRaw("[ 1 ]"), "[ 1 ]");
}
CHECK("cJSON_CreateArray, cJSON_CreateObject") { return prints(cJSON_CreateArray(), "[]") && prints(cJSON_CreateObject(), "{}"); }
CHECK("cJSON_CreateStringReference, cJSON_CreateObjectReference, cJSON_CreateArrayReference, cJSON_IsReference") {
    const char *text = "kept";
    cJSON *reference = cJSON_CreateStringReference(text), *list = parse("[1,2]"), *object = parse("{\"a\":1}");
    int right = reference->valuestring == text && reference->type & cJSON_IsReference;
    cJSON_Delete(reference);
    right &= prints(cJSON_CreateArrayReference(list->child), "[1,2]") && prints(cJSON_CreateObjectReference(object->child), "{\"a\":1}");
    return right && prints(list, "[1,2]") && prints(object, "{\"a\":1}");
}
CHECK("cJSON_CreateIntArray, cJSON_CreateFloatArray, cJSON_CreateDoubleArray, cJSON_CreateStringArray") {
    return prints(cJSON_CreateIntArray((int[]){1, 2}, 2), "[1,2]") && prints(cJSON_CreateFloatArray((float[]){0.5f}, 1), "[0.5]") &&
           prints(cJSON_CreateDoubleArray((double[]){0.1, 2}, 2), "[0.1,2]") &&
           prints(cJSON_CreateStringArray((const char *[]){"a", "b"}, 2), "[\"a\",\"b\"]");
}
CHECK("cJSON_AddItemToArray, cJSON_AddItemToObject, cJSON_AddItemToObjectCS, cJSON_StringIsConst") {
    cJSON *object = cJSON_CreateObject(), *list = cJSON_CreateArray();
    cJSON_AddItemToArray(list, cJSON_CreateNumber(1));
    cJSON_AddItemToObject(object, "list", list);
    cJSON_AddItemToObjectCS(object, "fixed", cJSON_CreateTrue());
    return list->next->type & cJSON_StringIsConst && prints(object, "{\"list\":[1],\"fixed\":true}");
}
CHECK("cJSON_AddItemReferenceToArray, cJSON_AddItemReferenceToObject") {
    cJSON *item = cJSON_CreateString("shared"), *list = cJSON_CreateArray(), *object = cJSON_CreateObject();
    cJSON_AddItemReferenceToArray(list, item);
    cJSON_AddItemReferenceToObject(object, "a", item);
    return prints(list, "[\"shared\"]") && prints(object, "{\"a\":\"shared\"}") && prints(item, "\"shared\"");
}
CHECK("cJSON_DetachItemViaPointer, cJSON_DetachItemFromArray, cJSON_DeleteItemFromArray") {
    cJSON *list = parse("[1,2,3,4]");
    int right = prints(cJSON_DetachItemViaPointer(list, list->child), "1") && prints(cJSON_DetachItemFromArray(list, 1), "3");
    cJSON_DeleteItemFromArray(list, 0);
    return right && prints(list, "[4]");
}
CHECK("cJSON_DetachItemFromObject, cJSON_DetachItemFromObjectCaseSensitive, cJSON_DeleteItemFromObject, cJSON_DeleteItemFromObjectCaseSensitive") {
    cJSON *object = parse("{\"A\":1,\"B\":2,\"C\":3,\"D\":4,\"E\":5}");
    int right = prints(cJSON_DetachItemFromObject(object, "a"), "1") && !cJSON_DetachItemFromObjectCaseSensitive(object, "b") &&
                prints(cJSON_DetachItemFromObjectCaseSensitive(object, "B"), "2");
    cJSON_DeleteItemFromObject(object, "c");
    cJSON_DeleteItemFromObjectCaseSensitive(object, "d");
    cJSON_DeleteItemFromObjectCaseSensitive(object, "E");
    return right && prints(object, "{\"D\":4}");
}
CHECK("cJSON_InsertItemInArray, cJSON_ReplaceItemInArray, cJSON_ReplaceItemViaPointer") {
    cJSON *list = parse("[1,2]");
    cJSON_InsertItemInArray(list, 1, cJSON_CreateNumber(9));
    cJSON_ReplaceItemInArray(list, 0, cJSON_CreateNull());
    cJSON_ReplaceItemViaPointer(list, cJSON_GetArrayItem(list, 2), cJSON_CreateTrue());
    return prints(list, "[null,9,true]");
}
CHECK("cJSON_ReplaceItemInObject, cJSON_ReplaceItemInObjectCaseSensitive") {
    cJSON *object = parse("{\"a\":1,\"b\":2}"), *spare = cJSON_CreateNumber(8);
    int refused = !cJSON_ReplaceItemInObjectCaseSensitive(object, "B", spare);
    cJSON_ReplaceItemInObject(object, "a", cJSON_CreateNumber(3));
    cJSON_ReplaceItemInObjectCaseSensitive(object, "b", cJSON_CreateNumber(4));
    return refused && prints(object, "{\"a\":3,\"b\":4}");
}
CHECK("cJSON_Duplicate, cJSON_Compare") {
    cJSON *item = parse("{\"a\":[1]}"), *deep = cJSON_Duplicate(item, 1), *shallow = cJSON_Duplicate(item, 0), *upper = parse("{\"A\":[1]}");
    int right = cJSON_Compare(item, deep, 1) && !cJSON_Compare(item, shallow, 1) && cJSON_Compare(item, upper, 0) &&
                !cJSON_Compare(item, upper, 1);
    cJSON_Delete(item);
    cJSON_Delete(upper);
    return right && prints(deep, "{\"a\":[1]}") && prints(shallow, "{}");
}
CHECK("cJSON_Minify") {
    char text[] = "{ \"a b\" : 1, // note\n \"c\" : [ 2 ] /* end */ }";
    cJSON_Minify(text);
    return same(text, "{\"a b\":1,\"c\":[2]}");
}
CHECK("cJSON_AddNullToObject, cJSON_AddTrueToObject, cJSON_AddFalseToObject, cJSON_AddBoolToObject, cJSON_AddNumberToObject, cJSON_AddStringToObject, cJSON_AddRawToObject, cJSON_AddObjectToObject, cJSON_AddArrayToObject") {
    cJSON *object = cJSON_CreateObject();
    int added = cJSON_AddNullToObject(object, "a") && cJSON_AddTrueToObject(object, "b") && cJSON_AddFalseToObject(object, "c") &&
                cJSON_AddBoolToObject(object, "d", 1) && cJSON_AddNumberToObject(object, "e", 5) &&
                cJSON_AddStringToObject(object, "f", "s") && cJSON_AddRawToObject(object, "g", "[0]") &&
                cJSON_AddObjectToObject(object, "h") && cJSON_AddArrayToObject(object, "i");
    return prints(object, "{\"a\":null,\"b\":true,\"c\":false,\"d\":true,\"e\":5,\"f\":\"s\",\"g\":[0],\"h\":{},\"i\":[]}") && added;
}
CHECK("cJSON_SetIntValue, cJSON_SetNumberValue, cJSON_SetNumberHelper") {
    cJSON *item = cJSON_CreateNumber(1);
    cJSON_SetIntValue(item, 7);
    int right = item->valueint == 7 && item->valuedouble == 7 && cJSON_SetNumberHelper(item, 1e300) == 1e300 && item->valueint == 2147483647;
    cJSON_SetNumberValue(item, 2.5);
    return right && prints(item, "2.5");
}
CHECK("cJSON_SetValuestring, cJSON_SetBoolValue") {
    cJSON *text = cJSON_CreateString("a"), *flag = cJSON_CreateTrue();
    cJSON_SetBoolValue(flag, 0);
    return same(cJSON_SetValuestring(text, "longer text"), "longer text") && prints(text, "\"longer text\"") && prints(flag, "false");
}
CHECK("cJSON_ArrayForEach") {
    cJSON *list = parse("[1,2,3]"), *item;
    int sum = 0;
    cJSON_ArrayForEach(item, list) sum += item->valueint;
    cJSON_Delete(list);
    return sum == 6;
}
CHECK("cJSON_Hooks, cJSON_InitHooks, cJSON_malloc, cJSON_free") {
    cJSON_Hooks hooks = {counted_malloc, counted_free};
    cJSON_InitHooks(&hooks);
    cJSON *item = parse("[1,\"two\"]");
    void *memory = cJSON_malloc(10);
    int counted = allocations >= 4;
    cJSON_free(memory);
    cJSON_Delete(item);
    int freed = allocations == 0;
    cJSON_InitHooks(NULL);
    return counted && freed;
}
CHECK("CJSON_NESTING_LIMIT, CJSON_CIRCULAR_LIMIT") {
    char deep[2100];
    memset(deep, '[', 1050);
    memset(deep + 1050, ']', 1050);
    return CJSON_NESTING_LIMIT == 1000 && CJSON_CIRCULAR_LIMIT == 10000 && !cJSON_ParseWithLength(deep, sizeof deep);
}
