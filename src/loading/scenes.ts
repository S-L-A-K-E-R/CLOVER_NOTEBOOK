import type { Grid } from "./grid.ts";
import type { Random } from "./math.ts";
import { clover3d } from "./scenes/clover3d.ts";
import { falling } from "./scenes/falling.ts";
import { meadow } from "./scenes/meadow.ts";
import { vines } from "./scenes/vines.ts";

export type SceneType = {
  name: string;
  /** How long it stays before the next one. */
  seconds: number;
  /** The moment that represents it best, for people who avoid motion. */
  still: number;
  /** Whether the logo stands in the middle. */
  logo: boolean;
  /** Prepares a random version of the scene. The result draws one moment. */
  create(grid: Grid, random: Random): (time: number) => void;
};

/** To add a scene, write a module like these and list it here. */
export const scenes = { vines, clover3d, falling, meadow };
export type SceneId = keyof typeof scenes;
export const sceneIds = Object.keys(scenes) as SceneId[];

/** A random order in which every scene comes once. */
export function shuffled(random: Random) {
  const order = [...sceneIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
