// A stand-in for the walking city on the 3D landing, from the M1 mockup (#945): built from the
// plan and heights in landing/city.ts, so it stands where the 2D city stands. Issue 5 of the
// #945 plan replaces this module. Tile x east and y south from the hull's north-west corner.

import { CITIES, type CitySize } from "@idlin/sim";
import * as THREE from "three";
import {
  BELLY_Z,
  bellyOf,
  craneOf,
  DECK_Z,
  engineHouse,
  PAD as FOOT_PAD,
  housesOf,
  legsOf,
  planOf,
  rampOf,
  roomsOf,
  stacksOf,
  towerOf,
} from "../landing/city.ts";
import type { Stand3 } from "./frame.ts";
import {
  at3,
  box,
  col,
  glowing,
  hash2,
  LOOK,
  merge,
  painted,
  rng,
  rod,
  smooth,
  tint,
} from "./look.ts";

/** A plan outline (tile x, y) pushed up from z0 to z1. */
function prism(
  outline: readonly (readonly [number, number])[],
  z0: number,
  z1: number,
  ox: number,
  oy: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x + ox, -(y + oy))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false });
  // The shape lies in x, y: turn it so its y runs south, and lift it to z0.
  g.rotateX(-Math.PI / 2);
  g.translate(0, z0, 0);
  return g;
}

export interface City3 {
  readonly group: THREE.Group;
  /** Where the lamps and furnaces inside light the rooms from. */
  readonly lights: readonly THREE.Vector3[];
}

