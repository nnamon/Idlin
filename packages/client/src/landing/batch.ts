// The live landing's renderer: bitmaps packed into atlas pages, drawn as
// batched quads through WebGL 2, the way the #750 proof and the landing sheet
// (gl.ts) draw them, but kept from frame to frame. A page is a canvas that
// holds the bitmaps CPU-side too, so a lost context is given back its
// textures, and the Canvas 2D painter draws from the same pages. Pages come in
// groups; a group with a cap drops its least recently drawn page when it needs
// room, so the citizens' frames can't grow without end (#767).
//
// Sprites are placed at whole pixels and sampled at the nearest texel. The
// ground is one texture of its own, sampled linearly, drawn as one quad at the
// camera's scale. The horde's black is filled even-odd through the stencil.

/** A bitmap's place in a page. */
export interface Region {
  readonly page: Page;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Rows of bitmaps in one square canvas. */
export class Page {
  readonly canvas: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  readonly size: number;
  /** Bumped each time the page is cleared, so regions held from before can be told apart. */
  generation = 0;
  /** The last frame it was drawn from. */
  used = 0;
  /** Set when a texture holds this page, cleared when the page changes under it. */
  tex: WebGLTexture | null = null;
  /** Bitmaps added since the texture was last brought up to date. */
  pending: { img: HTMLCanvasElement; x: number; y: number }[] = [];
  private x = WHITE;
  private y = 0;
  private row = WHITE;

  constructor(size: number) {
    this.size = size;
    this.canvas = document.createElement("canvas");
    this.canvas.width = size;
    this.canvas.height = size;
    this.g = this.canvas.getContext("2d") as CanvasRenderingContext2D;
    this.clear();
  }

  /** Empties the page, but for the white block at its top left that solid quads sample. */
  clear(): void {
    this.g.clearRect(0, 0, this.size, this.size);
    this.g.fillStyle = "#ffffff";
    this.g.fillRect(0, 0, WHITE, WHITE);
    this.x = WHITE;
    this.y = 0;
    this.row = WHITE;
    this.generation++;
    this.pending = [];
    this.full = true;
  }

  /** Set when the whole page has to go up again (cleared, or never uploaded). */
  full = true;

  /** Puts a bitmap in the next free place on the page, or returns null if it doesn't fit. */
  add(img: HTMLCanvasElement): Region | null {
    const w = img.width + 1;
    const h = img.height + 1;
    if (w > this.size || h > this.size) return null;
    if (this.x + w > this.size) {
      this.x = 0;
      this.y += this.row;
      this.row = 0;
    }
    if (this.y + h > this.size) return null;
    const r = { page: this, x: this.x, y: this.y, w: img.width, h: img.height };
    this.g.drawImage(img, r.x, r.y);
    if (!this.full) this.pending.push({ img, x: r.x, y: r.y });
    this.x += w;
    this.row = Math.max(this.row, h);
    return r;
  }
}

/** The side of the white block at each page's top left. */
const WHITE = 4;

/** Pages that fill one after another; with a cap, the least recently drawn page is reused. */
export class Group {
  readonly pages: Page[] = [];
  private readonly size: number;
  private readonly cap: number;
  /** Called with a page just before it is cleared for reuse. */
  onDrop: ((page: Page) => void) | null = null;

  constructor(size: number, cap = Number.POSITIVE_INFINITY) {
    this.size = size;
    this.cap = cap;
  }

