import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const console_ = (page: Page) => page.locator(".console");

async function open(page: Page, name: string, text: string) {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(text),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}
async function runTool(page: Page, name: string) {
  await page.getByRole("button", { name: "Run options" }).click();
  await page.getByText(name, { exact: true }).click();
}

const workers = `#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

std::mutex lock;
int total = 0;

void work(int amount) {
  for (int i = 0; i < 3; i++) {
    std::lock_guard hold(lock);
    total += amount;
    std::this_thread::yield();
  }
}

int main() {
  std::vector<std::jthread> threads;
  for (int i = 1; i <= 4; i++) threads.emplace_back(work, i);
  threads.clear();
  std::cout << "total " << total << std::endl;
}
`;

test("threads of C++ run, also with coverage, the profiler and the visualizer", async ({
  page,
}) => {
  await open(page, "main.cpp", workers);
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("total 30");
  await expect(console_(page)).toContainText("exited with code 0");

  await runTool(page, "Run with coverage");
  await expect(
    page.locator(".cm-coverage.covered", { hasText: "total += amount" }),
  ).toBeVisible();

  await runTool(page, "Profile execution");
  await expect(
    page.locator(".profile-report tr", { hasText: "work" }),
  ).toContainText("4");
  await expect(page.locator(".profile-report")).not.toContainText("incomplete");

  await runTool(page, "Visualize execution");
  const slider = page.getByLabel("Execution step", { exact: true });
  await expect(slider).toBeVisible();
  await expect(page.locator(".viz-line")).toContainText("Thread 1");
  await slider.fill("16");
  // The other threads that are in work() at the time are not its callers.
  await expect(page.locator(".viz-line")).toContainText("Thread 3");
  await expect(page.locator(".viz-stack")).toHaveText("1work()");
});

test("a thread works on while the program waits for input", async ({
  page,
}) => {
  await open(
    page,
    "main.cpp",
    `#include <atomic>
#include <chrono>
#include <iostream>
#include <string>
#include <thread>
using namespace std::chrono_literals;
int main() {
  std::atomic<int> ticks = 0;
  std::jthread clock([&](std::stop_token stop) {
    while (!stop.stop_requested()) {
      if (++ticks == 5) std::cout << "five ticks" << std::endl;
      std::this_thread::sleep_for(10ms);
    }
  });
  std::string name;
  std::cin >> name;
  std::cout << "hello " << name << (ticks > 4 ? ", in time" : "") << std::endl;
}
`,
  );
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("five ticks");
  await page.getByLabel("Program input").fill("clover");
  await page.getByLabel("Program input").press("Enter");
  await expect(console_(page)).toContainText("hello clover, in time");
  await expect(console_(page)).toContainText("exited with code 0");
});

test("a deadlock ends the program and says so", async ({ page }) => {
  await open(
    page,
    "main.cpp",
    `#include <mutex>
#include <thread>
int main() {
  std::mutex a, b;
  std::jthread other([&] { std::lock_guard x(a); std::this_thread::yield(); std::lock_guard y(b); });
  std::lock_guard x(b);
  std::this_thread::yield();
  std::lock_guard y(a);
}
`,
  );
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("deadlock");
});

test("threads of C work in C23", async ({ page }) => {
  await open(
    page,
    "workers.c",
    `#include <stdio.h>
#include <threads.h>
mtx_t lock;
int total;
int work(void *amount) {
  for (int i = 0; i < 3; i++) {
    mtx_lock(&lock);
    total += *(int *)amount;
    thrd_yield();
    mtx_unlock(&lock);
  }
  return *(int *)amount;
}
int main(void) {
  thrd_t threads[4];
  int amounts[4] = {1, 2, 3, 4}, sum = 0;
  mtx_init(&lock, mtx_plain);
  for (int i = 0; i < 4; i++) thrd_create(&threads[i], work, &amounts[i]);
  for (int i = 0; i < 4; i++) {
    int result;
    thrd_join(threads[i], &result);
    sum += result;
  }
  printf("total %d, sum %d\\n", total, sum);
}
`,
  );
  await page.getByRole("button", { name: "C standard" }).click();
  await page.getByRole("menuitem", { name: "C23" }).click();
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("total 30, sum 10");
});

test("programs can use the names that the support for threads would like to have", async ({
  page,
}) => {
  const names = `#include <stdio.h>
int count = 3;
int lastLocal = 4;
unsigned stuck;
int next(int number) { return number + 1; }
void run(void) { stuck += 5; }
int pause(void) { return 6; }
int resume(void) { return 7; }
int main(void) {
  run();
  printf("%d %d %u %d %d %d\\n", next(count), lastLocal, stuck, pause(), resume(), count);
}
`;
  for (const name of ["names.cpp", "names.c"]) {
    await open(page, name, names);
    if (name === "names.c") {
      await page.getByRole("button", { name: "C standard" }).click();
      await page.getByRole("menuitem", { name: "C23" }).click();
    }
    await page.keyboard.press("F8");
    await expect(console_(page)).toContainText("4 4 5 6 7 3");
  }
});

test("a notebook repeats earlier cells with threads the same way", async ({
  page,
}) => {
  await open(
    page,
    "demo.cppcnb",
    JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      language: "c++",
      cells: [
        {
          kind: "code",
          source: `#include <chrono>
#include <future>
#include <thread>
#include <vector>
std::vector<int> order;
{
  std::vector<std::jthread> threads;
  for (int i = 3; i; i--)
    threads.emplace_back([i] {
      std::this_thread::sleep_for(std::chrono::milliseconds(10 * i));
      std::cout << "thread " << i << std::endl;
    });
}
auto later = std::async(std::launch::async, [] { return 42; });`,
        },
        {
          kind: "code",
          source: `std::cout << "later " << later.get() << std::endl;`,
        },
        { kind: "code", source: `std::cout << "end" << std::endl;` },
      ],
    }),
  );
  const cells = page.locator(".cell");
  const run = async (index: number) => {
    await cells.nth(index).locator(".cm-content").click();
    await page.keyboard.press("Control+Enter");
  };
  await run(0);
  await expect(cells.nth(0)).toContainText(/thread 1\s*thread 2\s*thread 3/);
  await run(1);
  await expect(cells.nth(1)).toContainText("later 42");
  await run(2);
  await expect(cells.nth(2)).toContainText("end");
  await expect(cells.nth(2)).not.toContainText(/thread|later/);
  await expect(cells.nth(0)).toContainText(/thread 1\s*thread 2\s*thread 3/);
});

test("an exported program without threads needs nothing of the page", async ({
  page,
}) => {
  await open(
    page,
    "main.cpp",
    `#include <iostream>
int main() { std::cout << "hello"; }
`,
  );
  await page.getByRole("button", { name: "Run options" }).click();
  const saved = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export WebAssembly" }).click();
  const bytes = readFileSync(await (await saved).path());
  // Only a browser of the test knows the exceptions that C++ uses.
  const modules = await page.evaluate(
    async (all) => {
      const program = await WebAssembly.compile(new Uint8Array(all));
      return WebAssembly.Module.imports(program).map(({ module }) => module);
    },
    [...bytes],
  );
  expect([...new Set(modules)]).toEqual(["wasi_snapshot_preview1"]);
});
