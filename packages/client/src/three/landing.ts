// The landing as a lit three.js scene (#946), drawn when the viewer is opened with `?3d`. It is
// handed each frame by the live landing (landing/live.ts) and draws into its own canvas, which
// the landing then puts down as its ground and letters over: plates, numbers, den labels and
// the corners stay the 2D code's. The camera is the landing's own cabinet projection, so every
// figure stands on the pixel the 2D frame would put it on.
//
// What holds still for a landing (the ground, the water, the country, the city, the shield's
// foot) is built once when the landing changes; the figures and the blows are laid again every
// frame. From the sighting (#952) the dusk comes over the ground tile by tile (night.ts), the
// lamps come up, the horde stands on the held land and the shield stands round the yard from the
// march to the break (shield.ts). In transit (#953) the night the city lifted off in stays over
// the land and lifts as the city walks on.

import { CITIES } from "@idlin/sim";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { isBlow } from "../citizen/pose.ts";
import { legsOf, walkingLeg } from "../landing/city.ts";
import { PAD } from "../landing/ground.ts";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { blowsOf, pushesOf } from "./blows.ts";
import { along, CabinetCamera } from "./camera.ts";
import { citizenMesh, coveredMaterial, feetZ } from "./citizen.ts";
import { type City3, cityOf } from "./city.ts";
import { SMOKE_LIGHT } from "./city-sky.ts";
import { countryOf, placesOf } from "./country.ts";
import type { Citizen3, Frame3, Renderer3, Stand3, Transit3 } from "./frame.ts";
import { type Field, fieldOf, groundMesh, groundZ, WATER_LEVEL, waterMesh } from "./ground.ts";
import { hordeMonsters } from "./horde.ts";
import { at3, col, HAZE, LOOK, merge, NIGHT, painted, sunDirection, tint } from "./look.ts";
import { Monsters } from "./monster.ts";
import {
  DuskMap,
  dayLight,
  duskEverywhere,
  evening,
  hazeDusk,
  LAMP_EVENING,
  lampGain,
} from "./night.ts";
import { footOf, type Hit, riseAt, Shield3D } from "./shield.ts";
import { aboardAt, ladderPlace, MOCK, MOCK_VIEW, TRANSIT_PLACES } from "./mock-b.ts";
import { lampsIn, TransitLand3 } from "./transit.ts";

/** #976 mockup B: where a citizen is drawn instead of where the frame has it, or null. */
type Place = (c: Citizen3, i: number) => readonly [number, number, number] | null;

/** Every solid mesh under an object, its world matrix current; not the smoke or the flag. */
function eachSolid(g: THREE.Object3D, f: (m: THREE.Mesh) => void): void {
  g.updateMatrixWorld(true);
  g.traverse((n) => {
    if (!(n instanceof THREE.Mesh) || !n.visible) return;
    for (let o: THREE.Object3D | null = n; o; o = o.parent) if (o.userData.smoke) return;
    f(n);
  });
}

/** What an object covers on the cabinet projection, in tiles: [x0, x1, y0, y1] of the screen. */
function screenBounds(g: THREE.Object3D): [number, number, number, number] {
  const b: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
  const p = new THREE.Vector3();
  eachSolid(g, (m) => {
    const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      const sx = p.x - SHEAR * p.z;
      const sy = DEPTH * p.z - p.y;
      b[0] = Math.min(b[0], sx);
      b[1] = Math.max(b[1], sx);
      b[2] = Math.min(b[2], sy);
      b[3] = Math.max(b[3], sy);
    }
  });
  return b;
}

/** A citizen's height in transit for a camera's px a tile (art.md, section 5). */
function transitHeight(tile: number): number {
  const cols: [number, number][] = [
    [17, 40],
    [23, 46],
    [31, 58],
    [47, 76],
    [66, 96],
    [100, 120],
  ];
  if (tile <= 17) return 40;
  for (let i = 1; i < cols.length; i++) {
    const [a, pa] = cols[i - 1] as [number, number];
    const [b, pb] = cols[i] as [number, number];
    if (tile <= b) return pa + ((pb - pa) * (tile - a)) / (b - a);
  }
  return 120;
}

/**
 * How many rows of ground north of the hull the parked city covers on the game's bearing: the
 * pile (the load to 14), the thin things over it, and the lantern, with the lantern's columns.
 */