  add(img: HTMLCanvasElement, frame: number): Region {
    if (img.width + 1 > this.size || img.height + 1 > this.size)
      throw new Error(`a ${img.width} by ${img.height} bitmap is larger than a page`);
    const last = this.pages[this.pages.length - 1];
    const r = last?.add(img);
    if (r) {
      (last as Page).used = Math.max((last as Page).used, frame);
      return r;
    }
    if (this.pages.length < this.cap) {
      const page = new Page(this.size);
      this.pages.push(page);
      page.used = frame;
      return page.add(img) as Region;
    }
    // Reuse the page drawn from longest ago, and move it to the end so it fills next. A page
    // drawn from this frame is never cleared: sprites already gathered for the frame point into
    // it. When every page was, the group goes one page over its cap rather than clear one.
    let oldest = -1;
    for (let i = 0; i < this.pages.length; i++) {
      const used = (this.pages[i] as Page).used;
      if (used < frame && (oldest < 0 || used < (this.pages[oldest] as Page).used)) oldest = i;
    }
    if (oldest < 0) {
      const page = new Page(this.size);
      this.pages.push(page);
      page.used = frame;
      return page.add(img) as Region;
    }
    const page = this.pages.splice(oldest, 1)[0] as Page;
    this.onDrop?.(page);
    page.clear();
    page.used = frame;
    this.pages.push(page);
    return page.add(img) as Region;
  }
}

/** Colours as premultiplied RGBA, 0 to 1. */
export type Rgba = readonly [number, number, number, number];

/** A colour matrix: three rows, for r, g and b, of r, g, b and a constant, on 0 to 1. */
export type Matrix = readonly (readonly number[])[];

/** A ground bitmap with its top left at (x, y), drawn `s` times its size. */
export interface Layer {
  readonly img: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
  readonly s: number;
}

/** A hex colour (#rrggbb) at an opacity, premultiplied. */
export function rgba(hex: string, a = 1): Rgba {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return [(((n >> 16) & 255) / 255) * a, (((n >> 8) & 255) / 255) * a, ((n & 255) / 255) * a, a];
}

const WHITE_RGBA: Rgba = [1, 1, 1, 1];

/** What the landing is drawn through: WebGL 2, or Canvas 2D in its place. */
export interface Painter {
  readonly kind: "webgl" | "canvas";
  /** The largest page and ground texture this painter can take. */
  readonly maxTexture: number;
  /**
   * Draws in a frame `w` by `h` layout pixels from here on, over the whole of the canvas's
   * buffer, whatever its size. Positions are always given in layout pixels.
   */
  resize(w: number, h: number): void;
  /** Starts a frame, cleared to `clear`. */
  begin(clear: string): void;
  /** The ground bitmap drawn with its top left at (x, y), `s` times its size, smoothed. */
  ground(img: HTMLCanvasElement, x: number, y: number, s: number): void;
  /** A region drawn with its top left at (x, y), `s` times its size, at opacity `a`. */
  sprite(r: Region, x: number, y: number, s?: number, a?: number): void;
  /** A solid rectangle. */
  rect(x: number, y: number, w: number, h: number, c: Rgba): void;
  /** A solid quad through four corners, x0, y0 … x3, y3, in order round it. */
  quad(pts: readonly number[], c: Rgba): void;
  /**
   * Closed rings of screen points (x0, y0, x1, y1, …) filled even-odd: laid over in `c`, or with
   * `multiply`, what is under them multiplied by `c`'s colour.
   */
  rings(rings: readonly Float32Array[], c: Rgba, multiply?: boolean): void;
  /**
   * Ground bitmaps drawn as `ground` draws them, in order, but only inside the rings (even-odd)
   * and with each pixel's colour put through `m`.
   */
  groundIn(rings: readonly Float32Array[], layers: readonly Layer[], m: Matrix): void;
  /**
   * Starts the frame's layer of cast shadows, in `c`. Until `shadowsEnd`, a pixel takes the
   * shadow once however many shapes cover it, so the layer is one flat shape.
   */
  shadowsBegin(c: Rgba): void;
  /**
   * A region's silhouette, where its texels are more than half opaque, put down through four
   * corners x0, y0 … x3, y3: the region's top left, top right, bottom right and bottom left.
   */
  shadow(r: Region, pts: readonly number[]): void;
  /** A convex polygon of shadow, x0, y0, x1, y1, … */
  shadowPolygon(pts: readonly number[]): void;
  shadowsEnd(): void;
  /** Ends the frame. */
  end(): void;
  /** Waits until the frame is on screen: one pixel read back. */
  finish(): void;
  /** Makes a ground bitmap's texture before it is first drawn, between frames. */
  upload(img: HTMLCanvasElement): void;
  /** Forgets a ground bitmap's texture. */
  forget(img: HTMLCanvasElement): void;
  /** Fills a ground bitmap's texture again from the bitmap, painted anew, in place. */
  refresh(img: HTMLCanvasElement): void;
  /** Lets go of every GPU object. */
  dispose(): void;
}

const VERT = `#version 300 es
in vec2 a_pos;
in vec2 a_uv;
in vec4 a_col;
uniform vec2 u_size;
out vec2 v_uv;
out vec4 v_col;
void main() {
  v_uv = a_uv;
  v_col = a_col;
  gl_Position = vec4(a_pos / u_size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_col;
uniform sampler2D u_tex;
// A colour matrix for the ground (groundIn): rows r, g, b of r, g, b and a constant.
uniform int u_tint;
uniform vec4 u_mr;
uniform vec4 u_mg;
uniform vec4 u_mb;
out vec4 o;
void main() {
  vec4 t = texture(u_tex, v_uv);
  // A negative alpha asks for the silhouette: the colour wherever the texel is solid.
  if (v_col.a < 0.0) {
    if (t.a < 0.5) discard;
    o = vec4(v_col.rgb, -v_col.a);
  } else {
    o = t * v_col;
    if (u_tint == 1 && o.a > 0.0) {
      vec4 c = vec4(o.rgb / o.a, 1.0);
      o = vec4(clamp(vec3(dot(u_mr, c), dot(u_mg, c), dot(u_mb, c)), 0.0, 1.0) * o.a, o.a);
    }
  }
}`;

/** Floats a vertex: x, y, u, v, r, g, b, a. */
const STRIDE = 8;

/** WebGL 2. Throws if the context or the program can't be had. */
export class GlPainter implements Painter {
  readonly kind = "webgl";
  readonly maxTexture: number;
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly shaders: WebGLShader[] = [];
  private readonly vbo: WebGLBuffer;
  private readonly vao: WebGLVertexArrayObject;
  private readonly grounds = new Map<HTMLCanvasElement, WebGLTexture>();
  private readonly owned = new Set<Page>();
  private verts = new Float32Array(STRIDE * 6 * 4096);
  private n = 0;
  private boundPage: Page | null = null;
  /** The frame in layout pixels, which positions are given in; the canvas's buffer may differ. */
  private w: number;
  private h: number;
  private readonly canvas: HTMLCanvasElement;
  private readonly pixel = new Uint8Array(4);
  /** A page with only the white block, for solids drawn before any sprite. */
  private blank: Page | null = null;
  /** Where the colour matrix's switch and rows are. */
  private readonly tint: (WebGLUniformLocation | null)[];

