// The lit citizen's sheet (#947), `?citizen3d=<page>`: the figure under the landing's sun and sky
// on a patch of grass, in the cabinet projection, at sizes from 40 px to 250 px. The pages are
// for looking at the figure without a run: the kits close up beside their 40 px selves and those
// enlarged four times, the poses, the facings and the crowd.

import type { Family } from "@idlin/sim";
import * as THREE from "three";
import type { Load } from "../citizen/figure.ts";
import { type Dress, type Gear, gearOf, lookOf } from "../citizen/look.ts";
import { FACINGS, type Facing, type Pose } from "../citizen/pose.ts";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { CabinetCamera } from "./camera.ts";
import { citizenMesh } from "./citizen.ts";
import { col, LOOK, painted, sunDirection, tint } from "./look.ts";

const W = 1920;
const H = 1080;
/** Pixels to a tile on every page: a figure `px` tall is `px / TILE` tiles. */
const TILE = 100;
const VIEW: View = { tile: TILE, ox: 0, oy: 0 };

/** A figure on a page: who, in what, how, and where its feet go on screen. */
interface Placed {
  readonly name: string;
  readonly gear: Gear;
  readonly pose: Pose;
  readonly facing: Facing;
  readonly load?: Load;
  readonly sx: number;
  readonly sy: number;
  readonly px: number;
}

/** The mixed kit's fifteen (content/kits/mixed.txt), as arms, coat level, family, base and rarity. */
const CROWD: readonly [string, number, number | null, Family, 0 | 1 | 2, Gear["grade"]][] = [
  ["joshyboy88", 58, 68, "blade", 2, "rare"],
  ["xXxKittyKatxXx", 6, null, "blade", 0, "common"],
  ["goofguy", 23, 15, "blade", 1, "rare"],
  ["pixel_pete", 6, null, "blade", 0, "rare"],
  ["moss_and_mud", 58, 68, "maul", 2, "unique"],
  ["Ravenclaw_Rae", 23, 30, "maul", 1, "rare"],
  ["dunkmaster3000", 6, null, "blade", 0, "common"],
  ["tinytoaster", 58, 60, "spear", 2, "magic"],
  ["quietkoala", 23, 18, "spear", 1, "rare"],
  ["LuckyLuka_", 23, null, "bow", 1, "magic"],
  ["brb_snacks", 6, null, "blade", 0, "common"],
  ["SirNapsAlot", 58, 68, "bow", 2, "magic"],
  ["frogsong_", 23, 33, "bow", 1, "rare"],
  ["zzz_jen", 58, 30, "spear", 1, "magic"],
  ["OatmilkOtis", 6, 12, "maul", 0, "magic"],
];

const kit = (name: string): Gear => {
  const k = CROWD.find((c) => c[0] === name);
  if (!k) throw new Error(`no kit for ${name}`);
  const [, arms, coat, family, base, grade] = k;
  return gearOf(arms, coat, family, grade === "common" ? null : { base, rarity: grade });
};

/** Five who between them wear every coat, every head and every family. */
const FIVE = ["xXxKittyKatxXx", "Ravenclaw_Rae", "frogsong_", "tinytoaster", "joshyboy88"];

/** A page's figures, and boxes of it copied larger: source x, y, w, h, then where and how much. */
interface Page {
  readonly figures: Placed[];
  readonly zoom: [number, number, number, number, number, number, number][];
}

function closePage(): Page {
  const figures: Placed[] = [];
  const zoom: Page["zoom"] = [];
  FIVE.forEach((name, i) => {
    const x = 190 + i * 384;
    figures.push({ name, gear: kit(name), pose: "stand", facing: "SE", sx: x, sy: 330, px: 250 });
    figures.push({
      name,
      gear: kit(name),
      pose: "stand",
      facing: "SE",
      sx: x - 80,
      sy: 450,
      px: 40,
    });
    figures.push({
      name,
      gear: kit(name),
      pose: "contact",
      facing: "S",
      sx: x - 25,
      sy: 450,
      px: 40,
    });
    // The two 40 px figures, enlarged four times below them.
    zoom.push([x - 125, 398, 90, 60, 6 + i * 384, 510, 4]);
  });
  return { figures, zoom };
}

function posesPage(): Page {
  const rows: [string, Pose[]][] = [
    [
      "joshyboy88",
      [
        "stand",
        "walk-l-contact",
        "walk-l-passing",
        "walk-r-contact",
        "walk-r-passing",
        "coil",
        "contact",
        "follow",
      ],
    ],
    ["moss_and_mud", ["stand", "lift", "top", "contact", "follow"]],
    ["tinytoaster", ["coil", "contact"]],
    ["frogsong_", ["draw", "loose"]],
    [
      "goofguy",
      ["carry-stand", "carry-l-contact", "carry-r-passing", "hit", "fall", "down", "rise", "kneel"],
    ],
  ];
  const figures: Placed[] = [];
  let row = 0;
  let col0 = 0;
  for (const [name, poses] of rows) {
    for (const pose of poses) {
      if (col0 >= 9) {
        row++;
        col0 = 0;
      }
      const facing: Facing = pose === "down" || pose === "fall" ? "SE" : "SE";
      figures.push({
        name,
        gear: kit(name),
        pose,
        facing,
        load: 3,
        sx: 110 + col0 * 210,
        sy: 230 + row * 300,
        px: 150,
      });
      col0++;
    }
  }
  return { figures, zoom: [] };
}

