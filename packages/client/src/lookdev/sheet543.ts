// Mockup hack for #543 (not for main): the test sheet. Each drawing at 240 px
// and at landing size, in colour and in solid black. One page a second:
// 0 the citizen, 1 the hound and the brute, 2 the swarm, the den, the pile
// and the pines.

import { CITIZEN, CITIZEN_BOX, CITIZEN_TALL } from "./citizen543.ts";
import { citizenPalette, citizenShapes } from "./drawsheet543.ts";
import type { Draw } from "./draw.ts";
import { lookOf } from "./figure.ts";
import { drawPlaced, drawShapes, type Look, type Placed, type Pose, type Shape } from "./model.ts";
import {
  BRUTE,
  BRUTE_BOX,
  BRUTE_TALL,
  HOUND,
  HOUND_BOX,
  HOUND_SHOULDER,
  MITE,
  MITE_BOX,
  MITE_LONG,
  MONSTER_PALETTE,
  SWARM9,
} from "./monsters543.ts";
import { DEN, DEN_WIDE, PILE, PILE_WIDE, PINE_TALL, PINES, PLACE_PALETTE } from "./places543.ts";
import type { Scene } from "./scenes.ts";


const MON = (wake: number, black = false): Look => ({
  palette: MONSTER_PALETTE,
  wake,
  ring: wake >= 1.75 ? 1 : 0,
  black,
});
const PLACE = (black = false): Look => ({ palette: PLACE_PALETTE, black });

/** The nine mites as one drawing, `long` px a mite, feet of the middle row at (x, y). */
export function drawSwarm9(d: Draw, x: number, y: number, long: number, look: Look): void {
  const k = long / MITE_LONG / (d.zoom || 1);
  const bodies: Placed[] = [...SWARM9]
    .sort((a, b) => a[1] - b[1])
    .map(([mx, my, build, face]) => ({
      shapes: (MITE[build] as Pose).shapes,
      x: x + mx * long,
      y: y + my * long,
      k,
      face,
    }));
  drawPlaced(d, bodies, look, (long * MITE_BOX) / MITE_LONG);
}

const HOUND_POSES = ["stand", "stalk", "lunge"] as const;
const BRUTE_POSES = ["stand", "rear"] as const;

function monsterPage(d: Draw): void {
  label(d, "hound, 240 px box (120 at the shoulder), awake, colour and solid black", 960, 34, 22);
  const hx = [165, 480, 810, 1120, 1425, 1745];
  HOUND_POSES.forEach((name, i) => {
    drawShapes(d, HOUND[name].shapes, hx[i] as number, 280, 240, HOUND_BOX, 1, MON(2));
    label(d, name, hx[i] as number, 316);
    drawShapes(d, HOUND[name].shapes, hx[i + 3] as number, 280, 240, HOUND_BOX, 1, MON(2, true));
  });
  label(d, "brute, 240 px box (210 to the mane)", 470, 360, 20);
  const bx = [190, 560, 930, 1260];
  BRUTE_POSES.forEach((name, i) => {
    drawShapes(d, BRUTE[name].shapes, bx[i] as number, 690, 240, BRUTE_BOX, 1, MON(2));
    label(d, name, bx[i] as number, 724);
    drawShapes(d, BRUTE[name].shapes, bx[i + 2] as number, 690, 240, BRUTE_BOX, 1, MON(2, true));
  });
  // At landing size: a hound 17 px at the shoulder, a brute 59 px tall, at rest, alert and awake.
  label(d, "at landing size: at rest, alert, awake, then black", 1640, 470, 18);
  const hpx = (17 * HOUND_BOX) / HOUND_SHOULDER;
  const bpx = (59 * BRUTE_BOX) / BRUTE_TALL;
  [0, 1, 2].forEach((wake, r) => {
    HOUND_POSES.forEach((name, i) => {
      drawShapes(d, HOUND[name].shapes, 1440 + i * 70, 530 + r * 56, hpx, HOUND_BOX, 1, MON(wake));
    });
  });
  HOUND_POSES.forEach((name, i) => {
    drawShapes(d, HOUND[name].shapes, 1440 + i * 70, 700, hpx, HOUND_BOX, 1, MON(2, true));
  });
  [0, 1, 2, 3].forEach((wake, c) => {
    BRUTE_POSES.forEach((name, i) => {
      drawShapes(d, BRUTE[name].shapes, 140 + c * 230 + i * 100, 1010, bpx, BRUTE_BOX, 1, MON(Math.min(wake, 2), wake === 3));
    });
  });
  label(d, "brute at landing size: at rest, alert, awake, black", 470, 840, 18);
  // A pack and its brute at landing size, as a fight would have them.
  label(d, "a pack at landing size, with a citizen", 1400, 840, 18);
  const look = lookOf(5);
  const shapes = citizenShapes(CITIZEN.strike, 1, "blade");
  drawShapes(d, BRUTE.rear.shapes, 1260, 1000, bpx, BRUTE_BOX, -1, MON(2));
  drawShapes(d, HOUND.lunge.shapes, 1330, 960, hpx, HOUND_BOX, -1, MON(2));
  drawShapes(d, HOUND.stalk.shapes, 1420, 1030, hpx, HOUND_BOX, -1, MON(2));
  drawShapes(d, HOUND.stand.shapes, 1560, 950, hpx, HOUND_BOX, -1, MON(1));
  drawShapes(d, shapes, 1200, 990, (40 * CITIZEN_BOX) / CITIZEN_TALL, CITIZEN_BOX, 1, {
    palette: citizenPalette(look.cloak, look.hood),
  });
  drawSwarm9(d, 1740, 1000, 21, MON(2));
}

