# greet

A tiny C library that shows how a library for Clover Notebook is built.

| File                  | What it is for                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `include/greet.h`     | The public header. Programs write `#include "greet.h"`.                                        |
| `src/*.c`             | The code. Clover Notebook compiles it once and links it into programs that include the header. |
| `src/marks.h`         | A private header, for the files in `src` only.                                                 |
| `examples/hello.c`    | A program that uses the library. The Libraries panel opens it.                                 |
| `clover-library.json` | Name, version and settings. It is optional.                                                    |

To use it, open **Libraries** in Clover Notebook, press **+** beside **Your libraries** and enter
`https://github.com/clover-notebook/website-ide/tree/main/examples/library`.

To make your own, copy this folder and replace its files. The [guide to libraries](https://github.com/clover-notebook/website-ide/blob/main/docs/libraries.md) explains every part.
