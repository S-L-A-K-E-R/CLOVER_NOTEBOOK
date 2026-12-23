# Getting started with notebooks

A Clover notebook is a C program cut into small pieces, called **cells**. You run them one at a time and see each result right below its code. Notes like this one can go in between.

Click the cell below and press **Ctrl+Enter**, or its ▶ button. The first run downloads the compiler, so it takes a little longer.

```c cell
printf("Hello from a cell!\n");
```

## 1. A cell is the inside of main

That cell is exactly the same as this complete program:

```c
#include <stdio.h>

int main(void) {
    printf("Hello from a cell!\n");
    return 0;
}
```

Clover writes `main` and includes `stdio.h` for you. Anything you can write inside `main` works in a cell, such as variables, conditions and loops:

```c cell
for (int i = 1; i <= 5; i++) {
    printf("%d x 7 = %2d\n", i, i * 7);
}
```

Change the `7` and run the cell again. Its result is replaced.

## 2. Cells share their variables

Run these two cells in order. The second one uses the variable of the first.

```c cell
int apples = 3;
printf("I have %d apples.\n", apples);
```

```c cell
apples = apples + 2;
printf("Now I have %d apples.\n", apples);
```

Together they are the same as writing one after the other in `main`:

```c
#include <stdio.h>

int main(void) {
    int apples = 3;
    printf("I have %d apples.\n", apples);

    apples = apples + 2;
    printf("Now I have %d apples.\n", apples);
    return 0;
}
```

Now run only the second cell again. You get 7 apples, because a notebook remembers its variables between runs. The number in brackets beside a cell tells you when it ran: `[4]` was the fourth.

**Restart session** at the top forgets all variables, so that you can start again.

## 3. Functions go in a Declarations cell

In C, a function can't be written inside `main`, so it can't be in a normal cell either. Put functions, types and macros in a **Declarations** cell. It is the part of the file above `main`.

```c declarations
typedef struct {
    const char *title;
    int pages;
    int read;
} Book;

int pages_left(Book book) {
    return book.pages - book.read;
}
```

Run it once. It prints nothing, but the cells after it can now use `Book` and `pages_left`:

```c cell
Book novel = {"The Clover Field", 320, 120};
printf("%s: %d pages left\n", novel.title, pages_left(novel));
```

As one program:

```c
#include <stdio.h>

// The Declarations cell
typedef struct {
    const char *title;
    int pages;
    int read;
} Book;

int pages_left(Book book) {
    return book.pages - book.read;
}

int main(void) {
    // The normal cell
    Book novel = {"The Clover Field", 320, 120};
    printf("%s: %d pages left\n", novel.title, pages_left(novel));
    return 0;
}
```

To add a cell of your own, use **Code**, **Markdown** and **Declarations** at the top, or point between two cells.

## 4. Include what you need

Write an `#include` in the cell that needs it. Clover moves it to the top of the program. The standard library is ready to use, and so is everything in the **Libraries** panel.

```c cell
#include <math.h>
#include <string.h>

const char *word = "notebook";
printf("\"%s\" has %zu letters.\n", word, strlen(word));
printf("The square root of 2 is %.4f.\n", sqrt(2));
```

## 5. Ask for input

`scanf` works as in any C program. Run the cell, type your answer in the terminal and press **Enter**.

```c cell
int age = 0;
printf("How old are you? ");
if (scanf("%d", &age) == 1) {
    printf("Next year you will be %d.\n", age + 1);
} else {
    printf("That is not a number.\n");
}
```

## 6. Mistakes are safe

Remove a semicolon in any cell above and run it. Clover shows the error on its line, and your variables keep their values. Fix the line and run the cell again.

## 7. A complete notebook

Here is how it all fits together: a small report about a week of temperatures. First the functions:

```c declarations
double average(const double *values, int count) {
    double sum = 0;
    for (int i = 0; i < count; i++) {
        sum += values[i];
    }
    return sum / count;
}

int index_of_highest(const double *values, int count) {
    int best = 0;
    for (int i = 1; i < count; i++) {
        if (values[i] > values[best]) best = i;
    }
    return best;
}
```

Then the data, in a cell of its own so that it is easy to change:

```c cell
const char *days[] = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"};
double temperatures[] = {14.5, 16.0, 19.5, 21.0, 18.5, 23.5, 22.0};
int count = sizeof temperatures / sizeof temperatures[0];
```

Now each question gets its own cell:

```c cell
double mean = average(temperatures, count);
int warmest = index_of_highest(temperatures, count);
printf("Average: %.1f degrees\n", mean);
printf("Warmest: %s with %.1f degrees\n", days[warmest], temperatures[warmest]);
```

```c cell
for (int i = 0; i < count; i++) {
    printf("%s %5.1f  %s\n", days[i], temperatures[i],
           temperatures[i] > mean ? "above average" : "");
}
```

A result doesn't have to be text. With Clover's `plot.h`, the same numbers become a chart:

```c cell
#include "plot.h"

plot_chart("A week of temperatures", "Day", "Degrees");
for (int i = 0; i < count; i++) {
    plot_bar("Temperature", days[i], temperatures[i]);
}
```

Change a temperature, run the data cell again, then the cells below it.

## Where to go next

- **F8** runs the whole notebook from the top. Do this before you share it, to check that it works from a fresh start.
- This notebook is in **Free** mode: run any cell, in any order. In **Top to bottom** mode, each run starts again from the first cell. Choose the mode at the top right.
- When your code grows into several files, use normal `.c` and `.h` files. A notebook can include your headers too.

This notebook is yours, so change anything you like. To get a fresh copy, delete it and open the tutorial again from **Get started** on the start page.
