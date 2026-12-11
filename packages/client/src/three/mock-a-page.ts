// Stills of mockup A for #976, throwaway: `?citizen3d=mock-three` (three-quarter view on the
// landing's ground), `mock-transit` (the game's bearing, walking, 15 aboard), `mock-sil` (the
// silhouette, full height and at 12.5 px a tile) and `mock-numbers` (the counts the brief asks for).

import type { Family } from "@idlin/sim";
import * as THREE from "three";
import { type Dress, type Gear, gearOf, lookOf } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { CabinetCamera } from "./camera.ts";
import { citizenMesh } from "./citizen.ts";
import { col, fbm, HAZE, LOOK, painted, sunDirection, tint } from "./look.ts";
import { type MockCity, mockCityA, TRANSIT_POSTS } from "./mock-a.ts";

const W = 1920;
const H = 1080;
const TRANSIT_TILE = 38;

/** crowd-15 with the mixed kit (as the lit citizen's sheet has it). */
const CROWD: readonly [string, number, number | null, Family, 0 | 1 | 2, "common" | "magic" | "rare" | "unique"][] = [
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

function gear(i: number): Gear {
  const [, arms, coat, family, base, grade] = CROWD[i] as (typeof CROWD)[number];
  return gearOf(arms, coat, family, grade === "common" ? null : { base, rarity: grade });
}

/** The transit citizen's height for a camera, by the bible's table (section 5, Sizes). */
function transitPx(tile: number): number {
  const cols: [number, number][] = [[17, 40], [23, 46], [31, 58], [47, 76], [66, 96], [100, 120]];
  if (tile <= 17) return 40;
  for (let i = 1; i < cols.length; i++) {
    const [a, pa] = cols[i - 1] as [number, number];
    const [b, pb] = cols[i] as [number, number];
    if (tile <= b) return pa + ((tile - a) / (b - a)) * (pb - pa);
  }
  return 120;
}

function renderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, antialias: true });
  r.setPixelRatio(1);
  r.setSize(W, H, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = LOOK.exposure;
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.setClearColor(col(LOOK.haze), 1);
  return r;
}

function lights(scene: THREE.Scene, centre: THREE.Vector3, r: number): void {
  const sun = new THREE.DirectionalLight(LOOK.sun.color, LOOK.sun.intensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  sun.position.copy(centre).addScaledVector(sunDirection(), 150);
  sun.target.position.copy(centre);
  const sh = sun.shadow.camera;
  [sh.left, sh.right, sh.top, sh.bottom, sh.near, sh.far] = [-r, r, r, -r, 150 - r - 30, 150 + r + 30];
  sh.updateProjectionMatrix();
  scene.add(sun, sun.target, new THREE.HemisphereLight(LOOK.sky, LOOK.bounce, LOOK.hemi));
}

/** A meadow: the landing's grass in two tones by noise, a little deeper in hollows. */
function meadow(cx: number, cz: number, size: number): THREE.Mesh {
  const n = 160;
  const g = new THREE.PlaneGeometry(size, size, n, n);
  g.rotateX(-Math.PI / 2);
  g.translate(cx, 0, cz);
  const [lo, hi] = LOOK.ground.grass as [string, string];
  const [dlo] = LOOK.ground.deep_grass as [string, string];
  const a = col(lo);
  const b = col(hi);
  const d = col(dlo);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const colours = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const f = fbm(x * 0.35, z * 0.35, 3);
    const deep = fbm(x * 0.08, z * 0.08, 9);
    c.copy(a).lerp(b, Math.max(0, Math.min(1, f * 1.4 - 0.2)));
    if (deep > 0.55) c.lerp(d, Math.min(1, (deep - 0.55) * 3));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  const out = tint(g, a);
  // tint gave one colour; lay the varied one over it, vertex by vertex (it is unindexed now).
  const p2 = out.getAttribute("position") as THREE.BufferAttribute;
  const c2 = out.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < p2.count; i++) {
    const x = p2.getX(i);
    const z = p2.getZ(i);
    const f = fbm(x * 0.35, z * 0.35, 3);
    const deep = fbm(x * 0.08, z * 0.08, 9);
    c.copy(a).lerp(b, Math.max(0, Math.min(1, f * 1.4 - 0.2)));
    if (deep > 0.55) c.lerp(d, Math.min(1, (deep - 0.55) * 3));
    c2.setXYZ(i, c.r, c.g, c.b);
  }
  void colours;
  const m = new THREE.Mesh(out, painted());
  m.receiveShadow = true;
  return m;
}

