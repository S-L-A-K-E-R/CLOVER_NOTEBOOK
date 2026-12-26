# Project settings

A larger C or C++ project keeps its headers in folders of their own and gives the compiler macros, such as `VERSION`. In a terminal, options like `-Ilib/list/inc -DVERSION=\"1.2\"` do that, and a build file holds them. Clover Notebook does not run build files, but it reads these options from them.

**Run**, **Project settings** shows what it found and lets you change it.

## What it reads

| File                                  | What it understands                                                                                                                                                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Makefile`, `makefile`, `GNUmakefile` | `-I`, `-isystem`, `-iquote` and `-D` in variables and commands. It follows variables, `include`, and `addprefix`, `patsubst`, `foreach`, `wildcard` and `$(shell find … -type d)`.                                            |
| `CMakeLists.txt`                      | `include_directories`, `target_include_directories`, `add_definitions`, `add_compile_definitions`, `target_compile_definitions` and the compile options. It follows variables, `project(… VERSION …)` and `add_subdirectory`. |

A program uses the build files in the folders around it. If there are none, it uses those nearest to the top of the workspace.

It leaves out what it can't know for certain:

- a define inside a condition, such as `ifdef DEBUG` or `if(WIN32)`
- a define that belongs to another program of the same build file, such as the tests
- the answer of a command, such as `$(shell git describe)` or `pkg-config`
- folders that are not in the workspace
- headers that the build makes, such as `config.h` from `config.h.in`

## clover-project.json

What you change in the window is kept in this file, beside the build file or at the top of the workspace. It belongs to the project, so it is in its ZIP and in its repository. You can also write it yourself:

```json
{
  "include": ["include", "lib/list/inc"],
  "defines": { "VERSION": "\"1.2\"", "MAX_ITEMS": 64, "NO_COLOR": true }
}
```

| Field     | What it sets                                                                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `include` | The folders where `#include` looks, from the folder of this file, in this order. They come after the folder of the including file and before the top of the workspace. |
| `defines` | The macros. `true` is a macro without a value, like `-DNO_COLOR`. A text in C needs its own quotes: `"\"1.2\""`.                                                       |

A field that is there replaces what the build file says, and a missing one follows it. **Use those of Makefile** in the window goes back to the build file.

The settings are for your programs. [Your libraries](libraries.md) have their own.
