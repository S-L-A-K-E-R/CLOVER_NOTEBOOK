/*
  Getting started with a source file

  This file is a complete C program, ready to run.
  Press "Run" at the top right, or F8 on a keyboard.
  The first run downloads the compiler, so it takes longer.
*/
#include <stdio.h>

/*
  Your own functions go here, above main.
*/
double to_fahrenheit(double celsius) {
    return celsius * 9 / 5 + 32;
}

int main(void) {
    /*
      1. The program starts here, at the top of main.
      This line shows its text in the terminal.
      Change the text and run the program again.
    */
    printf("Hello from Clover Notebook!\n");

    /*
      2. Now the program waits for you.
      Type a number in the terminal and press Enter.
    */
    double celsius = 0;
    printf("Temperature in Celsius: ");
    if (scanf("%lf", &celsius) != 1) {
        printf("That is not a number.\n");
        return 1;
    }

    /*
      3. The answer goes through the function above.
    */
    printf("That is %.1f degrees Fahrenheit.\n", to_fahrenheit(celsius));

    return 0;
}

/*
  If something goes wrong

  - Remove a semicolon and run. The mistake is marked on its
    line, and "Problems" lists them all. Put it back and run.
  - If a program never ends, press "Stop", in the place of "Run".

  Where to go next

  - "Visualize execution", in the menu beside "Run", shows
    the program step by step.
  - Every file with its own main is a program of its own.
    Run the one that is open.
  - A program can use several files. Run the one with main,
    and the others that it needs are found for you.

  This file is yours, so change anything you like. To get a
  fresh copy, delete it and open the tutorial again from
  "Get started" on the start page.
*/
