// Mockup hack for #543 (not for main): the drawn pictures still C uses, from
// freely licensed files in public/art543/ (CREDITS.md there says where each
// comes from). They are loaded and re-inked in the plate's sepia before the
// scene is made.

export const SPRITES = new Map<string, HTMLCanvasElement>();

/** The files to load, by name. */
export const FILES = [
  "treePine",
  "treePineLarge",
  "treePines",
  "treePinesSmall",
  "bush",
  "rocks",
  "rocksA",
  "rocksB",
  "rocksMountain",
  "rocksTall",
] as const;

/** The ink the black line art is redrawn in. */
const SEPIA = "#2f2621";

export async function loadSprites(): Promise<void> {
  await Promise.all(
    FILES.map(
      (name) =>
        new Promise<void>((done, fail) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext("2d");
            if (!ctx) return fail(new Error("no 2d context"));
            ctx.drawImage(img, 0, 0);
            ctx.globalCompositeOperation = "source-in";
            ctx.fillStyle = SEPIA;
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.globalCompositeOperation = "source-over";
            fillInside(ctx, c.width, c.height, name.startsWith("rock") ? FILL_ROCK : FILL_TREE);
            SPRITES.set(name, c);
            done();
          };
          img.onerror = () => fail(new Error(`could not load art543/${name}.png`));
          img.src = `./art543/${name}.png`;
        }),
    ),
  );
}

/** The washes laid inside a stamp's outline: the wood's growth, a ridge's rock, on paper. */
const FILL_TREE = [198, 210, 165] as const;
const FILL_ROCK = [216, 206, 188] as const;

/**
 * Fills what the line art closes in: every clear pixel that cannot be reached from the picture's
 * edge without crossing ink takes the wash, so a stamp laid over another hides what is behind.
 */
function fillInside(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rgb: readonly [number, number, number],
): void {
  const img = ctx.getImageData(0, 0, w, h);
  const a = img.data;
  const open = (i: number): boolean => (a[i * 4 + 3] as number) < 60;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length > 0) {
    const i = stack.pop() as number;
    if (seen[i] || !open(i)) continue;
    seen[i] = 1;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || !open(i)) continue;
    const k = (a[i * 4 + 3] as number) / 255;
    a[i * 4] = Math.round((a[i * 4] as number) * k + rgb[0] * (1 - k));
    a[i * 4 + 1] = Math.round((a[i * 4 + 1] as number) * k + rgb[1] * (1 - k));
    a[i * 4 + 2] = Math.round((a[i * 4 + 2] as number) * k + rgb[2] * (1 - k));
    a[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
