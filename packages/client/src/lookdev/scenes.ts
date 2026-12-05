// The scenes the look-development page can show, by name.

import { deckScene } from "./deck.ts";
import type { Draw } from "./draw.ts";
import {
  expedition150Scene,
  expeditionBScene,
  expeditionScene,
  revealScene,
} from "./expeditions.ts";
import { raidScene } from "./raid.ts";
import { beastsSheet, figuresSheet, scaleSheet } from "./sheets.ts";
import { shieldLevelsSheet, siege150Scene, siegeScene } from "./siege.ts";
import type { PlacedTag } from "./stage.ts";
import { decksideScene } from "./voyage.ts";
import { type MockKey, setMock } from "./mock.ts";
import { motionScene } from "./motion.ts";
import { transitScene } from "./transit530.ts";

/** Mockup hack (#523): the expedition at the new landing scale. */
const mock = (key: MockKey) => (): Scene => {
  setMock(key);
  return expeditionScene();
};

/** What a scene can say about a moment without drawing it, for the tests and the capture's counts. */
export interface Probe {
  out: number;
  aboard: number;
  /** Monsters alive. */
  monsters: number;
  /** Every citizen in frame: feet on screen, height, and whether it is out on the ground. */
  citizens: {
    key: number;
    x: number;
    y: number;
    size: number;
    outside: boolean;
    /** Its whole figure on screen, hat to feet (or lying), where the scene knows it. */
    box?: readonly number[];
  }[];
  tags: readonly PlacedTag[];
}

export interface Scene {
  /** Seconds before the scene repeats. */
  readonly duration: number;
  /** Draws the scene as it is `t` seconds in. The same `t` always gives the same frame. */
  draw(d: Draw, t: number): void;
  /** The hour's colour over the whole plate, if not plain daylight. */
  cast?(t: number): number;
  probe?(t: number): Probe;
}

const MAKERS: Readonly<Record<string, () => Scene>> = {
  deck: () => deckScene(15),
  deck150: () => deckScene(150),
  deckside: () => decksideScene(15),
  raid: raidScene,
  reveal: revealScene,
  expedition: expeditionScene,
  "expedition-b": expeditionBScene,
  expedition150: expedition150Scene,
  siege: siegeScene,
  siege150: siege150Scene,
  "shield-levels": shieldLevelsSheet,
  beasts: beastsSheet,
  figures: figuresSheet,
  scale: scaleSheet,
  "mock-a": mock("A"),
  "mock-b": mock("B"),
  "mock-c": mock("C"),
  "mock-d": mock("D"),
  "motion-grid": () => motionScene("grid"),
  "motion-a": () => motionScene("A"),
  "motion-b": () => motionScene("B"),
  "motion-c": () => motionScene("C"),
  "transit-t1": () => transitScene("T1"),
  "transit-t2": () => transitScene("T2"),
};

export const SCENES = Object.keys(MAKERS);

export function makeScene(name: string): Scene {
  return (MAKERS[name] ?? (MAKERS.deck as () => Scene))();
}
