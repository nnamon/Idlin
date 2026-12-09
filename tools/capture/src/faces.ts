// The face table the tests measure lettering with
// (packages/client/src/lookdev/face-widths.ts), made from the three IM Fell
// files the viewer loads and checked against headless Chromium, which the
// captures are drawn in. Both run in the capture container:
//
//   docker compose run --rm --entrypoint node capture tools/capture/src/faces.ts
//   docker compose run --rm --entrypoint node capture tools/capture/src/faces.ts --write
//
// The first checks the table: it compares the browser's measureText with
// faceWidth (packages/client/src/lookdev/faces.ts) for every chatter in the
// crowd files, every scripted citizen's name, the numbers 0 to 999 and the
// strings the corners letter (the shield's loss, the clock, the landing card),
// in each face at each size the viewer letters at, and exits 1 if any width is
// more than 1 px out. It needs Chromium, so it runs in the capture workflow
// rather than the gate.
//
// `--write` makes the table again; it is needed only if a font file or a
// lettering size changes. From each file it takes the units per em, the
// character map, the advances in font units, the `kern` pairs and the default
// ligatures (font.ts). Chromium hints the faces, so a glyph's advance on
// screen is a whole number of pixels that the font units don't give: it sets
// each glyph alone at each size, with kerning off, and keeps what
// measureText says.

import { readdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { parseCrowd } from "../../../packages/chat/src/crowd.ts";
import { faceWidth } from "../../../packages/client/src/lookdev/faces.ts";
import { usernameOf } from "../../../packages/client/src/lookdev/names.ts";
import { clockText, lossText } from "../../../packages/client/src/lookdev/stage.ts";
import type { Face } from "../../../packages/client/src/lookdev/surface.ts";
import { readFont } from "./font.ts";

/**
 * Tags at 20 and 24 px, numbers at 20, 24, 32 and 48 (tagSize and NUMBER in lookdev/stage.ts),
 * and the monster sheet's smaller labels at 14, 18 and 22 (c-monster-pages.ts).
 */
const SIZES = [14, 18, 20, 22, 24, 32, 48];
const FACES: Face[] = ["roman", "italic", "sc"];
const FAMILY: Record<Face, string> = { roman: "Fell", italic: "Fell Italic", sc: "Fell SC" };
const FILE: Record<Face, string> = {
  roman: "im-fell-english-roman.ttf",
  italic: "im-fell-english-italic.ttf",
  sc: "im-fell-english-sc.ttf",
};
const TOLERANCE = 1;

const root = new URL("../../../", import.meta.url);
const write = process.argv.includes("--write");
const bytes = new Map<Face, Buffer>();
for (const face of FACES)
  bytes.set(face, await readFile(new URL(`assets/fonts/${FILE[face]}`, root)));

/** Measures each face's strings at each size in headless Chromium: [face][size][string]. */
async function measureAll(strings: string[][], kerning: boolean): Promise<number[][][]> {
  const browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage();
  // The viewer's page is in English; the language picks the font's language features.
  await page.setContent('<!doctype html><html lang="en"><body><canvas></canvas></body></html>');
  const fonts = FACES.map((face) => ({
    family: FAMILY[face],
    data: (bytes.get(face) as Buffer).toString("base64"),
  }));
  const out = await page.evaluate(
    async ({ fonts, sizes, strings, kerning }) => {
      for (const { family, data } of fonts) {
        const font = new FontFace(
          family,
          Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
        );
        await font.load();
        document.fonts.add(font);
      }
      const canvas = document.querySelector("canvas") as HTMLCanvasElement;
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.fontKerning = kerning ? "auto" : "none";
      return fonts.map(({ family }, f) =>
        sizes.map((size) => {
          ctx.font = `${size}px "${family}"`;
          return (strings[f] as string[]).map((s) => ctx.measureText(s).width);
        }),
      );
    },
    { fonts, sizes: SIZES, strings, kerning },
  );
  await browser.close();
  return out;
}

const n36 = (n: number): string => (n < 0 ? `-${(-n).toString(36)}` : n.toString(36));

if (write) {
  const lines = [
    "// Made by tools/capture/src/faces.ts --write from assets/fonts/im-fell-english-*.ttf,",
    "// with the advances at each size measured in the capture container's Chromium.",
    "// Run that again rather than edit this. lookdev/faces.ts reads it.",
    "//",
    "// Per face, numbers in base 36 unless said: units per em; character:glyph;",
    "// advance by glyph in font units; advance by glyph in pixels at each size,",
    "// in decimal, with . for a glyph that can't be set alone; kerning pairs",
    "// left,right,units; ligatures glyphs>glyph, lookups in order split by |.",
    "",
    "export const FACE_TABLES = {",
  ];
  const fonts = FACES.map((face) => readFont(bytes.get(face) as Buffer, FILE[face]));
  // A string that sets each glyph alone: its character, or a ligature's characters.
  const glyphStrings = fonts.map((font) => {
    const chars = new Map<number, string>();
    for (const [cp, g] of [...font.cmap].sort((a, z) => a[0] - z[0]))
      if (!chars.has(g)) chars.set(g, String.fromCodePoint(cp));
    for (const lookup of font.ligatures)
      for (const [seq, out] of lookup) {
        const parts = seq.map((g) => chars.get(g));
        if (!chars.has(out) && parts.every((p) => p !== undefined)) chars.set(out, parts.join(""));
      }
    return chars;
  });
  const measured = await measureAll(
    glyphStrings.map((chars) => [...chars.values()]),
    false,
  );
  for (const [f, face] of FACES.entries()) {
    const font = fonts[f] as (typeof fonts)[number];
    if (font.skipped.length > 0)
      console.log(`${face}: features not read, so widths may be out: ${font.skipped.join(", ")}`);
    const glyphs = [...(glyphStrings[f] as Map<number, string>).keys()];
    lines.push(`  ${face}: {`, `    upm: ${font.upm},`);
    const cmap = [...font.cmap].map(([cp, g]) => `${n36(cp)}:${n36(g)}`).join(" ");
    lines.push(`    cmap: "${cmap}",`, `    advances: "${font.advances.map(n36).join(" ")}",`);
    lines.push("    hinted: {");
    for (const [s, size] of SIZES.entries()) {
      const px: string[] = font.advances.map(() => ".");
      for (const [i, g] of glyphs.entries()) px[g] = String(measured[f]?.[s]?.[i]);
      lines.push(`      ${size}: "${px.join(" ")}",`);
    }
    lines.push("    },");
    lines.push(`    kern: "${font.kern.map((p) => p.map(n36).join(",")).join(" ")}",`);
    const ligatures = font.ligatures
      .map((list) => list.map(([seq, out]) => `${seq.map(n36).join(",")}>${n36(out)}`).join(" "))
      .join("|");
    lines.push(`    ligatures: "${ligatures}",`, "  },");
    console.log(
      `${face}: ${font.cmap.size} characters, ${font.advances.length} glyphs (${glyphs.length} measured), ${font.kern.length} kerning pairs, ${font.ligatures.flat().length} ligatures`,
    );
  }
  lines.push("} as const;", "");
  await writeFile(new URL("packages/client/src/lookdev/face-widths.ts", root), lines.join("\n"));
  process.exit(0);
}

const names = new Set<string>();
const chatDir = new URL("content/chat/", root);
for (const file of (await readdir(chatDir)).filter((f) => f.endsWith(".txt")).sort())
  for (const c of parseCrowd(await readFile(new URL(file, chatDir), "utf8")).chatters)
    names.add(c.login);
for (let i = 0; i < 250; i++) names.add(usernameOf(i));
const numbers = Array.from({ length: 1000 }, (_, i) => String(i));
// What the corners letter besides names and numbers: the shield's loss, the
// clock, the landing card's head and lines, and the labels under the clock.
const corners = new Set<string>(["landing", "march", "lift-off", "shield"]);
corners.add("packs ×2").add("rares +40%");
for (let i = 0; i <= 999; i++) corners.add(lossText(i));
for (let s = 0; s < 600; s++) corners.add(clockText(s));
for (const size of ["Small", "Medium", "Large"])
  for (let low = 1; low <= 90; low += 7) corners.add(`${size} ${low}–${low + 45}`);
const strings = [...names, ...numbers, ...corners];
const measured = await measureAll(
  FACES.map(() => strings),
  true,
);

let worst = { gap: 0, face: "", size: 0, s: "", table: 0, browser: 0 };
let over = 0;
for (const [f, face] of FACES.entries())
  for (const [z, size] of SIZES.entries()) {
    let widest = 0;
    for (const [i, s] of strings.entries()) {
      const browser = measured[f]?.[z]?.[i] as number;
      const table = faceWidth(face, size, s);
      const gap = Math.abs(table - browser);
      widest = Math.max(widest, gap);
      if (gap > TOLERANCE) {
        over++;
        if (over <= 20)
          console.log(`  "${s}" ${face} ${size} px: table ${table}, browser ${browser}`);
      }
      if (gap > worst.gap) worst = { gap, face, size, s, table, browser };
    }
    console.log(`${face} at ${size} px: widest gap ${widest} px`);
  }
const checked = FACES.length * SIZES.length * strings.length;
console.log(
  `${checked} widths: ${names.size} names, ${numbers.length} numbers and ${corners.size} corner strings, in ${FACES.join(", ")}, at ${SIZES.join(", ")} px`,
);
console.log(
  worst.gap === 0
    ? "every width the same as the browser's"
    : `widest gap ${worst.gap} px: "${worst.s}" in ${worst.face} at ${worst.size} px, table ${worst.table}, browser ${worst.browser}`,
);
if (over > 0) {
  console.error(`${over} widths more than ${TOLERANCE} px out`);
  process.exit(1);
}