function facingsPage(): Page {
  const figures: Placed[] = [];
  ["OatmilkOtis", "zzz_jen", "SirNapsAlot"].forEach((name, r) => {
    FACINGS.forEach((facing, i) => {
      figures.push({
        name,
        gear: kit(name),
        pose: "stand",
        facing,
        sx: 130 + i * 230,
        sy: 220 + r * 320,
        px: 150,
      });
    });
  });
  return { figures, zoom: [] };
}

function crowdPage(): Page {
  const figures: Placed[] = [];
  CROWD.forEach(([name], i) => {
    const facing = (["SE", "S", "SW", "NE", "NW"] as const)[i % 5] as Facing;
    figures.push({
      name,
      gear: kit(name),
      pose: "stand",
      facing,
      sx: 120 + i * 60,
      sy: 160,
      px: 40,
    });
    figures.push({
      name,
      gear: kit(name),
      pose: i % 3 === 0 ? "contact" : i % 3 === 1 ? "walk-l-passing" : "stand",
      facing: "SE",
      sx: 120 + i * 60,
      sy: 240,
      px: 40,
    });
  });
  // The two rows of 40 px figures enlarged: twice, then half of them four times.
  return {
    figures,
    zoom: [
      [90, 100, 900, 160, 20, 300, 2],
      [90, 105, 450, 100, 20, 650, 4],
    ],
  };
}

const PAGES = {
  close: closePage,
  poses: posesPage,
  facings: facingsPage,
  crowd: crowdPage,
} as const;

declare global {
  interface Window {
    citizen3dSheet?: { pages: string[] };
  }
}

/** The tile point on the ground under a screen point. */
function ground(sx: number, sy: number): [number, number] {
  const y = (sy - VIEW.oy) / (DEPTH * VIEW.tile);
  return [(sx - VIEW.ox) / VIEW.tile + SHEAR * y, y];
}

function grass(): THREE.Mesh {
  const [x0, y0] = ground(-200, -100);
  const [x1, y1] = ground(W + 200, H + 100);
  const g = new THREE.PlaneGeometry(x1 - x0 + 40, y1 - y0 + 10, 1, 1);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (y0 + y1) / 2);
  const [a] = LOOK.ground.grass as [string, string];
  const m = new THREE.Mesh(tint(g, col(a)), painted());
  m.receiveShadow = true;
  return m;
}

export function runCitizen3dSheet(params: URLSearchParams, host: HTMLElement): void {
  window.citizen3dSheet = { pages: Object.keys(PAGES) };
  const name = (params.get("citizen3d") || "close") as keyof typeof PAGES;
  if ((name as string).startsWith("mock-")) {
    // Mockup C for #976, throwaway: its stills.
    void import("./mock-c-page.ts").then(({ runMockPage }) => runMockPage(name, host));
    return;
  }
  const make = PAGES[name];
  if (!make) {
    document.body.dataset.error = `no citizen3d page ${name}`;
    return;
  }
  try {
    const { figures, zoom } = make();
    const gl = document.createElement("canvas");
    gl.width = W;
    gl.height = H;
    const renderer = new THREE.WebGLRenderer({
      canvas: gl,
      preserveDrawingBuffer: true,
      antialias: true,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LOOK.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(col(LOOK.haze), 1);
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(LOOK.sun.color, LOOK.sun.intensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    const [cx, cy] = ground(W / 2, H / 2);
    const centre = new THREE.Vector3(cx, 0, cy);
    sun.position.copy(centre).addScaledVector(sunDirection(), 60);
    sun.target.position.copy(centre);
    const sh = sun.shadow.camera;
    [sh.left, sh.right, sh.top, sh.bottom, sh.near, sh.far] = [-25, 25, 25, -25, 1, 120];
    sh.updateProjectionMatrix();
    scene.add(sun, sun.target, new THREE.HemisphereLight(LOOK.sky, LOOK.bounce, LOOK.hemi));
    scene.add(grass());
    for (const f of figures) {
      const [x, y] = ground(f.sx, f.sy);
      const look = lookOf(f.name);
      const dress: Dress = { look, gear: f.gear };
      const m = citizenMesh({
        id: 0,
        x,
        y,
        z: 0,
        dress,
        pose: f.pose,
        facing: f.facing,
        load: f.load ?? 3,
      });
      m.position.set(x, 0, y);
      m.scale.setScalar(f.px / TILE);
      scene.add(m);
    }
    const camera = new CabinetCamera(W, H);
    camera.setView(VIEW, -200, 200);
    renderer.render(scene, camera);

    // The page: the render, and any enlargements below their figures, four times, unsmoothed.
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    host.append(out);
    const g = out.getContext("2d") as CanvasRenderingContext2D;
    g.drawImage(gl, 0, 0);
    g.imageSmoothingEnabled = false;
    for (const [x, y, w, h, dx, dy, k] of zoom) g.drawImage(gl, x, y, w, h, dx, dy, w * k, h * k);
    document.body.dataset.ready = "1";
  } catch (error) {
    document.body.dataset.error = String(error instanceof Error ? error.stack : error);
  }
}
