# shapes

A tiny C++ library that shows how a library for Clover Notebook is built.

| File                  | What it is for                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `include/shapes.hpp`  | The public header. Programs write `#include "shapes.hpp"`.                                     |
| `src/*.cpp`           | The code. Clover Notebook compiles it once and links it into programs that include the header. |
| `src/checks.hpp`      | A private header, for the files in `src` only.                                                 |
| `examples/areas.cpp`  | A program that uses the library. The Libraries panel opens it.                                 |
| `clover-library.json` | Name, version and settings, such as the C++ standard. It is optional.                          |

To use it, open **Libraries** in Clover Notebook, press **+** beside **Your libraries** and enter
`https://github.com/clover-notebook/website-ide/tree/main/examples/library-cpp`.

To make your own, copy this folder and replace its files. The [guide to libraries](https://github.com/clover-notebook/website-ide/blob/main/docs/libraries.md) explains every part.
