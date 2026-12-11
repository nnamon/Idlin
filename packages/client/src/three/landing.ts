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
// march to the break (shield.ts).

import { CITIES } from "@idlin/sim";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { isBlow } from "../citizen/pose.ts";
import { PAD } from "../landing/ground.ts";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { blowsOf } from "./blows.ts";
import { along, CabinetCamera } from "./camera.ts";
import { citizenMesh, coveredMaterial, feetZ } from "./citizen.ts";
import { type City3, cityOf } from "./city.ts";
import { SMOKE_LIGHT } from "./city-sky.ts";
import { countryOf, placesOf } from "./country.ts";
import type { Frame3, Renderer3, Stand3 } from "./frame.ts";
import { type Field, fieldOf, groundMesh, groundZ, WATER_LEVEL, waterMesh } from "./ground.ts";
import { HORDE_EYE, HORDE_EYES, hordeMonsters } from "./horde.ts";
import { at3, col, HAZE, LOOK, lamp, merge, NIGHT, painted, sunDirection, tint } from "./look.ts";
import { Monsters } from "./monster.ts";
import {
  DuskMap,
  dayLight,
  evening,
  hazeDusk,
  lampGain,
  poolFeet,
  poolOf,
  SUNSET,
} from "./night.ts";
import { footOf, type Hit, riseAt, Shield3D } from "./shield.ts";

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

/** Marks what in a group gives light (its unlit materials, or with `all` every one) as a lamp. */
function lampsIn(group: THREE.Object3D, all = false): void {
  group.traverse((n) => {
    if (!(n instanceof THREE.Mesh)) return;
    for (const m of [n.material].flat() as THREE.Material[])
      if (all || m instanceof THREE.MeshBasicMaterial) lamp(m);
  });
}

