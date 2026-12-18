// The broken edge stays with the departing bank. Only the loose plates drift.
function drawShelfBreak(world, fraction) {
  const split = world.packs[0]?.splitAt;
  if (split == null || regionIndex(world) !== 5) return;
  const age = world.tick + fraction - split;
  const { sin, cos } = Math;
  pen.save();
  const { path, disc, wash } = ironwork(pen);
  pen.translate(1230, 380 + ridgeRise);
  const cracks = [
    [
      "M324 -53L303 -44 287 -46 256 -34 236 -38 213 -28 206 -30 173 -17 160 -20 140 -14 103 -3 90 -5 61 3 49 -1 27 5 12 -5 -5 -7 -14 1 -28 -1 -39 14 -52 18 -63 38 -73 42",
      0,
    ],
    ["M61 3L56 12 37 20 31 29 36 35 27 52", 2.1],
    ["M12 -5L2 -12 -12 -12 -24 -17 -51 -12 -58 -15 -88 -8", 2.9],
    ["M-28 -1L-44 -6 -63 1 -67 8 -78 10 -97 26", 3.8],
    ["M-39 14L-29 23 -31 28 -14 39 -13 51", 4.5],
  ];
  for (const [shape, start] of cracks) {
    if (age < start) continue;
    pen.setLineDash([Math.max(0.1, (age - start) * (start === 0 ? 92 : 48)), 500]);
    path(shape, "#e2fbf8c9", 2.4);
    path(shape, "#1d475ccc", 0.95);
    pen.setLineDash([]);
  }
  if (age < 5) {
    pen.restore();
    return;
  }
  const open = smoothUnit((age - 5) / 8);
  const edge =
    "M-62 39L-52 18 -39 14 -28 -1 -14 1 -5 -7 12 -5 27 5 49 -1 61 3 56 12 37 20 31 29 36 35 26 54";
  const pool = edge + "Q6 56 -8 50L-27 59 -55 51Z";
  pen.save();
  pen.globalAlpha = open;
  path(pool, wash(0, 1, 4, 55, "#183947", "#204455", "#316272", "#6694a0", "#487480"));
  pen.save();
  pen.clip(new Path2D(pool));
  for (let i = 0; i < 64; i++) {
    const x = sin(i * 7.91) * 49 + sin(age * 0.14 + i) * 2;
    const y = 2 + ((i * 17.71) % 56);
    disc(
      x,
      y,
      2 + 5 * (1 + cos(i * 4.2)),
      0.35 + 0.43 * (1 + sin(i)),
      ["#162f4744", "#e8fff948", "#95c2c96d"][i % 3],
    );
  }
  pen.restore();
  pen.save();
  pen.translate(0, 5);
  path(edge, "#133444a6", 5);
  pen.restore();
  shelfRim ??= paintShelfRim(edge);
  pen.drawImage(shelfRim, -80, -18, 160, 88);
  pen.restore();
  const plates = [
    [-13, 18, -16, 28, 0.18, "M-21 2L-13 -10 0 -10 9 -15 21 -12 14 -1 18 3 8 10 -6 7 -15 13Z"],
    [23, 13, -4, 21, -0.38, "M-15 -7L-9 -14 3 -6 20 -10 16 -3 3 3 -2 10 -11 7Z"],
    [6, 37, -21, 36, 0.27, "M-13 -8L-5 -6 7 -13 13 -10 22 1 17 10 3 7 -4 11 -16 4Z"],
    [-37, 34, -41, 38, -0.19, "M-12 3L-5 -8 1 -9 9 0 5 8 -8 8Z"],
  ];
  for (const [i, [x, y, dx, dy, angle, shape]] of plates.entries()) {
    const t = Math.max(0, Math.min(1, (age - 5 - i * 1.3) / 23));
    const drift = 1 - (1 - t) ** 3;
    const swell = sin(t * 10) * 5 * (1 - t) + t * sin(age * 0.21 + i) * 0.85;
    pen.save();
    pen.globalAlpha = smoothUnit((age - 5) / 3);
    pen.translate(x + dx * drift + sin(i + age * 0.1) * t * 2, y + dy * drift + swell);
    pen.rotate(angle * drift + 0.034 * sin(age * 0.21 + i));
    disc(0, 8, 21, 6, "#1234464f");
    pen.translate(0, 6);
    path(shape, "#204558");
    pen.translate(0, -2);
    path(shape, wash(-15, 4, 14, 2, "#386b7c", "#73aaba", "#3e7286", "#86c1c8"));
    pen.translate(0, -4);
    path(shape, wash(-3, -11, 0, 9, "#78acb9", "#c3e3e7", "#b2d3d9", "#e6f5ef"));
    path(shape, "#edf7f4aa", 0.8);
    pen.clip(new Path2D(shape));
    for (let n = 0; n < 24; n++)
      disc(
        15 * sin(n * 4 + i),
        10 * cos(n * 7),
        1.3 + (n % 5),
        0.72,
        n % 3 ? "#f9ffff69" : "#638da043",
      );
    path("M-16 6L-3 0 3 1 14 -9M-3 0L-6 -4 -3 -11", "#558c996b", 0.7);
    pen.restore();
  }
  for (let i = 0; i < 25; i++) {
    const phase = (age - 5 - (i % 7)) / 10;
    if (phase < 0 || phase > 1) continue;
    const x = 47 * sin(i * 8.15) + phase * 13 * cos(i);
    const y = 21 + 12 * cos(i * 7) + phase * 24 - 76 * phase * (1 - phase);
    disc(x, y, 1 + (i % 3), 1.3, "#f0ffffdc");
  }
  pen.restore();
}

