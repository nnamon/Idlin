// Mockup hack for #543 (not for main): model sheets for a den, a pile of
// scrap and eight pines. Foot at the origin. A den is 384 units wide and a
// pile 330, drawn about 100 px and 60 px wide on the landing; a pine is up to
// 240 units tall, 36 px on the landing, two and a half tiles. Each has one
// hard-edged shadow and no stain under it.

import { type Shape, shape } from "./model.ts";

export const DEN_WIDE = 384;
export const PILE_WIDE = 330;
export const PINE_TALL = 240;

export const PLACE_PALETTE: Readonly<Record<string, number>> = {
  earth: 0xc4ab88,
  earthShade: 0xab9070,
  growth: 0xb3ca96,
  stone: 0xd3ccbc,
  stoneShade: 0xb5a896,
  shadow: 0x4a4038,
  paper: 0xf1e6cd,
  iron: 0xbab3a8,
  oxide: 0xd6ae98,
  brass: 0xe0c487,
  pine: 0xaac391,
  pineShade: 0x9cb686,
  trunk: 0x7a5c44,
  ink: 0x2f2621,
};

export const DEN: readonly Shape[] = [
  shape("shadow", "shadow", "shadow", "-150 0, 196 0, 246 16, 224 32, -96 30"),
  shape("mound", "fill", "earth", "-190 0!, -178 -60, -142 -128, -72 -178, 18 -196, 100 -172, 158 -112, 186 -46, 194 0!"),
  shape("shade", "fill", "earthShade", "158 -112, 186 -46, 194 0!, 84 0!, 124 -50, 146 -98"),
  shape("cap", "fill", "growth", "-142 -128, -72 -178, 18 -196, 100 -172, 146 -122, 96 -138, 40 -150, -20 -146, -84 -138"),
  shape("mouth", "spot", "ink", "-76 0!, -78 -62, -48 -110, 4 -122, 52 -106, 80 -62, 82 0!"),
  shape("eyeA", "flat", "paper", "c -40 -58 7 8"),
  shape("eyeB", "flat", "paper", "c -20 -60 7 8"),
  shape("eyeC", "flat", "paper", "c 14 -80 6 8"),
  shape("eyeD", "flat", "paper", "c 32 -80 6 8"),
  shape("eyeE", "flat", "paper", "c 28 -34 6 8"),
  shape("eyeF", "flat", "paper", "c 46 -36 6 8"),
  shape("rockA", "fill", "stone", "-136 2!, -134 -22, -110 -36, -84 -30, -72 -10, -70 2!"),
  shape("rockB", "fill", "stone", "86 2!, 90 -20, 112 -30, 134 -22, 140 2!"),
  shape("tuftA", "form", "ink", "-60 -150, -52 -172, -44 -152"),
  shape("tuftB", "form", "ink", "54 -158, 64 -180, 70 -160"),
];

