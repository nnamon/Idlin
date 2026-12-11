// Stills of mockup C for #976, throwaway: `?citizen3d=mock-three` (three-quarter view on the
// landing's ground), `mock-transit` (the game's bearing, walking, 15 aboard), `mock-sil` (the
// silhouette, full height and at 12.5 px a tile), `mock-front` (parked on the bearing, close, for
// looking into the cut) and `mock-numbers` (the counts the brief asks for).

import type { Family } from "@idlin/sim";
import * as THREE from "three";
import { type Dress, type Gear, gearOf, lookOf } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { CabinetCamera } from "./camera.ts";
import { citizenMesh } from "./citizen.ts";
import { col, fbm, HAZE, hash2, LOOK, painted, smooth, sunDirection, tint } from "./look.ts";
import { type MockCity, mockCityC, TRANSIT_POSTS, WALK_DZ } from "./mock-c.ts";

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
  [sh.left, sh.right, sh.top, sh.bottom, sh.near, sh.far] = [-r, r, r, -r, 150 - r - 40, 150 + r + 40];
  sh.updateProjectionMatrix();
  scene.add(sun, sun.target, new THREE.HemisphereLight(LOOK.sky, LOOK.bounce, LOOK.hemi));
}

/** A meadow: the landing's grass in two tones by noise, a little deeper in hollows. */
function meadow(cx: number, cz: number, size: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(size, size, 160, 160);
  g.rotateX(-Math.PI / 2);
  g.translate(cx, 0, cz);
  const [lo, hi] = LOOK.ground.grass as [string, string];
  const [dlo] = LOOK.ground.deep_grass as [string, string];
  const a = col(lo);
  const b = col(hi);
  const d = col(dlo);
  const out = tint(g, a);
  const p2 = out.getAttribute("position") as THREE.BufferAttribute;
  const c2 = out.getAttribute("color") as THREE.BufferAttribute;
  const c = new THREE.Color();
  for (let i = 0; i < p2.count; i++) {
    const x = p2.getX(i);
    const z = p2.getZ(i);
    const f = fbm(x * 0.35, z * 0.35, 3);
    const deep = fbm(x * 0.08, z * 0.08, 9);
    c.copy(a).lerp(b, Math.max(0, Math.min(1, f * 1.4 - 0.2)));
    if (deep > 0.55) c.lerp(d, Math.min(1, (deep - 0.55) * 3));
    c2.setXYZ(i, c.r, c.g, c.b);
  }
  const m = new THREE.Mesh(out, painted());
  m.receiveShadow = true;
  return m;
}

