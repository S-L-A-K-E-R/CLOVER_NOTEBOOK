// Tells elements inside a scrolling area when they come near its visible part.
// "Near" is one more screen above and below, so that what they prepare is ready
// before anyone sees it.

const callbacks = new WeakMap<Element, () => void>();
const observers = new WeakMap<Element, IntersectionObserver>();

function arrived(element: Element) {
  const near = callbacks.get(element);
  callbacks.delete(element);
  near?.();
}

function observerOf(scroller: Element) {
  let observer = observers.get(scroller);
  if (!observer) {
    observer = new IntersectionObserver(
      (entries, self) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          self.unobserve(target);
          arrived(target);
        }
      },
      { root: scroller, rootMargin: "100% 0px" },
    );
    observers.set(scroller, observer);
  }
  return observer;
}

// An observer answers after the next paint. What is near from the start must be
// ready before it, so look once ourselves, for all new elements together:
// measuring each one after changing the last would be slow.
let waiting: { element: Element; scroller: Element }[] = [];
function lookNow() {
  const found = waiting.filter(({ element, scroller }) => {
    if (!callbacks.has(element) || !element.isConnected) return false;
    const { top, bottom, height } = element.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    return (
      height > 0 &&
      bottom > view.top - view.height &&
      top < view.bottom + view.height
    );
  });
  waiting = [];
  for (const { element, scroller } of found) {
    observers.get(scroller)?.unobserve(element);
    arrived(element);
  }
}

// Calls `near` once, and returns a function that cancels it.
export function whenNear(
  element: Element,
  scroller: Element,
  near: () => void,
) {
  callbacks.set(element, near);
  observerOf(scroller).observe(element);
  if (!waiting.length) queueMicrotask(lookNow);
  waiting.push({ element, scroller });
  return () => {
    callbacks.delete(element);
    observers.get(scroller)?.unobserve(element);
  };
}
