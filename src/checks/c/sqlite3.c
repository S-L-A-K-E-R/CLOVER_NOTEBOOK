#include "sqlite3.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static sqlite3 *db;
static int run(const char *sql) { return sqlite3_exec(db, sql, 0, 0, 0) == SQLITE_OK; }
/* A fresh database in memory with three planets */
static int start(void) {
    if (db) sqlite3_close_v2(db);
    return sqlite3_open(":memory:", &db) == SQLITE_OK &&
           run("CREATE TABLE planet(name TEXT, moons INTEGER, mass REAL);"
               "INSERT INTO planet VALUES('Earth', 1, 5.97), ('Mars', 2, 0.64), ('Venus', 0, 4.87)");
}
static sqlite3_stmt *query(const char *sql) {
    sqlite3_stmt *statement = 0;
    sqlite3_prepare_v2(db, sql, -1, &statement, 0);
    return statement;
}
/* The first value of a query, as an integer or text */
static int number(const char *sql) {
    sqlite3_stmt *statement = query(sql);
    int value = statement && sqlite3_step(statement) == SQLITE_ROW ? sqlite3_column_int(statement, 0) : -999;
    sqlite3_finalize(statement);
    return value;
}
static int text(const char *sql, const char *expected) {
    sqlite3_stmt *statement = query(sql);
    int right = statement && sqlite3_step(statement) == SQLITE_ROW && same((const char *)sqlite3_column_text(statement, 0), expected);
    sqlite3_finalize(statement);
    return right;
}