function placePage(d: Draw): void {
  label(d, "swarm of nine, 240 px tall: awake, at rest, black", 960, 34, 22);
  const long = 140;
  drawSwarm9(d, 330, 250, long, MON(2));
  drawSwarm9(d, 960, 250, long, MON(0));
  drawSwarm9(d, 1590, 250, long, MON(2, true));
  label(d, "den and pile, 240 px box, colour and black", 960, 400, 20);
  const denPx = 240;
  drawShapes(d, DEN, 260, 700, denPx, 240, 1, PLACE());
  drawShapes(d, DEN, 720, 700, denPx, 240, 1, PLACE(true));
  drawShapes(d, PILE, 1180, 700, denPx, 240, 1, PLACE());
  drawShapes(d, PILE, 1580, 700, denPx, 240, 1, PLACE(true));
  label(d, "at landing size: den 100 px wide, pile 60, swarm 21 px a mite, with a citizen", 960, 800, 18);
  drawShapes(d, DEN, 300, 960, (100 / DEN_WIDE) * 240, 240, 1, PLACE());
  drawShapes(d, DEN, 470, 960, (100 / DEN_WIDE) * 240, 240, 1, PLACE(true));
  drawShapes(d, PILE, 650, 960, (60 / PILE_WIDE) * 240, 240, 1, PLACE());
  drawShapes(d, PILE, 760, 960, (60 / PILE_WIDE) * 240, 240, 1, PLACE(true));
  drawSwarm9(d, 960, 960, 21, MON(2));
  drawSwarm9(d, 1110, 960, 21, MON(1));
  drawSwarm9(d, 1260, 960, 21, MON(0));
  drawSwarm9(d, 1410, 960, 21, MON(2, true));
  const look = lookOf(7);
  drawShapes(d, citizenShapes(CITIZEN.stand, 2, "blade"), 1560, 960, (40 * CITIZEN_BOX) / CITIZEN_TALL, CITIZEN_BOX, 1, {
    palette: citizenPalette(look.cloak, look.hood),
  });
}

