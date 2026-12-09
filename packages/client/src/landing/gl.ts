// Draws baked bitmaps through WebGL 2 as batched textured quads, the way the
// #750 proof drew the landing: the bitmaps are packed into atlas textures
// once, then every sprite is two triangles sampled at the nearest texel, so a
// sprite drawn at whole pixels lands exactly as it was baked and one drawn at
// three times is a clean enlargement. Canvas 2D stands in where there's no
// WebGL 2.

/** A bitmap put down with its top left at (x, y), `s` times its size. */
export interface Sprite {
  readonly img: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
  readonly s?: number;
}

/** The largest texture an atlas is made, and the largest bitmap that shares one. */
const ATLAS = 4096;
const SHARED = 1024;

interface Place {
  readonly tex: number;
  readonly u: number;
  readonly v: number;
}

/** Shelf packing: bitmaps in rows down each atlas, a new atlas when one fills. */
function pack(imgs: readonly HTMLCanvasElement[]): {
  places: Map<HTMLCanvasElement, Place>;
  sheets: { w: number; h: number; imgs: HTMLCanvasElement[] }[];
} {
  const places = new Map<HTMLCanvasElement, Place>();
  const sheets: { w: number; h: number; imgs: HTMLCanvasElement[] }[] = [];
  let x = 0;
  let y = 0;
  let row = 0;
  let current = -1;
  const sorted = [...imgs].sort((a, b) => b.height - a.height);
  for (const img of sorted) {
    if (img.width > SHARED || img.height > SHARED) {
      sheets.push({ w: img.width, h: img.height, imgs: [img] });
      places.set(img, { tex: sheets.length - 1, u: 0, v: 0 });
      continue;
    }
    if (current < 0 || x + img.width > ATLAS) {
      x = 0;
      y += row;
      row = 0;
    }
    if (current < 0 || y + img.height > ATLAS) {
      sheets.push({ w: ATLAS, h: 0, imgs: [] });
      current = sheets.length - 1;
      x = 0;
      y = 0;
      row = 0;
    }
    const sheet = sheets[current] as { w: number; h: number; imgs: HTMLCanvasElement[] };
    places.set(img, { tex: current, u: x, v: y });
    sheet.imgs.push(img);
    sheet.h = Math.max(sheet.h, y + img.height);
    x += img.width;
    row = Math.max(row, img.height);
  }
  return { places, sheets };
}

const VERT = `#version 300 es
in vec2 a_pos;
in vec2 a_uv;
uniform vec2 u_size;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos / u_size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
out vec4 o;
void main() { o = texture(u_tex, v_uv); }`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type) as WebGLShader;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "");
  return s;
}

/**
 * Draws `sprites` in order over `background` on `canvas`. Returns which renderer drew them.
 * The atlas each bitmap went into, and how many, are in `stats`.
 */
export function drawSprites(
  canvas: HTMLCanvasElement,
  background: string,
  sprites: readonly Sprite[],
): { renderer: "webgl" | "canvas"; atlases: number } {
  const gl = canvas.getContext("webgl2", {
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    antialias: false,
  });
  if (!gl) {
    const g = canvas.getContext("2d") as CanvasRenderingContext2D;
    g.imageSmoothingEnabled = false;
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, canvas.height);
    for (const s of sprites) {
      const k = s.s ?? 1;
      g.drawImage(s.img, Math.round(s.x), Math.round(s.y), s.img.width * k, s.img.height * k);
    }
    return { renderer: "canvas", atlases: 0 };
  }
  const { places, sheets } = pack([...new Set(sprites.map((s) => s.img))]);
  const program = gl.createProgram() as WebGLProgram;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.uniform2f(gl.getUniformLocation(program, "u_size"), canvas.width, canvas.height);
  gl.uniform1i(gl.getUniformLocation(program, "u_tex"), 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const textures = sheets.map((sheet) => {
    const page = document.createElement("canvas");
    page.width = sheet.w;
    page.height = Math.max(1, sheet.h);
    const g = page.getContext("2d") as CanvasRenderingContext2D;
    for (const img of sheet.imgs) {
      const p = places.get(img) as Place;
      g.drawImage(img, p.u, p.v);
    }
    const tex = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page);
    return { tex, w: page.width, h: page.height };
  });
  const [r, g2, b] = [1, 3, 5].map((i) => Number.parseInt(background.slice(i, i + 2), 16) / 255);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(r as number, g2 as number, b as number, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  const pos = gl.getAttribLocation(program, "a_pos");
  const uv = gl.getAttribLocation(program, "a_uv");
  gl.enableVertexAttribArray(pos);
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 16, 0);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 16, 8);
  // Runs of sprites on one texture go down as one draw.
  let batch: number[] = [];
  let tex = -1;
  const flush = (): void => {
    if (batch.length === 0 || tex < 0) return;
    const t = textures[tex] as { tex: WebGLTexture };
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(batch), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, batch.length / 4);
    batch = [];
  };
  for (const s of sprites) {
    const p = places.get(s.img) as Place;
    if (p.tex !== tex) {
      flush();
      tex = p.tex;
    }
    const t = textures[p.tex] as { w: number; h: number };
    const k = s.s ?? 1;
    const x0 = Math.round(s.x);
    const y0 = Math.round(s.y);
    const x1 = x0 + s.img.width * k;
    const y1 = y0 + s.img.height * k;
    const u0 = p.u / t.w;
    const v0 = p.v / t.h;
    const u1 = (p.u + s.img.width) / t.w;
    const v1 = (p.v + s.img.height) / t.h;
    batch.push(x0, y0, u0, v0, x1, y0, u1, v0, x1, y1, u1, v1);
    batch.push(x0, y0, u0, v0, x1, y1, u1, v1, x0, y1, u0, v1);
  }
  flush();
  return { renderer: "webgl", atlases: sheets.length };
}
