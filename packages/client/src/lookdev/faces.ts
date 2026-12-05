// Widths of lettering for where there is no browser to measure with (the
// tests), from face-widths.ts. That table is made by tools/capture/src/faces.ts
// from the font files the viewer loads; the same script checks this against
// headless Chromium in the capture container, the browser the captures and
// look passes see.
//
// Chromium there hints the faces, so a glyph's advance is not its width in
// font units scaled to the size but a whole number of pixels that depends on
// the size. The table has those advances at the sizes the viewer letters at,
// measured once in that browser, and faceWidth throws at any other size: a new
// size goes into SIZES in tools/capture/src/faces.ts and the table is made
// again. Kerning comes from the font's
// `kern` table. HarfBuzz gives half of each pair's kerning to each of the two
// glyphs, and Chromium rounds each glyph's advance to a whole pixel, so a pair
// kerned by under a pixel moves nothing and one kerned by 1.8 px moves 2.

import { FACE_TABLES } from "./face-widths.ts";
import type { Face } from "./surface.ts";

interface Table {
  upm: number;
  cmap: Map<number, number>;
  advances: number[];
  /** Advances in pixels by size, by glyph; NaN where the browser had no way to set the glyph alone. */
  hinted: Map<number, number[]>;
  kern: Map<number, number>;
  /** Ligature lookups in the order they apply: each a list of [glyphs in, glyph out]. */
  ligatures: [number[], number][][];
}

const tables = new Map<Face, Table>();
const num = (s: string): number => Number.parseInt(s, 36);
const pairKey = (left: number, right: number): number => left * 65536 + right;

function table(face: Face): Table {
  const known = tables.get(face);
  if (known) return known;
  const f = FACE_TABLES[face];
  const cmap = new Map<number, number>();
  for (const rec of f.cmap.split(" ")) {
    const [cp, g] = rec.split(":");
    cmap.set(num(cp as string), num(g as string));
  }
  const hinted = new Map<number, number[]>();
  for (const [size, list] of Object.entries(f.hinted))
    hinted.set(
      Number(size),
      list.split(" ").map((s) => (s === "." ? Number.NaN : Number(s))),
    );
  const kern = new Map<number, number>();
  for (const rec of f.kern.split(" ")) {
    const [l, r, v] = rec.split(",").map(num);
    kern.set(pairKey(l as number, r as number), v as number);
  }
  const ligatures = (f.ligatures as string)
    .split("|")
    .filter((list) => list.length > 0)
    .map((list) =>
      list.split(" ").map((rec): [number[], number] => {
        const [seq, out] = rec.split(">");
        return [(seq as string).split(",").map(num), num(out as string)];
      }),
    );
  const t = { upm: f.upm, cmap, advances: f.advances.split(" ").map(num), hinted, kern, ligatures };
  tables.set(face, t);
  return t;
}

/**
 * The glyphs a face sets a string in, after its ligatures: a glyph id each,
 * or -1 for a character the face doesn't have.
 */
export function glyphsOf(face: Face, s: string): number[] {
  const t = table(face);
  let glyphs: number[] = [];
  for (const ch of s) glyphs.push(t.cmap.get(ch.codePointAt(0) as number) ?? -1);
  for (const lookup of t.ligatures) {
    const out: number[] = [];
    for (let i = 0; i < glyphs.length; ) {
      // The first ligature in the lookup that matches here wins, as the font orders them.
      const hit = lookup.find(([seq]) => seq.every((g, k) => glyphs[i + k] === g));
      if (hit) {
        out.push(hit[1]);
        i += hit[0].length;
      } else {
        out.push(glyphs[i] as number);
        i++;
      }
    }
    glyphs = out;
  }
  return glyphs;
}

/**
 * The width of a line of lettering in pixels, as Chromium measures it. A
 * character the face lacks is set by the browser in some other font; it
 * counts half the size, a stand-in that is not the fallback's width. Throws at
 * a size the table has no advances for.
 */
export function faceWidth(face: Face, size: number, s: string): number {
  const t = table(face);
  const glyphs = glyphsOf(face, s);
  const scale = size / t.upm;
  const hinted = t.hinted.get(size);
  if (!hinted)
    throw new Error(
      `faceWidth: no ${size} px advances for ${face}; add the size in tools/capture/src/faces.ts and run it with --write`,
    );
  // Kerning in HarfBuzz's 16.16 fixed point, split as it splits it: the first
  // half (rounded down) to the left glyph's advance, the rest to the right's.
  const kernOf = (left: number, right: number | undefined): number =>
    right === undefined || right < 0
      ? 0
      : Math.round((t.kern.get(pairKey(left, right)) ?? 0) * scale * 65536);
  let width = 0;
  let carried = 0;
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i] as number;
    if (g < 0) {
      width += size * 0.5;
      carried = 0;
      continue;
    }
    const known = hinted[g] ?? Number.NaN;
    const advance = Number.isNaN(known) ? Math.round((t.advances[g] as number) * scale) : known;
    const kern = kernOf(g, glyphs[i + 1]);
    const left = Math.floor(kern / 2);
    // Chromium sets each glyph on a whole pixel, so each glyph's advance is rounded.
    width += Math.round(advance + (carried + left) / 65536);
    carried = kern - left;
  }
  return width;
}
