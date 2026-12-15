// Ground coordinates relative to the end of the Flax path.
let linenGround;
function paintLinenGround() {
  const sheet = new OffscreenCanvas(510, 222);
  const ink = sheet.getContext("2d");
  ink.scale(3, 3);
  ink.translate(117, 104);
  const { disc, rod, path } = ironwork(ink);
  let seed = 608;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 8; i++) disc(-27, -54, 80 - i * 3, 20 - i, "#26312b0d");
  path("M-83 -63L24 -53L43 -44Q34 -42 20 -44L-70 -51Z", "#29292536");
  // Woven hazel at the woodland edge.
  for (let i = 0; i < 6; i++) {
    const x = -101 + i * 7;
    const y = -49 - i * 4;
    rod(x, y, x - 1, y - 14, 2.3, "#38261d");
    rod(x - 0.65, y - 5, x - 1.6, y - 14, 0.64, "#c09360");
    if (i === 5) break;
    for (let row = 0; row < 6; row++) {
      const top = y - row * 1.6 - 1;
      rod(x - 1, top, x + 7, top - 4, 1.75, "#36271e");
      rod(x - 1, top - 0.4, x + 7, top - 4.4, 0.8, (row + i) % 2 ? "#815839" : "#b68d60");
    }
  }
  for (const [x, y] of [
    [-83, -63],
    [24, -53],
  ]) {
    rod(x, y, x + 16, y + 8, 3, "#25251e65");
    rod(x + 8, y + 1, x, y - 26, 3, "#443324");
    rod(x + 7, y, x - 1, y - 26, 0.81, "#ae8357");
    rod(x, y, x - 1, y - 35, 4.5, "#302420");
    rod(x - 0.52, y - 1, x - 1.5, y - 35, 2.7, "#895b3e");
    rod(x - 1.6, y - 4, x - 2.53, y - 34, 0.6, "#ebc692");
    disc(x - 1, y - 35, 2.2, 1, "#d2ad7c");
    for (let j = 0; j < 3; j++) rod(x - 3, y - 31 + j, x + 1, y - 32 + j, 0.82, "#d6be89");
  }
  path("M-84 -94Q-35 -81 23 -84", "#392d25", 1.4);
  path("M-84 -94Q-35 -81 23 -84", "#d7bf93", 0.55);
  for (const [x, y, w, h] of [
    [-92, -53, 18, 10],
    [-81, -68, 8, 16],
    [-85, -83, 9, 8],
    [25, -53, 12, 5],
    [-66, -55, 10, 6],
  ]) {
    disc(x, y, w, 3, "#172d2759");
    for (let i = 0; i < 105; i++) {
      const dx = (random() * 2 - 1) * w;
      const dy = Math.sqrt(1 - (dx / w) ** 2) * random() * h;
      const tone = Math.min(3, Math.floor((dy / h) * 3 + random()));
      rod(
        x + dx,
        y - dy,
        x + dx - 2 + random() * 4,
        y - dy - 1 - random() * 2,
        1 + random() * 2,
        ["#24322b", "#43573a", "#77804a", "#b6b777"][tone],
      );
    }
    if (x > -75) continue;
    for (let j = 0; j < 6; j++) {
      const left = x + (random() - 0.5) * w * 1.35,
        top = y - h * random() * 0.72 - 3;
      disc(left, top, 1.9, 1.6, "#862f40");
      disc(left - 0.45, top - 0.65, 1.35, 1, "#df8079");
      disc(left - 0.9, top - 1.25, 0.78, 0.51, "#f7d6b2");
    }
  }
  return sheet;
}

function drawLinen(ink, left, base, clock) {
  linenGround ??= paintLinenGround();
  ink.save();
  ink.translate(left, base);
  ink.drawImage(linenGround, -117, -104, 170, 74);
  const { path, rod, wash } = ironwork(ink);
  for (const [x, y, h] of [
    [-47, -87, 23],
    [-38, -86, 21],
    [-29, -85, 25],
    [-18, -84, 19],
  ]) {
    ink.save();
    ink.translate(x, y);
    const drift = 1.5 + Math.sin(clock * 0.23 - x * 0.07);
    for (let i = 0; i < 10; i++) {
      const side = i * 0.65 - 3;
      const end = side * 1.15 + drift;
      const tip = h - Math.abs(side) + Math.sin(i * 4 + x) * 1.5;
      path(
        `M${side} 2 Q${side} -4 ${side * 0.8} 1 C${side} 4 ${-side} 7 ${end} ${tip}`,
        ["#61432b", "#ab8151", "#cfaa73", "#e1c991", "#a17a47"][i % 5],
        1.15,
      );
    }
    rod(-2, 6, 2, 5, 1.8, "#64382d");
    rod(-2, 5.5, 2, 4.5, 0.57, "#db9a66");
    ink.restore();
  }
  for (const [x, y, w, h, slope] of [
    [-76, -92, 19, 22, 3.8],
    [-9, -84, 24, 27, 0.1],
  ]) {
    ink.save();
    ink.translate(x, y);
    const phase = clock * 0.23 - x * 0.07;
    const wind = 2.4 + Math.sin(phase) * 1.8 + Math.sin(phase * 0.47) * 1.2;
    const edge = h + slope - wind * 0.55;
    const hem = (lift) => `M${wind} ${h - lift}q4 -1.7 7 .2T${w + wind} ${edge - lift}`;
    const cloth = `${hem(0)}Q${w - 1} 10 ${w} ${slope}L0 0Q-1 12 ${wind} ${h}Z`;
    path(cloth, "#362d28", 1.2);
    path(
      cloth,
      wash(
        0,
        0,
        w,
        -wind,
        "#ad9c83",
        "#dcd5b9",
        "#cec2a4",
        "#999384",
        "#cec6b2",
        "#e7dfc8",
        "#b9ac97",
      ),
    );
    ink.save();
    ink.clip(new Path2D(cloth));
    path(cloth, wash(0, 0, 0, h, "#61544183", "#fff6d912", "#4443544d"));
    for (let n = 1; n < w; n += 1.4) path(`M${n} 0q-1 14 ${wind} ${h + 3}`, "#fffadd4a", 0.42);
    for (const lift of [2, 3.7])
      path(hem(lift), w === 19 ? "#465668" : "#914737", lift === 2 ? 0.5 : 1);
    ink.restore();
    rod(0, 0, w, slope, 1.1, "#f8e6be");
    for (const u of [0.1, 0.9])
      rod(w * u, u * slope - 1, w * u + 0.3, u * slope + 2, 1.21, "#7d5332");
    ink.restore();
  }
  ink.restore();
}