/** Every vertex of the city's meshes in world space (three's axes). */
function verts(city: MockCity): THREE.Vector3[] {
  city.group.updateMatrixWorld(true);
  const out: THREE.Vector3[] = [];
  for (const m of city.meshes) {
    const p = m.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 3) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return out;
}

/** The screen box of the city at a tile size, in tiles: x0, y0, x1, y1 (screen y down). */
function cabinetBox(vs: readonly THREE.Vector3[]): [number, number, number, number] {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const v of vs) {
    const sx = v.x - SHEAR * v.z;
    const sy = DEPTH * v.z - v.y;
    x0 = Math.min(x0, sx);
    x1 = Math.max(x1, sx);
    y0 = Math.min(y0, sy);
    y1 = Math.max(y1, sy);
  }
  return [x0, y0, x1, y1];
}

function addCityLights(scene: THREE.Scene, city: MockCity): void {
  for (const p of city.lights) {
    const l = new THREE.PointLight(col("#ffa050"), 3.5, 6, 1.6);
    l.position.copy(p);
    scene.add(l);
  }
}

function threeQuarter(gl: HTMLCanvasElement): void {
  const r = renderer(gl);
  const scene = new THREE.Scene();
  const city = mockCityA(0, 0, { ramp: "south" });
  scene.add(city.group);
  addCityLights(scene, city);
  const centre = new THREE.Vector3(13, 6, 4);
  lights(scene, centre, 32);
  scene.add(meadow(13, 4, 160));
  // The game's bearing is about 10° east of south; turned 35° to the west of it, 25° up.
  const bearing = Math.atan2(SHEAR, 1) - (35 * Math.PI) / 180;
  const el = (25 * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(bearing) * Math.cos(el), Math.sin(el), Math.cos(bearing) * Math.cos(el));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  cam.position.copy(centre).addScaledVector(dir, 200);
  cam.lookAt(centre);
  cam.updateMatrixWorld(true);
  // Fit the city's height to four fifths of the frame.
  const inv = cam.matrixWorldInverse;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const v of verts(city)) {
    const p = v.clone().applyMatrix4(inv);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const hgt = (y1 - y0) / 0.8;
  const wid = (hgt * W) / H;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  [cam.left, cam.right, cam.top, cam.bottom] = [mx - wid / 2, mx + wid / 2, my + hgt / 2, my - hgt / 2];
  cam.updateProjectionMatrix();
  HAZE.hazeCentre.value.set(13, 4);
  HAZE.hazeNear.value = 60;
  HAZE.hazeFar.value = 140;
  city.update(40);
  r.render(scene, cam);
}

function transit(gl: HTMLCanvasElement): void {
  const r = renderer(gl);
  const scene = new THREE.Scene();
  const city = mockCityA(0, 0, { walking: true });
  scene.add(city.group);
  addCityLights(scene, city);
  const tile = TRANSIT_TILE;
  const [x0, y0, x1, y1] = cabinetBox(verts(city));
  const view: View = { tile, ox: W / 2 - ((x0 + x1) / 2) * tile, oy: H / 2 - ((y0 + y1) / 2) * tile };
  const centre = new THREE.Vector3(13, 4, 4);
  lights(scene, centre, 34);
  scene.add(meadow(13, 4, 200));
  // A few clumps of tall grass and flowers so the meadow reads as ground under a moving city.
  const px = transitPx(tile);
  const tall = px / tile;
  for (const [i, [x, y, z]] of TRANSIT_POSTS.entries()) {
    const name = (CROWD[i] as (typeof CROWD)[number])[0];
    const dress: Dress = { look: lookOf(name), gear: gear(i) };
    const facings: Facing[] = ["SE", "S", "SW", "SE", "S", "SW", "SE", "S"];
    const poses: Pose[] = ["stand", "walk-l-passing", "stand", "carry-stand", "stand", "walk-r-contact", "stand", "stand"];
    const m = citizenMesh({ id: i, x, y, z: z + 1, dress, pose: poses[i % poses.length] as Pose, facing: facings[i % facings.length] as Facing, load: 3 });
    m.position.set(x, z + 1, y);
    m.scale.setScalar(tall);
    scene.add(m);
  }
  HAZE.hazeCentre.value.set(13, 4);
  HAZE.hazeNear.value = 40;
  HAZE.hazeFar.value = 90;
  city.update(60);
  const cam = new CabinetCamera(W, H);
  cam.setView(view, -400, 400);
  r.render(scene, cam);
  (window as unknown as { mockNumbers?: Record<string, number> }).mockNumbers = { tile, px, boxW: x1 - x0, boxH: y1 - y0 };
}

