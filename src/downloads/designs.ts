import type { Grid } from "../loading/grid.ts";
import type { Random } from "../loading/math.ts";
import { caterpillar } from "./designs/caterpillar.ts";
import { garden } from "./designs/garden.ts";
import { pond } from "./designs/pond.ts";
import { rolling } from "./designs/rolling.ts";
import { typing } from "./designs/typing.ts";
import { vine } from "./designs/vine.ts";
import { word } from "./designs/word.ts";

/**
 * A small picture that fills up while files download. `create` prepares a
 * random version of it. The result draws one moment: `time` is in seconds, and
 * `progress` goes from 0 to 1.
 */
export type Design = {
  /** How many characters it is high. More rows show finer shapes. */
  rows: number;
  create(grid: Grid, random: Random): (time: number, progress: number) => void;
};

/** To add a design, write a module like these and list it here. */
export const designs = {
  vine,
  garden,
  rolling,
  caterpillar,
  pond,
  typing,
  word,
};
export type DesignId = keyof typeof designs;
export const designIds = Object.keys(designs) as DesignId[];

/** Hands out the designs in a random order, and never one twice in a row. */
export function createPicker(random: Random) {
  let waiting: DesignId[] = [];
  let last: DesignId | undefined;
  return () => {
    if (!waiting.length) waiting = designIds.filter((id) => id !== last);
    const [next] = waiting.splice(Math.floor(random() * waiting.length), 1);
    last = next;
    return next;
  };
}