CHECK("sqlite3_open, sqlite3_close, sqlite3_exec, sqlite3, SQLITE_OK") {
    if (!start()) return 0;
    int right = number("SELECT count(*) FROM planet") == 3 && sqlite3_close(db) == SQLITE_OK;
    db = 0;
    return right;
}
static int rows;
static int collect(void *sum, int columns, char **values, char **names) {
    rows++;
    *(int *)sum += atoi(values[0]);
    return columns != 1 || strcmp(names[0], "moons");
}
CHECK("sqlite3_exec: callback") {
    int sum = 0;
    rows = 0;
    return start() && sqlite3_exec(db, "SELECT moons FROM planet", collect, &sum, 0) == SQLITE_OK && rows == 3 && sum == 3;
}
CHECK("sqlite3_free") {
    char *message = 0;
    int wrong = start() && sqlite3_exec(db, "SELECT * FROM star", 0, 0, &message) == SQLITE_ERROR && same(message, "no such table: star");
    sqlite3_free(message);
    return wrong;
}
CHECK("sqlite3_open: a file keeps its data") {
    sqlite3 *file;
    remove("planets.db");
    if (sqlite3_open("planets.db", &db) || !run("CREATE TABLE t(x); INSERT INTO t VALUES(42)") || sqlite3_close(db)) return 0;
    if (sqlite3_open("planets.db", &db) || number("SELECT x FROM t") != 42) return 0;
    if (!run("BEGIN; UPDATE t SET x = 1; ROLLBACK") || number("SELECT x FROM t") != 42) return 0;
    FILE *raw = fopen("planets.db", "rb");
    char head[16] = {0};
    fread(head, 1, 15, raw);
    fclose(raw);
    return same(head, "SQLite format 3") && sqlite3_open_v2("planets.db", &file, SQLITE_OPEN_READONLY, 0) == SQLITE_OK;
}
CHECK("sqlite3_open_v2, sqlite3_close_v2, SQLITE_OPEN_READONLY, SQLITE_OPEN_READWRITE, SQLITE_OPEN_CREATE, SQLITE_READONLY, SQLITE_CANTOPEN") {
    sqlite3 *file;
    if (sqlite3_open_v2("missing.db", &file, SQLITE_OPEN_READONLY, 0) != SQLITE_CANTOPEN) return 0;
    sqlite3_close_v2(file);
    if (sqlite3_open_v2("made.db", &file, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, 0) || sqlite3_exec(file, "CREATE TABLE IF NOT EXISTS t(x)", 0, 0, 0)) return 0;
    sqlite3_close_v2(file);
    if (sqlite3_open_v2("made.db", &file, SQLITE_OPEN_READONLY, 0)) return 0;
    int right = sqlite3_exec(file, "INSERT INTO t VALUES(1)", 0, 0, 0) == SQLITE_READONLY;
    return sqlite3_close_v2(file) == SQLITE_OK && right;
}
CHECK("sqlite3_prepare_v2, sqlite3_step, sqlite3_finalize, sqlite3_stmt, SQLITE_ROW, SQLITE_DONE") {
    const char *rest;
    sqlite3_stmt *statement;
    if (!start() || sqlite3_prepare_v2(db, "SELECT 1; SELECT 2", -1, &statement, &rest)) return 0;
    return sqlite3_step(statement) == SQLITE_ROW && sqlite3_step(statement) == SQLITE_DONE && same(rest, " SELECT 2") && sqlite3_finalize(statement) == SQLITE_OK;
}
CHECK("sqlite3_prepare_v3, SQLITE_PREPARE_PERSISTENT") {
    sqlite3_stmt *statement;
    return start() && !sqlite3_prepare_v3(db, "SELECT 1", -1, SQLITE_PREPARE_PERSISTENT, &statement, 0) && sqlite3_step(statement) == SQLITE_ROW;
}
CHECK("sqlite3_bind_int, sqlite3_bind_int64, sqlite3_bind_double, sqlite3_bind_text, sqlite3_bind_blob, sqlite3_bind_null, sqlite3_bind_zeroblob, SQLITE_STATIC, SQLITE_TRANSIENT") {
    if (!start()) return 0;
    sqlite3_stmt *s = query("SELECT ?1, ?2, ?3, ?4, ?5, ?6 IS NULL, length(?7)");
    if (sqlite3_bind_int(s, 1, 7) || sqlite3_bind_int64(s, 2, 1LL << 40) || sqlite3_bind_double(s, 3, 1.5) || sqlite3_bind_text(s, 4, "caf\u00e9", -1, SQLITE_TRANSIENT) ||
        sqlite3_bind_blob(s, 5, "\0\1\2", 3, SQLITE_STATIC) || sqlite3_bind_null(s, 6) || sqlite3_bind_zeroblob(s, 7, 9) || sqlite3_step(s) != SQLITE_ROW) return 0;
    int right = sqlite3_column_int(s, 0) == 7 && sqlite3_column_int64(s, 1) == 1LL << 40 && sqlite3_column_double(s, 2) == 1.5 &&
                same((const char *)sqlite3_column_text(s, 3), "caf\u00e9") && !memcmp(sqlite3_column_blob(s, 4), "\0\1\2", 3) && sqlite3_column_int(s, 5) && sqlite3_column_int(s, 6) == 9;
    sqlite3_finalize(s);
    return right;
}
CHECK("sqlite3_bind_parameter_index, sqlite3_bind_parameter_count, sqlite3_bind_parameter_name, sqlite3_clear_bindings, sqlite3_reset") {
    if (!start()) return 0;
    sqlite3_stmt *s = query("SELECT name FROM planet WHERE moons = :moons");
    int at = sqlite3_bind_parameter_index(s, ":moons");
    if (at != 1 || sqlite3_bind_parameter_count(s) != 1 || !same(sqlite3_bind_parameter_name(s, 1), ":moons")) return 0;
    sqlite3_bind_int(s, at, 2);
    int mars = sqlite3_step(s) == SQLITE_ROW && same((const char *)sqlite3_column_text(s, 0), "Mars");
    sqlite3_reset(s);
    sqlite3_clear_bindings(s);
    int none = sqlite3_step(s) == SQLITE_DONE;
    sqlite3_finalize(s);
    return mars && none;
}
CHECK("sqlite3_column_int, sqlite3_column_int64, sqlite3_column_double, sqlite3_column_text, sqlite3_column_blob, sqlite3_column_bytes") {
    if (!start()) return 0;
    sqlite3_stmt *s = query("SELECT mass, name, x'0a0b' FROM planet WHERE name = 'Mars'");
    return sqlite3_step(s) == SQLITE_ROW && sqlite3_column_double(s, 0) == 0.64 && sqlite3_column_int(s, 0) == 0 && sqlite3_column_int64(s, 0) == 0 &&
           same((const char *)sqlite3_column_text(s, 1), "Mars") && sqlite3_column_bytes(s, 1) == 4 && ((const char *)sqlite3_column_blob(s, 2))[1] == 11;
}
CHECK("sqlite3_column_type, SQLITE_INTEGER, SQLITE_FLOAT, SQLITE_TEXT, SQLITE_BLOB, SQLITE_NULL") {
    if (!start()) return 0;
    sqlite3_stmt *s = query("SELECT 1, 1.5, 'a', x'00', NULL");
    return sqlite3_step(s) == SQLITE_ROW && sqlite3_column_type(s, 0) == SQLITE_INTEGER && sqlite3_column_type(s, 1) == SQLITE_FLOAT &&
           sqlite3_column_type(s, 2) == SQLITE_TEXT && sqlite3_column_type(s, 3) == SQLITE_BLOB && sqlite3_column_type(s, 4) == SQLITE_NULL;
}
CHECK("sqlite3_column_count, sqlite3_column_name, sqlite3_column_decltype, sqlite3_data_count") {
    if (!start()) return 0;
    sqlite3_stmt *s = query("SELECT name, moons AS m FROM planet");
    return sqlite3_column_count(s) == 2 && same(sqlite3_column_name(s, 1), "m") && same(sqlite3_column_decltype(s, 1), "INTEGER") && sqlite3_data_count(s) == 0 &&
           sqlite3_step(s) == SQLITE_ROW && sqlite3_data_count(s) == 2;
}
CHECK("sqlite3_last_insert_rowid, sqlite3_changes, sqlite3_changes64, sqlite3_total_changes") {
    return start() && sqlite3_last_insert_rowid(db) == 3 && run("UPDATE planet SET moons = 9 WHERE moons > 0") && sqlite3_changes(db) == 2 &&
           sqlite3_changes64(db) == 2 && sqlite3_total_changes(db) == 5;
}
CHECK("sqlite3_errmsg, sqlite3_errcode, sqlite3_extended_errcode, sqlite3_errstr, sqlite3_error_offset, SQLITE_ERROR") {
    return start() && !query("SELECT width FROM planet") && sqlite3_errcode(db) == SQLITE_ERROR && sqlite3_extended_errcode(db) == SQLITE_ERROR &&
           same(sqlite3_errmsg(db), "no such column: width") && sqlite3_error_offset(db) == 7 && same(sqlite3_errstr(SQLITE_DONE), "no more rows available");
}
CHECK("SQLITE_CONSTRAINT, SQLITE_CONSTRAINT_UNIQUE") {
    return start() && run("CREATE UNIQUE INDEX names ON planet(name)") &&
           sqlite3_exec(db, "INSERT INTO planet VALUES('Mars', 0, 0)", 0, 0, 0) == SQLITE_CONSTRAINT && sqlite3_extended_errcode(db) == SQLITE_CONSTRAINT_UNIQUE;
}
CHECK("sqlite3_get_table, sqlite3_free_table") {
    char **table;
    int height, width;
    if (!start() || sqlite3_get_table(db, "SELECT name, moons FROM planet ORDER BY name", &table, &height, &width, 0)) return 0;
    int right = height == 3 && width == 2 && same(table[0], "name") && same(table[4], "Mars") && same(table[5], "2");
    sqlite3_free_table(table);
    return right;
}
CHECK("sqlite3_get_autocommit, sqlite3_txn_state") {
    int before = start() && sqlite3_get_autocommit(db);
    return before && run("BEGIN IMMEDIATE") && !sqlite3_get_autocommit(db) && sqlite3_txn_state(db, 0) == SQLITE_TXN_WRITE && run("COMMIT") && sqlite3_get_autocommit(db);
}
static void twice(sqlite3_context *context, int count, sqlite3_value **values) {
    (void)count;
    sqlite3_result_int(context, *(int *)sqlite3_user_data(context) * sqlite3_value_int(values[0]));
}
CHECK("sqlite3_create_function, sqlite3_user_data, sqlite3_value_int, sqlite3_result_int, sqlite3_context, sqlite3_value, SQLITE_UTF8, SQLITE_DETERMINISTIC") {
    int factor = 2;
    return start() && !sqlite3_create_function(db, "twice", 1, SQLITE_UTF8 | SQLITE_DETERMINISTIC, &factor, twice, 0, 0) && number("SELECT twice(21)") == 42;
}
static void echo(sqlite3_context *context, int count, sqlite3_value **values) {
    (void)count;
    switch (sqlite3_value_type(values[0])) {
    case SQLITE_NULL: sqlite3_result_error(context, "no value", -1); break;
    case SQLITE_FLOAT: sqlite3_result_double(context, sqlite3_value_double(values[0]) + 1); break;
    case SQLITE_TEXT: sqlite3_result_text(context, sqlite3_value_bytes(values[0]) == 2 ? (const char *)sqlite3_value_text(values[0]) : "?", -1, SQLITE_TRANSIENT); break;
    case SQLITE_BLOB: sqlite3_result_blob(context, sqlite3_value_blob(values[0]), 1, SQLITE_TRANSIENT); break;
    default: sqlite3_value_int64(values[0]) ? sqlite3_result_int64(context, 1LL << 40) : sqlite3_result_null(context);
    }
}
CHECK("sqlite3_value_type, sqlite3_value_double, sqlite3_value_text, sqlite3_value_bytes, sqlite3_value_blob, sqlite3_value_int64, sqlite3_result_double, sqlite3_result_text, sqlite3_result_blob, sqlite3_result_int64, sqlite3_result_null, sqlite3_result_error") {
    if (!start() || sqlite3_create_function(db, "echo", 1, SQLITE_UTF8, 0, echo, 0, 0)) return 0;
    return number("SELECT echo(1.5) = 2.5") && text("SELECT echo('hi')", "hi") && number("SELECT echo(x'0708') = x'07'") && number("SELECT echo(5) = 1099511627776") &&
           number("SELECT echo(0) IS NULL") && !run("SELECT echo(NULL)") && same(sqlite3_errmsg(db), "no value");
}
static void product_step(sqlite3_context *context, int count, sqlite3_value **values) {
    (void)count;
    int *product = (int *)sqlite3_aggregate_context(context, sizeof *product);
    *product = (*product ? *product : 1) * sqlite3_value_int(values[0]);
}
static void product_end(sqlite3_context *context) { sqlite3_result_int(context, *(int *)sqlite3_aggregate_context(context, sizeof(int))); }
static int destroyed;
static void forget(void *data) { destroyed += *(int *)data; }
CHECK("sqlite3_create_function_v2, sqlite3_aggregate_context") {
    int one = 1;
    destroyed = 0;
    if (!start() || sqlite3_create_function_v2(db, "product", 1, SQLITE_UTF8, &one, 0, product_step, product_end, forget)) return 0;
    int right = number("SELECT product(value) FROM (SELECT 2 AS value UNION ALL SELECT 3 UNION ALL SELECT 7)") == 42;
    sqlite3_close(db);
    db = 0;
    return right && destroyed == 1;
}
static int backwards(void *data, int n, const void *a, int m, const void *b) {
    (void)data;
    return -memcmp(a, b, n < m ? n : m);
}
CHECK("sqlite3_create_collation") {
    return start() && !sqlite3_create_collation(db, "BACKWARDS", SQLITE_UTF8, 0, backwards) && text("SELECT name FROM planet ORDER BY name COLLATE BACKWARDS", "Venus");
}
CHECK("sqlite3_mprintf, sqlite3_snprintf") {
    char fixed[8];
    char *sql = sqlite3_mprintf("SELECT %Q, '%q'", "it's", "it's");
    sqlite3_snprintf(sizeof fixed, fixed, "%s", "a long text");
    int right = same(sql, "SELECT 'it''s', 'it''s'") && same(fixed, "a long ");
    sqlite3_free(sql);
    return right;
}
CHECK("sqlite3_malloc, sqlite3_realloc, sqlite3_msize") {
    char *memory = (char *)sqlite3_malloc(10);
    memory[9] = 5;
    memory = (char *)sqlite3_realloc(memory, 1000);
    int right = memory[9] == 5 && sqlite3_msize(memory) >= 1000;
    sqlite3_free(memory);
    return right;
}
CHECK("sqlite3_libversion, sqlite3_libversion_number, SQLITE_VERSION, SQLITE_VERSION_NUMBER, sqlite3_threadsafe, sqlite3_compileoption_used") {
    return same(sqlite3_libversion(), SQLITE_VERSION) && sqlite3_libversion_number() == SQLITE_VERSION_NUMBER && !sqlite3_threadsafe() && sqlite3_compileoption_used("ENABLE_FTS5");
}
CHECK("sqlite3_sql, sqlite3_expanded_sql, sqlite3_db_handle, sqlite3_stmt_readonly, sqlite3_next_stmt") {
    if (!start()) return 0;
    sqlite3_stmt *s = query("SELECT ?");
    sqlite3_bind_text(s, 1, "a", -1, SQLITE_STATIC);
    char *full = sqlite3_expanded_sql(s);
    return same(sqlite3_sql(s), "SELECT ?") && same(full, "SELECT 'a'") && sqlite3_db_handle(s) == db && sqlite3_stmt_readonly(s) && sqlite3_next_stmt(db, 0) == s;
}
static int stop(void *count) { return ++*(int *)count > 3; }
CHECK("sqlite3_progress_handler, sqlite3_interrupt, SQLITE_INTERRUPT") {
    int count = 0;
    if (!start()) return 0;
    sqlite3_progress_handler(db, 100, stop, &count);
    int code = sqlite3_exec(db, "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT max(i) FROM n", 0, 0, 0);
    sqlite3_progress_handler(db, 0, 0, 0);
    sqlite3_interrupt(db);
    return code == SQLITE_INTERRUPT && count == 4;
}
static void updated(void *seen, int action, const char *database, const char *table, sqlite3_int64 row) {
    if (action == SQLITE_INSERT && same(database, "main") && same(table, "planet")) *(int *)seen += (int)row;
}
static int committed(void *seen) { return *(int *)seen += 100, 0; }
static void undone(void *seen) { *(int *)seen += 1000; }
CHECK("sqlite3_update_hook, sqlite3_commit_hook, sqlite3_rollback_hook, sqlite3_int64") {
    int seen = 0;
    if (!start()) return 0;
    sqlite3_update_hook(db, updated, &seen);
    sqlite3_commit_hook(db, committed, &seen);
    sqlite3_rollback_hook(db, undone, &seen);
    return run("INSERT INTO planet VALUES('Pluto', 5, 0.01)") && run("BEGIN; DELETE FROM planet; ROLLBACK") && seen == 4 + 100 + 1000;
}
CHECK("sqlite3_blob_open, sqlite3_blob_read, sqlite3_blob_write, sqlite3_blob_bytes, sqlite3_blob_close") {
    sqlite3_blob *blob;
    char data[3] = {0};
    if (!start() || !run("CREATE TABLE b(x); INSERT INTO b VALUES(x'010203')") || sqlite3_blob_open(db, "main", "b", "x", 1, 1, &blob)) return 0;
    if (sqlite3_blob_bytes(blob) != 3 || sqlite3_blob_write(blob, "\x9", 1, 1) || sqlite3_blob_read(blob, data, 3, 0) || sqlite3_blob_close(blob)) return 0;
    return data[0] == 1 && data[1] == 9 && data[2] == 3;
}
CHECK("sqlite3_backup_init, sqlite3_backup_step, sqlite3_backup_finish") {
    sqlite3 *copy, *original;
    if (!start() || sqlite3_open(":memory:", &copy)) return 0;
    sqlite3_backup *backup = sqlite3_backup_init(copy, "main", db, "main");
    int done = backup && sqlite3_backup_step(backup, -1) == SQLITE_DONE && sqlite3_backup_finish(backup) == SQLITE_OK;
    original = db, db = copy;
    int right = done && number("SELECT count(*) FROM planet") == 3;
    db = original;
    return right && sqlite3_close(copy) == SQLITE_OK;
}
CHECK("sqlite3_serialize, sqlite3_deserialize, SQLITE_DESERIALIZE_FREEONCLOSE") {
    sqlite3_int64 size;
    if (!start()) return 0;
    unsigned char *bytes = sqlite3_serialize(db, "main", &size, 0);
    sqlite3_close(db);
    if (!bytes || size < 4096 || sqlite3_open(":memory:", &db)) return 0;
    return !sqlite3_deserialize(db, "main", bytes, size, size, SQLITE_DESERIALIZE_FREEONCLOSE) && text("SELECT name FROM planet LIMIT 1", "Earth");
}
CHECK("sqlite3_limit, sqlite3_busy_timeout, sqlite3_complete, sqlite3_stricmp, sqlite3_strglob") {
    return start() && sqlite3_limit(db, SQLITE_LIMIT_COLUMN, 2) == 2000 && !run("CREATE TABLE wide(a, b, c)") && !sqlite3_busy_timeout(db, 5) &&
           sqlite3_complete("SELECT 1;") && !sqlite3_complete("SELECT 1") && !sqlite3_stricmp("ABC", "abc") && !sqlite3_strglob("*.c", "main.c");
}
CHECK("SQL: joins, groups and window functions") {
    return start() && run("CREATE TABLE moon(name, planet); INSERT INTO moon VALUES('Moon', 'Earth'), ('Phobos', 'Mars'), ('Deimos', 'Mars')") &&
           text("SELECT group_concat(m.name, '+' ORDER BY m.name) FROM moon m JOIN planet p ON p.name = m.planet WHERE p.moons = 2", "Deimos+Phobos") &&
           number("SELECT max(r) FROM (SELECT row_number() OVER (ORDER BY mass) AS r FROM planet)") == 3 &&
           number("SELECT count(*) FROM (SELECT planet FROM moon GROUP BY planet HAVING count(*) > 1)") == 1;
}
CHECK("SQL: JSON") {
    return start() && number("SELECT json_extract('{\"a\":[1,2,42]}', '$.a[2]')") == 42 && number("SELECT sum(value) FROM json_each('[1,2,3]')") == 6;
}
CHECK("SQL: full-text search") {
    return start() && run("CREATE VIRTUAL TABLE note USING fts5(body); INSERT INTO note VALUES('red planet'), ('blue planet')") &&
           text("SELECT body FROM note WHERE note MATCH 'red'", "red planet");
}
CHECK("SQL: mathematics, dates and random numbers") {
    return start() && number("SELECT sqrt(16) + pow(2, 3)") == 12 && text("SELECT date('2024-02-28', '+1 day')", "2024-02-29") &&
           number("SELECT date('now') > '2024-01-01'") && number("SELECT random() <> random()");
}
CHECK("PRAGMA journal_mode = WAL") {
    remove("wal.db");
    return !sqlite3_open("wal.db", &db) && text("PRAGMA journal_mode = WAL", "wal");
}
