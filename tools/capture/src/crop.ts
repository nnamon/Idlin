// Mockup hack for #543 (not for main): cuts a full-size crop out of a still.
// node tools/capture/src/crop.ts <in.png> <out.png> <left> <top> <width> <height> [scale]
// A scale above 1 blows each pixel up to scale by scale, for looking only.

import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const [src, dst, l, t, w, h, s = "1"] = process.argv.slice(2);
const png = PNG.sync.read(readFileSync(src as string));
const left = Number(l);
const top = Number(t);
const width = Number(w);
const height = Number(h);
const scale = Number(s);
const out = new PNG({ width: width * scale, height: height * scale });
for (let y = 0; y < height * scale; y++) {
  for (let x = 0; x < width * scale; x++) {
    const from = ((top + Math.floor(y / scale)) * png.width + left + Math.floor(x / scale)) * 4;
    const to = (y * width * scale + x) * 4;
    for (let c = 0; c < 4; c++) out.data[to + c] = png.data[from + c] as number;
  }
}
writeFileSync(dst as string, PNG.sync.write(out));