function rowsNorth(city: City3, hx: number, hy: number): string {
  let pile = 0;
  let thin = 0;
  let lamp = 0;
  let lx0 = Infinity;
  let lx1 = -Infinity;
  const p = new THREE.Vector3();
  eachSolid(city.body, (m) => {
    const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      const x = p.x - hx;
      const y = p.z - hy;
      const z = p.y;
      const rows = -(y - z / DEPTH);
      if (x > 25 && z > 13) {
        lamp = Math.max(lamp, rows);
        if (rows > 0) {
          const xg = x - (SHEAR * z) / DEPTH;
          lx0 = Math.min(lx0, xg);
          lx1 = Math.max(lx1, xg);
        }
      } else if (z <= 14.05) pile = Math.max(pile, rows);
      else thin = Math.max(thin, rows);
    }
  });
  return `rows north: pile ${pile.toFixed(1)}, thin parts ${thin.toFixed(1)}, lantern ${lamp.toFixed(1)} over ground x ${lx0.toFixed(1)} to ${lx1.toFixed(1)}`;
}

/** Tiles of plain country laid under the field each way, so a wide camera never shows past it. */
const FAR = 200;

/**
 * The plain country round the field: a flat frame in its mean colour at the height of the field's
 * edge, reaching a tile under it so no gap shows between them. From the sighting it turns to dusk
 * with the country at its edge.
 */
