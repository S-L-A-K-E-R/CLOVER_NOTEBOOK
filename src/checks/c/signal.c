#include <signal.h>

static volatile sig_atomic_t received;
static void handler(int number) { received = number; }
CHECK("signal, raise, sig_atomic_t, SIGINT") {
    return signal(SIGINT, handler) != SIG_ERR && !raise(SIGINT) && received == SIGINT;
}
CHECK("SIG_DFL, SIG_ERR, SIG_IGN") {
    return signal(SIGTERM, SIG_IGN) == SIG_DFL && !raise(SIGTERM) && signal(-1, SIG_IGN) == SIG_ERR;
}
CHECK("SIGABRT, SIGFPE, SIGILL, SIGSEGV, SIGTERM") {
    return SIGABRT && SIGFPE && SIGILL && SIGSEGV && SIGTERM && SIGABRT != SIGFPE && SIGILL != SIGSEGV;
}