  /** Draws on `canvas`, in a frame `w` by `h` layout pixels (its buffer's size unless given). */
  constructor(canvas: HTMLCanvasElement, w = canvas.width, h = canvas.height) {
    const gl = canvas.getContext("webgl2", {
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      antialias: false,
      stencil: true,
      alpha: false,
    });
    if (!gl) throw new Error("no WebGL 2");
    this.gl = gl;
    this.canvas = canvas;
    this.w = w;
    this.h = h;
    this.maxTexture = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    if (this.maxTexture < 1024) throw new Error(`textures only up to ${this.maxTexture}`);
    // The black is filled even-odd through the stencil; without one it would fill its whole box.
    if (!gl.getContextAttributes()?.stencil) throw new Error("no stencil buffer");
    const program = gl.createProgram();
    if (!program) throw new Error("no program");
    this.program = program;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ] as const) {
      const s = gl.createShader(type);
      if (!s) throw new Error("no shader");
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(program, s);
      this.shaders.push(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? "link");
    gl.useProgram(program);
    gl.uniform2f(gl.getUniformLocation(program, "u_size"), this.w, this.h);
    gl.uniform1i(gl.getUniformLocation(program, "u_tex"), 0);
    this.tint = [
      gl.getUniformLocation(program, "u_tint"),
      gl.getUniformLocation(program, "u_mr"),
      gl.getUniformLocation(program, "u_mg"),
      gl.getUniformLocation(program, "u_mb"),
    ];
    gl.uniform1i(this.tint[0] ?? null, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) throw new Error("no buffers");
    this.vao = vao;
    this.vbo = vbo;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const attr = (name: string, size: number, offset: number): void => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    };
    attr("a_pos", 2, 0);
    attr("a_uv", 2, 2);
    attr("a_col", 4, 4);
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.smooth = canvas.width !== w;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (gl.getError() !== gl.NO_ERROR) throw new Error("WebGL 2 failed to set up");
  }

  /**
   * Whether the buffer is another size than the layout. Pages are then sampled smoothly, as the
   * browser would scale a frame: at a ratio that is not whole, the nearest texel makes uneven
   * letters.
   */
  private smooth: boolean;

  resize(w: number, h: number): void {
    this.flush();
    const gl = this.gl;
    this.w = w;
    this.h = h;
    gl.useProgram(this.program);
    gl.uniform2f(gl.getUniformLocation(this.program, "u_size"), w, h);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const smooth = this.canvas.width !== w;
    if (smooth === this.smooth) return;
    this.smooth = smooth;
    const f = smooth ? gl.LINEAR : gl.NEAREST;
    for (const page of this.owned) {
      if (!page.tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, page.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    }
    this.boundPage = null;
  }

  private texture(linear: boolean): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error("no texture");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /** Binds a page's texture, bringing it up to date first. */
  private usePage(page: Page): void {
    if (this.boundPage === page && !page.full && page.pending.length === 0) return;
    this.flush();
    const gl = this.gl;
    if (!page.tex || !this.owned.has(page)) {
      page.tex = this.texture(this.smooth);
      this.owned.add(page);
      page.full = true;
    } else gl.bindTexture(gl.TEXTURE_2D, page.tex);
    if (page.full) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page.canvas);
      page.full = false;
      page.pending = [];
    } else {
      for (const p of page.pending)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, p.x, p.y, gl.RGBA, gl.UNSIGNED_BYTE, p.img);
      page.pending = [];
    }
    this.boundPage = page;
  }

  private push(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    c: Rgba,
  ): void {
    this.quadUv([x0, y0, x1, y0, x1, y1, x0, y1], u0, v0, u1, v1, c);
  }

  private quadUv(
    p: readonly number[],
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    c: Rgba,
  ): void {
    if ((this.n + 6) * STRIDE > this.verts.length) {
      const grown = new Float32Array(this.verts.length * 2);
      grown.set(this.verts);
      this.verts = grown;
    }
    const v = this.verts;
    let i = this.n * STRIDE;
    const corner = (x: number, y: number, u: number, w: number): void => {
      v[i++] = x;
      v[i++] = y;
      v[i++] = u;
      v[i++] = w;
      v[i++] = c[0];
      v[i++] = c[1];
      v[i++] = c[2];
      v[i++] = c[3];
    };
    const [ax, ay, bx, by, cx, cy, dx, dy] = p as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    corner(ax, ay, u0, v0);
    corner(bx, by, u1, v0);
    corner(cx, cy, u1, v1);
    corner(ax, ay, u0, v0);
    corner(cx, cy, u1, v1);
    corner(dx, dy, u0, v1);
    this.n += 6;
  }

  private flush(): void {
    if (this.n === 0) return;
    const gl = this.gl;
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.subarray(0, this.n * STRIDE), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    this.n = 0;
  }

  begin(clear: string): void {
    const gl = this.gl;
    const [r, g, b] = rgba(clear);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    this.boundPage = null;
    this.n = 0;
  }

  ground(img: HTMLCanvasElement, x: number, y: number, s: number): void {
    this.flush();
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.groundTexture(img));
    this.boundPage = null;
    this.push(x, y, x + img.width * s, y + img.height * s, 0, 0, 1, 1, WHITE_RGBA);
    this.flush();
  }

  sprite(r: Region, x: number, y: number, s = 1, a = 1): void {
    this.usePage(r.page);
    const k = r.page.size;
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    this.push(
      x0,
      y0,
      x0 + r.w * s,
      y0 + r.h * s,
      r.x / k,
      r.y / k,
      (r.x + r.w) / k,
      (r.y + r.h) / k,
      // Premultiplied, so the fade scales all four.
      a < 1 ? [a, a, a, a] : WHITE_RGBA,
    );
  }

  /** Solid quads sample the white block of whatever page is bound. */
  private solid(): number {
    if (!this.boundPage) {
      this.blank ??= new Page(WHITE * 2);
      this.usePage(this.blank);
    }
    return this.boundPage ? 2 / this.boundPage.size : 0;
  }

  rect(x: number, y: number, w: number, h: number, c: Rgba): void {
    this.quad([x, y, x + w, y, x + w, y + h, x, y + h], c);
  }

  quad(pts: readonly number[], c: Rgba): void {
    const u = this.solid();
    if (!this.boundPage) return;
    this.quadUv(pts, u, u, u, u, c);
  }

  rings(rings: readonly Float32Array[], c: Rgba, multiply = false): void {
    if (rings.length === 0) return;
    const u = this.solid();
    if (!this.boundPage) return;
    this.flush();
    const gl = this.gl;
    const [x0, y0, x1, y1] = this.stencil(rings, u);
    gl.colorMask(true, true, true, true);
    gl.stencilFunc(gl.EQUAL, 1, 1);
    gl.stencilOp(gl.ZERO, gl.ZERO, gl.ZERO);
    if (multiply) gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    this.quadUv([x0, y0, x1, y0, x1, y1, x0, y1], u, u, u, u, c);
    this.flush();
    if (multiply) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.STENCIL_TEST);
  }

  /**
   * Fills the stencil with the rings even-odd and leaves the stencil test on with colour
   * writes off. Returns the rings' bounding box.
   */
  private stencil(rings: readonly Float32Array[], u: number): [number, number, number, number] {
    const gl = this.gl;
    // Each ring as a fan from its first point, inverting the stencil: what is covered an odd
    // number of times is inside.
    gl.enable(gl.STENCIL_TEST);
    gl.colorMask(false, false, false, false);
    gl.stencilFunc(gl.ALWAYS, 0, 1);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT);
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const ring of rings) {
      const count = ring.length / 2;
      if (count < 3) continue;
      const tri = new Float32Array((count - 2) * 3 * STRIDE);
      const ax = ring[0] as number;
      const ay = ring[1] as number;
      let i = 0;
      const put = (x: number, y: number): void => {
        tri[i] = x;
        tri[i + 1] = y;
        tri[i + 2] = u;
        tri[i + 3] = u;
        tri[i + 7] = 1;
        i += STRIDE;
      };
      for (let k = 1; k + 1 < count; k++) {
        put(ax, ay);
        put(ring[k * 2] as number, ring[k * 2 + 1] as number);
        put(ring[k * 2 + 2] as number, ring[k * 2 + 3] as number);
      }
      for (let k = 0; k < ring.length; k += 2) {
        x0 = Math.min(x0, ring[k] as number);
        x1 = Math.max(x1, ring[k] as number);
        y0 = Math.min(y0, ring[k + 1] as number);
        y1 = Math.max(y1, ring[k + 1] as number);
      }
      gl.bufferData(gl.ARRAY_BUFFER, tri, gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, i / STRIDE);
    }
    return [x0, y0, x1, y1];
  }

  groundIn(rings: readonly Float32Array[], layers: readonly Layer[], m: Matrix): void {
    if (rings.length === 0) return;
    const u = this.solid();
    if (!this.boundPage) return;
    this.flush();
    const gl = this.gl;
    // Only the rings' box is drawn: a band round the open ground is drawn over its own box, not
    // the whole frame, which matters where the GPU is the CPU.
    const [x0, y0, x1, y1] = this.stencil(rings, u);
    const sx = Math.max(0, Math.floor(x0));
    const sy = Math.max(0, Math.floor(y0));
    const sw = Math.min(this.w, Math.ceil(x1)) - sx;
    const sh = Math.min(this.h, Math.ceil(y1)) - sy;
    if (sw <= 0 || sh <= 0) {
      gl.colorMask(true, true, true, true);
      gl.disable(gl.STENCIL_TEST);
      gl.clear(gl.STENCIL_BUFFER_BIT);
      return;
    }
    gl.enable(gl.SCISSOR_TEST);
    // The scissor is in the buffer's pixels, the box in the layout's.
    const k = this.canvas.width / this.w;
    const bx = Math.floor(sx * k);
    const by = Math.floor((this.h - sy - sh) * k);
    gl.scissor(bx, by, Math.ceil((sx + sw) * k) - bx, Math.ceil((this.h - sy) * k) - by);
    gl.colorMask(true, true, true, true);
    gl.stencilFunc(gl.EQUAL, 1, 1);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    const [on, r, g, b] = this.tint;
    gl.uniform1i(on as WebGLUniformLocation, 1);
    gl.uniform4fv(r as WebGLUniformLocation, m[0] as number[]);
    gl.uniform4fv(g as WebGLUniformLocation, m[1] as number[]);
    gl.uniform4fv(b as WebGLUniformLocation, m[2] as number[]);
    for (const { img, x, y, s } of layers) {
      gl.bindTexture(gl.TEXTURE_2D, this.groundTexture(img));
      this.push(x, y, x + img.width * s, y + img.height * s, 0, 0, 1, 1, WHITE_RGBA);
      this.flush();
    }
    this.boundPage = null;
    gl.uniform1i(on as WebGLUniformLocation, 0);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.clear(gl.STENCIL_BUFFER_BIT);
  }

  private shade: Rgba = [0, 0, 0, -1];

  shadowsBegin(c: Rgba): void {
    this.flush();
    const gl = this.gl;
    this.shade = [c[0], c[1], c[2], -c[3]];
    // Each pixel the layer covers is marked in the stencil's second bit, and a marked pixel is
    // not drawn again. The silhouette mode discards empty texels, so they mark nothing.
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.NOTEQUAL, 2, 2);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
  }

  /** The layer's silhouettes by atlas page, put down page by page at `shadowsEnd`. */
  private shadows = new Map<Page, { r: Region; pts: readonly number[] }[]>();

  shadow(r: Region, pts: readonly number[]): void {
    const queued = this.shadows.get(r.page);
    if (queued) queued.push({ r, pts });
    else this.shadows.set(r.page, [{ r, pts }]);
  }

  shadowPolygon(pts: readonly number[]): void {
    const u = this.solid();
    if (!this.boundPage) return;
    const n = pts.length / 2;
    const ax = pts[0] as number;
    const ay = pts[1] as number;
    // A fan from the first point, each triangle as a quad with its last corner doubled.
    for (let i = 1; i + 1 < n; i++) {
      const bx = pts[i * 2] as number;
      const by = pts[i * 2 + 1] as number;
      const cx = pts[i * 2 + 2] as number;
      const cy = pts[i * 2 + 3] as number;
      this.quadUv([ax, ay, bx, by, cx, cy, cx, cy], u, u, u, u, this.shade);
    }
  }

  shadowsEnd(): void {
    // The layer is one flat shape whatever the order, so it goes down a page at a time.
    for (const [page, queued] of this.shadows) {
      this.usePage(page);
      const k = page.size;
      for (const { r, pts } of queued)
        this.quadUv(pts, r.x / k, r.y / k, (r.x + r.w) / k, (r.y + r.h) / k, this.shade);
    }
    this.shadows.clear();
    this.flush();
    const gl = this.gl;
    gl.disable(gl.STENCIL_TEST);
    gl.clear(gl.STENCIL_BUFFER_BIT);
  }

  end(): void {
    this.flush();
  }

  finish(): void {
    const gl = this.gl;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
  }

  /** A ground bitmap's texture, made on first use. */
  private groundTexture(img: HTMLCanvasElement): WebGLTexture {
    let tex = this.grounds.get(img);
    if (!tex) {
      tex = this.texture(true);
      this.gl.texImage2D(
        this.gl.TEXTURE_2D,
        0,
        this.gl.RGBA,
        this.gl.RGBA,
        this.gl.UNSIGNED_BYTE,
        img,
      );
      this.grounds.set(img, tex);
    }
    return tex;
  }

  upload(img: HTMLCanvasElement): void {
    if (this.grounds.has(img)) return;
    this.flush();
    this.groundTexture(img);
    this.boundPage = null;
  }

  forget(img: HTMLCanvasElement): void {
    const tex = this.grounds.get(img);
    if (tex) this.gl.deleteTexture(tex);
    this.grounds.delete(img);
  }

  refresh(img: HTMLCanvasElement): void {
    const tex = this.grounds.get(img);
    if (!tex) return;
    const gl = this.gl;
    this.flush();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    this.boundPage = null;
  }

  dispose(): void {
    const gl = this.gl;
    for (const tex of this.grounds.values()) gl.deleteTexture(tex);
    this.grounds.clear();
    for (const page of this.owned) {
      if (page.tex) gl.deleteTexture(page.tex);
      page.tex = null;
      page.full = true;
    }
    this.owned.clear();
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
    for (const s of this.shaders) gl.deleteShader(s);
    gl.deleteProgram(this.program);
  }
}

