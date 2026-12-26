// Shows the types of the C++ library as what they stand for. A vector is a list
// of its elements, not three pointers. The names are those of libc++.
import type { Type } from "./debugInfo.ts";
import type { Item } from "./values.ts";

export type Tools = {
  view: () => DataView;
  check: (at: number, size: number) => void;
  scalar: (item: Item) => bigint | number;
  address: (item: Item) => number;
  target: (item: Item) => Item;
  field: (item: Item, name: string) => Item | undefined;
  text: (at: number, length?: number) => string;
  describe: (item: Item) => string;
};
export type LibraryView = {
  // Instead of a list.
  text?: string;
  size: number;
  items: (from: number, to: number) => { name: string; item: Item }[];
  // The names say more than the position.
  named?: boolean;
  // Holds one thing or nothing.
  single?: boolean;
};

const kinds =
  /^std::(?:__\d+::)?(basic_string|basic_string_view|vector|array|span|initializer_list|map|multimap|set|multiset|unordered_map|unordered_multimap|unordered_set|unordered_multiset|list|forward_list|deque|stack|queue|priority_queue|optional|variant|tuple|unique_ptr|shared_ptr|weak_ptr|bitset|atomic|reference_wrapper|monostate)\b(?!::)/;
const boolean: Type = { kind: "number", of: "bool", name: "bool", size: 1 };
// More than a program makes by hand, so that broken memory ends the search.
const most = 100_000;

