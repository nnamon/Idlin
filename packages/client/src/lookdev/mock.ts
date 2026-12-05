// Mockup hack for #523 (not for main): four stills of the expedition at the
// new landing scale. The scene runs in units of 1.5 map tiles, so the
// simulation's body distances (reach, a pack's spread, the gaps between
// packs) come out half as large again on the map, as the direction asks.
// The city is drawn at the map's own px a tile, so its 13 by 6 hull is a
// tenth of the frame on the medium.

export type MockKey = "A" | "B" | "C" | "D";

export interface Mock {
  key: MockKey;
  /** Map tiles and px a map tile. */
  tilesX: number;
  tilesY: number;
  tile: number;
  /** A citizen out on the landing, px tall. */
  citizen: number;
  /** Pockets on the landing: one for each 600 tiles of ground. */
  pockets: number;
  /** Shade on the masses: open hatching and a second wash. */
  toned: boolean;
}

/** Map tiles to a unit of the scene. */
export const U = 1.5;

const MOCKS: Record<MockKey, Mock> = {
  A: { key: "A", tilesX: 128, tilesY: 72, tile: 14.4, citizen: 40, pockets: 13, toned: false },
  B: { key: "B", tilesX: 128, tilesY: 72, tile: 14.4, citizen: 40, pockets: 13, toned: true },
  C: { key: "C", tilesX: 128, tilesY: 72, tile: 14.4, citizen: 32, pockets: 13, toned: false },
  D: { key: "D", tilesX: 144, tilesY: 81, tile: 12.8, citizen: 40, pockets: 17, toned: false },
};

export let MOCK: Mock | null = null;

export function setMock(key: MockKey): void {
  MOCK = MOCKS[key];
}

/**
 * Mockup hack for #543 (not for main): mockup A drawn three ways. "A" is A as
 * it is, "B" the code-drawn figures and ground reworked, "C" drawn art from
 * freely licensed files where there is any.
 */
export type ArtKey = "A" | "B" | "C" | "S";

/** Mockup hack (#543, second round): B's still with bodies, places and trees from the model sheets. */
export const sheets = (): boolean => ART === "S";

export let ART: ArtKey = "A";

export function setArt(key: ArtKey): void {
  ART = key;
}

/** Line weight by distance in B and C: thinner toward the top of the frame, heavier toward the foot. */
export const farWeight = (y: number): number =>
  ART === "A" ? 1 : 0.78 + 0.36 * Math.min(1, Math.max(0, (y - 60) / 960));