/** Canvas 2D, drawing straight from the pages. */
export class FlatPainter implements Painter {
  readonly kind = "canvas";
  readonly maxTexture = 2048;
  private readonly g: CanvasRenderingContext2D;
  private w: number;
  private h: number;

  constructor(canvas: HTMLCanvasElement) {
    const g = canvas.getContext("2d");
    if (!g) throw new Error("no Canvas 2D");
    this.g = g;
    this.w = canvas.width;
    this.h = canvas.height;
  }

  /** Canvas 2D is only drawn at one buffer pixel a layout pixel, so the two sizes are one. */
  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.layer = null;
  }

  private style(c: Rgba): string {
    const a = c[3] || 1;
    const to = (v: number): number => Math.round((v / a) * 255);
    return `rgba(${to(c[0])},${to(c[1])},${to(c[2])},${c[3]})`;
  }

  begin(clear: string): void {
    this.g.imageSmoothingEnabled = false;
    this.g.fillStyle = clear;
    this.g.fillRect(0, 0, this.w, this.h);
  }

  ground(img: HTMLCanvasElement, x: number, y: number, s: number): void {
    this.g.imageSmoothingEnabled = true;
    this.g.drawImage(img, x, y, img.width * s, img.height * s);
    this.g.imageSmoothingEnabled = false;
  }

  sprite(r: Region, x: number, y: number, s = 1, a = 1): void {
    this.g.globalAlpha = a;
    this.g.drawImage(
      r.page.canvas,
      r.x,
      r.y,
      r.w,
      r.h,
      Math.round(x),
      Math.round(y),
      r.w * s,
      r.h * s,
    );
    this.g.globalAlpha = 1;
  }

  rect(x: number, y: number, w: number, h: number, c: Rgba): void {
    this.g.fillStyle = this.style(c);
    this.g.fillRect(x, y, w, h);
  }

  quad(pts: readonly number[], c: Rgba): void {
    const g = this.g;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      if (i === 0) g.moveTo(pts[i] as number, pts[i + 1] as number);
      else g.lineTo(pts[i] as number, pts[i + 1] as number);
    }
    g.closePath();
    g.fillStyle = this.style(c);
    g.fill();
  }

  rings(rings: readonly Float32Array[], c: Rgba, multiply = false): void {
    const g = this.g;
    g.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        if (i === 0) g.moveTo(ring[i] as number, ring[i + 1] as number);
        else g.lineTo(ring[i] as number, ring[i + 1] as number);
      }
      g.closePath();
    }
    g.fillStyle = this.style(c);
    if (multiply) g.globalCompositeOperation = "multiply";
    g.fill("evenodd");
    g.globalCompositeOperation = "source-over";
  }

  /** Ground bitmaps put through a matrix, made once each: Canvas 2D has no colour matrix. */
  private readonly tinted = new Map<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();

  groundIn(rings: readonly Float32Array[], layers: readonly Layer[], m: Matrix): void {
    if (rings.length === 0) return;
    const key = m.map((row) => row.join(",")).join(";");
    const g = this.g;
    g.save();
    g.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        if (i === 0) g.moveTo(ring[i] as number, ring[i + 1] as number);
        else g.lineTo(ring[i] as number, ring[i + 1] as number);
      }
      g.closePath();
    }
    g.clip("evenodd");
    for (const { img, x, y, s } of layers) {
      let byM = this.tinted.get(img);
      if (!byM) {
        byM = new Map();
        this.tinted.set(img, byM);
      }
      let copy = byM.get(key);
      if (!copy) {
        copy = recoloured(img, m);
        byM.set(key, copy);
      }
      this.ground(copy, x, y, s);
    }
    g.restore();
  }

  /** The shadow layer: silhouettes laid opaque, then put down once at the shadow's strength. */
  private layer: CanvasRenderingContext2D | null = null;
  private shade: Rgba = [0, 0, 0, 1];

  shadowsBegin(c: Rgba): void {
    if (!this.layer) {
      const canvas = document.createElement("canvas");
      canvas.width = this.w;
      canvas.height = this.h;
      this.layer = canvas.getContext("2d");
    }
    const l = this.layer as CanvasRenderingContext2D;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, this.w, this.h);
    l.imageSmoothingEnabled = false;
    this.shade = c;
  }

  shadow(r: Region, pts: readonly number[]): void {
    const l = this.layer as CanvasRenderingContext2D;
    const [x0, y0, x1, y1, , , x3, y3] = pts as [
      number,
      number,
      number,
      number,
      0,
      0,
      number,
      number,
    ];
    l.setTransform((x1 - x0) / r.w, (y1 - y0) / r.w, (x3 - x0) / r.h, (y3 - y0) / r.h, x0, y0);
    l.drawImage(r.page.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    l.setTransform(1, 0, 0, 1, 0, 0);
  }

  shadowPolygon(pts: readonly number[]): void {
    const l = this.layer as CanvasRenderingContext2D;
    l.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      if (i === 0) l.moveTo(pts[i] as number, pts[i + 1] as number);
      else l.lineTo(pts[i] as number, pts[i + 1] as number);
    }
    l.closePath();
    l.fillStyle = "#000000";
    l.fill();
  }

  shadowsEnd(): void {
    const l = this.layer as CanvasRenderingContext2D;
    const a = this.shade[3];
    l.globalCompositeOperation = "source-in";
    l.fillStyle = this.style([this.shade[0] / a, this.shade[1] / a, this.shade[2] / a, 1]);
    l.fillRect(0, 0, this.w, this.h);
    l.globalCompositeOperation = "source-over";
    this.g.globalAlpha = a;
    this.g.drawImage(l.canvas, 0, 0);
    this.g.globalAlpha = 1;
  }

  end(): void {}

  finish(): void {
    this.g.getImageData(0, 0, 1, 1);
  }

  upload(): void {}

  forget(img: HTMLCanvasElement): void {
    this.tinted.delete(img);
  }

  refresh(img: HTMLCanvasElement): void {
    this.tinted.delete(img);
  }

  dispose(): void {}
}

/** A bitmap with each pixel's colour put through a colour matrix. */
export function recoloured(img: HTMLCanvasElement, m: Matrix): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = img.width;
  out.height = img.height;
  const g = out.getContext("2d") as CanvasRenderingContext2D;
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, out.width, out.height);
  const p = data.data;
  const [r, gr, b] = m as [number[], number[], number[]];
  const k = (row: number[], c0: number, c1: number, c2: number): number =>
    (row[0] as number) * c0 +
    (row[1] as number) * c1 +
    (row[2] as number) * c2 +
    (row[3] as number) * 255;
  for (let i = 0; i < p.length; i += 4) {
    const c0 = p[i] as number;
    const c1 = p[i + 1] as number;
    const c2 = p[i + 2] as number;
    p[i] = k(r, c0, c1, c2);
    p[i + 1] = k(gr, c0, c1, c2);
    p[i + 2] = k(b, c0, c1, c2);
  }
  g.putImageData(data, 0, 0);
  return out;
}