function farGround(f: Field): THREE.Mesh {
  const [lo, hi] = LOOK.ground.country as [string, string];
  const c = col(lo).lerp(col(hi), 0.4);
  const grey = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  c.lerp(new THREE.Color(grey, grey, grey), 0.3);
  const [x0, y0, x1, y1] = [f.x0 + 1, f.y0 + 1, f.x0 + f.w - 1, f.y0 + f.h - 1];
  const sheet = (ax: number, ay: number, bx: number, by: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(bx - ax, by - ay, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate((ax + bx) / 2, -0.02, (ay + by) / 2);
    return tint(g, c);
  };
  return new THREE.Mesh(
    merge([
      sheet(x0 - FAR, y0 - FAR, x1 + FAR, y0),
      sheet(x0 - FAR, y1, x1 + FAR, y1 + FAR),
      sheet(x0 - FAR, y0, x0, y1),
      sheet(x1, y0, x1 + FAR, y1),
    ]),
    painted(),
  );
}

/** The lights inside a city, which the dusk raises with its windows. */
function lightsOf(city: City3 | null): THREE.PointLight[] {
  if (!city) return [];
  return city.body.children.filter((n): n is THREE.PointLight => n instanceof THREE.PointLight);
}

const W = 1920;
const H = 1080;
/** A citizen's height on screen in the close view. */
const CLOSE_PX = 250;
/** The close view in transit: a citizen at the top of art.md section 5's transit sizes. */
const TRANSIT_CLOSE_PX = 100;
/** Lights kept for blows; unused ones are dark, so the count, and the shaders, never change. */
const BLOW_LIGHTS = 8;
/** Depth either side of the camera in transit, which holds the land of two landings. */
const TRANSIT_DEPTH = 320;

/** The sky as a gradient dome, for the water to reflect. */
function skyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const sky = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: col("#6f98bf") },
      mid: { value: col("#c9d6d4") },
      low: { value: col("#6a6448") },
      sun: { value: col("#ffd9a8") },
      sunDir: { value: sunDirection() },
    },
    vertexShader:
      "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sun; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, low, pow(-h, 0.5));
      c += sun * pow(max(dot(vDir, sunDir), 0.0), 40.0) * 2.0; gl_FragColor = vec4(c, 1.0); }`,
  });
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(sky, 0.02).texture;
  pmrem.dispose();
  return tex;
}

/** Frees the GPU side of everything under an object; with `materials`, its own materials and maps. */
function dispose(o: THREE.Object3D, materials = false): void {
  o.traverse((n) => {
    if (!(n instanceof THREE.Mesh)) return;
    n.geometry.dispose();
    // An instanced mesh's matrices and colours are buffers of their own.
    if (n instanceof THREE.InstancedMesh) n.dispose();
    if (!materials) return;
    for (const m of [n.material].flat() as THREE.Material[]) {
      (m as THREE.MeshToonMaterial).map?.dispose();
      m.dispose();
    }
  });
}

/** The layer citizens are on as well as the scene's, for the pass that shows them through cover. */
const CITIZENS = 1;

export class Landing3D implements Renderer3 {
  readonly canvas: HTMLCanvasElement;
  private readonly composer: EffectComposer;
  /** The scene's pass, the citizens' covered pass and the grain, for the #976 mockup views. */
  private readonly mainPass: RenderPass;
  private readonly throughPass: RenderPass;
  private readonly grainPass: ShaderPass;
  private silCopy: City3 | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new CabinetCamera(W, H);
  /** The same camera, seeing only the citizens, for the covered pass. */
  private readonly citizenCamera = new CabinetCamera(W, H);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sun: THREE.DirectionalLight;
  private readonly sky: THREE.HemisphereLight;
  private readonly blowLights: THREE.PointLight[] = [];
  private stand: Stand3 | null = null;
  private field: Field | null = null;
  private city: City3 | null = null;
  /** In transit: the walking city, the stand it was built for, and the land under it. */
  private walker: City3 | null = null;
  private walkerOf: Stand3 | null = null;
  private land: TransitLand3 | null = null;
  /** What holds still for the landing, and the places, laid again when a chest opens. */
  private still = new THREE.Group();
  private places = new THREE.Group();
  private opened = -1;
  /** The figures and blows of the frame. */
  private moving = new THREE.Group();
  /** The monsters' instanced meshes, kept between frames. */
  private readonly monsters = new Monsters();
  /** The horde, darker than the landing's monsters, its rim cooled to the dusk. */
  private readonly horde = new Monsters({
    value: 0.6,
    rim: col("#8a9ab8").multiplyScalar(0.45),
    eyes: 2,
  });
  private shield: Shield3D | null = null;
  private dusk: DuskMap | null = null;
  private duskOf: unknown = null;
  private depth: [number, number] = [-400, 400];
  /** `?3d=close`: the camera on one fighting citizen at `CLOSE_PX`, for looking at the figure. */
  readonly close: boolean;

  constructor(close = false) {
    this.close = close;
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.shadowMap.enabled = true;
    // The two landings on the land in transit are cut where they meet (transit.ts).
    renderer.localClippingEnabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Laid once a frame, by the first pass; the covered pass sees only citizens and would lay it
    // again without the rest of the scene.
    renderer.shadowMap.autoUpdate = false;
    this.renderer = renderer;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LOOK.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = this.scene;
    // The haze as the clear colour rather than the scene's background: three clears on every
    // render of a scene with a colour background, which would wipe the frame under the covered
    // pass.
    renderer.setClearColor(col(LOOK.haze), 1);
    scene.environment = skyEnvironment(renderer);
    scene.environmentIntensity = 0.35;
    const sun = new THREE.DirectionalLight(LOOK.sun.color, LOOK.sun.intensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    this.sun = sun;
    const sky = new THREE.HemisphereLight(LOOK.sky, LOOK.bounce, LOOK.hemi);
    this.sky = sky;
    sun.layers.enable(CITIZENS);
    sky.layers.enable(CITIZENS);
    scene.add(sun, sun.target, sky);
    for (let i = 0; i < BLOW_LIGHTS; i++) {
      const l = new THREE.PointLight(col("#ffc890"), 0, 2, 2);
      l.layers.enable(CITIZENS);
      this.blowLights.push(l);
      scene.add(l);
    }
    scene.add(this.still, this.places, this.moving);
    this.citizenCamera.layers.set(CITIZENS);

    // The scene; then the citizens again over it, depth cleared, where something covers them;
    // bloom on what passes the threshold (the blows), the tone map, then a little grain. The
    // covered pass reads the stencil the first pass leaves, so the target keeps one.
    const target = new THREE.WebGLRenderTarget(W, H, {
      type: THREE.HalfFloatType,
      samples: 4,
      stencilBuffer: true,
    });
    const composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(1);
    composer.setSize(W, H);
    this.mainPass = new RenderPass(scene, this.camera);
    composer.addPass(this.mainPass);
    const through = new RenderPass(scene, this.citizenCamera, coveredMaterial());
    through.clear = false;
    through.clearDepth = true;
    this.throughPass = through;
    composer.addPass(through);
    composer.addPass(
      new UnrealBloomPass(
        new THREE.Vector2(W, H),
        LOOK.bloom.strength,
        LOOK.bloom.radius,
        LOOK.bloom.threshold,
      ),
    );
    composer.addPass(new OutputPass());
    composer.addPass(
      (this.grainPass = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, amount: { value: LOOK.grain } },
        vertexShader:
          "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main(){ vec4 c = texture2D(tDiffuse, vUv);
            gl_FragColor = vec4(c.rgb + (h(vUv * vec2(${W}.0, ${H}.0)) - 0.5) * amount, 1.0); }`,
      })),
    );
    this.composer = composer;
  }

  /** Builds what holds still for a new landing, and lets the last one's go. */
  private load(stand: Stand3): void {
    this.leaveTransit();
    this.scene.remove(this.still);
    dispose(this.still, true);
    this.dropCity();
    this.still = new THREE.Group();
    this.scene.add(this.still);
    this.stand = stand;
    const f = fieldOf(stand);
    this.field = f;
    const country = countryOf(stand, f);
    lampsIn(country);
    this.still.add(groundMesh(f), waterMesh(f), country);
    const city = this.cityFor(stand);
    this.city = city;
    this.shield = new Shield3D(footOf(stand.landing), (x, y) => groundZ(f, x, y));
    this.still.add(this.shield.mesh);
    this.dusk?.dispose();
    this.dusk = null;
    this.duskOf = null;
    this.opened = -1;
    // The sun's shadow over the whole map and a margin.
    const grid = stand.grid;
    const centre = at3(f.x0 + f.w / 2, f.y0 + f.h / 2);
    const r = Math.max(grid.w, grid.h) / 2 + 8;
    this.sun.position.copy(centre).addScaledVector(sunDirection(), 200);
    this.sun.target.position.copy(centre);
    const sh = this.sun.shadow.camera;
    sh.left = -r;
    sh.right = r;
    sh.top = r;
    sh.bottom = -r;
    sh.near = 200 - r - 30;
    sh.far = 200 + r + 30;
    sh.updateProjectionMatrix();
    // Depth over the whole field and the plain country round it, from the keel's depth to the
    // top of the smoke.
    this.still.add(farGround(f));
    this.depth = [
      along(f.x0 - FAR, -3, f.y0 - FAR) - 5,
      along(f.x0 + f.w + FAR, 24, f.y0 + f.h + FAR) + 5,
    ];
  }

  /**
   * The close view: the first citizen in a blow (or the first at all) at `CLOSE_PX` tall in the
   * middle of the frame, with the sun's shadow drawn round it alone, so it is sharp at that size.
   */
  private closeView(
    frame: Frame3,
    tall: number,
    ground: (x: number, y: number) => number,
    px = CLOSE_PX,
  ): View {
    const c = frame.citizens.find((x) => isBlow(x.pose)) ?? frame.citizens[0];
    if (!c) return frame.view;
    const tile = px / tall;
    const z = feetZ(c.z, ground(c.x, c.y), WATER_LEVEL, tall);
    const mid = z + tall * 0.55;
    const r = tall * 3;
    const centre = at3(c.x, c.y, z);
    this.sun.position.copy(centre).addScaledVector(sunDirection(), 200);
    this.sun.target.position.copy(centre);
    const sh = this.sun.shadow.camera;
    [sh.left, sh.right, sh.top, sh.bottom] = [-r, r, r, -r];
    sh.near = 200 - r - 30;
    sh.far = 200 + r + 30;
    sh.updateProjectionMatrix();
    return {
      tile,
      ox: W / 2 - (c.x - SHEAR * c.y) * tile,
      oy: H / 2 - (DEPTH * c.y - mid) * tile,
    };
  }

  /** A city built for a stand, with its lamps riding on its hull, in the scene. */
  private cityFor(stand: Stand3): City3 {
    const city = cityOf(stand);
    lampsIn(city.group, true);
    for (const p of city.lights) {
      const l = new THREE.PointLight(col("#ffa050"), 3.5, 6, 1.6);
      l.position.copy(p);
      l.layers.enable(CITIZENS);
      city.body.add(l);
    }
    this.scene.add(city.group);
    return city;
  }

  /** Lets the landing's city go. */
  private dropCity(): void {
    if (!this.city) return;
    this.scene.remove(this.city.group);
    // Its material is shared with the earth round its pads, which may have gone to the land:
    // three sets a disposed material up again the next time it draws with it.
    dispose(this.city.group, true);
    this.city = null;
  }

  /** Lets the walking city and the land under it go. */
  private leaveTransit(): void {
    if (this.walker) {
      this.scene.remove(this.walker.group);
      dispose(this.walker.group, true);
      // Its earth is on the land, which leaves it alone.
      for (const e of this.walker.earth) dispose(e);
      this.walker = null;
    }
    if (this.land) {
      this.scene.remove(this.land.group);
      this.land.dispose();
      this.land = null;
    }
  }

  /**
   * The city walking between landings (#953): the same city, citizens and landings as on a
   * landing, with the city in the hull's tiles at (0, 0) and the land moving under it
   * (transit.ts). Coming off a landing, the landing's built land is kept as the land behind.
   */
  private drawTransit(frame: Frame3, t: Transit3): void {
    if (!this.land) {
      this.land = new TransitLand3();
      this.scene.add(this.land.group);
    }
    const land = this.land;
    if (this.stand && this.field && t.behind?.stand === this.stand) {
      // The earth round the parked pads stays on the landing, with its places.
      if (this.city) for (const e of this.city.earth) this.places.add(e);
      // The shield is down by lift-off; its foot goes with the land, where it is let go.
      if (this.shield) this.shield.mesh.visible = false;
      this.shield = null;
      this.dusk?.dispose();
      this.dusk = null;
      this.duskOf = null;
      this.scene.remove(this.still, this.places);
      land.takeBehind(this.stand, this.field, this.still, this.places);
      this.still = new THREE.Group();
      this.places = new THREE.Group();
      this.scene.add(this.still, this.places);
      this.dropCity();
      this.stand = null;
      this.field = null;
      this.opened = -1;
    }
    if (!this.walker || this.walkerOf !== t.city) {
      const old = this.walker;
      this.walker = this.cityFor(t.city);
      this.walkerOf = t.city;
      land.setEarth(this.walker.earth);
      if (old) {
        this.scene.remove(old.group);
        dispose(old.group, true);
        for (const e of old.earth) dispose(e);
      }
    }
    land.update(t, frame.view);
    const walker = this.walker;
    walker.update(frame.tick);
    walker.ramp.visible = false;
    walker.pose(
      legsOf(t.city.size).map((l, i) => {
        const f = t.feet[i] ?? { dx: 0, z: 0 };
        return walkingLeg(l, f.dx, f.z + land.heightAt(l.foot[0] + f.dx, l.foot[1]), t.ride);
      }),
      t.ride,
    );
    let tall = frame.px / frame.view.tile;
    const ground = (x: number, y: number) => land.heightAt(x, y);
    const [CW, CH] = CITIES[t.city.size].hull;
    let v = frame.view;
    let place: Place | undefined;
    if (MOCK === "b" && MOCK_VIEW === "transit") {
      // #976 mockup B's transit still: every foot, the lantern and the mast in frame at 38 px a
      // tile, and the crowd placed by hand where the brief has them, at art.md's transit size.
      const tile = 38;
      const [x0, x1, y0, y1] = screenBounds(walker.group);
      v = {
        tile,
        ox: W / 2 - ((x0 + x1) / 2) * tile,
        oy: H / 2 - ((y0 + y1) / 2) * tile,
      };
      tall = transitHeight(tile) / tile;
      const lift = walker.body.position.y;
      place = (_c, i) => {
        const p = TRANSIT_PLACES[i] ?? (i === TRANSIT_PLACES.length ? ladderPlace() : null);
        return p ? [p[0], p[1], p[2] + lift] : null;
      };
      console.info(`mock-b transit: ${tile} px a tile, citizen ${transitHeight(tile).toFixed(1)} px, bounds ${[x0, x1, y0, y1].map((n) => n.toFixed(2)).join(" ")}, ${frame.citizens.length} aboard, tris ${walker.group.userData.tris}`);
    } else if (this.close) {
      v = this.closeView(frame, tall, ground, TRANSIT_CLOSE_PX);
    } else {
      // The sun's shadow round the city, as wide as the landing ahead's, so it is as soft.
      const grid = t.ahead?.grid ?? t.behind?.stand.grid;
      const r = grid ? Math.max(grid.w, grid.h) / 2 + 8 : 90;
      const centre = at3(CW / 2, CH / 2);
      this.sun.position.copy(centre).addScaledVector(sunDirection(), 200);
      this.sun.target.position.copy(centre);
      const sh = this.sun.shadow.camera;
      [sh.left, sh.right, sh.top, sh.bottom] = [-r, r, r, -r];
      sh.near = 200 - r - 30;
      sh.far = 200 + r + 30;
      sh.updateProjectionMatrix();
    }
    this.camera.setView(v, -TRANSIT_DEPTH, TRANSIT_DEPTH);
    this.citizenCamera.setView(v, -TRANSIT_DEPTH, TRANSIT_DEPTH);
    this.layFigures(place ? { ...frame, monsters: [], blows: [], kills: [] } : frame, tall, ground, place);
    for (const d of land.dens()) d.scale.setScalar(tall);
    // The night lifted off in, over all the land alike, lifting as the city walks on.
    this.light(t.night);
    duskEverywhere(t.night);
    NIGHT.lampGain.value = 1 + (LAMP_EVENING - 1) * t.night;
    NIGHT.duskAll.value = t.night;
    this.horde.update([], tall);
    this.setHaze(frame, v, 0, 0, CW, CH);
    this.renderer.shadowMap.needsUpdate = true;
    this.composer.render();
  }

  /** The figures and blows of a frame, each at its 2D place and a citizen's height on screen. */
  private layFigures(
    frame: Frame3,
    tall: number,
    ground: (x: number, y: number) => number,
    place?: Place,
  ): void {
    this.scene.remove(this.moving);
    for (const n of this.moving.children) if (n.userData.own) dispose(n);
    this.moving = new THREE.Group();
    // A body struck this tick is pushed back along the blow (blows.ts).
    const push = pushesOf(frame.blows, tall, frame.f);
    for (const [i, c1] of frame.citizens.entries()) {
      const q = place?.(c1, i);
      const posed = MOCK_VIEW === "transit" ? { pose: (i % 4 === 1 ? "walk-l-passing" : "stand") as Citizen3["pose"] } : {};
      const c0 = q ? { ...c1, x: q[0], y: q[1], z: q[2], ...posed } : c1;
      const p = push.get(c0.id);
      const c = p ? { ...c0, x: c0.x + p[0], y: c0.y + p[1] } : c0;
      const m = citizenMesh(c);
      m.position.copy(at3(c.x, c.y, feetZ(c.z, ground(c.x, c.y), WATER_LEVEL, tall)));
      m.scale.setScalar(tall);
      m.layers.enable(CITIZENS);
      // After the rest of the opaque scene, so a citizen marks the stencil only where nothing
      // drawn later covers it.
      m.renderOrder = 1;
      this.moving.add(m);
    }
    this.monsters.update(
      push.size
        ? frame.monsters.map((a) => {
            const p = push.get(a.id);
            return p ? { ...a, x: a.x + p[0], y: a.y + p[1] } : a;
          })
        : frame.monsters,
      tall,
    );
    this.moving.add(this.monsters.group);
    const surface = (x: number, y: number): number => Math.max(ground(x, y), WATER_LEVEL);
    const blows = blowsOf(frame.blows, frame.kills, tall, frame.tick, frame.f, surface);
    if (blows.mesh) {
      blows.mesh.userData.own = true;
      this.moving.add(blows.mesh);
    }
    // One light per contact, strongest first, two blows on one target sharing it.
    const lit: (typeof blows.lights)[number][] = [];
    for (const p of blows.lights)
      if (!lit.some((q) => q.at.distanceTo(p.at) < tall * 0.4)) lit.push(p);
    this.blowLights.forEach((l, i) => {
      const p = lit[i];
      l.intensity = p ? 1.1 * p.strength : 0;
      l.distance = tall * 2.5;
      if (!p) return;
      l.position.copy(p.at);
      const c = p.colour;
      l.color.copy(c).multiplyScalar(1 / Math.max(c.r, c.g, c.b, 1e-4));
    });
    this.scene.add(this.moving);
  }

  /**
   * The haze: from the middle of the city (its hull's corner at hx, hy) and its people, starting
   * past the outermost of them and past the middle of the frame, so the middle stays clear.
   */
  private setHaze(frame: Frame3, v: View, hx: number, hy: number, CW: number, CH: number): void {
    const pts: [number, number][] = [
      [hx, hy],
      [hx + CW, hy + CH],
    ];
    for (const c of frame.citizens) pts.push([c.x, c.y]);
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    let outer = 0;
    for (const [x, y] of pts) outer = Math.max(outer, Math.hypot(x - cx, y - cy));
    const across = W / v.tile;
    HAZE.hazeCentre.value.set(cx, cy);
    HAZE.hazeNear.value = Math.max(outer + 3, across * 0.35);
    HAZE.hazeFar.value = HAZE.hazeNear.value + across * 0.45;
    HAZE.hazeMost.value = 0.45;
  }

  draw(frame: Frame3): void {
    if (frame.transit) {
      this.drawTransit(frame, frame.transit);
      return;
    }
    if (frame.stand !== this.stand) this.load(frame.stand);
    const f = this.field as Field;
    if (frame.opened.size !== this.opened) {
      this.scene.remove(this.places);
      dispose(this.places, true);
      // Den mouths keep their day light: lifted by the evening they would outshine the city.
      this.places = placesOf(frame.stand, f, frame.opened);
      this.scene.add(this.places);
      this.opened = frame.opened.size;
    }
    const city = this.city as City3;
    city.update(frame.tick);
    // The ramp only while it is down, and the legs and hull settling after the plant.
    city.ramp.visible = frame.ramp ?? true;
    city.pose(frame.settle?.legs ?? null, frame.settle?.ride ?? 0);
    const tall = frame.px / frame.view.tile;
    let v = this.close ? this.closeView(frame, tall, (x, y) => groundZ(f, x, y)) : frame.view;
    const { x: hx, y: hy } = frame.stand.landing.city;
    // #976 mockup B: whoever the sim has on the old deck stands on the nearest floor's edge.
    const place: Place | undefined =
      MOCK === "b"
        ? (c) => {
            const x = c.x - hx;
            const y = c.y - hy;
            if (c.z < 1 || x < -0.5 || x > 26.5 || y < -0.5 || y > 8.5) return null;
            const [ax, ay, az] = aboardAt(c.id, x, y);
            return [hx + ax, hy + ay, az + city.body.position.y];
          }
        : undefined;
    let sil: number | null = null;
    if (MOCK === "b" && MOCK_VIEW === "silhouette") {
      sil = this.silhouetteTile(frame.stand);
      v = this.silhouetteView(frame.stand, sil);
    }
    this.camera.setView(v, this.depth[0], this.depth[1]);
    this.citizenCamera.setView(v, this.depth[0], this.depth[1]);
    this.layFigures(frame, tall, (x, y) => groundZ(f, x, y), place);
    for (const d of this.places.children) if (d.userData.den) d.scale.setScalar(tall);
    this.night(frame, f, tall);
    this.moving.add(this.horde.group);
    const stand = frame.stand;
    const [CW, CH] = CITIES[stand.size].hull;
    this.setHaze(frame, v, stand.landing.city.x, stand.landing.city.y, CW, CH);
    this.renderer.shadowMap.needsUpdate = true;
    if (MOCK === "b" && MOCK_VIEW === "quarter") this.renderQuarter(city);
    else if (sil !== null) this.renderSilhouette(frame.stand, sil);
    else this.composer.render();
    if (MOCK === "b")
      console.info(`mock-b landing: tris ${city.group.userData.tris}, ${rowsNorth(city, hx, hy)}`);
  }

  /**
   * #976 mockup B, (b): the parked city from an orthographic camera turned 35° west of the
   * game's bearing and 25° above the horizon, filling four fifths of the frame's height.
   */
  private renderQuarter(city: City3): void {
    const az = Math.atan(SHEAR / 1) - (35 * Math.PI) / 180;
    const el = (25 * Math.PI) / 180;
    const dir = new THREE.Vector3(
      Math.sin(az) * Math.cos(el),
      Math.sin(el),
      Math.cos(az) * Math.cos(el),
    );
    const box = new THREE.Box3();
    city.group.updateMatrixWorld(true);
    eachSolid(city.group, (m) => box.expandByObject(m));
    const centre = box.getCenter(new THREE.Vector3());
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
    cam.position.copy(centre).addScaledVector(dir, 300);
    cam.up.set(0, 1, 0);
    cam.lookAt(centre);
    cam.updateMatrixWorld(true);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    const p = new THREE.Vector3();
    eachSolid(city.group, (m) => {
      const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 3) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        y0 = Math.min(y0, p.y);
        y1 = Math.max(y1, p.y);
      }
    });
    const h = (y1 - y0) / 0.8;
    const w = (h * W) / H;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    [cam.left, cam.right, cam.top, cam.bottom] = [cx - w / 2, cx + w / 2, cy + h / 2, cy - h / 2];
    cam.updateProjectionMatrix();
    this.moving.visible = false;
    this.mainPass.camera = cam;
    this.throughPass.enabled = false;
    this.composer.render();
    this.mainPass.camera = this.camera;
    this.throughPass.enabled = true;
    this.moving.visible = true;
    console.info(`mock-b quarter: ${(H / h).toFixed(1)} px a tile, width ${(x1 - x0).toFixed(1)} tiles`);
  }

  /** The big silhouette's px a tile: the city's height on screen filling the frame. */
  private silhouetteTile(stand: Stand3): number {
    const city = this.city as City3;
    const [x0, x1, y0, y1] = screenBounds(city.group);
    void stand;
    const byHeight = (H - 70) / (y1 - y0);
    const byWidth = (W - 120 - (x1 - x0) * 12.5) / (x1 - x0);
    return Math.min(byHeight, byWidth);
  }

  /** The view for the silhouette still: the big city at `tile`, against the left margin. */
  private silhouetteView(stand: Stand3, tile: number): View {
    void stand;
    const [x0, , y0, y1] = screenBounds((this.city as City3).group);
    const top = (H - (y1 - y0) * tile) / 2;
    return { tile, ox: 50 - x0 * tile, oy: top - y0 * tile };
  }

  /**
   * #976 mockup B, (d): the city in flat black on the haze over a ground line, twice: at `tile`
   * and, beside it, at 12.5 px a tile.
   */
  private renderSilhouette(stand: Stand3, tile: number): void {
    const city = this.city as City3;
    if (!this.silCopy) {
      this.silCopy = cityOf(stand);
      this.scene.add(this.silCopy.group);
    }
    const copy = this.silCopy;
    copy.pose(null, 0);
    copy.ramp.visible = city.ramp.visible;
    const [x0, x1, , y1] = screenBounds(city.group);
    const s = 12.5 / tile;
    const { x: hx } = stand.landing.city;
    // Scaled about a point on the near feet's ground line at the big one's left edge, so both
    // stand on the same line; then moved east so it starts 40 px right of the big one.
    const ground = y1 / DEPTH;
    const px = x0 + SHEAR * ground;
    copy.group.scale.setScalar(s);
    const shift = ((x1 - x0) * tile + 40) / tile;
    copy.group.position.set(px * (1 - s) + shift, 0, ground * (1 - s));
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(400, 0.02, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x000000 }),
    );
    line.position.set(hx + 13, -0.01, ground + 0.09);
    this.scene.add(line);
    const hidden = [this.still, this.places, this.moving, this.horde.group];
    for (const o of hidden) o.visible = false;
    const smoke: THREE.Object3D[] = [];
    for (const g of [city.group, copy.group])
      g.traverse((n) => {
        if (n.userData.smoke) smoke.push(n);
      });
    for (const o of smoke) o.visible = false;
    const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.mainPass.overrideMaterial = black;
    this.throughPass.enabled = false;
    const grain = this.grainPass.uniforms.amount as { value: number };
    const g0 = grain.value;
    grain.value = 0;
    this.composer.render();
    grain.value = g0;
    this.mainPass.overrideMaterial = null;
    this.throughPass.enabled = true;
    for (const o of [...hidden, ...smoke]) o.visible = true;
    this.scene.remove(line);
    line.geometry.dispose();
    console.info(`mock-b silhouette: big ${tile.toFixed(1)} px a tile, small 12.5`);
  }

  /**
   * What lights the whole scene at evening `e`, 0 by day to 1: the sun lower and warmer, the
   * sky's fill down, the haze and the clear colour to dusk, the city's lamps up, the smoke dimmed.
   */
  private light(e: number): void {
    SMOKE_LIGHT.value = 1 - 0.7 * e;
    this.sun.intensity = LOOK.sun.intensity * (1 - 0.2 * e);
    this.sun.color.set(LOOK.sun.color).lerp(col("#ff9a62"), e * 0.3);
    this.sky.intensity = LOOK.hemi * (1 - 0.15 * e);
    this.renderer.setClearColor(col(LOOK.haze).lerp(NIGHT.duskHaze.value, e), 1);
    for (const l of [...lightsOf(this.city), ...lightsOf(this.walker)])
      l.intensity = 3.5 * (1 + 0.6 * e);
  }

  /**
   * From the sighting: the dusk on the ground and in the light, the lamps coming up, the horde,
   * the shield, and the smoke dimmed. Before it, the day, with none of them.
   */
  private night(frame: Frame3, f: Field, tall: number): void {
    const night = frame.night ?? null;
    const ct = night?.ct ?? 0;
    NIGHT.lampGain.value = night ? lampGain(ct) : 1;
    NIGHT.duskAll.value = night ? hazeDusk(ct) : 0;
    this.light(night ? evening(ct) : 0);
    if (!night) {
      dayLight();
      this.horde.update([], tall);
      this.shield?.update(0, tall, 1, []);
      for (const d of this.places.children) if (d.userData.den) d.visible = true;
      return;
    }
    if (this.duskOf !== night.dusk) {
      this.dusk?.dispose();
      this.dusk = new DuskMap(night.dusk);
      this.duskOf = night.dusk;
    }
    this.dusk?.show(ct);
    // Places on held land are gone, as the 2D frame has them.
    const grid = frame.stand.grid;
    for (const d of this.places.children) {
      if (!d.userData.den) continue;
      const gx = Math.floor(d.position.x) + PAD;
      const gy = Math.floor(d.position.z) + PAD;
      d.visible = night.held[gy * grid.w + gx] !== 1;
    }
    const shield = this.shield;
    // No blows on the shield until the sim resolves them (piece 31, #949): `hitsOf` is kept for then.
    const hits: Hit[] = [];
    const striking = new Set<number>();
    const bodies = hordeMonsters(night.horde, tall, striking).map((b) => ({
      ...b,
      z: groundZ(f, b.x, b.y),
    }));
    this.horde.update(bodies, tall);
    shield?.update(riseAt(ct, night.march, night.broke), tall, night.strength, hits);
  }
}
