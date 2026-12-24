import type { Grid } from "../loading/grid.ts";
import type { Random } from "../loading/math.ts";
import { clovers } from "./scenes/clovers.ts";
import { dandelion } from "./scenes/dandelion.ts";
import { fireflies } from "./scenes/fireflies.ts";
import { vine } from "./scenes/vine.ts";

/**
 * A slow, quiet picture for the empty terminal. The main plant stands near the
 * right edge, because only that side is left once there is output.
 */
export type LifeScene = {
  /** How long it stays before the next one. */
  seconds: number;
  /** The moment that represents it best, for people who avoid motion. */
  still: number;
  /** Prepares a random version of the scene. The result draws one moment. */
  create(grid: Grid, random: Random): (time: number) => void;
};

/** To add a scene, write a module like these and list it here. */
export const lifeScenes = { clovers, fireflies, dandelion, vine };
export type LifeSceneId = keyof typeof lifeScenes;
export const lifeSceneIds = Object.keys(lifeScenes) as LifeSceneId[];
