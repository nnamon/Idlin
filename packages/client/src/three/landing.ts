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
import type { Look } from "../citizen/look.ts";
import { isBlow } from "../citizen/pose.ts";
import { PAD } from "../landing/ground.ts";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { blowsOf, blowsOver, pushesOf } from "./blows.ts";
import { along, CabinetCamera } from "./camera.ts";
import {
  coveredMaterial,
  Figures,
  feetZ,
  figureCacheStats,
  outlineOfMesh,
  throughDepthMaterial,
  throughMaterial,
} from "./citizen.ts";
import { type City3, cityOf } from "./city.ts";
import { SMOKE_LIGHT } from "./city-sky.ts";
import { countryOf, placesOf } from "./country.ts";
import { coveredShare, type Laid, ringOf, Through } from "./cover.ts";
import { Markers } from "./drops.ts";
import { coverMask, type Frame3, type Renderer3, type Stand3, type Transit3 } from "./frame.ts";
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
import { lampsIn, TransitLand3 } from "./transit.ts";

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

/**
 * The layer of the citizens seen through monsters (#979), alone and with the lights, which the
 * first pass doesn't see; and of the blows drawn again over them.
 */
const THROUGH = 1;
const OVER = 2;
/** The layer citizens are on as well as the scene's, for the pass that shows them through cover. */
const CITIZENS = 3;

/** A citizen laid this frame, for what covers it. */
interface LaidCitizen {
  readonly id: number;
  readonly laid: Laid;
  readonly mesh: THREE.Mesh;
  readonly look: Look;
}

export class Landing3D implements Renderer3 {
  readonly canvas: HTMLCanvasElement;
  private readonly composer: EffectComposer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new CabinetCamera(W, H);
  /** The same camera, seeing only the citizens, for the covered pass. */
  private readonly citizenCamera = new CabinetCamera(W, H);
  /** And only the citizens seen through monsters. */
  private readonly throughCamera = new CabinetCamera(W, H);
  /** And only the blows drawn again over them. */
  private readonly overCamera = new CabinetCamera(W, H);
  /** Who shows through a monster, frame to frame. */
  private readonly through = new Through();
  /** The citizens laid this frame, and the view they were laid in. */
  private citizens: LaidCitizen[] = [];
  private view: View | null = null;
  /** The frame's size in layout pixels, which views are measured in (`resize`). */
  private w = W;
  private h = H;
  /** The grain's pixel grid: the drawing buffer's size. */
  private readonly grain = new THREE.Vector2(W, H);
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
  /** The drops' markers, kept between frames (#1001). */
  private readonly markers = new Markers();
  /** The horde, darker than the landing's monsters, its rim cooled to the dusk. */
  private readonly horde = new Monsters({
    value: 0.6,
    rim: col("#8a9ab8").multiplyScalar(0.45),
    eyes: 2,
  });
  private shield: Shield3D | null = null;
  private dusk: DuskMap | null = null;
  private duskOf: unknown = null;
  /** The citizens' built figures, kept between frames. */
  private readonly figures = new Figures();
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
    // Laid once a frame, by the first pass; the passes after it see only a few things and would
    // lay it again without the rest of the scene.
    renderer.shadowMap.autoUpdate = false;
    this.renderer = renderer;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LOOK.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = this.scene;
    // The haze as the clear colour rather than the scene's background: three clears on every
    // render of a scene with a colour background, which would wipe the frame under the passes
    // after the first.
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
    // A body on the ground keeps its light through a monster (citizen.ts), so the lights reach
    // the citizens seen through.
    sun.layers.enable(CITIZENS);
    sky.layers.enable(CITIZENS);
    sun.layers.enable(THROUGH);
    sky.layers.enable(THROUGH);
    scene.add(sun, sun.target, sky);
    for (let i = 0; i < BLOW_LIGHTS; i++) {
      const l = new THREE.PointLight(col("#ffc890"), 0, 2, 2);
      l.layers.enable(CITIZENS);
      l.layers.enable(THROUGH);
      this.blowLights.push(l);
      scene.add(l);
    }
    scene.add(this.still, this.places, this.moving);
    this.citizenCamera.layers.set(CITIZENS);
    this.throughCamera.layers.set(THROUGH);
    this.overCamera.layers.set(OVER);