/** A broadleaf tree in the landing's colours: a trunk and a crown of a few balls. */
function tree(x: number, y: number, size: number, seed: number): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.16 * size, 0.24 * size, 1.6 * size, 10);
  trunk.translate(x, 0.8 * size, y);
  parts.push(tint(trunk, col(LOOK.trunk)));
  const leaf = LOOK.leaf;
  for (let j = 0; j < 4; j++) {
    const r = (0.85 + hash2(seed, j, 1) * 0.4) * size;
    const g = new THREE.IcosahedronGeometry(r, 2);
    g.translate(x + (hash2(seed, j, 2) - 0.5) * 1.1 * size, (1.9 + hash2(seed, j, 3) * 0.9) * size, y + (hash2(seed, j, 4) - 0.5) * 1.0 * size);
    parts.push(tint(smooth(g), col(leaf[(seed + j) % leaf.length] as string)));
  }
  const n = parts.reduce((s, p) => s + (p.getAttribute("position") as THREE.BufferAttribute).count, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const colr = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const k = (p.getAttribute("position") as THREE.BufferAttribute).count;
    pos.set((p.getAttribute("position") as THREE.BufferAttribute).array as Float32Array, o * 3);
    nor.set((p.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array, o * 3);
    colr.set((p.getAttribute("color") as THREE.BufferAttribute).array as Float32Array, o * 3);
    o += k;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  const m = new THREE.Mesh(geo, painted());
  m.castShadow = true;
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

/** The screen box of the city on the bearing, in tiles: x0, y0, x1, y1 (screen y down). */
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

/** The city's lamps as point lights riding in its body. */
function addCityLights(city: MockCity): void {
  for (const p of city.lights) {
    const l = new THREE.PointLight(col("#ffa050"), 3.5, 6, 1.6);
    l.position.copy(p);
    city.body.add(l);
  }
}

function threeQuarter(gl: HTMLCanvasElement): void {
  const r = renderer(gl);
  const scene = new THREE.Scene();
  const city = mockCityC(0, 0, { ramp: "east" });
  scene.add(city.group);
  addCityLights(city);
  const centre = new THREE.Vector3(13, 6, 4);
  lights(scene, centre, 34);
  scene.add(meadow(13, 4, 180));
  // The game's bearing is about 10° east of south; turned 35° to the west of it, 25° up.
  const bearing = Math.atan2(SHEAR, 1) - (35 * Math.PI) / 180;
  const el = (25 * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(bearing) * Math.cos(el), Math.sin(el), Math.cos(bearing) * Math.cos(el));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  cam.position.copy(centre).addScaledVector(dir, 200);
  cam.lookAt(centre);
  cam.updateMatrixWorld(true);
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

/** The parked city on the bearing, close: for looking into the cut while building. */
function front(gl: HTMLCanvasElement, walking: boolean): void {
  const r = renderer(gl);
  const scene = new THREE.Scene();
  const city = mockCityC(0, 0, walking ? { walking: true } : { ramp: "east" });
  scene.add(city.group);
  addCityLights(city);
  lights(scene, new THREE.Vector3(13, 4, 4), 34);
  scene.add(meadow(13, 4, 200));
  const [x0, y0, x1, y1] = cabinetBox(verts(city));
  const tile = Math.min((H - 40) / (y1 - y0), (W - 40) / (x1 - x0));
  const view: View = { tile, ox: W / 2 - ((x0 + x1) / 2) * tile, oy: H / 2 - ((y0 + y1) / 2) * tile };
  HAZE.hazeCentre.value.set(13, 4);
  HAZE.hazeNear.value = 40;
  HAZE.hazeFar.value = 90;
  city.update(60);
  const cam = new CabinetCamera(W, H);
  cam.setView(view, -400, 400);
  r.render(scene, cam);
}

function transit(gl: HTMLCanvasElement): void {
  const r = renderer(gl);
  const scene = new THREE.Scene();
  const city = mockCityC(0, 0, { walking: true });
  scene.add(city.group);
  addCityLights(city);
  const tile = TRANSIT_TILE;
  const [x0, y0, x1, y1] = cabinetBox(verts(city));
  // The feet and the lantern's cap in frame; the mast over the cap may run off the top.
  const capY = DEPTH * 4 - (17 + WALK_DZ);
  const top = Math.max(y0, capY - 1.2);
  const view: View = { tile, ox: W / 2 - ((x0 + x1) / 2) * tile, oy: H / 2 - ((top + y1) / 2) * tile };
  const centre = new THREE.Vector3(13, 4, 4);
  lights(scene, centre, 40);
  scene.add(meadow(13, 4, 220));
  // Trees passing under the walking drum, and a few beside it.
  for (const [i, [x, y, s]] of ([[9.5, 1.5, 1.1], [16.8, 3.0, 1.0], [12.6, -1.5, 1.2], [-3.5, 9.5, 1.0], [30.5, 6.0, 1.15], [27.5, -6.5, 1.0], [-1.5, -8.0, 1.1]] as const).entries()) scene.add(tree(x, y, s, i));
  const px = transitPx(tile);
  const tall = px / tile;
  const facings: Facing[] = ["SE", "S", "SW", "SE", "S", "SW", "SE", "S"];
  const poses: Pose[] = ["stand", "walk-l-passing", "stand", "carry-stand", "stand", "walk-r-contact", "stand", "stand"];
  for (const [i, [x, y, z]] of TRANSIT_POSTS.entries()) {
    const name = (CROWD[i] as (typeof CROWD)[number])[0];
    const dress: Dress = { look: lookOf(name), gear: gear(i) };
    const m = citizenMesh({ id: i, x, y, z: z + WALK_DZ, dress, pose: poses[i % poses.length] as Pose, facing: facings[i % facings.length] as Facing, load: 3 });
    m.position.set(x, z + WALK_DZ, y);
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
  const city = mockCityC(0, 0, { ramp: "east" });
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (const m of city.meshes) m.material = black;
  city.group.traverse((c) => {
    if (c instanceof THREE.Mesh && !city.meshes.includes(c)) c.visible = false;
  });
  scene.add(city.group);
  const [x0, y0, x1, y1] = cabinetBox(verts(city));
  const margin = 70;
  const big = (H - 2 * margin) / (y1 - y0);
  const small = 12.5;
  // The full-height copy on the left; the 12.5 px copy in the clear sky at the top right, over
  // its own ground line, since the two side by side are wider than the frame.
  const bigView: View = { tile: big, ox: 40 - x0 * big, oy: margin - y0 * big };
  const sx = W - 50 - (x1 - x0) * small;
  const smallView: View = { tile: small, ox: sx - x0 * small, oy: 50 - y0 * small };
  r.clear();
  const cam = new CabinetCamera(W, H);
  for (const v of [bigView, smallView]) {
    cam.setView(v, -400, 400);
    r.render(scene, cam);
  }
  out.drawImage(gl, 0, 0);
  out.fillStyle = "#000";
  out.fillRect(10, bigView.oy + y1 * big - 1, (x1 - x0) * big + 60, 3);
  out.fillRect(sx - 30, smallView.oy + y1 * small - 1, (x1 - x0) * small + 60, 2);
}

function numbers(out: CanvasRenderingContext2D): void {
  const parked = mockCityC(0, 0, { ramp: "east" });
  const walking = mockCityC(0, 0, { walking: true });
  const [x0, y0, x1, y1] = cabinetBox(verts(walking));
  const [px0, py0, px1, py1] = cabinetBox(verts(parked));
  out.fillStyle = "#f4efe4";
  out.fillRect(0, 0, W, H);
  out.fillStyle = "#111";
  out.font = "30px monospace";
  const lines = [
    `parked triangles: ${Math.round(parked.stats.triangles)}`,
    `walking triangles: ${Math.round(walking.stats.triangles)}`,
    `pile (z<=14) rows north of hull: ${parked.stats.pileRows.toFixed(2)}`,
    `lantern (to cap) rows north of hull: ${parked.stats.lanternRows.toFixed(2)}`,
    `everything incl. mast rows north: ${parked.stats.thinRows.toFixed(2)}`,
    `legs (parked) rows north: ${parked.stats.legRows.toFixed(2)}`,
    `transit px/tile: ${TRANSIT_TILE}, citizen px: ${transitPx(TRANSIT_TILE).toFixed(1)}`,
    `walking box tiles: ${(x1 - x0).toFixed(2)} x ${(y1 - y0).toFixed(2)} -> ${((x1 - x0) * TRANSIT_TILE).toFixed(0)} x ${((y1 - y0) * TRANSIT_TILE).toFixed(0)} px`,
    `parked box tiles: ${(px1 - px0).toFixed(2)} x ${(py1 - py0).toFixed(2)}`,
  ];
  lines.forEach((l, i) => out.fillText(l, 80, 120 + i * 56));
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
    } else if (name === "mock-front" || name === "mock-walk") {
      front(gl, name === "mock-walk");
      g.drawImage(gl, 0, 0);
    } else if (name === "mock-sil") silhouette(gl, g);
    else numbers(g);
    document.body.dataset.ready = "1";
  } catch (error) {
    document.body.dataset.error = String(error instanceof Error ? error.stack : error);
  }
}