export function cityOf(stand: Stand3): City3 {
  const size: CitySize = stand.size;
  const [CW, CH] = CITIES[size].hull;
  const ox = stand.landing.city.x;
  const oy = stand.landing.city.y;
  const P = (x: number, y: number, z: number): THREE.Vector3 => at3(ox + x, oy + y, z);
  const B = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
  ): THREE.BufferGeometry => box(ox + x0, z0, oy + y0, ox + x1, z1, oy + y1);
  const iron: THREE.BufferGeometry[] = [];
  const wood: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const lights: THREE.Vector3[] = [];
  const rnd = rng(945);

  // The belly from its keel to the rooms' floor, and the deck slab over the rooms.
  const FLOOR = 1.68;
  const CEIL = 3.74;
  const DEEP = 2.6;
  iron.push(tint(prism(bellyOf(size), BELLY_Z, FLOOR, ox, oy), col(LOOK.belly)));
  iron.push(tint(prism(planOf(size), CEIL, DECK_Z - 0.12, ox, oy), col(LOOK.iron)));
  wood.push(tint(prism(planOf(size), DECK_Z - 0.12, DECK_Z, ox, oy), col(LOOK.plankDeck)));
  // Planks in strakes of varied tone, and iron bands across every few tiles.
  for (let y = 3.05; y < CH - 0.2; y += 0.42)
    for (let x = 0.4; x < CW - 0.6; ) {
      const x1 = Math.min(
        CW - 0.5,
        x + 1.6 + hash2(Math.round(x * 10), Math.round(y * 10), 5) * 2.4,
      );
      const k = 0.82 + hash2(Math.round(x * 7), Math.round(y * 7), 9) * 0.3;
      wood.push(
        tint(
          B(x + 0.02, y + 0.03, DECK_Z, x1 - 0.02, y + 0.39, DECK_Z + 0.015),
          col(LOOK.plankDeck).multiplyScalar(k),
        ),
      );
      x = x1;
    }
  for (let x = 2; x < CW - 1; x += 4)
    iron.push(tint(B(x, 3.0, DECK_Z, x + 0.12, CH - 0.15, DECK_Z + 0.03), col(LOOK.ironDark)));
  // Crates and barrels at the two ends of the open deck.
  for (const [x0, x1] of [
    [0.5, 2.4],
    [CW - 3.2, CW - 1.0],
  ] as const)
    for (let k = 0; k < 5; k++) {
      const x = x0 + hash2(k, 3, Math.round(x0)) * (x1 - x0 - 0.6);
      const y = 3.2 + hash2(k, 5, Math.round(x0)) * (CH - 4);
      if (k % 2)
        wood.push(
          tint(
            new THREE.CylinderGeometry(0.22, 0.22, 0.5, 12).translate(
              ox + x,
              DECK_Z + 0.25,
              oy + y,
            ),
            col("#6e4a2c"),
          ),
        );
      else {
        const s = 0.35 + hash2(k, 7, 1) * 0.25;
        wood.push(tint(B(x, y, DECK_Z, x + s, y + s, DECK_Z + s), col("#8a6a42")));
      }
    }
  // The solid far half between floor and ceiling, behind the rooms; the rooms in front of it.
  iron.push(tint(B(0.3, 0.2, FLOOR, CW - 0.8, CH - DEEP, CEIL), col(LOOK.ironDark)));
  const rooms = roomsOf(size);
  wood.push(
    tint(B(0.3, CH - DEEP - 0.05, FLOOR, CW - 0.8, CH - DEEP + 0.05, CEIL), col(LOOK.roomWall)),
  );
  wood.push(
    tint(B(0.6, CH - DEEP, FLOOR - 0.02, CW - 0.9, CH - 0.05, FLOOR + 0.05), col(LOOK.plank)),
  );
  iron.push(tint(B(0.2, CH - DEEP, FLOOR, rooms[0]?.x0 ?? 1, CH, CEIL), col(LOOK.iron)));
  iron.push(
    tint(
      B(rooms[rooms.length - 1]?.x1 ?? CW - 1, CH - DEEP, FLOOR, CW - 0.7, CH, CEIL),
      col(LOOK.iron),
    ),
  );
  for (let i = 0; i + 1 < rooms.length; i++) {
    const a = rooms[i] as (typeof rooms)[number];
    const b = rooms[i + 1] as (typeof rooms)[number];
    iron.push(tint(B(a.x1, CH - DEEP, FLOOR, b.x0, CH, CEIL), col(LOOK.iron)));
  }
  // A strake of plate along the deck's edge.
  wood.push(tint(B(0.2, CH - 0.12, CEIL - 0.1, CW - 0.4, CH + 0.04, DECK_Z), col("#7a3a24")));
  for (const r of rooms) {
    const mx = (r.x0 + r.x1) / 2;
    if (r.kind === "engine" || r.kind === "forge") {
      // A furnace against the back wall, its mouth lit.
      iron.push(
        tint(
          B(mx - 0.8, CH - DEEP + 0.05, FLOOR, mx + 0.8, CH - DEEP + 1.0, FLOOR + 1.3),
          col("#26221f"),
        ),
      );
      glow.push(
        tint(
          B(mx - 0.45, CH - DEEP + 1.0, FLOOR + 0.25, mx + 0.45, CH - DEEP + 1.02, FLOOR + 0.8),
          LOOK.furnace,
        ),
      );
      lights.push(P(mx, CH - DEEP + 1.6, FLOOR + 0.8));
    } else {
      // Shelves and crates, and a hanging lamp.
      wood.push(
        tint(
          B(r.x0 + 0.3, CH - DEEP + 0.06, FLOOR, r.x1 - 0.3, CH - DEEP + 0.5, FLOOR + 1.5),
          col("#5e4430"),
        ),
      );
      for (let k = 0; k < 3; k++) {
        const cx = r.x0 + 0.6 + rnd() * (r.x1 - r.x0 - 1.4);
        wood.push(
          tint(
            B(cx, CH - 1.4, FLOOR, cx + 0.6, CH - 0.8, FLOOR + 0.5 + rnd() * 0.3),
            col("#7a5a3a"),
          ),
        );
      }
      const lamp = smooth(new THREE.IcosahedronGeometry(0.14, 2));
      lamp.translate(ox + mx, CEIL - 0.45, oy + CH - 1.3);
      glow.push(tint(lamp, LOOK.lamp));
      lights.push(P(mx, CH - 1.2, CEIL - 0.6));
    }
  }
  // Houses: storeys with windows on the faces toward the viewer, and roofs.
  for (const [hi, h] of housesOf(size).entries()) {
    const wallC = col(LOOK.wall[hi % LOOK.wall.length] as string);
    const roofC = col(LOOK.roof[(hi * 7) % LOOK.roof.length] as string);
    for (const s of h.storeys) {
      // Storeys are counted from the ground, the deck's height already in them.
      wood.push(tint(B(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1), wallC));
      const n = Math.max(1, Math.floor((s.x1 - s.x0) / 0.9));
      for (let k = 0; k < n; k++) {
        if (hash2(hi, k, Math.round(s.z0 * 10)) < 0.35) continue;
        const wx = s.x0 + ((k + 0.5) * (s.x1 - s.x0)) / n;
        const z = (s.z0 + s.z1) / 2;
        const g = B(wx - 0.14, s.y1, z - 0.2, wx + 0.14, s.y1 + 0.02, z + 0.15);
        if (hash2(hi, k, 3) < 0.7) glow.push(tint(g, LOOK.window));
        else iron.push(tint(g, col("#2a2420")));
      }
    }
    const top = h.storeys[h.storeys.length - 1] as (typeof h.storeys)[number];
    const z1 = top.z1;
    if (h.roofKind === "flat" || h.rise < 0.05) {
      iron.push(
        tint(B(top.x0 - 0.05, top.y0 - 0.05, z1, top.x1 + 0.05, top.y1 + 0.05, z1 + 0.12), roofC),
      );
    } else {
      // A gable running east to west.
      const shape = new THREE.Shape([
        new THREE.Vector2(top.y0 - 0.12, 0),
        new THREE.Vector2(top.y1 + 0.12, 0),
        new THREE.Vector2((top.y0 + top.y1) / 2, h.rise),
      ]);
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: top.x1 - top.x0 + 0.2,
        bevelEnabled: false,
      });
      g.rotateY(Math.PI / 2);
      g.translate(ox + top.x0 - 0.1, z1, oy);
      // The turn sent the shape's x north; put it back south.
      const p = g.getAttribute("position") as THREE.BufferAttribute;
      for (let v = 0; v < p.count; v++) p.setZ(v, 2 * oy - p.getZ(v));
      g.deleteAttribute("normal");
      const flipped = g.toNonIndexed();
      const q = flipped.getAttribute("position") as THREE.BufferAttribute;
      // The mirror turned the faces inside out: swap each triangle's last two corners.
      for (let v = 0; v < q.count; v += 3) {
        const [x, y, z] = [q.getX(v + 1), q.getY(v + 1), q.getZ(v + 1)];
        q.setXYZ(v + 1, q.getX(v + 2), q.getY(v + 2), q.getZ(v + 2));
        q.setXYZ(v + 2, x, y, z);
      }
      flipped.computeVertexNormals();
      wood.push(tint(flipped, roofC));
    }
  }
  // The engine house and its stacks, the tower, the crane.
  const eng = engineHouse(size);
  iron.push(tint(B(eng.x0, eng.y0, DECK_Z, eng.x1, eng.y1, eng.z1), col("#4a4440")));
  for (const st of stacksOf(size)) {
    iron.push(
      tint(rod(P(st.x, st.y, DECK_Z), P(st.x, st.y, st.top), st.r, st.r * 0.9, 14), col("#3a3634")),
    );
    iron.push(
      tint(
        rod(P(st.x, st.y, st.top - 0.4), P(st.x, st.y, st.top), st.r * 1.15, st.r * 1.15, 14),
        col(LOOK.brass),
      ),
    );
  }
  const tw = towerOf(size);
  iron.push(
    tint(rod(P(tw.x, tw.y, DECK_Z), P(tw.x, tw.y, 12.6), tw.r, tw.r * 0.85, 16), col("#6a5a4a")),
  );
  iron.push(
    tint(rod(P(tw.x, tw.y, 12.6), P(tw.x, tw.y, 13.2), tw.r * 1.1, tw.r * 1.1, 16), col(LOOK.iron)),
  );
  glow.push(
    tint(rod(P(tw.x, tw.y, 13.2), P(tw.x, tw.y, 13.75), tw.r * 0.7, tw.r * 0.7, 16), LOOK.lamp),
  );
  iron.push(
    tint(
      new THREE.ConeGeometry(tw.r * 1.05, 0.9, 16).translate(ox + tw.x, 14.2, oy + tw.y),
      col(LOOK.iron),
    ),
  );
  lights.push(P(tw.x, tw.y + 1.6, 13.4));
  for (let k = 0; k < 6; k++) {
    const z = DECK_Z + 1.2 + k * 1.25;
    const g = new THREE.BoxGeometry(0.2, 0.36, 0.05);
    g.translate(ox + tw.x + (k % 2 ? 0.02 : -0.02), z, oy + tw.y + tw.r * 0.95);
    glow.push(tint(g, LOOK.window));
  }
  const cr = craneOf(size);
  iron.push(
    tint(
      rod(
        P(cr.post[0], cr.post[1], DECK_Z),
        P(cr.post[0], cr.post[1], cr.post[2] + 1.6),
        0.22,
        0.18,
      ),
      col(LOOK.iron),
    ),
  );
  iron.push(
    tint(
      rod(
        P(cr.post[0], cr.post[1], cr.post[2] + 1.4),
        P(cr.tip[0], cr.tip[1], cr.tip[2]),
        0.12,
        0.08,
      ),
      col("#8a5a2a"),
    ),
  );
  iron.push(
    tint(
      rod(P(cr.tip[0], cr.tip[1], cr.tip[2]), P(cr.hook[0], cr.hook[1], cr.hook[2]), 0.02, 0.02, 4),
      col("#2a2a2a"),
    ),
  );
  // Rails along the deck's south edge.
  for (let x = 0.6; x < CW - 0.5; x += 1.0)
    iron.push(
      tint(
        rod(P(x, CH - 0.08, DECK_Z), P(x, CH - 0.08, DECK_Z + 0.55), 0.035, 0.035, 6),
        col(LOOK.ironDark),
      ),
    );
  iron.push(
    tint(
      rod(P(0.5, CH - 0.08, DECK_Z + 0.55), P(CW - 0.6, CH - 0.08, DECK_Z + 0.55), 0.04, 0.04, 6),
      col(LOOK.brass),
    ),
  );
  // The ramp, facing up.
  const ramp = rampOf(size, stand.landing.rampSide);
  if (ramp.length === 4) {
    const [a, b, c, d] = ramp.map(([x, y, z]) => P(x, y, z)) as [
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
    ];
    let g = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
    g.computeVertexNormals();
    if ((g.getAttribute("normal") as THREE.BufferAttribute).getY(0) < 0) {
      g = new THREE.BufferGeometry().setFromPoints([a, c, b, a, d, c]);
      g.computeVertexNormals();
    }
    wood.push(tint(g, col(LOOK.plank)));
    iron.push(tint(g.clone().translate(0, -0.12, 0), col(LOOK.ironDark)));
  }
  // The legs: thigh, shin, post and pad, a brass knee and a piston each.
  for (const l of legsOf(size)) {
    const hip = P(l.hip[0], l.hip[1], l.hip[2]);
    const knee = P(l.knee[0], l.knee[1], l.knee[2]);
    const ankle = P(l.ankle[0], l.ankle[1], l.ankle[2]);
    const foot = P(l.foot[0], l.foot[1], 0);
    const tone = col(l.near ? LOOK.iron : LOOK.ironDark);
    iron.push(tint(rod(hip, knee, l.wide * 0.55, l.wide * 0.42, 14), tone));
    iron.push(tint(rod(knee, ankle, 0.36, 0.28, 12), tone));
    iron.push(tint(rod(foot.clone().setY(0.25), ankle, 0.22, 0.22), col(LOOK.ironDark)));
    iron.push(
      tint(
        new THREE.SphereGeometry(0.5, 16, 12).translate(knee.x, knee.y, knee.z),
        col(LOOK.brass),
      ),
    );
    iron.push(
      tint(
        new THREE.CylinderGeometry(FOOT_PAD * 0.85, FOOT_PAD, 0.32, 16).translate(
          foot.x,
          0.12,
          foot.z,
        ),
        col("#2a2826"),
      ),
    );
    const pa = hip
      .clone()
      .lerp(knee, 0.15)
      .add(new THREE.Vector3(0, -0.25, 0.35));
    const pb = hip
      .clone()
      .lerp(knee, 0.8)
      .add(new THREE.Vector3(0, -0.25, 0.35));
    iron.push(tint(rod(pa, pb, 0.12, 0.12), col("#8a8a84")));
  }
  const group = new THREE.Group();
  for (const geoms of [iron, wood]) {
    const m = new THREE.Mesh(merge(geoms), painted());
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  group.add(new THREE.Mesh(merge(glow), glowing()));
  // Smoke from the stacks: soft puffs drifting east.
  const puffs: THREE.BufferGeometry[] = [];
  for (const [si, st] of stacksOf(size).entries())
    for (let k = 0; k < 9; k++) {
      const t = k / 9;
      const g = smooth(new THREE.IcosahedronGeometry(0.35 + t * 1.3, 4));
      const p = P(
        st.x + t * 6 + Math.sin(k + si) * 0.4,
        st.y - t * 1.2,
        st.top + 0.3 + t * 3.2 + Math.sin(k * 1.7) * 0.3,
      );
      g.translate(p.x, p.y, p.z);
      puffs.push(tint(g, col("#cfc6ba").multiplyScalar(1 - t * 0.15)));
    }
  group.add(new THREE.Mesh(merge(puffs), painted()));
  return { group, lights };
}
