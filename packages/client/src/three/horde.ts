// The horde on the 3D landing (#952): the bodies the 2D frame draws (`horde` in
// landing/black.ts), as monsters for the instanced rig in monster.ts. A swarm, one drawing of
// four to six spiders in 2D, is laid as its spiders round its anchor; a body passed as striking
// the shield on this tick takes its contact pose (none yet: the sim resolves no shield blows).

import { swarmSize } from "../landing/black.ts";
import { hasFrame, type Pose as MPose } from "../lookdev/c-monster.ts";
import type { Horde3, Monster3 } from "./frame.ts";
import { col, hash2 } from "./look.ts";

/**
 * The horde's eyes: the bible's red-orange (art.md, section 3), and how strong over that colour,
 * which takes them past the bloom threshold so every eye facing the camera glows.
 */
export const HORDE_EYE = col("#ff6a2a");
export const HORDE_EYES = 4.5;

/** How far a swarm's spiders stand from its anchor, in citizens. */
const SWARM_REACH = 0.38;

/** The horde's bodies as monsters, `tall` tiles to a citizen, those in `striking` at the contact. */
export function hordeMonsters(
  horde: readonly Horde3[],
  tall: number,
  striking: ReadonlySet<number>,
): (Monster3 & { alpha: number })[] {
  const out: (Monster3 & { alpha: number })[] = [];
  for (const b of horde) {
    if (b.swarm === undefined) {
      const pose: MPose =
        striking.has(b.id) && hasFrame(b.family, "contact", b.facing) ? "contact" : b.pose;
      out.push({ ...b, pose });
      continue;
    }
    const n = swarmSize(b.swarm);
    const step = Number(b.pose.startsWith("walk") ? b.pose.slice(4) : 0) % 2;
    for (let k = 0; k < n; k++) {
      const turn = k * 2.39996 + hash2(b.id, k, 71) * 1.2;
      const r = tall * SWARM_REACH * Math.sqrt((k + 0.6) / n);
      const pose: MPose = b.pose.startsWith("walk") ? (`walk${(step + k) % 2}` as MPose) : b.pose;
      out.push({
        id: b.id * 8 + k,
        x: b.x + Math.cos(turn) * r,
        y: b.y + Math.sin(turn) * r * 0.7,
        z: 0,
        family: "fodder",
        pose,
        facing: b.facing,
        build: 0,
        alpha: b.alpha,
      });
    }
  }
  return out;
}