function silhouette(gl: HTMLCanvasElement, out: CanvasRenderingContext2D): void {
  const r = renderer(gl);
  r.shadowMap.enabled = false;
  r.autoClear = false;
  const scene = new THREE.Scene();
  const city = mockCityA(0, 0, { ramp: "south" });
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (const m of city.meshes) m.material = black;
  city.group.children.filter((c) => !city.meshes.includes(c as THREE.Mesh) && !(c instanceof THREE.Group)).forEach((c) => {
    c.visible = false;
  });
  scene.add(city.group);
  const [x0, y0, x1, y1] = cabinetBox(verts(city));
  const margin = 70;
  const big = (H - 2 * margin) / (y1 - y0);
  const small = 12.5;
  const bigView: View = { tile: big, ox: 80 - x0 * big, oy: margin - y0 * big };
  const sx = 80 + (x1 - x0) * big + 140;
  const smallView: View = { tile: small, ox: sx - x0 * small, oy: H - margin - y1 * small };
  r.clear();
  const cam = new CabinetCamera(W, H);
  for (const v of [bigView, smallView]) {
    cam.setView(v, -400, 400);
    r.render(scene, cam);
  }
  out.drawImage(gl, 0, 0);
  // The ground line, under the nearest feet.
  out.fillStyle = "#000";
  out.fillRect(30, bigView.oy + y1 * big - 1, sx - 100, 3);
  out.fillRect(sx - 30, smallView.oy + y1 * small - 1, (x1 - x0) * small + 60, 2);
}

function numbers(out: CanvasRenderingContext2D): void {
  const parked = mockCityA(0, 0, { ramp: "south" });
  const walking = mockCityA(0, 0, { walking: true });
  const [x0, y0, x1, y1] = cabinetBox(verts(walking));
  out.fillStyle = "#f4efe4";
  out.fillRect(0, 0, W, H);
  out.fillStyle = "#111";
  out.font = "32px monospace";
  const lines = [
    `parked triangles: ${Math.round(parked.stats.triangles)}`,
    `walking triangles: ${Math.round(walking.stats.triangles)}`,
    `pile (z<=14) rows north of hull: ${parked.stats.pileRows.toFixed(2)}`,
    `lantern (to cap) rows north of hull: ${parked.stats.lanternRows.toFixed(2)}`,
    `everything incl. mast/derrick rows north: ${parked.stats.thinRows.toFixed(2)}`,
    `transit px/tile: ${TRANSIT_TILE}, citizen px: ${transitPx(TRANSIT_TILE).toFixed(1)}`,
    `transit box tiles: ${(x1 - x0).toFixed(2)} x ${(y1 - y0).toFixed(2)} -> ${((x1 - x0) * TRANSIT_TILE).toFixed(0)} x ${((y1 - y0) * TRANSIT_TILE).toFixed(0)} px`,
  ];
  lines.forEach((l, i) => out.fillText(l, 80, 120 + i * 60));
}

export function runMockPage(name: string, host: HTMLElement): void {
  try {
    const gl = document.createElement("canvas");
    gl.width = W;
    gl.height = H;
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    host.append(out);
    const g = out.getContext("2d") as CanvasRenderingContext2D;
    if (name === "mock-three") {
      threeQuarter(gl);
      g.drawImage(gl, 0, 0);
    } else if (name === "mock-transit") {
      transit(gl);
      g.drawImage(gl, 0, 0);
    } else if (name === "mock-sil") silhouette(gl, g);
    else numbers(g);
    document.body.dataset.ready = "1";
  } catch (error) {
    document.body.dataset.error = String(error instanceof Error ? error.stack : error);
  }
}
