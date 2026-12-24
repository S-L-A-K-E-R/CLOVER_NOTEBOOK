import type { WASI } from "@bjorn3/browser_wasi_shim";

const alreadyExists = 20;
const monotonicClock = 1;

// Corrects two mistakes of the WASI package, for C and C++ alike.
export function fixWasi(wasi: WASI) {
  const calls = wasi.wasiImport;
  const memory = () => wasi.inst.exports.memory.buffer;

  // It reports success for a folder that is already there, where mkdir has to
  // fail with EEXIST.
  const createFolder = calls.path_create_directory;
  calls.path_create_directory = (
    folder: number,
    at: number,
    length: number,
  ) => {
    const path = new TextDecoder().decode(new Uint8Array(memory(), at, length));
    return wasi.fds[folder]?.path_filestat_get(0, path).ret === 0
      ? alreadyExists
      : createFolder(folder, at, length);
  };

  // It overlooks that a program waits until a time, not for a time, and then
  // waits for decades. Give it the time that is left.
  const wait = calls.poll_oneoff;
  calls.poll_oneoff = (at: number, events: number, count: number) => {
    const view = new DataView(memory());
    const flags = at + 40;
    const time = at + 24;
    if (count !== 1 || view.getUint8(at + 8) || !view.getUint16(flags, true))
      return wait(at, events, count);
    // The clock with the date only counts whole milliseconds. One more makes
    // sure that the wait is never too short.
    const now =
      view.getUint32(at + 16, true) === monotonicClock
        ? BigInt(Math.round(performance.now() * 1e6))
        : BigInt(Date.now() - 1) * 1000000n;
    const until = view.getBigUint64(time, true);
    view.setBigUint64(time, until > now ? until - now : 0n, true);
    view.setUint16(flags, 0, true);
    const status = wait(at, events, count);
    view.setBigUint64(time, until, true);
    view.setUint16(flags, 1, true);
    return status;
  };
}