function pinePage(d: Draw): void {
  label(d, "eight pines, 240 px box, colour and black", 960, 34, 22);
  PINES.forEach((shapes, i) => {
    drawShapes(d, shapes, 130 + i * 236, 300, 240, PINE_TALL, 1, PLACE());
    drawShapes(d, shapes, 130 + i * 236, 610, 240, PINE_TALL, 1, PLACE(true));
  });
  label(d, "at landing size, 36 px for the tallest: full ink, black, and at 40% ink on a wood's wash with citizens", 960, 700, 18);
  const k = (36 / PINE_TALL) * PINE_TALL;
  PINES.forEach((shapes, i) => {
    drawShapes(d, shapes, 200 + i * 40, 800, k, PINE_TALL, 1, PLACE());
    drawShapes(d, shapes, 600 + i * 40, 800, k, PINE_TALL, 1, PLACE(true));
  });
  // Beside citizens, on a wood's wash, at the 40% line the still's woods use.
  d.fill(d.box(1040, 740, 1500, 830), 0x98b47e, 0.46);
  PINES.forEach((shapes, i) => {
    drawShapes(d, shapes, 1070 + i * 40, 800, k * (0.82 + (i % 3) * 0.09), PINE_TALL, i % 2 ? 1 : -1, {
      palette: PLACE_PALETTE,
      line: 0.4,
    });
  });
  for (let i = 0; i < 3; i++) {
    const look = lookOf(10 + i);
    drawShapes(d, citizenShapes(CITIZEN[(["walk", "stand", "strike"] as const)[i] as "walk"], i, "blade"), 1110 + i * 120, 830, (40 * CITIZEN_BOX) / CITIZEN_TALL, CITIZEN_BOX, 1, {
      palette: citizenPalette(look.cloak, look.hood),
    });
  }
}

const POSES = ["stand", "walk", "coil", "strike"] as const;

function label(d: Draw, s: string, x: number, y: number, size = 18): void {
  d.text(s, x, y, { face: "italic", size, align: 0.5, alpha: 0.7 });
}

function citizenPage(d: Draw): void {
  label(d, "citizen, 240 px box (200 to the top of the head), colour and solid black", 960, 40, 22);
  const big = 240;
  POSES.forEach((name, i) => {
    const look = lookOf([3, 6, 9, 12][i] as number);
    const shapes = citizenShapes(CITIZEN[name], i, "blade");
    const pal = citizenPalette(look.cloak, look.hood);
    const x = 120 + i * 220;
    drawShapes(d, shapes, x, 330, big, CITIZEN_BOX, 1, { palette: pal });
    label(d, name, x, 370);
    drawShapes(d, shapes, x + 940, 330, big, CITIZEN_BOX, 1, { palette: pal, black: true });
  });
  label(d, "at landing size, 40 px to the top of the head: four poses by four hats, then tools and facing", 960, 440, 20);
  const small = (40 * CITIZEN_BOX) / CITIZEN_TALL;
  for (let h = 0; h < 4; h++)
    POSES.forEach((name, i) => {
      const look = lookOf(1 + h * 4 + i);
      const shapes = citizenShapes(CITIZEN[name], h, "blade");
      const pal = citizenPalette(look.cloak, look.hood);
      const x = 90 + (h * 4 + i) * 56;
      drawShapes(d, shapes, x, 540, small, CITIZEN_BOX, 1, { palette: pal });
      drawShapes(d, shapes, x + 940, 540, small, CITIZEN_BOX, 1, { palette: pal, black: true });
    });
  const tools = ["bow", "pot", "sling", "blade"];
  for (let i = 0; i < 16; i++) {
    const look = lookOf(20 + i);
    const shapes = citizenShapes(CITIZEN[POSES[i % 4] as (typeof POSES)[number]], i % 4, tools[Math.floor(i / 4)] as string);
    const pal = citizenPalette(look.cloak, look.hood);
    const x = 90 + i * 56;
    drawShapes(d, shapes, x, 650, small, CITIZEN_BOX, i % 2 ? -1 : 1, { palette: pal });
  }
  // On the ground washes a landing has.
  label(d, "on a wood's wash, on earth and on water", 1420, 600, 18);
  const grounds = [0x98b47e, 0x9c7b58, 0xa8c3c9];
  grounds.forEach((g, k) => {
    d.fill(d.box(1040 + k * 250, 615, 1260 + k * 250, 690), g, 0.45);
    for (let i = 0; i < 4; i++) {
      const look = lookOf(40 + k * 4 + i);
      const shapes = citizenShapes(CITIZEN[POSES[i] as (typeof POSES)[number]], i, "blade");
      drawShapes(d, shapes, 1070 + k * 250 + i * 50, 675, small, CITIZEN_BOX, 1, {
        palette: citizenPalette(look.cloak, look.hood),
      });
    }
  });
}

export function sheet543(): Scene {
  return {
    duration: 4,
    draw(d: Draw, t: number): void {
      const page = Math.floor(t);
      if (page === 0) citizenPage(d);
      else if (page === 1) monsterPage(d);
      else if (page === 2) placePage(d);
      else pinePage(d);
    },
  };
}

export type { Look };