let shelfRim;
function paintShelfRim(edge) {
  const layer = new OffscreenCanvas(320, 176);
  const brush = layer.getContext("2d");
  brush.scale(2, 2);
  brush.translate(80, 18);
  const { path, disc, wash } = ironwork(brush);
  const { sin, cos } = Math;
  const ledge = [
    [-62, 39],
    [-52, 18],
    [-39, 14],
    [-28, -1],
    [-14, 1],
    [-5, -7],
    [12, -5],
    [27, 5],
    [49, -1],
    [61, 3],
    [56, 12],
    [37, 20],
    [31, 29],
    [36, 35],
    [26, 54],
  ];
  path(edge, "#3a6475", 4.2);
  for (let i = 1; i < ledge.length; i++) {
    const [x, y] = ledge[i - 1],
      [end, foot] = ledge[i];
    const span = Math.hypot(end - x, foot - y);
    const tall = 2.8 + 2.3 * cos(i * 2.8);
    const bed = wash(x, y - 4, x, foot + 6, "#b9d5d7", "#73a4af", "#295164");
    path(`M${x} ${y - 2}L${end} ${foot - 2}v${tall + 2}L${x} ${y + 6}Z`, bed);
    for (let n = 0; n < span; n += 1.25) {
      const p = i * 23 + n * 11.7;
      const a = x + ((end - x) * n) / span,
        b = y + ((foot - y) * n) / span + sin(p) * 1.3;
      const ridge = 2 + 1.4 * cos(p * 2.2);
      disc(a, b + 2, ridge * 0.48, 2.4 + sin(p), n % 3 < 1 ? "#27445889" : "#8ebac18c");
      disc(
        a,
        b - 2,
        ridge + 1,
        1.6 + sin(p * 0.41),
        ["#c4dcdfce", "#9abec6bb", "#f7f9f1bc", "#d2e4e6d1"][Math.floor(n) % 4],
      );
      if (sin(p * 6) > 0.1) disc(a - 0.5, b - 3.2, ridge, 0.98, "#fbfffae8");
      if (cos(p * 3) > 0.3) disc(a + sin(p) * 3, b + 5 + 4 * sin(p * 1.7), 1.6, 0.58, "#d8f5f4b0");
    }
  }
  return layer;
}
