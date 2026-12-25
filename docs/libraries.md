# Add your own C and C++ libraries

Clover Notebook comes with many libraries. You can add others: ones you wrote, or most small and medium ones that you find on GitHub.

- [Add one](#add-one)
- [What a library is](#what-a-library-is)
- [An example to copy](#an-example-to-copy)
- [Describe it with clover-library.json](#describe-it-with-clover-libraryjson)
- [What Clover Notebook does with it](#what-clover-notebook-does-with-it)
- [When something does not work](#when-something-does-not-work)
- [Limits](#limits)

## Add one

1. Open **Libraries** in the bar on the left and press **+** beside **Your libraries**.
2. Choose where the library is:
   - **From your computer**: its folder, a ZIP file, or the files themselves.
   - **From GitHub**: one of your repositories, a name such as `DaveGamble/cJSON`, or a link. A link can lead to a branch or to a folder of a repository.
   - **From this workspace**: a folder with a library that you are writing here.
3. Check what was found, and press **Add library**.

Clover Notebook then checks that it compiles. In your programs and notebooks, include its header:

```c
#include "greet.h"
```

There is nothing else to set up. Libraries can be in C, in C++ or in both. Its headers and functions are suggested as you type, with their parameters. The panel can also open the library's example, get the latest version from GitHub (**Update**), put its files in your workspace (**Copy to workspace**) and **Remove** it.

Your libraries are kept in this browser, apart from your files, and all your workspaces can use them. They are not synced to other devices and are not part of an exported workspace.

## What a library is

A library is a folder with code that other programs use. It has no `main` function of its own.

| Part                   | Needed            | What it is for                                                     |
| ---------------------- | ----------------- | ------------------------------------------------------------------ |
| Headers, `.h`, `.hpp`  | Yes, at least one | Declare the functions, types and constants that programs can use.  |
| Code, `.c`, `.cpp`     | Usually           | Holds the code of these functions.                                 |
| Private headers        | No                | Shared by the code files only. Keep them beside these files.       |
| Examples               | No                | Programs with a `main` that show how to use it.                    |
| `README.md`, `LICENSE` | No                | Clover Notebook shows the first paragraph and the kind of license. |
| `clover-library.json`  | No                | The name, version and settings.                                    |

A common layout looks like this:

```text
greet/
├── clover-library.json
├── include/
│   └── greet.h
├── src/
│   ├── greet.c
│   ├── marks.c
│   └── marks.h
├── examples/
│   └── hello.c
├── LICENSE
└── README.md
```

A smaller one can be just `greet.h` and `greet.c` in one folder.

**The header** says what the library offers. The first two lines and the last one let a file include it twice without errors:

```c
#ifndef GREET_H
#define GREET_H

// Writes "Hello, name!" on a line of its own.
void greet(const char *name);

#endif
```

**The C file** includes the header and holds the code. Mark helpers `static`, so that their names can't clash with those of a program:

```c
#include "greet.h"
#include <stdio.h>

static const char *or_world(const char *name) {
  return name ? name : "world";
}

void greet(const char *name) {
  printf("Hello, %s!\n", or_world(name));
}
```

**Single-file libraries**, like those of [stb](https://github.com/nothings/stb), keep their code in the header, behind a macro such as `STB_IMAGE_IMPLEMENTATION`. Clover Notebook compiles that code by itself. You can still define the macro in your program, as their documentation says.

**Libraries that need another library** work once both are added.

### Libraries in C++

- **Headers** end in `.h`, `.hh`, `.hpp` or `.hxx`, and code files in `.cpp`, `.cc` or `.cxx`. Many C++ libraries are headers only.
- **Templates and classes** work as usual, and exceptions reach your program.
- **Only C++ programs can include a C++ header.** The panel then says **For C++ only**, and in C the header is not suggested.
- **C programs can use C++ code** if the header has a part for each language. Declare functions that use C types only:

  ```c
  #ifdef __cplusplus
  extern "C" {
  #endif

  int count_words(const char *text);

  #ifdef __cplusplus
  }
  #endif
  ```

- **C libraries work in C++ programs** if their header has the same lines. Without them, C++ looks for the functions under other names. You can then write the `extern "C" { }` around the `#include`.

## An example to copy

[`examples/library`](../examples/library) is a complete, small library. To try it, enter this link under **From GitHub**:

```text
https://github.com/clover-notebook/website-ide/tree/main/examples/library
```

[`examples/library-cpp`](../examples/library-cpp) is the one in C++, with classes, a template and exceptions:

```text
https://github.com/clover-notebook/website-ide/tree/main/examples/library-cpp
```

To make your own from one of them, choose **C** or **C++** at the bottom of the same window. It puts the folder `greet` or `shapes` in your workspace. Change its files, then add it with **From this workspace**. Add it again after each change: this replaces the older version.

## Describe it with clover-library.json

Most libraries need no description. Add this file to the library's main folder when you want to set something yourself. Every field is optional.

```json
{
  "name": "greet",
  "version": "1.0.0",
  "description": "Writes greetings.",
  "license": "MIT",
  "include": ["include"],
  "sources": ["src/**/*.c"],
  "defines": { "GREET_MAX_NAME": 32 }
}
```

| Field           | What it sets                                                       | Without it                                                                         |
| --------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `name`          | The name in the panel                                              | The name of the folder, file or repository                                         |
| `version`       | The version in the panel                                           | None                                                                               |
| `description`   | A sentence about it                                                | The first paragraph of the README                                                  |
| `license`       | Its license                                                        | Worked out from the license file                                                   |
| `documentation` | A link that starts with `https://`                                 | Its repository, if it came from GitHub                                             |
| `keywords`      | More words for the search                                          | None                                                                               |
| `include`       | The folders where programs find headers                            | `include`, or else the folder with the headers                                     |
| `headers`       | The headers to offer, the main one first, as programs include them | All headers in these folders                                                       |
| `sources`       | The C and C++ files to compile                                     | Those of the library, without tests, tools, examples and files with a `main`       |
| `examples`      | The example programs                                               | Programs in `examples`, `demo` or `samples`                                        |
| `defines`       | Macros, for the library and the programs that use it               | None                                                                               |
| `standard`      | What the library's own files are written in: `c11`, `gnu++20`      | `gnu17` for C, `gnu++17` for C++, or newer if its files need it                    |

In `sources` and `examples`, `*` stands for any part of a file name, and `**/` for any folders: `src/*.c` or `src/**/*.c`. Use `true` in `defines` for a macro without a value. A `standard` of C++ sets only the C++ files, and one of C only the C files.

## What Clover Notebook does with it

1. **It keeps only C and C++ code**, the README, the license and `clover-library.json`. Build files such as a `Makefile` or `CMakeLists.txt` are not run.
2. **It compiles each file once**, in the [standard](#describe-it-with-clover-libraryjson) of the library and with optimization, and keeps the result in the browser. Your own compiler settings apply to your program only.
3. **It links the library into programs that include one of its headers**, also through another header. Other programs stay as they are.
4. **Your files come first.** If your workspace has a header with the same name, your program uses that one. The headers of standard C can't be replaced. A library of yours replaces one that comes with Clover Notebook and has the same header.

## When something does not work

**It does not compile here.** The panel shows the first errors. The usual reasons:

- **The library expects a setup step**, such as `./configure` or CMake, that finds out what the computer offers. Set the macros of that step in `defines`. For example, [zlib](https://github.com/madler/zlib) works with this file in its folder:

  ```json
  { "name": "zlib", "defines": { "HAVE_UNISTD_H": true } }
  ```

- **A header is missing.** It may belong to another library: add that one too.
- **Too many files are compiled**, such as tools or code for other systems. List the right ones in `sources`.
- **It needs something that browsers do not have**, such as network connections or a graphics card. Threads and `setjmp` work in programs in C23 and C++ only.

**"undefined symbol" when you run.** The header declares a function, but the file with its code is not part of the library. Check `sources`.

**"duplicate symbol" when you run.** Your program and the library, or two libraries, define the same name. Mark helpers `static`.

## Limits

- C and C++ only. Headers need an ending, so libraries whose headers have none, such as Eigen, can't be used.
- C++ modules can't be used. A library that has one beside its headers works through the headers.
- Source code only. Compiled files such as `.a`, `.so`, `.lib` or `.dll` are made for one kind of computer.
- Up to 500 files and 8 MiB of code for each library.
- In links to GitHub, the name of the branch can't contain `/`.
- Macros that your program defines before the `#include` change the header, but not the compiled code of the library. Use `defines` for these.