const W = 1920;
const H = 1080;
/** A citizen's height on screen in the close view. */
const CLOSE_PX = 250;
/** Lights kept for blows; unused ones are dark, so the count, and the shaders, never change. */
const BLOW_LIGHTS = 8;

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
  /** What holds still for the landing, and the places, laid again when a chest opens. */
  private still = new THREE.Group();
  private places = new THREE.Group();
  private opened = -1;
  /** The figures and blows of the frame. */
  private moving = new THREE.Group();
  /** The monsters' instanced meshes, kept between frames. */
  private readonly monsters = new Monsters();
  /**
   * The horde, darker than the landing's monsters, its rim cooled to the dusk, and its eyes the
   * bible's red-orange, over the bloom threshold.
   */
  private readonly horde = new Monsters({
    value: 0.6,
    rim: col("#8a9ab8").multiplyScalar(0.45),
    eyes: HORDE_EYES,
    eyeColour: HORDE_EYE,
  });
  private shield: Shield3D | null = null;
  private dusk: DuskMap | null = null;
  private duskOf: unknown = null;
  /** The lights inside the city, which the dusk raises with its windows. */
  private cityLights: THREE.PointLight[] = [];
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
    composer.addPass(new RenderPass(scene, this.camera));
    const through = new RenderPass(scene, this.citizenCamera, coveredMaterial());
    through.clear = false;
    through.clearDepth = true;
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
      new ShaderPass({
        uniforms: { tDiffuse: { value: null }, amount: { value: LOOK.grain } },
        vertexShader:
          "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main(){ vec4 c = texture2D(tDiffuse, vUv);
            gl_FragColor = vec4(c.rgb + (h(vUv * vec2(${W}.0, ${H}.0)) - 0.5) * amount, 1.0); }`,
      }),
    );
    this.composer = composer;
  }

  /** Builds what holds still for a new landing, and lets the last one's go. */
  private load(stand: Stand3): void {
    this.scene.remove(this.still);
    dispose(this.still, true);
    this.still = new THREE.Group();
    this.scene.add(this.still);
    this.stand = stand;
    const f = fieldOf(stand);
    this.field = f;
    const country = countryOf(stand, f);
    lampsIn(country);
    this.still.add(groundMesh(f), waterMesh(f), country);
    const city = cityOf(stand);
    this.city = city;
    lampsIn(city.group, true);
    this.still.add(city.group);
    this.cityLights = [];
    for (const p of city.lights) {
      const l = new THREE.PointLight(col("#ffa050"), 3.5, 6, 1.6);
      l.position.copy(p);
      l.layers.enable(CITIZENS);
      this.still.add(l);
      this.cityLights.push(l);
    }
    const foot = footOf(stand.landing);
    this.shield = new Shield3D(foot, (x, y) => groundZ(f, x, y));
    // The pool's steps round the hull, and the field's box the night fades its edge from.
    const [CW, CH] = CITIES[stand.size].hull;
    const hull = stand.landing.city;
    const pool = poolOf([hull.x, hull.y, hull.x + CW, hull.y + CH], foot.pts);
    NIGHT.poolBox.value.set(...pool.box);
    NIGHT.poolSteps.value.set(...pool.steps);
    NIGHT.fieldBox.value.set(f.x0 + 1, f.y0 + 1, f.x0 + f.w - 1, f.y0 + f.h - 1);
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
  private closeView(frame: Frame3, tall: number): View {
    const c = frame.citizens.find((x) => isBlow(x.pose)) ?? frame.citizens[0];
    if (!c) return frame.view;
    const tile = CLOSE_PX / tall;
    const z = feetZ(c.z, groundZ(this.field as Field, c.x, c.y), WATER_LEVEL, tall);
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

  draw(frame: Frame3): void {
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
    this.city?.update(frame.tick);
    const tall = frame.px / frame.view.tile;
    const v = this.close ? this.closeView(frame, tall) : frame.view;
    this.camera.setView(v, this.depth[0], this.depth[1]);
    this.citizenCamera.setView(v, this.depth[0], this.depth[1]);

    // The figures, each at its 2D place and a citizen's height on screen.
    this.scene.remove(this.moving);
    for (const n of this.moving.children) if (n.userData.own) dispose(n);
    this.moving = new THREE.Group();
    for (const c of frame.citizens) {
      const m = citizenMesh(c);
      m.position.copy(at3(c.x, c.y, feetZ(c.z, groundZ(f, c.x, c.y), WATER_LEVEL, tall)));
      m.scale.setScalar(tall);
      m.layers.enable(CITIZENS);
      // After the rest of the opaque scene, so a citizen marks the stencil only where nothing
      // drawn later covers it.
      m.renderOrder = 1;
      this.moving.add(m);
    }
    this.monsters.update(frame.monsters, tall);
    this.moving.add(this.monsters.group);
    for (const d of this.places.children) if (d.userData.den) d.scale.setScalar(tall);
    this.night(frame, f, tall);
    this.moving.add(this.horde.group);
    const blows = blowsOf(frame.blows, tall, frame.tick);
    if (blows.mesh) {
      blows.mesh.userData.own = true;
      this.moving.add(blows.mesh);
    }
    // One light per contact, two blows on one target sharing it.
    const lit: THREE.Vector3[] = [];
    for (const p of blows.lights) if (!lit.some((q) => q.distanceTo(p) < tall * 0.4)) lit.push(p);
    this.blowLights.forEach((l, i) => {
      const p = lit[i];
      l.intensity = p ? 0.6 : 0;
      l.distance = tall * 1.6;
      if (p) l.position.copy(p);
    });
    this.scene.add(this.moving);

    // The haze: from the middle of the city and its people, starting past the outermost of them
    // and past the middle of the frame, so the middle stays clear.
    const stand = frame.stand;
    const [CW, CH] = CITIES[stand.size].hull;
    const city = stand.landing.city;
    const pts: [number, number][] = [
      [city.x, city.y],
      [city.x + CW, city.y + CH],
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

    this.renderer.shadowMap.needsUpdate = true;
    this.composer.render();
  }

  /**
   * From the sighting: the dusk on the ground and in the light, the lamps coming up, the horde,
   * the shield, and the smoke dimmed. Before it, the day, with none of them.
   */
  private night(frame: Frame3, f: Field, tall: number): void {
    const night = frame.night ?? null;
    const ct = night?.ct ?? 0;
    const e = night ? evening(ct) : 0;
    NIGHT.lampGain.value = night ? lampGain(ct) : 1;
    NIGHT.duskAll.value = night ? hazeDusk(ct) : 0;
    SMOKE_LIGHT.value = 1 - 0.75 * e;
    // The sun sets over the sweep, and the pool comes up in its place on the open ground (#971).
    this.sun.intensity = LOOK.sun.intensity * (1 - SUNSET * e);
    this.sun.color.set(LOOK.sun.color).lerp(col("#ff9a62"), e * 0.3);
    this.sky.intensity = LOOK.hemi * (1 - 0.5 * e);
    NIGHT.poolOn.value = e;
    const city = frame.stand.landing.city;
    const [CW, CH] = CITIES[frame.stand.size].hull;
    poolFeet(frame.citizens, city.x + CW / 2, city.y + CH / 2, NIGHT.poolFeet.value);
    this.renderer.setClearColor(col(LOOK.haze).lerp(NIGHT.duskHaze.value, e), 1);
    for (const l of this.cityLights) l.intensity = 3.5 * (1 + 0.6 * e);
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