export function libraryView(tools: Tools, item: Item): LibraryView | undefined {
  const { type } = item;
  if (type.kind !== "record" || item.at === undefined) return undefined;
  const kind = kinds.exec(type.full)?.[1];
  if (!kind) return undefined;
  const { field, scalar, address, target, view } = tools;
  const get = (path: string, from = item) => {
    let found = from;
    for (const name of path.split(".")) {
      const next = field(found, name);
      if (!next) throw Error("Unknown form of " + type.name);
      found = next;
    }
    return found;
  };
  const size = (path: string) => Math.min(Number(scalar(get(path))), 2 ** 31);
  const list = (count: number, element: (index: number) => Item) => ({
    size: count,
    items: (from: number, to: number) =>
      Array.from({ length: Math.min(to, count) - from }, (_, index) => ({
        name: `[${from + index}]`,
        item: element(from + index),
      })),
  });
  // The elements one after the other, starting at a pointer.
  const row = (start: Item, count: number) => {
    const first = target(start);
    return list(count, (index) => ({
      type: first.type,
      at: first.at! + index * first.type.size,
    }));
  };
  /** Follows the nodes of a list or a tree. */
  const chain = (
    count: number,
    node: Type,
    first: () => number,
    next: (at: number) => number,
    pairs = false,
  ): LibraryView => {
    const at: number[] = [];
    const find = (index: number) => {
      if (!at.length) at.push(first());
      while (at.length <= index) at.push(next(at[at.length - 1]));
      return get("__value_", { type: node, at: at[index] });
    };
    return {
      size: Math.min(count, most),
      named: pairs,
      items: (from, to) =>
        Array.from({ length: Math.min(to, count, most) - from }, (_, index) => {
          const value = find(from + index);
          return pairs
            ? {
                name: `[${tools.describe(get("first", value))}]`,
                item: get("second", value),
              }
            : { name: `[${from + index}]`, item: value };
        }),
    };
  };
  const word = (at: number) => {
    tools.check(at, 4);
    return view().getUint32(at, true);
  };
  const givenTo = (path: string) => {
    const { type } = get(path);
    if (type.kind !== "record" || !type.given[0])
      throw Error("Unknown form of " + type.name);
    return type.given[0];
  };
  const pairs = /map$/.test(kind);

  try {
    switch (kind) {
      case "basic_string": {
        const long = get("__rep_.__l");
        const short = get("__rep_.__s");
        const isLong = !!scalar(get("__is_long_", short));
        const from = isLong ? get("__data_", long) : get("__data_", short);
        const count = Number(scalar(get("__size_", isLong ? long : short)));
        const letters =
          from.type.kind === "array"
            ? { type: from.type.of, at: from.at! }
            : target(from);
        return wordsOf(letters, count);
      }
      case "basic_string_view":
        return wordsOf(target(get("__data_")), size("__size_"));
      case "vector": {
        if (/^vector<bool\b/.test(type.full.replace(/^.*?::(?=vector)/, ""))) {
          const start = address(get("__begin_"));
          return list(size("__size_"), (index) => ({
            type: boolean,
            value: BigInt(
              (word(start + (index >> 5) * 4) >>> (index & 31)) & 1,
            ),
          }));
        }
        const layout = get("__layout_");
        const start = get("__begin_", layout);
        const first = target(start);
        const end = field(layout, "__end_") ?? field(layout, "__size_");
        const count =
          end?.type.kind === "pointer"
            ? (address(end) - first.at!) / (first.type.size || 1)
            : Number(scalar(end!));
        return row(start, Math.max(0, count));
      }
      case "span": {
        const count = field(item, "__size_");
        const fixed = /, (\d+)(UL)?>$/.exec(type.full)?.[1];
        return row(
          get("__data_"),
          count ? Number(scalar(count)) : Number(fixed),
        );
      }
      case "array": {
        const elements = field(item, "__elems_");
        if (elements?.type.kind !== "array") return undefined;
        const { of, count } = elements.type;
        return list(count, (index) => ({
          type: of,
          at: elements.at! + index * of.size,
        }));
      }
      case "initializer_list":
        return row(get("__begin_"), size("__size_"));
      case "map":
      case "multimap":
      case "set":
      case "multiset": {
        const tree = get("__tree_");
        const next = (at: number) => {
          if (word(at + 4)) {
            at = word(at + 4);
            while (word(at)) at = word(at);
            return at;
          }
          for (let steps = 0; steps < 200; steps++) {
            const parent = word(at + 8);
            if (word(parent) === at) return parent;
            at = parent;
          }
          throw Error("Broken tree");
        };
        return chain(
          Number(scalar(get("__size_", tree))),
          givenTo("__tree_.__node_alloc_"),
          () => address(get("__begin_node_", tree)),
          next,
          pairs,
        );
      }
      case "unordered_map":
      case "unordered_multimap":
      case "unordered_set":
      case "unordered_multiset":
        return chain(
          size("__table_.__size_"),
          givenTo("__table_.__node_alloc_"),
          () => address(get("__table_.__first_node_.__next_")),
          word,
          pairs,
        );
      case "list":
        return chain(
          size("__size_"),
          givenTo("__node_alloc_"),
          () => address(get("__end_.__next_")),
          (at) => word(at + 4),
        );
      case "forward_list": {
        const first = address(get("__before_begin_.__next_"));
        let count = 0;
        for (let at = first; at && count < most; at = word(at)) count++;
        return chain(count, givenTo("__alloc_"), () => first, word);
      }
      case "deque": {
        const of = type.given[0];
        const perBlock = of.size < 256 ? Math.floor(4096 / of.size) : 16;
        const blocks = address(get("__map_.__begin_"));
        const start = size("__start_");
        return list(size("__size_"), (index) => {
          const place = start + index;
          const block = word(blocks + Math.floor(place / perBlock) * 4);
          return { type: of, at: block + (place % perBlock) * of.size };
        });
      }
      case "stack":
      case "queue":
      case "priority_queue":
        return libraryView(tools, get("c"));
      case "optional": {
        const has = !!scalar(get("__engaged_"));
        return {
          size: has ? 1 : 0,
          single: true,
          items: () => (has ? [{ name: "*", item: get("__val_") }] : []),
        };
      }
      case "variant": {
        const index = Number(scalar(get("__impl_.__index")));
        const of = type.given[index];
        return {
          size: of ? 1 : 0,
          single: true,
          items: () =>
            of ? [{ name: of.name, item: { type: of, at: item.at } }] : [],
        };
      }
      case "tuple": {
        const base = get("__base_");
        const leaves =
          base.type.kind === "record"
            ? base.type.fields.filter(({ base }) => base)
            : [];
        return list(leaves.length, (index) =>
          get("__value_", {
            type: leaves[index].type,
            at: base.at! + leaves[index].at,
          }),
        );
      }
      case "unique_ptr":
      case "shared_ptr":
      case "weak_ptr": {
        const pointer = get("__ptr_");
        const inner = target(pointer);
        const has = !!address(pointer);
        return {
          size: has ? 1 : 0,
          text: has ? undefined : "NULL",
          single: true,
          items: () => [
            {
              name: "*",
              // An array has no known length here, so show what is first.
              item: inner.type.kind === "record" ? pointer : inner,
            },
          ],
        };
      }
      case "bitset": {
        const count = Number(/<(\d+)/.exec(type.full)?.[1]);
        const words = item.at;
        return list(count, (index) => ({
          type: boolean,
          value: BigInt((word(words + (index >> 5) * 4) >>> (index & 31)) & 1),
        }));
      }
      case "atomic": {
        const value = type.given[0];
        return {
          size: 1,
          single: true,
          items: () => [
            { name: value.name, item: { type: value, at: item.at } },
          ],
        };
      }
      case "reference_wrapper":
        return {
          size: 1,
          single: true,
          items: () => [{ name: "*", item: target(get("__f_")) }],
        };
      case "monostate":
        return { size: 0, text: "monostate", items: () => [] };
    }
  } catch {
    // Not filled in yet, or changed by a mistake: show it as it is.
  }
  return undefined;

  function wordsOf(letters: Item, count: number): LibraryView {
    if (letters.type.size === 1)
      return {
        size: 0,
        text: count ? tools.text(letters.at!, count) : '""',
        items: () => [],
      };
    return list(count, (index) => ({
      type: letters.type,
      at: letters.at! + index * letters.type.size,
    }));
  }
}
