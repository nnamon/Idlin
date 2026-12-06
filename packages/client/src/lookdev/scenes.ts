// The scenes the look-development page can show, by name.

import { countryScene } from "./countrydraw.ts";
import { deckScene } from "./deck.ts";
import type { Draw } from "./draw.ts";
import {
  expedition150Scene,
  expeditionBScene,
  expeditionScene,
  revealScene,
} from "./expeditions.ts";
import { mockScene } from "./mockups.ts";
import { modelSheetsScene } from "./model-sheets.ts";
import { monsterSheetsScene } from "./monster-sheets.ts";
import { placeSheetsScene } from "./place-sheets.ts";
import { raidScene } from "./raid.ts";
import { beastsSheet, figuresSheet, scaleSheet } from "./sheets.ts";
import { shieldLevelsSheet, siege150Scene, siegeScene } from "./siege.ts";
import type { PlacedTag } from "./stage.ts";
import { decksideScene } from "./voyage.ts";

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
  /** How the sheet is made for this scene: the pale fibres' strength, 1 if not said. */
  readonly paper?: { readonly pale: number };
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
  // The country and the city at the new scale, with nobody out (#531): the medium, the large, and
  // the medium with its layout marked.
  country: () => countryScene("Medium"),
  "country-large": () => countryScene("Large"),
  "country-plan": () => countryScene("Medium", true),
  siege: siegeScene,
  siege150: siege150Scene,
  "shield-levels": shieldLevelsSheet,
  beasts: beastsSheet,
  figures: figuresSheet,
  scale: scaleSheet,
  "model-sheets": modelSheetsScene,
  "place-sheets": placeSheetsScene,
  "monster-sheets": monsterSheetsScene,
  // The four citizen directions mocked up for #594.
  "mock-a": () => mockScene("a"),
  "mock-b": () => mockScene("b"),
  "mock-c": () => mockScene("c"),
  "mock-d": () => mockScene("d"),
};

export const SCENES = Object.keys(MAKERS);

export function makeScene(name: string): Scene {
  return (MAKERS[name] ?? (MAKERS.deck as () => Scene))();
}
