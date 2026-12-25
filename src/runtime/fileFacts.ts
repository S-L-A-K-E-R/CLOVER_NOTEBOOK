import {
  Fd,
  OpenDirectory,
  OpenFile,
  type Inode,
  type WASI,
} from "@bjorn3/browser_wasi_shim";

// What a file system knows about a file beside its contents, and the WASI
// package leaves out: when it changed, and how many names it has.
type Facts = {
  accessed: bigint;
  modified: bigint;
  names: bigint;
  // Whether the program has read these times, so that they are settled.
  seen: boolean;
};

const badFile = 8;
const alreadyExists = 20;
const createFile = 1;
const truncate = 8;
const setAccessed = 1;
const accessedNow = 2;
const setModified = 4;
const modifiedNow = 8;

// Where a file's facts are in what WASI writes about it.
const namesAt = 24;
const timesAt = 40;

const now = () => BigInt(Date.now()) * 1000000n;

/**
 * Keeps the facts of every file while a program runs. `settle` surrounds the
 * writing of the times into the program's memory, so that a notebook can give
 * the same ones to a cell that runs again.
 */
export function keepFileFacts(
  wasi: WASI,
  settle: (at: number, size: number, write: () => number) => void,
) {
  const calls = wasi.wasiImport;
  const start = now();
  const known = new WeakMap<Inode, Facts>();
  const memory = () => wasi.inst.exports.memory.buffer;

  function factsOf(inode: Inode) {
    let facts = known.get(inode);
    if (!facts) {
      facts = { accessed: start, modified: start, names: 1n, seen: false };
      known.set(inode, facts);
    }
    return facts;
  }
  function changed(inode: Inode | undefined) {
    if (!inode) return;
    const facts = factsOf(inode);
    facts.modified = now();
    facts.seen = false;
  }
  function openedAs(fd: number): Inode | undefined {
    const open: Fd | undefined = wasi.fds[fd];
    if (open instanceof OpenFile) return open.file;
    if (open instanceof OpenDirectory) return open.dir;
  }
  const pathAt = (at: number, length: number) =>
    new TextDecoder().decode(new Uint8Array(memory(), at, length));
  const find = (fd: number, path: string): Inode | undefined =>
    wasi.fds[fd]?.path_lookup(path, 0).inode_obj ?? undefined;
  // A folder changes when a name in it comes or goes.
  const folderOf = (fd: number, path: string) =>
    find(fd, path.replace(/\/+$/, "").replace(/[^/]*$/, "") || ".");

  function report(inode: Inode | undefined, at: number) {
    if (!inode) return;
    const facts = factsOf(inode);
    const times = at + timesAt;
    const write = () => {
      const view = new DataView(memory());
      view.setBigUint64(times, facts.accessed, true);
      view.setBigUint64(times + 8, facts.modified, true);
      view.setBigUint64(times + 16, facts.modified, true);
      return 0;
    };
    if (facts.seen) write();
    else {
      settle(times, 24, write);
      const view = new DataView(memory());
      facts.accessed = view.getBigUint64(times, true);
      facts.modified = view.getBigUint64(times + 8, true);
      facts.seen = true;
    }
    new DataView(memory()).setBigUint64(at + namesAt, facts.names, true);
  }

  function setTimes(
    inode: Inode | undefined,
    accessed: bigint,
    modified: bigint,
    flags: number,
  ) {
    const facts = inode && factsOf(inode);
    if (!facts) return;
    if (flags & accessedNow) facts.accessed = now();
    if (flags & modifiedNow) facts.modified = now();
    if (flags & setAccessed) facts.accessed = BigInt.asUintN(64, accessed);
    if (flags & setModified) facts.modified = BigInt.asUintN(64, modified);
    if (flags & (accessedNow | modifiedNow)) facts.seen = false;
  }

  const fileFacts = calls.fd_filestat_get;
  calls.fd_filestat_get = (fd: number, at: number) => {
    const status = fileFacts(fd, at);
    if (!status) report(openedAs(fd), at);
    return status;
  };
  const pathFacts = calls.path_filestat_get;
  calls.path_filestat_get = (
    fd: number,
    flags: number,
    name: number,
    length: number,
    at: number,
  ) => {
    const status = pathFacts(fd, flags, name, length, at);
    if (!status) report(find(fd, pathAt(name, length)), at);
    return status;
  };

  calls.fd_filestat_set_times = (
    fd: number,
    accessed: bigint,
    modified: bigint,
    flags: number,
  ) => {
    const inode = openedAs(fd);
    setTimes(inode, accessed, modified, flags);
    return inode ? 0 : badFile;
  };
  calls.path_filestat_set_times = (
    fd: number,
    _follow: number,
    name: number,
    length: number,
    accessed: bigint,
    modified: bigint,
    flags: number,
  ) => {
    const folder: Fd | undefined = wasi.fds[fd];
    if (!folder) return badFile;
    const { ret, inode_obj } = folder.path_lookup(pathAt(name, length), 0);
    setTimes(inode_obj ?? undefined, accessed, modified, flags);
    return ret;
  };

  for (const call of [
    "fd_write",
    "fd_pwrite",
    "fd_allocate",
    "fd_filestat_set_size",
  ]) {
    const original = calls[call];
    calls[call] = (fd: number, ...rest: unknown[]) => {
      const status = original(fd, ...rest);
      if (!status) changed(openedAs(fd));
      return status;
    };
  }

  const open = calls.path_open;
  calls.path_open = (
    fd: number,
    follow: number,
    name: number,
    length: number,
    flags: number,
    ...rest: unknown[]
  ) => {
    if (!(flags & (createFile | truncate)))
      return open(fd, follow, name, length, flags, ...rest);
    const path = pathAt(name, length);
    const before = find(fd, path);
    const status = open(fd, follow, name, length, flags, ...rest);
    if (!status && (!before || flags & truncate)) changed(find(fd, path));
    if (!status && !before) changed(folderOf(fd, path));
    return status;
  };
  const createFolder = calls.path_create_directory;
  calls.path_create_directory = (fd: number, name: number, length: number) => {
    const status = createFolder(fd, name, length);
    if (!status) {
      changed(find(fd, pathAt(name, length)));
      changed(folderOf(fd, pathAt(name, length)));
    }
    return status;
  };
  for (const call of ["path_unlink_file", "path_remove_directory"]) {
    const original = calls[call];
    calls[call] = (fd: number, name: number, length: number) => {
      const path = pathAt(name, length);
      const gone = find(fd, path);
      const status = original(fd, name, length);
      if (!status) {
        if (gone) factsOf(gone).names--;
        changed(folderOf(fd, path));
      }
      return status;
    };
  }
  const link = calls.path_link;
  calls.path_link = (
    fd: number,
    follow: number,
    name: number,
    length: number,
    newFd: number,
    newName: number,
    newLength: number,
  ) => {
    const target = pathAt(newName, newLength);
    // The package puts the new name over a file that is already there.
    if (find(newFd, target)) return alreadyExists;
    const status = link(fd, follow, name, length, newFd, newName, newLength);
    if (!status) {
      const inode = find(newFd, target);
      if (inode) factsOf(inode).names++;
      changed(folderOf(newFd, target));
    }
    return status;
  };
  const rename = calls.path_rename;
  calls.path_rename = (
    fd: number,
    name: number,
    length: number,
    newFd: number,
    newName: number,
    newLength: number,
  ) => {
    const from = pathAt(name, length);
    const to = pathAt(newName, newLength);
    const moved = find(fd, from);
    const replaced = find(newFd, to);
    // Two names of one file: nothing happens, as POSIX says.
    if (moved && moved === replaced) return 0;
    const status = rename(fd, name, length, newFd, newName, newLength);
    if (!status) {
      if (replaced) factsOf(replaced).names--;
      changed(folderOf(fd, from));
      changed(folderOf(newFd, to));
    }
    return status;
  };
}