    // The scene; then the citizens again over it, depth cleared, where something other than a
    // monster covers them; then the citizens a monster covers, over it where the monster is
    // (#979): depth cleared, their nearest surfaces, then their dyes at that depth; the blows
    // again over those; bloom on what passes the threshold (the blows), the tone map, then a
    // little grain. The passes after the first read the stencil it leaves, so the target keeps
    // one.
    const target = new THREE.WebGLRenderTarget(W, H, {
      type: THREE.HalfFloatType,
      samples: 4,
      stencilBuffer: true,
    });
    const composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(1);
    composer.setSize(W, H);
    composer.addPass(new RenderPass(scene, this.camera));
    const covered = new RenderPass(scene, this.citizenCamera, coveredMaterial());
    covered.clear = false;
    covered.clearDepth = true;
    composer.addPass(covered);
    const depth = new RenderPass(scene, this.throughCamera, throughDepthMaterial());
    depth.clear = false;
    depth.clearDepth = true;
    composer.addPass(depth);
    const through = new RenderPass(scene, this.throughCamera);
    through.clear = false;
    composer.addPass(through);
    const over = new RenderPass(scene, this.overCamera);
    over.clear = false;
    composer.addPass(over);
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
      new ShaderPass({
        uniforms: {
          tDiffuse: { value: null },
          amount: { value: LOOK.grain },
          size: { value: this.grain },
        },
        vertexShader:
          "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; uniform vec2 size; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main(){ vec4 c = texture2D(tDiffuse, vUv);
            gl_FragColor = vec4(c.rgb + (h(vUv * size) - 0.5) * amount, 1.0); }`,
      }),
    );
    this.composer = composer;
  }

  /**
   * Draws a frame `w` by `h` layout pixels, `ratio` buffer pixels to each (#977). Views are
   * measured in layout pixels, so the camera sees `w / tile` tiles across: a wider frame shows
   * more of the country, not the same country stretched.
   */
  resize(w: number, h: number, ratio: number): void {
    if (w === this.w && h === this.h && ratio === this.renderer.getPixelRatio()) return;
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.setSize(w, h);
    this.citizenCamera.setSize(w, h);
    this.throughCamera.setSize(w, h);
    this.overCamera.setSize(w, h);
    this.land?.resize(w, h);
    this.grain.set(this.canvas.width, this.canvas.height);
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
      ox: this.w / 2 - (c.x - SHEAR * c.y) * tile,
      oy: this.h / 2 - (DEPTH * c.y - mid) * tile,
    };
  }

  plates(): ReadonlyMap<number, readonly [number, number, number]> {
    return this.markers.plateAt;
  }

  stats(): Record<string, number> {
    // With the last frame's draw calls and triangles over every pass, the sun's shadow among them.
    return {
      ...figureCacheStats(),
      throughFlips: this.through.flips,
      throughShowing: this.through.showing().length,
      drawCalls: this.drawn.calls,
      triangles: this.drawn.triangles,
    };
  }

  /** What the last frame drew, over every pass. */
  private readonly drawn = { calls: 0, triangles: 0 };

  /** Draws the frame through every pass, counting what it draws. */
  private render(): void {
    const info = this.renderer.info;
    info.autoReset = false;
    info.reset();
    this.composer.render();
    this.drawn.calls = info.render.calls;
    this.drawn.triangles = info.render.triangles;
  }

  /** The citizens showing through a monster in the last frame, by id. */
  throughShowing(): number[] {
    return this.through.showing();
  }

  /**
   * Each citizen laid in the last frame as a closed ring round its figure on screen, in the
   * view's pixels, row by row of its outline (cover.ts). None in the close view.
   */
  outlines(): ReadonlyMap<number, Float32Array> {
    const out = new Map<number, Float32Array>();
    const v = this.view;
    if (!v || this.close) return out;
    for (const c of this.citizens) out.set(c.id, ringOf(c.laid, v));
    return out;
  }

  /** Points the four cameras at the frame's view. */
  private setViews(v: View, far: number, near: number): void {
    this.camera.setView(v, far, near);
    this.citizenCamera.setView(v, far, near);
    this.throughCamera.setView(v, far, near);
    this.overCamera.setView(v, far, near);
    this.view = v;
  }

  /**
   * The citizens a monster covers a fifth or more of (cover.ts), each laid again on the layer the
   * covered passes see, in its dyes. Called once everyone, the horde too, is laid.
   */
  private showThrough(frame: Frame3): void {
    const monsters = [...this.monsters.laid, ...this.horde.laid];
    const t = frame.tick + frame.f;
    this.through.begin();
    for (const c of this.citizens) {
      const share = monsters.length ? coveredShare(c.laid, monsters) : 0;
      if (!this.through.show(c.id, share, t)) continue;
      const m = new THREE.Mesh(c.mesh.geometry, throughMaterial(c.look));
      m.position.copy(c.mesh.position);
      m.scale.copy(c.mesh.scale);
      m.layers.set(THROUGH);
      this.moving.add(m);
    }
    this.through.end();
  }

  /** A city built for a stand, with its lamps riding on its hull, in the scene. */
  private cityFor(stand: Stand3): City3 {
    const city = cityOf(stand);
    lampsIn(city.group, true);
    for (const p of city.lights) {
      const l = new THREE.PointLight(col("#ffa050"), 3.5, 6, 1.6);
      l.position.copy(p);
      l.layers.enable(CITIZENS);
      l.layers.enable(THROUGH);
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
  private drawTransit(
    frame: Frame3,
    t: Transit3,
  ): ReadonlyMap<number, readonly [number, number, number]> {
    if (!this.land) {
      this.land = new TransitLand3();
      this.land.resize(this.w, this.h);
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
    walker.pose(t.feet, t.ride, (x, y) => land.heightAt(x, y));
    const tall = frame.px / frame.view.tile;
    const ground = (x: number, y: number) => land.heightAt(x, y);
    const [CW, CH] = CITIES[t.city.size].hull;
    let v = frame.view;
    if (this.close) {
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
    this.setViews(v, -TRANSIT_DEPTH, TRANSIT_DEPTH);
    const stood = this.layFigures(frame, tall, ground);
    for (const d of land.dens()) d.scale.setScalar(tall);
    // The night lifted off in, over all the land alike, lifting as the city walks on.
    this.light(t.night);
    duskEverywhere(t.night);
    NIGHT.lampGain.value = 1 + (LAMP_EVENING - 1) * t.night;
    NIGHT.duskAll.value = t.night;
    this.horde.update([], tall);
    this.showThrough(frame);
    this.setHaze(frame, v, 0, 0, CW, CH);
    this.renderer.shadowMap.needsUpdate = true;
    this.render();
    return stood;
  }

  /** The figures and blows of a frame, each at its 2D place and a citizen's height on screen. */
  private layFigures(
    frame: Frame3,
    tall: number,
    ground: (x: number, y: number) => number,
  ): Map<number, readonly [number, number, number]> {
    this.scene.remove(this.moving);
    for (const n of this.moving.children) if (n.userData.own) dispose(n);
    this.moving = new THREE.Group();
    // Everyone on the ground stands on its height, monsters and the ends of blows as well.
    const stood = new Map<number, readonly [number, number, number]>();
    const lift = (p: readonly [number, number, number]): [number, number, number] => [
      p[0],
      p[1],
      feetZ(p[2], ground(p[0], p[1]), WATER_LEVEL, tall),
    ];
    // A body struck this tick is pushed back along the blow (blows.ts).
    const push = pushesOf(frame.blows, tall, frame.f);
    this.figures.begin();
    this.citizens = [];
    for (const c0 of frame.citizens) {
      const p = push.get(c0.id);
      const c = p ? { ...c0, x: c0.x + p[0], y: c0.y + p[1] } : c0;
      const m = this.figures.mesh(c);
      const at = lift([c.x, c.y, c.z]);
      stood.set(c.id, at);
      m.position.copy(at3(...at));
      m.scale.setScalar(tall);
      // After the rest of the opaque scene, so a citizen marks `SEEN` only where nothing drawn
      // before covers it, and before the monsters, which mark the stencil where they are in
      // front of everything (monster.ts).
      m.renderOrder = 1;
      m.layers.enable(CITIZENS);
      this.moving.add(m);
      const laid = { x: at[0], y: at[1], z: at[2], k: tall, outline: outlineOfMesh(m) };
      this.citizens.push({ id: c.id, laid, mesh: m, look: c.dress.look });
    }
    this.figures.end();
    const monsters = frame.monsters.map((a) => {
      const p = push.get(a.id);
      const [x, y, z] = lift([a.x + (p?.[0] ?? 0), a.y + (p?.[1] ?? 0), a.z]);
      stood.set(a.id, [x, y, z]);
      return { ...a, x, y, z };
    });
    this.monsters.update(monsters, tall);
    this.moving.add(this.monsters.group);
    this.markers.update(frame.drops ?? [], frame.dust ?? [], tall, (x, y, z) =>
      feetZ(z, ground(x, y), WATER_LEVEL, tall),
    );
    this.moving.add(this.markers.group);
    const surface = (x: number, y: number): number => Math.max(ground(x, y), WATER_LEVEL);
    const blows = blowsOf(
      frame.blows.map((b) => ({ ...b, from: lift(b.from), to: lift(b.to) })),
      frame.kills,
      tall,
      frame.tick,
      frame.f,
      surface,
    );
    if (blows.mesh) {
      blows.mesh.userData.own = true;
      this.moving.add(blows.mesh);
      // Again over any citizen seen through a monster; it shares the geometry let go above.
      const over = blowsOver(blows.mesh);
      over.layers.set(OVER);
      this.moving.add(over);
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
    return stood;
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
    // Across the frame's longer side, which is its width on a 16:9 window.
    const across = Math.max(this.w, this.h) / v.tile;
    HAZE.hazeCentre.value.set(cx, cy);
    HAZE.hazeNear.value = Math.max(outer + 3, across * 0.35);
    HAZE.hazeFar.value = HAZE.hazeNear.value + across * 0.45;
    HAZE.hazeMost.value = 0.45;
  }

  /** The citizens' pass for `covers`, drawn only when asked for, and what it draws them in. */
  private coverTarget: THREE.WebGLRenderTarget | null = null;
  private readonly coverFill = new THREE.MeshBasicMaterial({ color: 0xffffff });

  covers(boxes: readonly (readonly [number, number, number, number])[]): Uint8Array[] {
    if (!boxes.length) return [];
    const renderer = this.renderer;
    const bw = this.canvas.width;
    const bh = this.canvas.height;
    this.coverTarget ??= new THREE.WebGLRenderTarget(bw, bh);
    const target = this.coverTarget;
    if (target.width !== bw || target.height !== bh) target.setSize(bw, bh);
    // The citizens alone, flat white on black, from the camera of the last frame: the covered
    // pass draws them over whatever stands in front, so this is where they show.
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const scene = this.scene;
    const was = scene.overrideMaterial;
    scene.overrideMaterial = this.coverFill;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, this.citizenCamera);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = was;
    renderer.setClearColor(clear, alpha);
    const kx = bw / this.w;
    const ky = bh / this.h;
    return boxes.map((box) => {
      const bx = Math.max(0, Math.floor(box[0] * kx));
      const by = Math.max(0, Math.floor(box[1] * ky));
      const rw = Math.min(bw, Math.ceil(box[2] * kx)) - bx;
      const rh = Math.min(bh, Math.ceil(box[3] * ky)) - by;
      const px = new Uint8Array(Math.max(0, rw) * Math.max(0, rh) * 4);
      // Read from the bottom of the buffer up.
      if (rw > 0 && rh > 0) renderer.readRenderTargetPixels(target, bx, bh - by - rh, rw, rh, px);
      return coverMask(box, px, Math.max(0, rw), Math.max(0, rh), bx, by, kx, ky);
    });
  }

  draw(frame: Frame3): ReadonlyMap<number, readonly [number, number, number]> {
    if (frame.transit) return this.drawTransit(frame, frame.transit);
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
    city.pose(frame.settle ? [] : null, frame.settle?.ride ?? 0);
    const tall = frame.px / frame.view.tile;
    const v = this.close ? this.closeView(frame, tall, (x, y) => groundZ(f, x, y)) : frame.view;
    this.setViews(v, this.depth[0], this.depth[1]);
    const stood = this.layFigures(frame, tall, (x, y) => groundZ(f, x, y));
    for (const d of this.places.children) if (d.userData.den) d.scale.setScalar(tall);
    this.night(frame, f, tall);
    this.moving.add(this.horde.group);
    this.showThrough(frame);
    const stand = frame.stand;
    const [CW, CH] = CITIES[stand.size].hull;
    this.setHaze(frame, v, stand.landing.city.x, stand.landing.city.y, CW, CH);
    this.renderer.shadowMap.needsUpdate = true;
    this.render();
    return stood;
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
