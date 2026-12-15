// The ground painter stamps these at the same root as the orchard trees.
// Each study has its own seed so revising a limb cannot move a later road verge.
function paintBasinWoods(tools, flowers) {
  const { study, rand, pick, mist, path, stroke, patch, spray, scatter } = tools;
  const birch = ["#1a3031", "#304942", "#466456", "#68846a", "#8da379", "#b4bd8d"];
  const pine = ["#122428", "#1c3134", "#233d39", "#3d5a4d", "#677c5c", "#97a375"];
  const bracken = ["#182928", "#303b2c", "#505338", "#797341", "#a79b5f"];
  function root(wide, fronds) {
    mist(22, 2, wide * 1.44, 13, "#14252be3");
    scatter(24, 1, wide, 8, ["#16262db3", "#212d2978"], 68, 6, 0.06);
    for (let n = 0; n < fronds; n++) {
      const x = rand(wide * 1.12) - wide * 0.56;
      spray(x, rand(7) - 5, 4 + rand(10), 3 + rand(5), bracken, 42, 2.6, -0.3);
    }
  }
  function bark(d, width, light) {
    path(d, "#242527", width + 0.8);
    path(d, light ? "#837d69" : "#553e34", width);
    path(d, light ? "#d9cfaf" : "#876749", width * 0.39);
  }
  function copse() {
    root(56, 8);
    for (let i = 0; i < 3; i++) {
      const x = 9 * i - 10 + rand(5),
        lean = (i - 1) * 17 + rand(18) - 10;
      const height = 90 + rand(44) + (i === 1 ? 22 : 0);
      const mid = x + lean * 0.38 + rand(5);
      bark(`M${x} 0Q${mid} ${-height * 0.44} ${x + lean} ${-height}`, 3 + rand(1.7), true);
      for (let n = 0; n < 23; n++) {
        const t = rand() * 0.65;
        const at = x * (1 - t) ** 2 + 2 * mid * t * (1 - t) + (x + lean) * t * t;
        const y = -height * (0.88 * t + 0.12 * t * t);
        stroke(at - 2, y, at + rand(3), y - 0.5, "#3c372e", 0.45 + rand(1.6));
      }
      for (let n = 0; n < 9; n++) {
        const t = 0.37 + n * 0.068 + rand(0.04);
        const side = n % 2 ? 1 : -1;
        const length = (12 + rand(23)) * (1.25 - t * 0.66);
        const end = x + lean * t + side * length;
        const y = -height * t,
          tip = y - 12 - rand(18);
        path(
          `M${x + lean * t} ${y}q${side * length * 0.27} -15 ${side * length} ${tip - y}`,
          "#393933",
          1.6,
        );
        for (let k = 0; k < 6; k++) {
          const u = rand(),
            across = end - side * u * length * 0.61;
          const start = tip + u * 9 + rand(5),
            drop = 7 + rand(23) * (1 - t * 0.58);
          path(`M${across} ${start}q-3 7 -1 ${drop}`, "#3b503cb3", 0.85);
          spray(across - 1, start + drop * 0.42, 3 + rand(4), drop * 0.64, birch, 67, 2.5, -0.58);
        }
        spray(end - side * 5, tip + 2, 11 + rand(7), 6 + rand(5), birch, 124, 3.2, -side * 0.19);
      }
    }
    spray(-4, 1, 16, 4, bracken, 55, 2.4, -0.15);
  }
  function ridge() {
    root(66, 7);
    const tilt = rand(43) - 14,
      h = 115 + rand(40);
    const trunk = `M0 0C-9 -51 ${tilt + 2} ${-h * 0.55} ${tilt} ${-h}`;
    bark(trunk, 6, false);
    for (let i = 0; i < 12; i++) {
      const t = 0.29 + i * 0.057 + rand(0.05);
      const x = -27 * t * (1 - t) ** 2 + 3 * (tilt + 2) * t * t * (1 - t) + tilt * t ** 3;
      const y = -153 * t * (1 - t) ** 2 - 1.65 * h * t * t * (1 - t) - h * t ** 3;
      const side = rand() < 0.48 ? 1 : -1,
        span = side * (26 + rand(38)) * (1.25 - t);
      const end = x + span,
        tip = y - rand(26) + 5;
      bark(`M${x} ${y}Q${x + span * 0.49} ${tip + rand(15)} ${end} ${tip}`, 2.1 - t, false);
      for (let n = 0; n < 7; n++) {
        const part = rand() * (i < 2 ? 0.54 : 1.23);
        const high = tip - rand(11) + part * (y - tip);
        const across = end - span * part;
        stroke(across, high + 8, across + 3, high, "#352f29", 1.5);
        spray(across + 3, high, 8 + rand(14), 4 + rand(8), pine, 123, 3.5, rand(0.42) - 0.33);
      }
    }
    spray(tilt, -h, 14, 8, pine, 180, 3, -0.12);
    for (let i = 0; i < 22; i++) patch(rand(40) - 20, rand(8), rand(4), 1, pick(bracken));
  }
  // On the sheltered slopes the boughs hang almost to the ground. The
  // open larches have thinner whorls, with the trunk visible between them.
  function conifer(larch) {
    const needles = larch
      ? ["#293732", "#454b31", "#73703e", "#9a8543", "#bc9953", "#d8bb76"]
      : ["#10272e", "#1d3838", "#304945", "#446056", "#71836a", "#9eaa82"];
    const shade = larch
      ? ["#223132", "#383c2d", "#555234", "#78703f", "#867745"]
      : ["#10232d", "#14292d", "#243937", "#304742", "#496052"];
    const height = 112 + rand(62);
    const bend = rand(32) - 15;
    const rootX = (t) => bend * t * t + 2.4 * Math.sin(t * 5);
    root(47, 6);
    for (const x of [-12, -4, 9]) bark(`M${x} 2Q2 -2 1 -18`, 2.4, false);
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      bark(
        `M${rootX(t)} ${-height * t}L${rootX(t + 1 / 12)} ${-height * (t + 1 / 12)}`,
        5.3 - 5 * t,
        false,
      );
    }
    const bare = (larch ? 0.27 : 0.12) + rand(0.18);
    const broad = (larch ? 42 : 32) + rand(20);
    const levels = 11 + Math.floor(rand(7));
    const wind = rand(0.45) - 0.2;
    for (let level = 0; level < levels; level++) {
      for (const side of [-1, 1]) {
        const t = bare + ((1 - bare) * (level + rand())) / levels;
        const x = rootX(t),
          y = -height * t;
        const length = side * broad * (1 - t) ** 0.65 * (0.48 + side * wind + rand(0.74));
        const lift = (larch ? -7 : 1) + rand(13) - 9 * t;
        const sag = 6 + rand(10) * (1 - t);
        path(`M${x} ${y}q${length * 0.53} ${sag} ${length} ${lift}`, "#362c29", 1.85 - t);
        if (t < 0.73 && rand() < (larch ? 0.28 : 0.12)) continue;
        const sunlit = rand() < t * 0.79 - side * 0.14;
        for (let j = 0; j < 10; j++) {
          const u = (j + rand()) * 0.1;
          const across = x + length * u;
          const high = y + 2 * u * (1 - u) * sag + u * u * lift;
          const fall = (larch ? 3 : 7) * (1 - u) * (1 - t) + rand(3);
          stroke(across, high, across + side * 3, high + fall, "#192d2ade", 1.2);
          spray(
            across,
            high + fall * 0.4,
            3 + rand(4),
            2 + fall * 0.7,
            sunlit || (u > 0.76 && side < 0) ? needles : shade,
            larch ? 19 : 32,
            2.8,
            side * (0.6 - u),
          );
          if (j % 3 === 1)
            spray(across + side * 2, high + fall, 3, 3 + rand(5), shade, 26, 2.3, side * 0.68);
        }
      }
    }
    spray(rootX(1), -height, 3, 8, needles, 72, 2.1, -0.14);
  }
  function copper() {
    const beech = pick([
      ["#241f28", "#462833", "#613635", "#834637", "#9e6241", "#c48c59"],
      ["#24232a", "#372931", "#522e32", "#693736", "#8a5144", "#b27453"],
      ["#24292a", "#3d332a", "#563d2c", "#784833", "#995e3e", "#b98a54"],
    ]);
    root(75, 11);
    const lean = rand(16) - 8;
    bark(`M-5 1Q${lean} -18 0 -38`, 11, false);
    bark("M-2 -22Q-28 -43 -22 -69L-30 -90", 6, false);
    bark("M-1 -32Q16 -40 25 -61L27 -86", 7, false);
    const tips = [];
    for (const [fork, height, dx, dy] of [
      [-16, -51, -50, -60],
      [-22, -64, -35, -92],
      [14, -47, 54, -76],
      [25, -62, 32, -98],
      [0, -38, 0, -111],
      [0, -34, 11, -63],
      [-14, -42, -29, -46],
      [18, -51, 39, -48],
    ]) {
      const x = dx + rand(21) - 10,
        tip = dy + rand(19) - 9;
      bark(`M${fork} ${height}Q${x} ${height} ${x} ${tip}`, 2.6, false);
      tips.push([x, tip]);
    }
    for (const [x, tip] of tips.sort((a, b) => a[1] - b[1])) {
      for (let n = 0; n < 8; n++) {
        const across = x + rand(36) - 18,
          high = tip + rand(18) - 10;
        spray(across, high, 13 + rand(11), 7 + rand(10), beech, 118, 4.2, -0.21);
      }
    }
    scatter(0, 1, 48, 7, beech, 72, 2.7);
  }
  function oak() {
    const shadow = ["#152a2d", "#203633", "#2a4137", "#40513d", "#546348"];
    const leaves = pick([
      ["#263933", "#344b37", "#495f3e", "#6d8049", "#94a059", "#bdba76"],
      ["#1f3331", "#294038", "#405b45", "#587457", "#7e9261", "#a6ad75"],
      ["#252e2b", "#394032", "#576038", "#747943", "#9c9852", "#beb376"],
    ]);
    const fork = rand(29) - 17,
      high = -26 - rand(14);
    mist(39, 5, 104, 17, "#142328cb");
    for (let n = 0; n < 96; n++) {
      const x = rand(115);
      patch(x - 11, rand(18) - 11 + x * 0.13, rand(18), rand(4), "#14232743", 0.1);
    }
    root(62, 9);
    const trunk = `M-19 2Q-6 -7 -11 -22L${fork - 9} ${high}L${fork + 8} ${high - 4}Q4 -34 7 -14L19 1L5 -3L0 5L-5 -3Z`;
    path(trunk, "#262c29");
    path(
      `M-17 2Q-4 -6 -10 -22L${fork - 8} ${high}L${fork + 3} ${high}Q-5 -23 2 -9L-3 -5L-6 -8Z`,
      "#65533e",
    );
    path(
      `M-14 0Q-4 -10 -9 -24L${fork - 7} ${high + 3}M-2 -4L-5 -18L${fork} ${high}`,
      "#a4895e",
      1.45,
    );
    const lean = rand(24) - 12;
    const spine = `M${fork} ${high + 6}q${lean} -17 ${lean * 0.45} -41`;
    path(spine, "#252723", 12);
    path(spine, "#554738", 6);
    const tips = [];
    for (const [side, rise, reach] of [
      [-1, 50, 58],
      [1, 53, 54],
      [-1, 87, 39],
      [1, 94, 34],
      [-1, 122, 14],
      [1, 119, 8],
    ]) {
      if (rise < 65 && rand() < 0.34) continue;
      const x = side * (reach + rand(23) - 12),
        y = -rise - rand(22);
      const t = rise < 65 ? rand(0.24) : rise < 100 ? 0.32 + rand(0.27) : 0.72 + rand(0.21);
      const start = fork + lean * (2 * t - 1.55 * t * t),
        level = high + 6 - 34 * t - 7 * t * t;
      const elbow = start + (x - start) * 0.52,
        bend = level + (y - level) * 0.53 + rand(17) - 8;
      const limb = `M${start} ${level}Q${elbow - side * 7} ${bend + 7} ${elbow} ${bend}Q${x + side * 6} ${bend - 2} ${x} ${y}`;
      path(limb, "#292825", 6.7);
      path(limb, "#56493b", 4.2);
      path(limb, "#837155", 1.1);
      const spur = elbow + side * rand(14),
        tip = bend - 16 - rand(22);
      bark(`M${elbow} ${bend}l${-side * 4} -12L${spur} ${tip}`, 2.3, false);
      tips.push([x, y], [spur, tip]);
    }
    for (const [x, y] of tips.sort((a, b) => a[1] - b[1])) {
      for (let i = 0; i < 9; i++) {
        const u = rand(38) - 19,
          v = rand(21) - 11;
        const dx = x + u,
          dy = y + v + u * 0.16;
        stroke(x, y, dx, dy, "#2d332a", 1.4);
        const sun = v < -4 - x * 0.07 + rand(7) + (y < -95 ? 6 : 0);
        spray(
          dx,
          dy,
          10 + rand(11),
          6 + rand(8),
          sun ? leaves : shadow,
          119,
          3.6,
          rand(0.5) - 0.41,
        );
      }
    }
    spray(fork + lean * 0.5, high - 16, 18, 10, shadow, 145, 3.7, -0.12);
    for (const x of [-24, -14, 8, 17]) spray(x, rand(6), 12, 6, bracken, 62, 2.8, -0.3);
  }
  function thicket() {
    root(41, 4);
    for (let i = 0; i < 13; i++) {
      const x = rand(67) - 33,
        y = rand(13) - 7;
      spray(x, y, 12, 6, bracken, 48, 2.6, -0.22);
      for (let n = 0; n < 5; n++) {
        const b = x + rand(13) - 6;
        const top = y - 5 - rand(10);
        stroke(b, y, b + 2, top, "#7d924e", 0.8);
        patch(b + 2, top, 2.6, 1.2, pick(["#717ba4", "#8687bb", "#b1afcd", "#656892"]), -1.11);
      }
    }
  }
  function glade() {
    mist(0, 0, 216, 95, "#273d33b8");
    mist(20, 7, 114, 42, "#cfd9909e");
    const violet = ["#474966", "#5c5e8d", "#797db0", "#a9a8d1", "#d0d1df"];
    for (let i = 0; i < 105; i++) {
      const x = rand(224) - 112,
        y = 11 * Math.sin(x * 0.04) + rand(44) - 22 + x * 0.13;
      if (y > 2 && x > 4 && x < 65) continue;
      spray(x, y, 14, 5, bracken, 34, 2.2, -0.15);
      for (let n = 0; n < 15; n++) {
        const tip = x + rand(20) - 10,
          top = y - rand(9);
        stroke(tip - 2, y + 2, tip, top, "#4e6638", 0.91);
        patch(tip, top, 1.8, 0.89, pick(violet), -1.1);
      }
    }
    mist(3, 17, 77, 34, "#e9d487a6");
    mist(-16, 7, 78, 14, "#132720dc");
    path("M-67 -18Q-39 -9 -23 -10Q-8 -16 11 -11L40 -5L35 10Q18 4 1 4L-18 1L-53 -3Z", "#342a25");
    path(
      "M-54 -13L-32 -8L-18 -8Q-1 -14 35 -3M-24 -10L-14 -21L-16 -34M-14 -21L-4 -25",
      "#816748",
      4,
    );
    path("M-48 -14L-21 -9L1 -12M-22 -10L-16 -21L-17 -33M1 -10L32 -4", "#c2aa76", 1.5);
    for (let n = 0; n < 78; n++) {
      const x = rand(66) - 35,
        y = rand(10) - 9 + 0.13 * x;
      stroke(x, y, x + rand(10), y + rand(2), pick(["#241e1f89", "#cca77466", "#6f5647b0"]), 0.95);
    }
    for (const [radius, ink] of [
      [8, "#261d20"],
      [6.5, "#c7a06b"],
      [5.2, "#826041"],
      [4, "#ae8151"],
      [2, "#543622"],
    ])
      patch(37, 2, radius * 0.59, radius, ink, 0.27);
    path("M32 5L37 2L35 -3", "#412924", 1);
    for (const x of [-54, -36, -24, 15]) spray(x, -11, 13, 4, bracken, 75, 2.5, 0.12);
    for (const x of [-44, -14, 17, 32, 51]) {
      spray(x, 9 + 0.12 * x, 13, 5, bracken, 83, 2.6, -0.12);
      for (let n = 0; n < 17; n++) {
        const b = x + rand(18) - 9;
        const h = 7 + 0.12 * x + rand(9);
        stroke(b, h + 5, b - 1, h - 3, "#556735", 1.2);
        patch(b - 1, h - 3, 2.3, 1, pick(violet), 1.18);
      }
    }
    for (const [x, y] of [
      [8, -8],
      [14, -5],
      [-29, -4],
      [-32, -7],
    ])
      patch(x, y, 3, 1.2, "#ce9164", -0.15);
  }
  tools.detail(2194, () => tools.local(-300, 724, 1, glade));
  const group = (draw, offset) =>
    Array.from({ length: 7 }, (_, i) => study(draw, offset + i * 719));
  const silver = group(copse, 394),
    ridgePines = group(ridge, 738),
    firs = group(() => conifer(false), 2501),
    larches = group(() => conifer(true), 9517),
    red = group(copper, 193),
    oaks = group(oak, 15381),
    bells = group(thicket, 420);
  const clearings = [
    [-705, 193, 127, 103],
    [-432, 294, 154, 112],
    [-261, 97, 132, 84],
    [-130, -21, 118, 92],
    [-297, 723, 113, 84],
    [-92, 680, 76, 61],
    [426, 1100, 92, 76],
    [2047, 299, 142, 95],
    [2261, 218, 116, 90],
    [2204, 897, 101, 75],
    [2643, 552, 108, 51],
  ];
  const blossom = [
    [1914, 229, 147, 109],
    [2154, 351, 132, 87],
    [2393, 244, 102, 113],
    [2052, 862, 94, 74],
  ];
  // Centres and falloff radii follow the escarpment and the edges of the hayfields.
  const groves = [
    [-1772, 1655, 238, 174],
    [-1548, 1718, 180, 85],
    [-971, 1189, 162, 135],
    [-630, 1191, 125, 109],
    [-330, 1422, 164, 86],
    [-197, 1462, 90, 144],
    [-698, 1780, 164, 218],
    [508, 1714, 143, 74],
    [1795, 1540, 101, 90],
    [2477, 1327, 226, 99],
    [2860, 1739, 149, 135],
    [3539, 1660, 301, 98],
    [3644, 1798, 144, 193],
  ];
  const hollows = [
    [3047, 392, 128, 101],
    [3420, 245, 120, 115],
    [3506, 1145, 192, 82],
    [3214, -248, 147, 152],
    [3520, 171, 84, 130],
    [3682, 364, 137, 87],
    [3305, 482, 168, 108],
    [3045, -140, 123, 75],
    [3142, 1271, 157, 102],
    [3632, 1221, 117, 129],
  ];
  const sun = [
    [3380, 107, 104, 88],
    [3522, 305, 178, 81],
    [3147, 367, 159, 73],
    [3604, -180, 163, 142],
    [3010, -229, 169, 85],
    [3750, 535, 131, 126],
    [3310, 1141, 213, 105],
    [3576, 1298, 149, 101],
  ];
  function density(x, y, groups) {
    let strength = 0;
    for (const [cx, cy, w, h] of groups)
      strength = Math.max(strength, 1 - ((x - cx) / w) ** 2 - ((y - cy) / h) ** 2);
    return strength;
  }
  return (x, y, choice, original) => {
    const variant = Math.floor(choice * 43) % 7;
    const west = x > -900 && x < 700 && y > -115 && y < 1190;
    const east = x > 1700 && x < 2770 && y > 105 && y < 985;
    if (west || east) {
      const gap = density(x, y, clearings);
      if (gap > 0.7) return null;
      if (gap > 0.17 + choice * 0.59 || choice < 0.17)
        return { crown: bells[variant], scale: 1.05 };
      const lift = 1 - gap * 0.53;
      if (east && choice < 0.3 + 0.57 * density(x, y, blossom))
        return { crown: flowers[variant % flowers.length], scale: lift * 1.27 };
      if ((east && choice > 0.69) || (west && x < -630 && choice > 0.79))
        return { crown: silver[variant], scale: lift * 0.9 };
      if (west && choice > 0.57 && choice < 0.71 && y < 225)
        return { crown: ridgePines[variant], scale: lift * 1.21 };
      if (choice < 0.78) return { crown: oaks[variant], scale: lift * (east ? 0.84 : 1.06) };
    }
    if (x > 2770 && y < 1480) {
      const hollow = density(x, y, hollows);
      if (hollow > 0.32 + choice * 0.56) return null;
      const gold = density(x, y, sun);
      const size = 1.02 - 0.53 * hollow;
      if (choice < gold * 0.83) return { crown: larches[variant], scale: size };
      if (choice > 0.15 + Math.max(0, (3030 - x) / 285)) {
        const stand = Math.sin(x * 0.023 + y * 0.011) + Math.sin(y * 0.049 - x * 0.009);
        return {
          crown: choice < 0.57 + stand * 0.19 ? firs[variant] : ridgePines[variant],
          scale: size,
        };
      }
    }
    if (y > 955 && y < 2010) {
      const group = density(x, y, groves);
      if (choice < 0.82 * group) return { crown: red[variant], scale: 0.76 + 0.31 * group };
    }
    if (x < -635 && y > -415 && y < 1200 && choice < Math.min(0.56, (-635 - x) / 560))
      return { crown: silver[variant], scale: 0.92 };
    return { crown: original, scale: 1 };
  };
}