/** A gear of `teeth` teeth round (cx, cy), as a path. */
function gear(cx: number, cy: number, r: number, teeth: number): string {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const out = i % 4 === 1 || i % 4 === 2;
    const rr = out ? r : r * 0.74;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}!`);
  }
  return pts.join(",");
}

export const PILE: readonly Shape[] = [
  shape("shadow", "shadow", "shadow", "-150 0, 176 0, 210 14, 190 26, -110 24"),
  shape("pipe", "fill", "iron", "-170 -120!, -152 -136!, -62 -60!, -80 -44!"),
  shape("plateBack", "fill", "iron", "-128 -10!, -106 -112!, 8 -134!, 24 -10!"),
  shape("plateFront", "fill", "oxide", "-22 -6!, 12 -150!, 114 -158!, 146 -6!"),
  shape("seam", "form", "ink", "4 -96, 126 -104"),
  shape("gear", "fill", "brass", gear(-44, -96, 40, 8)),
  shape("hub", "spot", "ink", "c -44 -96 11 10"),
  shape("rubble", "fill", "stone", "-156 0!, -138 -32, -84 -44, -14 -38, 56 -48, 122 -40, 164 -20, 170 0!"),
  shape("rubbleShade", "fill", "stoneShade", "122 -40, 164 -20, 170 0!, 70 0!, 110 -22"),
];

const pine = (crown: string, shade: string, trunk: string, wide: number): readonly Shape[] => [
  shape("shadow", "shadow", "shadow", `${-wide * 0.2} 0, ${wide * 0.7} -2, ${wide * 0.95} 10, ${wide * 0.3} 14`),
  shape("trunk", "fill", "trunk", trunk),
  shape("crown", "fill", "pine", crown),
  shape("shade", "fill", "pineShade", shade),
];

export const PINES: readonly (readonly Shape[])[] = [
  pine(
    "0 -236!, 26 -192, 8 -188!, 46 -146, 22 -142!, 60 -94, 32 -90!, 66 -42!, -66 -42!, -32 -90!, -60 -94, -22 -142!, -46 -146, -8 -188!, -26 -192",
    "0 -236!, 26 -192, 8 -188!, 46 -146, 22 -142!, 60 -94, 32 -90!, 66 -42!, 14 -42!, 20 -100, 10 -170",
    "-10 -46!, 10 -46!, 11 0!, -11 0!",
    66,
  ),
  pine(
    "0 -172!, 36 -126, 12 -122!, 62 -78, 32 -74!, 78 -30!, -78 -30!, -32 -74!, -62 -78, -12 -122!, -36 -126",
    "0 -172!, 36 -126, 12 -122!, 62 -78, 32 -74!, 78 -30!, 16 -30!, 20 -90",
    "-11 -34!, 11 -34!, 12 0!, -12 0!",
    78,
  ),
  pine(
    "20 -226!, 42 -184, 24 -180!, 56 -138, 32 -134!, 64 -86, 38 -82!, 68 -34!, -60 -34!, -32 -82!, -50 -88, -14 -136!, -30 -142, 6 -184!, -6 -188",
    "20 -226!, 42 -184, 24 -180!, 56 -138, 32 -134!, 64 -86, 38 -82!, 68 -34!, 16 -34!, 24 -100, 22 -170",
    "-6 -38!, 12 -38!, 8 0!, -14 0!",
    68,
  ),
  pine(
    "0 -136!, 26 -98, 8 -94!, 40 -56, 18 -52!, 48 -20!, -48 -20!, -18 -52!, -40 -56, -8 -94!, -26 -98",
    "0 -136!, 26 -98, 8 -94!, 40 -56, 18 -52!, 48 -20!, 8 -20!, 12 -72",
    "-8 -24!, 8 -24!, 9 0!, -9 0!",
    48,
  ),
  pine(
    "-26 -214!, -4 -176, -12 -172!, 2 -158, 22 -196!, 44 -154, 24 -150!, 58 -104, 34 -100!, 70 -46!, -72 -46!, -40 -100!, -62 -106, -36 -150!, -54 -156, -34 -172!, -48 -176",
    "22 -196!, 44 -154, 24 -150!, 58 -104, 34 -100!, 70 -46!, 18 -46!, 24 -110, 20 -160",
    "-14 -48!, 6 -48!, 8 0!, -16 0!",
    72,
  ),
  pine(
    "-8 -202!, 10 -198!, 8 -174, 36 -150, 14 -146!, 54 -100, 30 -96!, 64 -44!, -64 -44!, -30 -96!, -54 -100, -16 -146!, -36 -152, -10 -174",
    "10 -198!, 8 -174, 36 -150, 14 -146!, 54 -100, 30 -96!, 64 -44!, 14 -44!, 18 -110, 8 -170",
    "-10 -46!, 10 -46!, 11 0!, -11 0!",
    64,
  ),
  pine(
    "0 -240!, 18 -202, 4 -198!, 30 -162, 12 -158!, 38 -118, 18 -114!, 44 -72, 22 -68!, 48 -30!, -48 -30!, -22 -68!, -44 -72, -18 -114!, -38 -118, -12 -158!, -30 -162, -4 -198!, -18 -202",
    "0 -240!, 18 -202, 4 -198!, 30 -162, 12 -158!, 38 -118, 18 -114!, 44 -72, 22 -68!, 48 -30!, 10 -30!, 14 -100, 6 -190",
    "-8 -34!, 8 -34!, 9 0!, -9 0!",
    48,
  ),
  pine(
    "0 -192!, 34 -150, 14 -146!, 60 -102, 34 -98!, 72 -54!, -72 -54!, -34 -98!, -60 -102, -14 -146!, -34 -150",
    "0 -192!, 34 -150, 14 -146!, 60 -102, 34 -98!, 72 -54!, 16 -54!, 20 -110, 10 -160",
    "-11 -58!, 11 -58!, 12 0!, -12 0!",
    72,
  ),
];
