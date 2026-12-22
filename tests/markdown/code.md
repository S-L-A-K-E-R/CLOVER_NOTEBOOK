```js
const a = {b: 1, "c": true}; function f(x) { return x.y(`t${a}`) } // c
```
```json
{"a": 1, "b": [true, null, "s"]}
```
```python
import os
def f(x: int) -> str:
    """doc"""
    return f"{x}" if x is None else str(1.5) # c
@dec
class A(B): pass
```
```diff
- a
+ b
@@ -1 +1 @@
 ctx
```
```html
<a href="x">t</a><!-- c -->
```
```css
.a:hover { color: #fff; margin: 1px }
```
```yaml
a: 1
b: "x" # c
```
```cpp
template<typename T> class A : public B { std::vector<T> v; bool ok = true; char c = 'x'; int f(int a); };
/* c */
typedef unsigned int u32; enum E { X, Y }; goto end; sizeof(int); p->x = a.b; uint8_t q; MAX(1);
```
```cmake
add_executable(app main.c) # c
set(X "y ${Z}")
```
```make
all: main.o
	cc -o $@ $< # c
```
```makefile
CC := clang
CFLAGS = -Wall $(EXTRA) # c
SRC = $(wildcard src/*.c)
ifeq ($(DEBUG),1)
CFLAGS += -g
endif
-include deps.mk
.PHONY: all clean
all: app
%.o: %.c list.h
	$(CC) $(CFLAGS) -c $< -o $@
	@echo "done $(CC)"
clean:
	rm -f *.o
```
