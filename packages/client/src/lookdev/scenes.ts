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
import { type ArtKey, type MockKey, setArt, setMock } from "./mock.ts";
import { sheet543 } from "./sheet543.ts";

/** Mockup hack (#523): the expedition at the new landing scale. */
const mock = (key: MockKey) => (): Scene => {
  setMock(key);
  return expeditionScene();
};

/** Mockup hack (#543): mockup A drawn three ways. */
const art = (key: ArtKey) => (): Scene => {
  setMock("A");
  setArt(key);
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
  "art-a": art("A"),
  "art-b": art("B"),
  "art-c": art("C"),
  "art-b-beasts": () => {
    setArt("B");
    return beastsSheet();
  },
  "art-b-figures": () => {
    setArt("B");
    return figuresSheet();
  },
  // Mockup hack (#543, second round): the model sheets, and B's still with them dropped in.
  sheet543: sheet543,
  "art-s": art("S"),
};

export const SCENES = Object.keys(MAKERS);

export function makeScene(name: string): Scene {
  return (MAKERS[name] ?? (MAKERS.deck as () => Scene))();
}
