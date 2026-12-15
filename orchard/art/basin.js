function paintBasin(tools) {
  const {
    brush,
    study,
    rand,
    pick,
    patch,
    path,
    stroke,
    wash,
    mist,
    scatter,
    tree,
    meadow: paintMeadow,
    local,
    arch,
    column,
    spire,
    willow,
    spray,
    orchardTree,
    pressYard,
    masonry,
    lilies,
    ivy,
  } = tools;
  const { sin, cos, PI } = Math;
  const shade = ["#162c30", "#263d35", "#38503d", "#546044", "#758255"];
  const hedge = ["#293b32", "#414e36", "#657343", "#969450", "#bec47b"];
  const chalk = ["#4e534a", "#706e58", "#9e9276", "#d2c49f"];
  const banks = [];
  function meadow(outline, tones) {
    banks.push(outline);
    paintMeadow(outline, tones);
  }
  meadow(
    "M-2000 -660Q-1250 -730 -412 -624T877 -564C1311 -550 1080 -420 1273 -341S1030 -104 1060 0C1091 148 1102 262 1198 287S1236 350 1235 378C1230 459 1361 437 1259 506C1151 573 1115 532 1140 604S1208 637 1201 711C1197 809 1061 813 1114 897S1224 948 1196 1120C1171 1273 1496 1201 1420 1411S1050 1588 1248 1801S1470 1994 1194 2220H-2000Z",
    ["#66784e", "#969a59", "#485c42", "#b2aa69"],
  );
  meadow(
    "M3900 -690C3002 -594 1504 -693 1431 -533S1642 -450 1450 -230S1290 54 1327 199S1387 264 1382 361C1378 399 1537 414 1432 514S1256 572 1355 643Q1414 677 1400 724C1382 786 1277 815 1390 874S1490 968 1450 1085C1410 1186 1740 1225 1647 1411S1310 1557 1491 1700S1710 2041 1531 2220H3900Z",
    ["#576c4b", "#737845", "#9b995d", "#4a5c48"],
  );
  paintCurrent(brush, banks, patch, stroke, wash);
  basinFarms(tools);
  for (const [left, base, size] of [
    [1237, 296, 19],
    [1326, 482, 35],
    [1214, 562, 28],
    [1259, 758, 32],
    [1154, 855, 27],
    [1360, 967, 56],
  ])
    local(left, base * 0.46, 0.54, () => lilies(0, base, size));
  function copse(left, base, width, depth, count, height, flower = false) {
    mist(left, base, width * 1.4, depth + 35, "#15262edb");
    const grove = [];
    for (let index = 0; index < count; index++) {
      const angle = rand(2 * PI),
        distance = Math.sqrt(rand());
      grove.push([left + cos(angle) * width * distance, base + sin(angle) * depth * distance]);
    }
    for (const [root, foot] of grove.sort((first, second) => first[1] - second[1])) {
      const size = height * (0.6 + rand(0.8));
      if (rand() < 0.24) spire(root, foot, size * 1.45, shade);
      else if (flower || rand() < 0.22)
        orchardTree(root, foot, size / 190, rand(0.8) - 0.4, flower);
      else tree(root, foot, size);
      spray(root, foot, 25, 9, shade, 80, 4, 0);
    }
  }
  function chapel(left, base, size) {
    local(left, base, size, () => {
      mist(23, 0, 132, 25, "#13252bce");
      masonry(-85, 0, 75, -11, 55);
      path("M-96 -57L-58 -110L73 -116L86 -69Z", wash(-113, -54, "#284342", "#51685b", "#223337"));
      for (let tile = 0; tile < 560; tile++) {
        const row = rand(44),
          across = -56 - row * 0.71 + rand(126);
        patch(
          across,
          row - 107 - across * 0.07,
          rand(5),
          1,
          pick(["#aed6bd61", "#1126327b", "#d4b4845c"]),
          -0.07,
        );
      }
      for (const across of [-66, -36, -6, 24, 54]) {
        const foot = -12 - across * 0.07;
        path(`M${across - 6} ${foot}v-24l6 -12 6 12v24Z`, "#25272a");
        local(across - 7, foot, 0.1, () => arch(0, 0, 140, 370));
        stroke(across, foot, across, foot - 29, "#d3b58b", 1.7);
      }
      column(70, 0, 52, 144);
      path("M39 -143L66 -243L101 -146L73 -135Z", wash(-240, -143, "#172937", "#416361", "#254546"));
      for (const end of [43, 56, 73, 96]) stroke(66, -239, end, -143, "#bea472", 1.2);
      stroke(66, -250, 66, -239, "#60422a", 2);
      patch(66, -249, 3, 4, "#f6cd83");
      for (const across of [54, 68, 82]) {
        path(`M${across - 4} -101v-19l4 -9 4 9v19Z`, "#1b282d");
        stroke(across, -116, across, -105, "#d5a664", 2);
      }
      ivy(42, -46, 48, 34);
    });
  }
  const foliage = Array.from({ length: 36 }, (_, index) =>
    study(() => {
      if (index < 8) spire(0, 0, 139, shade);
      else if (index < 16) orchardTree(0, 0, 0.55, rand(0.6) - 0.3, index < 11);
      else tree(0, 0, 98);
      spray(0, 0, 39, 10, shade, 95, 4, 0);
    }),
  );
  const roads = basinSites.map(([, , , ...points]) => basinTrail(points));
  const trails = roads.flat();
  const passage = new Path2D();
  for (const road of roads) {
    passage.moveTo(...road[0]);
    for (const point of road.slice(1)) passage.lineTo(...point);
  }
  const verge = new OffscreenCanvas(1, 1).getContext("2d");
  verge.lineJoin = verge.lineCap = "round";
  const regionalCrown = paintBasinWoods(tools, foliage.slice(8, 11));
  function woodland(left, base, width, depth, amount, size, evergreen = false) {
    const roots = [];
    for (let knot = 0; knot < amount / 9; knot++) {
      const angle = rand(PI * 2),
        radius = Math.sqrt(rand());
      const center = left + cos(angle) * radius * width,
        level = base + sin(angle) * radius * depth;
      for (let stem = 0; stem < 9; stem++) {
        const across = center + rand(158) - 79,
          foot = level + rand(88) - 44;
        if (
          trails.some(
            ([east, south]) =>
              Math.abs(east - across) < 61 && south < foot + 32 && south > foot - 108,
          )
        )
          continue;
        roots.push([across, foot]);
      }
    }
    for (const [across, foot] of roots.sort((first, second) => first[1] - second[1])) {
      const growth = rand();
      const choice = rand();
      const original = foliage[Math.floor(choice * (evergreen ? 9 : foliage.length))];
      const tree = regionalCrown(across, foot, choice, original);
      if (!tree) continue;
      const { crown, scale } = tree;
      const ratio = size * (0.47 + growth * 0.58) * scale;
      // Leave the yard and the approach below it clear, including overhanging crowns.
      if (
        across > eastPost[0] - 170 - 52 * ratio &&
        across < eastPost[0] + 110 + 56 * ratio &&
        foot > eastPost[1] - 42 &&
        foot < eastPost[1] + 62 + 135 * ratio
      )
        continue;
      // Leave space along the full curve for a carrier and the outer branches.
      if (crown !== original) {
        verge.lineWidth = 2 * (19 + 91 * ratio);
        if (verge.isPointInStroke(passage, across, foot - 85 * ratio)) continue;
      }
      brush.drawImage(
        crown,
        across - 120 * ratio,
        foot - 198 * ratio,
        crown.width * ratio,
        crown.height * ratio,
      );
    }
  }
  function ledge(left, base, width, rise, ore) {
    mist(left + width * 0.5, base + 6, width * 0.7, rise * 0.71, "#101e29dc");
    const rim = [],
      toe = [];
    for (let along = 0; along <= width; along += 2) {
      const across = left + along,
        foot = base + sin(across * 0.055) * 4 + rand(2);
      const height =
        rise *
        Math.sin((PI * along) / width) ** 0.56 *
        (0.87 + 0.1 * sin(across * 0.048) + 0.05 * cos(across * 0.17));
      rim.push([across, foot - height - rand(3)]);
      toe.push([across, foot]);
    }
    const face = `M${rim.join("L")}L${toe.slice().reverse().join("L")}Z`;
    path(face, wash(base - rise, base, "#908071", "#656256", "#414540", "#222f33"));
    brush.save();
    brush.clip(new Path2D(face));
    for (let cloud = 0; cloud < 28; cloud++)
      mist(
        left + rand(width),
        base - rand(rise),
        12 + rand(53),
        9 + rand(24),
        pick(["#101c2c8b", "#d0a08169", "#54675487"]),
      );
    for (let facet = 0; facet < width * rise * 0.085; facet++) {
      const across = left + rand(width),
        level = base - rand(rise),
        span = 1 + rand(10),
        depth = 0.45 + rand(3);
      const tilt = sin(across * 0.038) * 0.21 - 0.14;
      path(
        `M${across} ${level}l${span * 0.7} ${span * tilt - depth} ${span * 0.3} ${depth * 0.43} ${-span * 0.28} ${depth}Z`,
        pick(["#e3d1a923", "#19223039", "#39494546", "#977b642b", "#d9ddc01f"]),
      );
    }
    for (let seam = -rise; seam < rise * 1.6; seam += 1.4 + rand(5)) {
      const angle = -0.07 + rand(0.1),
        phase = rand(6),
        thickness = 0.25 + rand(1.26);
      for (let across = left; across < left + width; across += 0.48) {
        const level =
          base -
          seam +
          (across - left) * angle +
          4 * sin(across * 0.037) +
          sin(across * 0.14 + phase) +
          0.6 * cos(across * 0.39);
        const strength =
          0.46 + 0.27 * sin(across * 0.09 + phase) + 0.18 * cos(across * 0.17 + seam);
        patch(
          across,
          level + rand(1.4),
          rand(2.4),
          thickness * strength,
          pick(["#1b202866", "#22252b55", "#d7c3a433"]),
          angle,
        );
        if (rand() < strength)
          patch(across, level - 0.2, rand(1.6), rand(0.48), "#dfceb730", angle);
      }
    }
    for (let fissure = 0; fissure < width / 9; fissure++) {
      let across = left + rand(width),
        level = base - rand(rise);
      const slant = rand(1.8) - 1;
      for (let step = 0; step < 7; step++) {
        const depth = 1 + rand(3),
          edge = across + depth * slant + rand(4) - 2;
        stroke(across, level, edge, level + depth, "#181d2690", 0.25 + rand(0.6));
        stroke(across + 0.55, level, edge + 0.55, level + depth, "#dfd2ac50", 0.37);
        if (rand() < 0.21) spray(edge, level + depth, 4, 1.7, shade, 22, 0.85, -0.2);
        across = edge;
        level += depth;
      }
    }
    if (ore)
      for (let fleck = 0; fleck < width * 3; fleck++) {
        const reach = rand(width);
        patch(
          left + reach,
          base - rise * 0.2 - reach * 0.13 + sin(reach * 0.19) * 2 + rand(5),
          rand(2),
          rand(0.84),
          pick([ore, ore, "#eddebf", "#362e29"]),
          -0.36,
        );
      }
    brush.restore();
    for (let index = 0; index < rim.length; index += 3) {
      const [across, top] = rim[index],
        foot = toe[index][1];
      scatter(across, foot, 10, 4, ore ? [...chalk, ore] : shade, 39, 1.85);
      spray(across, top, 9, 4, ore ? chalk : hedge, 41, 1.7, -0.2);
      if (!ore && rand() < 0.13) ivy(across, top - 4, rand((foot - top) * 0.68), 9);
    }
  }
  for (const [left, base, width, rise] of [
    [-2080, -240, 1180, 286],
    [-1057, -158, 695, 208],
    [-412, 40, 707, 173],
    [-1911, 599, 720, 216],
    [-1182, 947, 900, 158],
    [-790, 1380, 750, 180],
    [200, 1160, 513, 129],
    [1944, 320, 840, 170],
    [2789, -108, 900, 207],
    [2622, 1020, 650, 183],
    [3276, 1305, 670, 254],
    [1880, 1980, 1144, 250],
    [-1734, 2023, 1227, 202],
  ])
    ledge(left, base, width, rise);
  for (const belt of [
    [-1100, -530, 1080, 90, 760, 0.78, true],
    [405, -535, 612, 81, 320, 0.72],
    [2650, -560, 1150, 111, 700, 0.82, true],
    [-1644, -195, 371, 126, 272, 0.84, true],
    [-875, -148, 298, 119, 168, 0.83],
    [-180, 46, 324, 86, 210, 0.89],
    [734, -129, 222, 127, 149, 0.8],
    [1862, -235, 314, 161, 257, 0.85],
    [2941, -201, 385, 162, 284, 0.86, true],
    [3598, 60, 309, 214, 292, 1, true],
    [-1827, 434, 142, 294, 240, 1],
    [-1053, 500, 188, 149, 156, 0.91],
    [-540, 252, 385, 148, 270, 0.84],
    [-295, 692, 217, 107, 136, 0.78],
    [2150, 276, 337, 103, 240, 0.78],
    [2747, 548, 211, 107, 132, 0.89],
    [3412, 419, 386, 205, 330, 0.92, true],
    [-1605, 945, 493, 141, 360, 0.92],
    [-721, 1220, 268, 165, 179, 0.88],
    [-259, 1474, 307, 142, 195, 0.81],
    [393, 1073, 174, 95, 114, 0.85],
    [2190, 871, 271, 94, 154, 0.84],
    [2473, 1281, 225, 136, 170, 0.91],
    [3357, 1183, 462, 198, 347, 1, true],
    [-1590, 1745, 498, 217, 465, 0.95],
    [-561, 1805, 396, 143, 320, 0.87],
    [565, 1752, 216, 121, 164, 0.83],
    [1758, 1619, 166, 157, 129, 0.97],
    [2749, 1797, 425, 148, 337, 0.9],
    [3565, 1823, 347, 263, 382, 1.05],
  ])
    woodland(...belt);
  mist(840, -608, 3490, 390, "#e0e9dced");
  mist(-1544, 361, 741, 666, "#122e43b5");
  mist(3333, 624, 902, 767, "#122338d3");
  mist(-512, 1404, 879, 387, "#f8e4ad66");
  mist(2139, 1377, 550, 458, "#e2d68b42");
  ledge(-20, 403, 280, 98);
  ledge(459, 343, 287, 72);
  ledge(1540, 548, 402, 90);
  ledge(453, 750, 202, 64);
  ledge(710, 934, 330, 81);
  copse(32, 492, 114, 154, 75, 71);
  copse(614, 276, 181, 38, 69, 45);
  copse(1007, 257, 137, 31, 51, 42);
  copse(233, 298, 150, 50, 38, 49, true);
  copse(1794, 450, 137, 50, 57, 69);
  copse(518, 666, 90, 49, 33, 46);
  copse(893, 781, 64, 85, 36, 47);
  copse(1758, 751, 140, 52, 46, 51);
  for (const [left, base, width, depth, ink] of [
    [194, 622, 495, 448, "#102539e6"],
    [739, 549, 510, 267, "#fff0b27d"],
    [1684, 745, 533, 320, "#13243ad9"],
    [743, 1038, 824, 234, "#193447bf"],
  ])
    mist(left, base, width, depth, ink);
  function croft(left, base, size) {
    local(left, base, size, () => {
      const slate = rand() < 0.42;
      const ridge = -52 - rand(16);
      const tiles = slate ? ["#748181", "#354347", "#586465"] : ["#cb8257", "#522925", "#9c5137"];
      mist(12, 0, 64, 14, "#19242ad7");
      path("M-36 0L24 11L79 -1L36 -12Z", "#14222aba");
      path("M-42 0V-34L-24 -58L38 -47V-4L-7 3Z", wash(-38, 0, "#685343", "#c5ac82", "#706448"));
      for (let mark = 0; mark < 440; mark++) {
        const along = rand(41) - 4,
          level = -6 - rand(26) - along * 0.14;
        patch(
          along,
          level,
          rand(2.8),
          rand(1.1),
          pick(["#52403451", "#f4dbaf69", "#81634648"]),
          -0.13,
        );
      }
      for (const beam of [-4, 12, 36])
        stroke(beam, -3 - beam * 0.15, beam, -34 - beam * 0.16, "#463029", 2.5);
      path("M-3 -10L12 -28M13 -30L36 -13M-4 -28L37 -35", "#5a3d2e", 2);
      path(`M-24 ${ridge}L23 ${ridge - 7}L47 -42L-6 -33Z`, wash(ridge - 7, -33, ...tiles));
      for (let row = 0; row < 6; row++)
        for (let tile = 0; tile < 9; tile++) {
          const along = -23 + tile * 5.2 + row * 3.4,
            level = ridge + (row * (-33 - ridge)) / 6 - tile * 0.83;
          stroke(along, level, along + 3, level + 3, pick(tiles), 2);
        }
      path(`M-42 -29L-24 ${ridge}L-5 -33V2H-42Z`, wash(ridge, 1, "#473c30", "#ad9473", "#726753"));
      path(`M-48 -29L-24 ${ridge}L-5 -33L46 -41`, "#423127", 4);
      path("M-41 -2V-31H-6V1M-24 -32V-47M-40 -29L-25 -39L-9 -31M-6 -7L38 -13", "#523828", 2.5);
      scatter(-25, -12, 16, 12, chalk, 45, 1.7);
      path("M-34 0V-26Q-25 -36 -16 -26V0Z", "#312521");
      for (const along of [-31, -27, -23, -19]) stroke(along, -25, along, -2, "#684735", 2.8);
      stroke(-33, -3, -17, -3, "#342725", 2);
      stroke(-33, -21, -17, -21, "#342725", 2);
      stroke(-30, -4, -19, -20, "#b88d59", 1.2);
      for (const across of [3, 22]) {
        stroke(across, -24, across, -12, "#402f26", 8);
        stroke(across, -22, across, -16, "#f3c979", 3);
      }
      stroke(14, -56, 14, -72, "#654a3d", 7);
      stroke(10, -71, 18, -71, "#d2aa7a", 2);
      ivy(34, -39, 32, 8);
      spray(-37, -4, 12, 5, shade, 80, 2.7, 0);
      spray(29, -3, 19, 6, hedge, 72, 3, 0);
    });
  }
  function kiln(left, base, size) {
    local(left, base, size, () => {
      mist(12, 0, 58, 14, "#17202cea");
      path("M-27 -4L-21 -69L22 -69L28 -4Q0 9 -27 -4Z", "#523831");
      for (let row = 0; row < 19; row++) {
        const radius = 26 - row * 0.26;
        for (let block = 0; block < 12; block++) {
          const angle = ((block + 0.5 * (row % 2)) * PI) / 12;
          const end = Math.min(PI, angle + 0.25);
          const top = -6 - row * 3.5;
          stroke(
            -radius * cos(angle),
            top + 6 * sin(angle),
            -radius * cos(end),
            top + 6 * sin(end),
            pick(
              block < 7
                ? ["#9c5b40", "#b77958", "#864732", "#a46a4e"]
                : ["#663d33", "#533532", "#724738"],
            ),
            3.1,
          );
        }
      }
      path("M-12 2V-22Q-5 -35 5 -22V3Z", wash(-26, 2, "#181d23", "#442b24", "#9b5830"));
      path("M-14 1V-22Q-5 -38 7 -22V1", "#c69970", 2.4);
      for (const high of [-35, -56]) {
        path(`M-23 ${high}q24 9 47 0`, "#2b2928", 3);
        path(`M-23 ${high - 1}q24 9 47 0`, "#b58d68", 0.8);
      }
      for (const along of [-13, 1, 14]) {
        stroke(along, -48, along, -40, "#382821", 5);
        stroke(along - 1, -47, along - 1, -41, "#ecad63", 1.6);
      }
      path(
        "M-29 -63Q-10 -80 -7 -103H7Q14 -79 30 -63Q0 -51 -29 -63Z",
        wash(-103, -57, "#889190", "#3f5b59", "#243b40", "#17272d"),
      );
      for (let seam = -24; seam <= 25; seam += 7) {
        const foot = -57 - Math.abs(seam) * 0.24;
        path(`M${seam * 0.24} -102Q${seam * 0.49} -80 ${seam} ${foot}`, "#adb8a47d", 1.1);
      }
      path("M-7 -101V-115L8 -119L17 -108L6 -109V-101Z", "#d7c69c");
      path("M-9 -114L7 -120L17 -109M-3 -102V-110L6 -113", "#514237", 1.7);
      path("M-7 -115L1 -113V-101H-7Z", "#776954");
      stroke(-7, -101, 7, -101, "#2d3132", 3);
      ivy(17, -33, 34, 9);
      spray(-23, 0, 14, 7, hedge, 91, 2.9, 0);
    });
  }
  function cartBarn(left, base, size) {
    local(left, base, size, () => {
      mist(7, 0, 89, 22, "#1a2126dd");
      path("M-62 -2V-46L46 -53L65 -40V-11L-40 3Z", wash(-49, 0, "#121e23", "#322522", "#6c4d33"));
      for (let bay = 0; bay < 3; bay++) {
        const across = -42 + bay * 34,
          level = 2 - bay * 4;
        for (const column of [0, 33]) {
          stroke(across + column, level, across + column, level - 43, "#342825", 5);
          stroke(across + column - 1, level, across + column - 1, level - 43, "#a77750", 1.7);
        }
        path(`M${across} ${level - 25}l11 -14h12l10 11`, "#946443", 3);
      }
      path("M-62 -1L-41 3V-41L-50 -78L-62 -45Z", "#63513e");
      for (let high = -39; high < 0; high += 5) stroke(-61, high, -43, high + 3, "#b69063", 1.3);
      path(
        "M-67 -38L-51 -78L36 -84L71 -49L-41 -34L-51 -64Z",
        wash(-84, -34, "#aea079", "#78674a", "#b79460", "#59432f"),
      );
      for (let reed = 0; reed < 430; reed++) {
        const along = rand(),
          drop = rand();
        const root = -50 + along * 86 + drop * (9 + 23 * along),
          top = -77 - along * 6 + drop * (41 - 8 * along);
        stroke(
          root,
          top,
          root + 1 + along * 3,
          top + 3,
          pick(["#422f2880", "#e4c28c79", "#9e764d"]),
          1,
        );
      }
      path("M-67 -38L-51 -78L36 -84M-42 -35L70 -49", "#4b3829", 3);
      path("M-51 -79L36 -85", "#d4bc86", 2);
      for (const across of [-33, -12]) {
        patch(across, -6, 10, 10, "#2c2221");
        patch(across, -6, 8.6, 8.6, "#916041");
        patch(across, -6, 7, 7, "#352728");
        for (let spoke = 0; spoke < 8; spoke++)
          stroke(
            across,
            -6,
            across + cos((spoke * PI) / 4) * 8,
            -6 + sin((spoke * PI) / 4) * 8,
            "#c29159",
            1,
          );
      }
      path("M-40 -18L-5 -21L-8 -12L-37 -10Z", "#a26c41");
      stroke(-20, -14, 19, 1, "#513722", 3);
      for (let log = 0; log < 20; log++) {
        const root = 31 + (log % 5) * 4,
          top = -10 - Math.floor(log / 5) * 4;
        patch(root, top, 2.5, 2.5, "#392923");
        patch(root, top, 1.7, 1.7, pick(chalk));
      }
      spray(-58, 1, 20, 6, hedge, 80, 3, 0);
      ivy(57, -49, 35, 9);
    });
  }
  for (const [left, base, width, depth, tilt] of [
    [539, 414, 149, 61, -0.19],
    [709, 398, 103, 51, -0.14],
    [560, 470, 125, 32, -0.12],
    [618, 594, 64, 37, 0.18],
    [700, 613, 64, 28, 0.16],
    [332, 812, 86, 46, -0.38],
    [420, 771, 45, 41, -0.38],
    [888, 338, 93, 39, -0.13],
    [994, 312, 90, 44, 0.07],
    [984, 370, 70, 37, 0.04],
    [1408, 262, 55, 31, 0.03],
  ]) {
    local(left, base, 1, () => {
      brush.transform(1, tilt, -0.52, 1, 0, 0);
      const grain = pick([
        ["#bb9a55a0", "#e2c683a0", "#84743f97", "#cdaf61a9"],
        ["#78854294", "#9fa652b7", "#596737a9", "#bac17877"],
        ["#79513996", "#a6784f92", "#b4885f7d", "#5033237c"],
      ]);
      for (let straw = 0; straw < width * depth * 0.4; straw++) {
        const along = rand(width),
          level = rand(depth) + sin(along * 0.04) * 4;
        patch(
          along + sin(level * 0.09) * 4,
          level,
          1 + rand(2),
          0.4 + rand(0.7),
          pick(grain),
          -0.2,
        );
      }
      for (let along = 0; along < width; along += 4)
        spray(along, depth + sin(along * 0.04) * 4, 7, 3 + rand(3), hedge, 38, 2, 0);
    });
  }
  function checkShore(name, water) {
    const [origin, level] = basinSites.find(([resource]) => resource === name).at(-1);
    const pool = new Path2D(water);
    const test = new OffscreenCanvas(1, 1).getContext("2d");
    for (const [index, road] of roads.entries()) {
      for (let point = 1; point < road.length; point++) {
        const [left, base] = road[point - 1];
        const dx = road[point][0] - left,
          dy = road[point][1] - base;
        const steps = Math.ceil(Math.hypot(dx, dy));
        for (let sample = 0; sample <= steps; sample++) {
          const part = sample / (steps || 1);
          const across = left + part * dx - origin,
            foot = base + part * dy - level;
          for (let lane = 0; lane < 3; lane++) {
            if (test.isPointInPath(pool, across, foot + basinLane({ index: lane })))
              throw Error(
                `${basinSites[index][0]} road enters ${name} water at ${across}, ${foot}`,
              );
          }
        }
      }
    }
  }
  function onRoad(left, base) {
    return roads.some((road) =>
      road.some(([start, top], index) => {
        if (!index) return false;
        const dx = road[index - 1][0] - start,
          dy = road[index - 1][1] - top;
        const part = Math.min(
          1,
          Math.max(0, ((left - start) * dx + (base - top) * dy) / (dx * dx + dy * dy || 1)),
        );
        return Math.hypot(left - start - part * dx, base - top - part * dy) < 39;
      }),
    );
  }
  for (const drive of [
    "M-1320 179Q-1318 204 -1352 225",
    "M-662 655C-736 687 -800 595 -772 484",
    "M-1104 1174C-1108 1247 -964 1250 -998 1437",
    "M-139 1307C98 1322 -84 1521 37 1585",
    "M386 1660C280 1650 237 1561 313 1474",
    "M1727 80Q1766 121 1816 141",
    "M2712 420Q2642 433 2687 545",
    "M2449 1170Q2541 1178 2596 1095",
    "M3192 1682C3035 1733 2965 1591 3014 1514",
    "M2150 1445Q2084 1440 2035 1522",
    "M32 -154C-85 -139 -96 -262 -7 -331",
    "M716 -205C641 -194 647 -302 618 -333",
    "M475 414Q491 443 443 467",
    "M354 844Q405 891 492 864",
    "M1640 455Q1578 468 1532 446",
    "M1118 320Q1110 371 1163 402",
  ]) {
    path(drive, "#72654257", 13);
    path(drive, "#c2a77a73", 8);
    path(drive, "#e0ca9846", 4);
  }
  const { woolHall, cellar, lookout } = hamlets(tools);
  for (const [left, base, buildings, extension] of [
    [
      -1320,
      148,
      [
        [cartBarn, -62, -27, 0.94],
        [croft, 59, 15, 1.17],
      ],
      woolHall,
    ],
    [
      -662,
      639,
      [
        [kiln, -33, -34, 1],
        [kiln, 22, -21, 0.91],
        [cartBarn, 78, 13, 0.87],
      ],
    ],
    [
      -1104,
      1150,
      [
        [croft, -35, -18, 1.14],
        [cartBarn, 72, 6, 0.86],
      ],
      cellar,
    ],
    [
      -139,
      1284,
      [
        [chapel, -45, -33, 0.77],
        [croft, 82, 7, 1.12],
      ],
    ],
    [
      386,
      1643,
      [
        [cartBarn, 23, -29, 1],
        [kiln, -55, 0, 1.13],
      ],
    ],
    [1775, 75, [[croft, -50, 0, 1.14]]],
    [2712, 405, [[cartBarn, 15, 14, 1.06]]],
    [
      2449,
      1155,
      [
        [kiln, 35, -37, 1.13],
        [croft, -35, -9, 1.18],
      ],
    ],
    [
      3192,
      1662,
      [
        [chapel, 55, -38, 0.83],
        [cartBarn, -64, 7, 0.96],
      ],
    ],
    [...pitchLookout, [[croft, 0, 5, 1.09]], lookout],
    [
      32,
      -173,
      [
        [cartBarn, -24, 5, 0.89],
        [kiln, 54, 19, 0.94],
      ],
    ],
    [716, -226, [[croft, 0, 0, 1.15]]],
    [354, 835, [[cartBarn, 0, 0, 0.96]]],
    [
      1640,
      455,
      [
        [kiln, 0, 0, 0.98],
        [kiln, 52, -9, 0.84],
      ],
    ],
    [1139, 311, [[croft, 2, 10, 1.08]]],
  ]) {
    mist(left, base, 130, 54, "#192f34b8");
    scatter(left, base + 10, 84, 21, ["#aa906762", "#a59c7564", "#dab98942"], 590, 5);
    for (const [paint, offset, level, size] of buildings) {
      const root = left + offset,
        foot = base + level;
      if (onRoad(root, foot - 10)) throw Error(`Building obstructs road at ${root},${foot}`);
      spire(root - 31, foot - 16, 65 + rand(52), shade);
      paint(root, foot, size);
      spray(root + 36, foot, 19, 6, hedge, 103, 3, 0);
    }
    if (extension) tools.detail(8137 + left, () => local(left, base, 1, extension));
  }
  local(394, 4, 0.54, pressYard);
  masonry(515, 437, 583, -9, 12);
  orchardTree(560, 412, 0.39, -0.27, true);
  spray(548, 435, 37, 6, hedge, 159, 3, -0.11);
  copse(805, 337, 68, 26, 19, 31);
  copse(1051, 420, 52, 16, 17, 33);
  copse(296, 471, 67, 31, 22, 42);
  copse(635, 588, 55, 14, 12, 28);
  copse(998, 625, 38, 42, 16, 35);
  copse(1501, 558, 61, 27, 21, 39);
  copse(1582, 741, 87, 23, 25, 41);
  const traffic = new Map();
  for (const road of roads) {
    for (const point of road) traffic.set(String(point), (traffic.get(String(point)) ?? 0) + 1);
  }
  for (const road of roads) {
    const remaining = [0];
    for (let index = road.length - 1; index > 0; index--) {
      const [left, top] = road[index],
        [right, base] = road[index - 1];
      remaining.push(remaining.at(-1) + Math.hypot(right - left, base - top));
    }
    remaining.reverse();
    for (let segment = 1; segment < road.length; segment++) {
      const [left, top] = road[segment - 1],
        [right, base] = road[segment];
      const trips = traffic.get(String(road[segment]));
      if (!trips) continue;
      traffic.delete(String(road[segment]));
      const length = Math.hypot(right - left, base - top);
      if (!length) continue;
      const along = (right - left) / length,
        rise = (base - top) / length;
      const freight = trips > 1;
      const width = freight ? 11 + Math.min(trips, 6) * 0.58 : 8;
      const angle = Math.atan2(rise, along);
      for (let travel = 0; travel < length; travel += 1.6) {
        const center = left + along * travel,
          level = top + rise * travel;
        const wave = sin(center * 0.043 + level * 0.036) + cos(level * 0.094 - center * 0.021);
        const verge = width + wave * 1.35;
        const fade = Math.min(1, (remaining[segment - 1] - travel) / 49);
        const wear =
          0.68 +
          0.13 * cos(center * 0.073 - level * 0.024) +
          0.11 * sin(level * 0.16 + center * 0.03);
        brush.globalAlpha = fade * wear;
        patch(center, level, 6, verge + 2, "#6d60361c", angle);
        patch(center, level, 5, verge, "#c6a77639", angle);
        patch(center, level, 4, verge * 0.78, "#e3cca339", angle);
        for (const side of [-1, 1]) {
          const rut = side * verge * 0.49 + wave * 0.6 + sin(level * 0.3 + center * 0.37 + side);
          const across = center - rise * rut,
            foot = level + along * rut;
          patch(across, foot, 4, freight ? 3.9 : 2.9, "#eccfa122", angle);
          if (freight && wave * side > 0.3) patch(across, foot, 4, 1.6, "#65483337", angle);
          const outside = (verge + rand(5) - 2) * side;
          if (rand() < 0.24) {
            const root = center - rise * outside,
              tip = level + along * outside;
            scatter(root, tip, 7, 4, ["#424e3091", "#9b9b5273", "#cfbd8069"], 9, 3);
            if (rand() < 0.32) stroke(root, tip, root + 1, tip - 4, "#ccd18c9a", 0.85);
          }
        }
        for (let stone = 0; stone < 7; stone++) {
          const offset = verge * (2 * rand() - 1);
          patch(
            center - rise * offset,
            level + along * offset,
            0.5 + rand(4.5),
            0.5 + rand(1.3),
            pick(["#694e365a", "#dabb846b", "#f3e7bf8e", "#6966375c"]),
            angle * 0.25,
          );
        }
      }
      brush.globalAlpha = 1;
    }
  }
  function bridge({ left, base, width, bays, ford }) {
    local(left, base, 1, () => {
      const span = width / bays;
      const timber = ford === southFord;
      mist(width / 2, 34, width * 0.78, 43, "#0b1f29ed");
      path(`M0 0H${width}l14 47H9Z`, "#081e29a6");
      for (let fleck = 0; fleck < 245; fleck++) {
        const across = rand(width),
          level = 42 + rand(31);
        patch(
          across,
          level,
          rand(8) + 1,
          rand(0.9),
          pick(["#2344478c", "#10243584", "#bfdabc3d", "#72848085"]),
        );
      }
      if (!timber) {
        for (let bay = 0; bay < bays; bay++) {
          const center = (bay + 0.5) * span;
          local(center, 44, 1, () => {
            path(
              "M-23 0A23 21 0 0 1 23 0H13Q10 -12 -3 -13Q-17 -14 -23 0Z",
              wash(-21, 0, "#141923", "#363337", "#1a292c"),
            );
            path("M20 0Q15 -17 -2 -17Q-16 -17 -22 -4", "#96806565", 0.85);
            path("M-22 0Q-19 -14 -4 -15Q9 -15 14 0Z", wash(-15, 0, "#0a1721", "#173037"));
            for (const [across, level, length] of [
              [-16, -2, 10],
              [-10, -5, 8],
              [-4, 1, 13],
              [-8, 4, 18],
              [6, 7, 9],
              [-20, 9, 12],
            ]) {
              stroke(across, level, across + length, level - 0.4, "#67938b66", 0.8);
            }
          });
        }
        let facade = `M0 44V13H${width}V44`;
        for (let bay = bays - 1; bay >= 0; bay--) {
          const center = (bay + 0.5) * span;
          facade += `H${center + 23}a23 21 0 0 0 -46 0`;
        }
        brush.save();
        brush.clip(new Path2D(facade + "Z"));
        masonry(0, 46, width, 0, 36);
        path(`M0 10H${width}V46H0Z`, wash(13, 45, "#182228d9", "#352c2414", "#102634a3"));
        brush.restore();
        for (let bay = 0; bay < bays; bay++) {
          const center = (bay + 0.5) * span;
          for (let block = 0; block < 17; block++) {
            const angle = (PI * block) / 17,
              end = angle + PI / 17 - 0.018;
            const point = (angle, radius) =>
              `${center + radius * cos(angle)} ${44 - (radius - 2) * sin(angle)}`;
            const cap = block === 8 ? 30 : 27;
            path(
              `M${point(angle, 22)}L${point(angle, cap)}L${point(end, cap)}L${point(end, 22)}Z`,
              pick(chalk.slice(1)),
            );
          }
          path(`M${center - 22} 44a22 20 0 0 1 44 0`, "#211f22", 1.5);
        }
      } else {
        for (let bay = 0; bay < bays; bay++) {
          const start = bay * span;
          for (const sign of [-1, 1]) {
            const foot = start + (sign === 1 ? 0 : span);
            stroke(foot, 40, foot + sign * 25, 17, "#231f21", 6);
            stroke(foot, 38, foot + sign * 25, 15, "#9b704b", 2);
          }
        }
        stroke(0, 23, width, 23, "#32292a", 6);
        stroke(0, 21, width, 21, "#876047", 2);
      }
      for (let pier = 0; pier <= bays; pier++) {
        const across = pier * span;
        if (timber) {
          for (const offset of [-4, 3]) {
            stroke(across + offset, 17, across + offset, 45, "#201e22", 7);
            stroke(across + offset - 1, 18, across + offset - 1, 41, "#936f53", 2);
          }
          for (const height of [24, 37])
            stroke(across - 8, height, across + 8, height, "#312f30", 3);
        } else {
          column(across, 45, 12, 29);
          if (pier > 0 && pier < bays)
            local(across, 0, 1, () => {
              path("M-8 44L-6 23H6L9 44 1 49Z", wash(23, 46, "#574f43", "#8d7960", "#39423b"));
              path("M1 49L0 26 6 23 9 44Z", "#253038ac");
              path("M-7 24L0 18 7 24 0 29Z", "#ccb791");
              path("M-7 24L0 29 7 24M-7 32L0 36 7 32M-8 40L1 45 8 40", "#322f2d", 1);
              path("M-5 26L-7 41M0 30L1 44", "#d4bd8c99", 1);
              path("M-11 44L1 50 12 44 4 57 -4 60Z", "#132d3273");
            });
        }
        for (let ripple = 0; ripple < 27; ripple++) {
          const delta = rand(26) - 13;
          patch(
            across + delta,
            44 + rand(8) - Math.abs(delta) * 0.26,
            1 + rand(5),
            rand(1),
            pick(["#cedbc4ad", "#8da995b8", "#283f41"]),
          );
        }
      }
      if (timber) {
        for (let board = -7; board < width + 7; board += 5) {
          stroke(board, -14, board, 13, pick(["#70523c", "#956c4c", "#886447", "#ad8964"]), 5);
          stroke(board - 2, -13, board - 2, 13, "#332328b0", 0.9);
          for (const level of [-10, 9]) patch(board, level, 0.9, 0.8, "#30262b");
        }
      } else {
        for (let row = -13; row < 14; row += 4)
          for (let end = -7; end < width + 7; ) {
            const span = Math.min(width + 7 - end, 6 + rand(11));
            stroke(end, row, end + span, row, pick(["#a39577", "#b3a181", "#94816a"]), 4);
            stroke(end, row - 2, end + span, row - 2, "#d5c4a36a", 0.8);
            end += span;
          }
        path(
          `M-6 -14H${width + 6}V14H-6Z`,
          wash(-14, 14, "#302c2eb8", "#52483732", "#e4ca975a", "#74593b36", "#463c35a1"),
        );
        for (let mark = 0; mark < 430; mark++) {
          const across = (mark * 73.41) % width;
          const level = 11 * sin(mark * 3.31);
          patch(
            across,
            level,
            0.5 + 1.2 * cos(mark) ** 2,
            0.42,
            mark % 3 ? "#ead5a95c" : "#493d3480",
            sin(mark) * 0.22,
          );
        }
        for (const pier of [span, 2 * span]) {
          local(pier, -14, 1, () => {
            path("M-6 0V-15L0 -24 6 -15V0Z", "#4a4036");
            path("M-4 -1V-14L0 -21 4 -14V-1Z", wash(-20, 0, "#e2cba1", "#9a8063", "#5e5548"));
            path("M-8 -14L0 -25 8 -14 5 -14 0 -20 -5 -14Z", "#344346");
            path("M-8 -14L0 -25 4 -20", "#bbab7a", 1);
            path("M-2.7 -4V-11Q0 -19 2.7 -11V-4Z", "#303131");
            path("M0 -5Q-6 -12 0 -13Q6 -12 0 -5Z", "#967036");
            stroke(0, -4, 0, -11, "#efcc83", 1);
            path("M-5 0L-1 7H8L5 0Z", "#342e3052");
          });
        }
      }
      for (let post = 0; post < 6; post++) {
        const along = (post * width) / 6;
        stroke(along, -14, along, -27, "#332920", 2.5);
        patch(along, -27, 1.9, 1.8, "#bf9663");
        path(
          `M${along} -26q${width / 12} ${timber ? 1 : 8} ${width / 6} 0`,
          "#3c3328",
          timber ? 3 : 1.3,
        );
      }
      for (const side of [-14, 14]) {
        stroke(-6, side, width + 6, side, "#493c31", 4);
        stroke(-6, side - 2, width + 6, side - 2, "#e2c79b", 1.6);
      }
      for (const edge of [0, width]) {
        ivy(edge - 5, 16, 29, 12);
        if (timber) {
          stroke(edge, -15, edge, -45, "#2e2421", 6);
          stroke(edge - 1, -17, edge - 1, -44, "#a6784b", 1.5);
          for (const high of [-20, -37, -41])
            stroke(edge - 3, high, edge + 3, high, "#977755", 1.6);
          const sign = edge ? -1 : 1;
          stroke(edge, -43, edge + sign * 14, -43, "#392827", 3);
          stroke(edge, -33, edge + sign * 9, -43, "#533727", 2);
          stroke(edge + sign * 12, -43, edge + sign * 12, -31, "#34252a", 2);
          patch(edge + sign * 12, -33, 3.5, 5, "#492f27");
          patch(edge + sign * 12, -33, 2, 3.2, "#ffe7a3");
          mist(edge + sign * 12, -32, 17, 20, "#efa25485");
          continue;
        }
        column(edge, -13, 12, 14);
        stroke(edge - 7, -27, edge + 7, -27, "#493c31", 3);
        stroke(edge - 7, -28, edge + 7, -28, "#dbc49c", 1.2);
      }
    });
  }
  for (const crossing of basinCrossings) bridge(crossing);
  for (const across of [1484, 1514, 1542, 1705, 1732, 1754])
    spire(across, 248 + rand(14), 42 + rand(60), shade);
  croft(1503, 239, 1.06);
  chapel(1614, 242, 0.81);
  masonry(1460, 265, 1638, -15, 20);
  masonry(1638, 250, 1755, 13, 16);
  const riversideWillows = [
    [1072, 333, 0.16, 1],
    [1118, 597, 0.16, 1],
    [1459, 622, 0.13, -1],
    [1521, 990, 0.21, -1],
  ];
  for (const [left, base, size, sign] of riversideWillows)
    local(left, base, size, () => willow(0, 0, sign));
  for (const [name, , , ...points] of basinSites) {
    const [left, base] = points.at(-1);
    const ore = {
      Iron: "#c5845a",
      Copper: "#7ec1a9",
      Amber: "#f4b85d",
      Silver: "#b7cad6",
      Tin: "#a5b4a9",
      Quartz: "#ead2c7",
      Slate: "#869fbc",
      Opal: "#abdbc2",
      Lead: "#8093a2",
    }[name];
    if (name === "Salt" || name === "River glass") {
      const colors =
        name === "Salt"
          ? ["#c6caba73", "#a7b5ab78", "#efe8d186"]
          : ["#80564591", "#9870528e", "#bcc2ac75"];
      for (let patchIndex = 0; patchIndex < 7; patchIndex++) {
        const across = left + (name === "Salt" ? -65 : -48) + rand(95),
          foot = base - 12 - rand(37),
          width = 13 + rand(19);
        scatter(across, foot, width + 4, 10, colors, 96, 2);
        scatter(across, foot, width, 6, ["#273c3582", "#48453694", "#5c69678e"], 42, 3);
      }
      continue;
    }
    if (ore) {
      const width = name === "Silver" ? 74 : name === "Amber" ? 60 : 106;
      ledge(left - width * 0.6, base - 15, width, name === "Copper" ? 21 : 34, ore);
      if (name === "Iron" || name === "Copper") {
        local(left - 29, base - 9, 0.41, () => {
          const beam = (start, top, end, bottom, width) => {
            stroke(start, top, end, bottom, "#231e20", width + 2);
            stroke(start, top, end, bottom, "#6b4430", width);
            stroke(start - 1, top - 1, end - 1, bottom - 1, "#b58659", 1.2);
          };
          mist(0, 2, 88, 19, "#0b1d24f5");
          for (let rock = 0; rock < 950; rock++) {
            const along = rand(154) - 91,
              level = rand(15) - 8 + Math.min(0, Math.abs(along + 57) * 0.45 - 19);
            patch(
              along,
              level,
              rand(3.4),
              rand(1.5),
              pick(["#293435", "#655447", "#635f54", "#a18c70", ore]),
              -0.28,
            );
          }
          path("M-23 0V-19A23 23 0 0 1 23 -19V0Z", "#161d20");
          for (const side of [-22, 22]) {
            beam(side, 0, side, -36, 6);
            beam(side, -16, side * 0.42, -35, 3);
          }
          beam(-29, -34, 29, -34, 8);
          for (let tie = 0; tie < 7; tie++) beam(-14 + tie * 5, tie * 3, 14 + tie * 5, tie * 3, 1);
          for (const side of [-11, 11]) stroke(side, 0, side + 31, 19, "#c1b295", 1.6);
          for (const foot of [-71, -39]) beam(foot, -6, -54, -81, 5);
          beam(-69, -21, -48, -53, 3);
          beam(-42, -21, -61, -53, 3);
          beam(-67, -81, -17, -72, 5);
          beam(-48, -53, -22, -72, 4);
          patch(-54, -81, 12, 12, "#291e1a");
          patch(-54, -81, 10, 10, "#8b633b");
          patch(-54, -81, 8, 8, "#2e2c28");
          for (let spoke = 0; spoke < PI * 2; spoke += PI / 4)
            stroke(-54, -81, -54 + cos(spoke) * 9, -81 + sin(spoke) * 9, "#d7aa69", 1.5);
          stroke(-17, -71, -17, -44, "#242529", 1.8);
          path("M-26 -46h18l-3 10h-12Z", "#463831");
          stroke(-26, -46, -8, -46, "#b99667", 2);
          patch(-16, -22, 3, 5, "#ffe799");
          mist(-16, -22, 22, 24, "#ff992888");
        });
      }
      continue;
    }
    if (name === "Reeds") {
      local(left, base, 1, () => {
        mist(69, 1, 76, 27, "#273a32db");
        const hollow = "M19 7Q28 -3 55 -6C78 -9 91 -39 116 -30L120 -5Q99 -6 98 8Q92 18 59 11T19 7Z";
        path(hollow, "#484836", 5);
        path(hollow, wash(-30, 14, "#37504b", "#748b7c", "#405554"));
        brush.save();
        brush.clip(new Path2D(hollow));
        for (let ripple = 0; ripple < 228; ripple++) {
          const level = 15 - ((ripple * 7.67) % 46);
          patch(
            20 + ((ripple * 57.13) % 108),
            level,
            1 + 3 * Math.sin(ripple) ** 2,
            0.51,
            ripple % 3 ? "#203c415f" : "#c8d6b7b0",
          );
        }
        brush.restore();
      });
    }
    if (name === "Barley" || Object.hasOwn(basinBeds, name)) continue;
    if (name === "Wool") {
      croft(left - 57, base - 16, 0.74);
      masonry(left - 39, base - 6, left + 85, -8, 13);
      continue;
    }
    if (["Pears", "Bog oak", "Resin", "Pitch", "Cider apples"].includes(name)) {
      const orchard = name === "Pears" || name === "Cider apples";
      copse(
        left + (name === "Pitch" ? 68 : -33),
        base - (orchard ? 60 : 35),
        64,
        22,
        12,
        61,
        orchard,
      );
      continue;
    }
    throw Error(`Missing site painting: ${name}`);
  }
  copse(34, 995, 92, 65, 20, 101);
  copse(447, 1110, 311, 60, 29, 81);
  copse(1805, 1090, 239, 60, 25, 96);
  for (const [left, base, size, lean] of [
    [59, 1066, 1, 0.48],
    [700, 1143, 1.04, -0.2],
    [1890, 1121, 1.51, -0.41],
  ])
    orchardTree(left, base, size, lean, true);
  woodland(-380, 2155, 1511, 144, 1220, 1.15);
  woodland(2747, 2172, 1110, 134, 957, 1.19);
  mist(960, 2170, 3840, 378, "#102836db");
  const wool = basinSites.find(([name]) => name === "Wool").at(-1);
  local(...wool, 1, () => {
    mist(-58, 62, 126, 81, "#c2b0699c");
    mist(-90, 18, 56, 15, "#25302aca");
    orchardTree(-119, 12, 0.62, -0.29, true);
    orchardTree(63, -29, 0.47, 0.18);
    masonry(-132, 77, -84, 38, 12);
    masonry(-84, 115, 14, -9, 12);
    masonry(14, 106, 49, -42, 12);
    for (const [across, foot] of [
      [-98, 27],
      [-91, 99],
      [-26, 79],
      [14, 42],
      [7, 110],
      [-67, 51],
    ]) {
      scatter(across, foot, 20, 7, ["#ccc68779", "#faf4c5a8", "#6c763d91"], 56, 1.3);
    }
    for (const [across, foot] of [
      [-100, 106],
      [-77, 116],
      [18, 106],
      [44, 79],
      [-114, 16],
    ]) {
      spray(across, foot, 17, 7, shade, 110, 3, 0);
      spray(across - 3, foot - 6, 12, 4, ["#904844", "#d28570", "#efcfad"], 28, 1.6, 0);
    }
  });
  for (const [name, , , ...points] of basinSites) {
    if (name === "Salt" || name === "River glass")
      local(...points.at(-1), 1, () => paintRiverYard(tools, name));
  }
  for (const [left, base, size, sign] of riversideWillows) {
    mist(left, base + 3, size * 222, size * 71, "#122626b5");
    spray(left, base + 4, size * 149, size * 38, shade, 160, 2.6, 0);
    local(left, base, size, () => {
      brush.scale(sign, 1);
      for (const [tip, high, span] of [
        [-72, -454, 107],
        [182, -447, 129],
        [sign > 0 ? 244 : 380, sign > 0 ? -362 : -479, 106],
        [39, -489, 132],
        [99, -284, 73],
      ]) {
        const light = ["#536034", "#75824c", "#8c9650", "#b0b765", "#ccca86"];
        for (let bunch = 0; bunch < 10; bunch++) {
          const along = tip + rand(span * 1.65) - span * 0.83;
          const top = high + rand(70) - 39;
          spray(along, top, span * 0.64, 42, shade, 126, 13, -0.1);
          for (let trail = 0; trail < 12; trail++) {
            const root = along + rand(92) - 46;
            const length = 41 + rand(126);
            const tilt = rand(0.24) - 0.08;
            const tone = pick(trail % 3 ? shade : light);
            for (let drop = 0; drop < length; drop += 5) {
              const edge = root + tilt * drop - 9 * sin(drop * 0.02);
              patch(edge + rand(7), top + drop, 2 + rand(4), 5 + rand(8), tone, rand(0.56) - 0.28);
            }
          }
          spray(along - 9, top - 23, span * 0.58, 26, light, 91, 10, -0.3);
        }
      }
    });
  }
  const quartz = basinSites.find(([name]) => name === "Quartz").at(-1);
  local(...quartz, 1, () => paintQuarry(tools));
  const lead = basinSites.find(([name]) => name === "Lead").at(-1);
  local(...lead, 1, () => paintWindingHouse(tools));
  const slate = basinSites.find(([name]) => name === "Slate").at(-1);
  local(...slate, 1, () => paintTarn(tools, checkShore));
  const opal = basinSites.find(([name]) => name === "Opal").at(-1);
  local(...opal, 1, () => paintSpring(tools, checkShore));
  const madder = basinSites.find(([name]) => name === "Madder").at(-1);
  local(...madder, 1, () => paintDyehouse(tools, checkShore));
  const barley = basinSites.find(([name]) => name === "Barley").at(-1);
  local(...barley, 1, () => paintSouthGreen(tools, checkShore));
  const salt = basinSites.find(([name]) => name === "Salt").at(-1);
  local(...salt, 1, () => paintSaltHouse(tools));
  local(...eastPost, 1, () => paintPostHouse(tools));
}

function paintRiverYard(tools, name) {
  const { brush, path, stroke, wash, mist, patch, scatter, spray, rand, pick, ivy, local } = tools;
  const leaf = ["#142c30", "#2a443c", "#495b39", "#7d9050", "#afb677"];
  const brick = ["#704638", "#835143", "#9c684d", "#a66d54", "#63473f"];
  function brickwork(shape, start, top, width, height) {
    path(shape, "#4c4037");
    brush.save();
    brush.clip(new Path2D(shape));
    for (let row = 0; row < height; row += 3) {
      for (let edge = start - rand(8); edge < start + width; ) {
        const span = 4 + rand(5);
        brush.fillStyle = pick(brick);
        brush.fillRect(edge, top + row, span - 0.36, 2.65);
        stroke(edge, top + row, edge + span, top + row, "#ffdaa658", 0.56);
        edge += span;
      }
    }
    path(shape, wash(top, top + height, "#f9dcb22b", "#341f2219", "#09202abf"));
    brush.restore();
  }
  if (name === "Salt") {
    mist(-36, -23, 89, 40, "#122a32d4");
    for (const [shape, top, bottom, tone] of [
      ["M-99 -54L-62 -68L-28 -63L-38 -45L-86 -39Z", -68, -39, "#5e938a"],
      ["M-85 -35L-36 -41L-22 -58L-14 -26L-64 -15Z", -54, -15, "#86b8ad"],
      ["M-60 -11L-13 -22L-10 -11L-37 -4Z", -22, -4, "#a1bebe"],
      ["M5 -47L31 -54L58 -42L55 -24L10 -19Z", -54, -19, "#aebdb0"],
    ]) {
      path(shape, "#3f463b", 6);
      path(shape, "#a29674", 3.6);
      path(shape, wash(top, bottom, "#324949", tone, "#c4d6be"));
      brush.save();
      brush.clip(new Path2D(shape));
      for (let mark = 0; mark < 470; mark++) {
        const across = rand(165) - 103,
          level = top + rand(bottom - top);
        patch(across, level, rand(7), rand(0.66), pick(["#e9f6d947", "#eff3ce7f", "#22464344"]));
      }
      path(shape, "#edf3d975", 1.5);
      brush.restore();
      const corners = shape.match(/-?\d+ -?\d+/g).map((pair) => pair.split(" ").map(Number));
      for (const [index, [across, level]] of corners.entries()) {
        const [end, foot] = corners[(index + 1) % corners.length];
        const span = Math.hypot(end - across, foot - level);
        for (let along = 0; along < span; along += 0.42) {
          const edge = across + ((end - across) * along) / span;
          const high = level + ((foot - level) * along) / span + rand(3) - 1.5;
          patch(
            edge,
            high,
            rand(2.4),
            rand(1.3),
            pick(["#4c4c40ab", "#b3a88a", "#e5dbc0", "#f3eddbbf"]),
            -0.3,
          );
        }
      }
    }
    for (const [across, level] of [
      [-84, -38],
      [-37, -42],
      [-64, -14],
      [-14, -24],
      [10, -17],
      [57, -24],
      [-96, -52],
    ]) {
      scatter(across, level, 9, 3, ["#a4a697", "#ddd9be", "#fffae6"], 60, 1.34);
      stroke(across, level, across, level - 8, "#50392c", 2.6);
      patch(across, level - 8, 1.5, 0.65, "#d6ad79");
    }
    for (const [across, level] of [
      [-88, -25],
      [-51, 0],
      [60, -26],
      [24, -55],
    ])
      spray(across, level, 15, 5, leaf, 85, 2.7, -0.32);
    return;
  }
  mist(16, -35, 139, 45, "#10282df5");
  path("M-73 -31L47 -49L122 -32L74 -13L-40 -17Z", "#15262682");
  brickwork("M50 -43L55 -154H71L75 -45Z", 50, -154, 26, 115);
  path("M64 -154H71L75 -45H65Z", "#24202a87");
  for (const top of [-154, -148, -124, -88]) {
    stroke(53, top, 73, top, "#473733", 3.4);
    stroke(53, top - 1, 72, top - 1, "#d8aa79", 1);
  }
  brickwork("M-76 -29V-49L-59 -53L-55 -48L-22 -51L-15 -46L45 -50V-34Z", -76, -53, 122, 26);
  path(
    "M-69 -47V-64L-49 -90L-33 -80L-19 -88L-5 -79L6 -88L16 -79L38 -92L57 -82V-46Z",
    wash(-92, -46, "#54685499", "#243c36b3", "#14262ee0"),
  );
  path("M-29 -76L-10 -57L-3 -70L-9 -89M-36 -57L-4 -62L12 -76M8 -77L-5 -82", "#6d7b66", 1.2);
  path("M-27 -74L-12 -58L-20 -60L-25 -57Z M-7 -83L4 -76L-1 -73Z", "#86a0929e");
  path("M-27 -74L-17 -63M-6 -82L2 -76", "#e8ddab", 0.72);
  for (const [edge, high, broken] of [
    [-72, -48, false],
    [-29, -51, true],
    [14, -54, false],
  ]) {
    local(edge, high, 1, () => {
      const rib = broken
        ? "M0 6V-10Q0 -26 11 -32M36 -23Q43 -17 43 -7V3"
        : "M0 6V-10C0 -25 14 -30 21 -40C30 -30 43 -25 43 -9V3";
      if (!broken) {
        path("M1 5V-10Q1 -22 15 -32L14 3Z", wash(-32, 5, "#c6e5cdab", "#548788c7", "#203b41aa"));
        path("M16 -26L21 -39L33 -28L28 -20L25 -23L24 -11Z", "#92c0ad8c");
        path("M3 -15L11 -26L6 -15L3 -11Z", "#dff6dcb5");
      }
      path(rib, "#192e31", 3.4);
      path(rib, "#8ba28a", 1.3);
      path("M0 -10L15 -11M0 0L43 -3M13 -29V3M30 -24V1", "#324541", 1.7);
      stroke(0, -10, 0, -21, "#d2c58a", 0.8);
    });
  }
  path("M-51 -88L-24 -90M7 -92L35 -94M-72 -58L-26 -61M-1 -63L40 -66", "#213434", 2);
  path("M-51 -89L-24 -91M7 -93L35 -95", "#ddbd80", 0.8);
  brickwork("M29 -28L32 -61Q34 -78 52 -80Q73 -80 76 -62L82 -30Z", 29, -80, 54, 55);
  path(
    "M44 -28V-47A11 11 0 0 1 66 -47V-29Z",
    wash(-55, -28, "#171d20", "#312628", "#9c4d2a", "#221d20"),
  );
  mist(54, -36, 18, 13, "#f778266b");
  scatter(55, -34, 10, 2, ["#ffbc5a", "#ffdb8c", "#602d20", "#352425"], 52, 1.6);
  for (let bar = 46; bar <= 64; bar += 3.5) stroke(bar, -44, bar, -29, "#221e21", 1.6);
  stroke(44, -43, 65, -43, "#281e1e", 2);
  path("M42 -30V-47A13 13 0 0 1 68 -47V-31", "#c2946c", 3);
  path("M73 -61L82 -30L93 -36L87 -65L70 -78Z", "#352f30");
  path("M31 -60Q55 -57 77 -63M30 -55Q51 -52 78 -58", "#402f29", 1.5);
  for (let angle = 0; angle <= Math.PI; angle += Math.PI / 9) {
    stroke(
      55 + 11 * Math.cos(angle),
      -47 - 11 * Math.sin(angle),
      55 + 15 * Math.cos(angle),
      -47 - 15 * Math.sin(angle),
      "#593e32",
      0.9,
    );
  }
  for (const [across, level] of [
    [-72, -48],
    [-30, -50],
    [16, -54],
    [76, -56],
    [59, -82],
  ]) {
    ivy(across, level, 16, 8);
    spray(across, level, 12, 4, leaf, 85, 2, -0.3);
  }
  for (const [across, level] of [
    [-69, -27],
    [-40, -24],
    [20, -32],
    [83, -31],
    [94, -40],
  ]) {
    scatter(across, level, 22, 6, brick, 63, 3);
    spray(across, level, 18, 6, leaf, 110, 3, -0.2);
  }
}

function basinFarms({ patch, mist, stroke, local, path, wash }) {
  const pitchRoad = basinTrail(basinSites.find(([name]) => name === "Pitch").slice(3));
  function roadEdge(y) {
    const i = pitchRoad.findIndex((p) => p[1] >= y);
    const [x0, y0] = pitchRoad[i - 1],
      [x1, y1] = pitchRoad[i];
    return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  }
  const barley = ["#5d4f3196", "#90763a9a", "#bd9f58ab", "#f6dda7b8"];
  const cut = ["#62553399", "#91824bb2", "#c5ac6eb2", "#ddcd91b3"];
  const hemp = ["#314433be", "#556634c9", "#8c984fb9", "#c4c978bf"];
  const earth = ["#382f2979", "#57443779", "#765c4385", "#a47e5c72"];
  const flax = ["#31443dba", "#5b714ec2", "#899971a1", "#b4c8d9df"];
  const thorn = ["#162928bb", "#303f2fe3", "#596437ed", "#949653ce"];
  function field(crop, back, front, hedge = false, pitch = false) {
    let seed = (back[0] * 7919 + back[1]) >>> 0;
    function roll() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const mature = crop === barley || crop === flax || crop === hemp;
    const length = Math.max(
      ...[back, front].map((line) => Math.hypot(line[4] - line[0], line[5] - line[1])),
    );
    const bend = (line, axis, along) =>
      (1 - along) ** 2 * line[axis] +
      2 * along * (1 - along) * line[axis + 2] +
      along ** 2 * line[axis + 4];
    const depth = Math.max(
      ...[0, 0.5, 1].map((along) => bend(front, 1, along) - bend(back, 1, along)),
    );
    const rows = Math.ceil(depth / 4);
    function hawthorn(x, y, high) {
      mist(x + high * 0.45, y + 1, high * 1.4, high * 0.4, "#1b262656");
      for (let i = 0; i < 24; i++) {
        const u = roll() * 2 - 1,
          lift = (1 - u * u) * high * (0.25 + roll() * 0.8);
        patch(
          x + u * high * 0.69,
          y - lift,
          1.6 + roll() * 3,
          1 + roll() * 1.8,
          thorn[Math.min(3, Math.floor((3.6 * lift) / high + roll() * 0.6))],
          u * 0.55,
        );
      }
      if (roll() < 0.23)
        for (let i = 0; i < 5; i++)
          patch(x + roll() * 6 - 4, y - high * 0.74 + roll() * 3, 1, 0.72, "#f5debdad");
    }
    for (let row = 0; row <= rows; row++) {
      const part = row / rows;
      const edge = roll() * 0.027 + 0.09 * (2 * part - 1) ** 6;
      for (let along = edge; along < 1 - edge; along += (0.7 + roll() * 1.3) / length) {
        const left = bend(back, 0, along) * (1 - part) + bend(front, 0, along) * part;
        const foot =
          bend(back, 1, along) * (1 - part) +
          bend(front, 1, along) * part +
          2 * Math.sin(left * 0.08) +
          1.2 * Math.cos(left * 0.15);
        const wind =
          Math.sin(left * 0.047 + foot * 0.062) + 0.48 * Math.sin(left * 0.13 - foot * 0.22);
        const margin = Math.min(
          along * length,
          (1 - along) * length,
          part * depth,
          (1 - part) * depth,
        );
        const swath = Math.sin(along * length * 0.032 + part * 3) + wind * 0.48;
        const track = Math.cos(along * length * 0.22 + part * 1.2);
        const shoulder = pitch ? Math.abs(left - roadEdge(foot)) : Infinity;
        if (shoulder < 19 + wind * 3) continue;
        if (row === rows && hedge && swath > -0.92 && roll() < 0.26) {
          hawthorn(left, foot + 3, 10 + swath * 5 + roll() * 7);
          continue;
        }
        if (roll() * 23 > margin + wind * 5 || roll() < 0.18 - swath * 0.14) continue;
        if (crop === earth) {
          const ridge = part * depth * 0.4 + Math.sin(along * 5 + part * 2) * 1.8;
          const tone = Math.sin(ridge) * 0.8 + swath * 0.31;
          const tilt =
            Math.atan2(front[5] - front[1], front[4] - front[0]) + 0.18 * Math.cos(along * 5);
          patch(left, foot, 4, 2.3, "#59372952", tilt);
          for (let clod = 0; clod < 7; clod++)
            patch(
              left + roll() * 6 - 3,
              foot + roll() * 6 - 3,
              0.8 + roll() * 2.6,
              0.7 + roll(),
              earth[Math.max(0, Math.min(3, Math.floor(3.6 * roll() + 0.84 * tone)))],
              tilt,
            );
          if (tone > 0.5 && roll() < 0.37)
            patch(left - 1, foot - roll() * 3, 1 + roll() * 2, 0.7, "#deb48263", tilt);
          continue;
        }
        const height = mature ? 5 + swath + roll() * 2 : 2;
        patch(left + 2, foot + 1, 4, 1.8, crop[0], 0.04);
        if (track > 0.82 && crop !== cut) continue;
        for (let dab = 0; dab < 3; dab++) {
          const root = left + roll() * 5 - 2.5;
          const level = foot + roll() * 6 - 3;
          const slope = mature ? -1.25 + wind * 0.19 + roll() * 0.28 : roll() * 0.7 - 0.42;
          patch(
            root,
            level - height * 0.4,
            mature ? height * 0.69 : 2.8,
            1.1,
            crop[1 + Number(roll() > 0.52 - wind * 0.15)],
            slope,
          );
          if (roll() > 0.52 - swath * 0.19)
            patch(
              root + 1,
              level - height,
              1.6,
              0.65,
              crop[roll() > (crop === flax ? 0.78 : 0.46) ? 3 : 2],
              slope * 0.56,
            );
        }
      }
    }
    // The meadow hay dries in broad ricks. Only the Barley site has tied grain.
    if (crop === cut && depth > 65 && !pitch) {
      const ricks =
        length > 245
          ? [
              [0.29, 0.42, 1],
              [0.59, 0.56, 0.79],
            ]
          : [[0.44, 0.58, 0.83]];
      for (const [u, v, size] of ricks) {
        const at = (axis) => bend(back, axis, u) * (1 - v) + bend(front, axis, u) * v;
        local(at(0), at(1), size, () => {
          const height = 25 + roll() * 8;
          mist(8, 1, 40, 12, "#3c2919dc");
          patch(7, 1, 24, 5, "#402a1d88", 0.08);
          stroke(-2, -height - 5, 0, 0, "#503421", 2.4);
          path(
            `M-18 0L-20 -12Q-17 ${-height + 5} -2 ${-height}Q13 ${-height + 2} 20 -12L18 0Q3 5 -18 0`,
            wash(-height, 2, "#dab676", "#a06a36", "#563720"),
          );
          for (let band = 0; band < 9; band++) {
            const width = band < 4 ? 18 + band : 22 - (band - 4) * 4;
            for (let n = 0; n < 86; n++) {
              const side = roll() * 2 - 1;
              const x = side * width - 0.2 * band;
              const y = 2 - (band * (height - 3)) / 8 + roll() * 3 - 3 - side * side * 3;
              const lit = roll() + band * 0.086 - side * 0.49;
              patch(
                x,
                y,
                1.5 + roll() * 3,
                0.75 + roll() * 0.64,
                lit > 1.57
                  ? "#f3d798bd"
                  : lit > 1
                    ? "#d6aa61bd"
                    : lit > 0.45
                      ? "#99602ebd"
                      : "#513320be",
                1.59 - side * (band < 4 ? 0.16 : 0.79) + roll() * 0.28,
              );
            }
          }
          for (let n = 0; n < 36; n++)
            patch(roll() * 48 - 24, roll() * 6, roll() * 4, 0.55, "#bf9557c9", roll() - 0.5);
        });
      }
    }
  }
  field(cut, [-1531, 18, -1302, 6, -1182, 71], [-1550, 82, -1354, 71, -1202, 93]);
  field(hemp, [-1162, 79, -1060, 132, -884, 120], [-1191, 216, -1030, 242, -922, 192], true);
  field(earth, [-1500, 236, -1432, 231, -1322, 286], [-1531, 339, -1402, 312, -1332, 343]);
  field(barley, [-836, 743, -679, 701, -513, 706], [-799, 899, -703, 818, -524, 766], true);
  field(cut, [-788, 922, -446, 756, -218, 783], [-692, 977, -470, 876, -300, 889]);
  field(hemp, [99, -265, 231, -260, 330, -213], [102, -162, 235, -170, 378, -160], true);
  field(barley, [117, -146, 285, -145, 400, -139], [174, -63, 297, -68, 472, -17]);
  field(cut, [457, -112, 551, -67, 674, -92], [573, 2, 634, 9, 714, 12]);
  field(barley, [-527, 1557, -228, 1504, 31, 1569], [-331, 1670, -182, 1556, -72, 1622], true);
  field(cut, [-294, 1692, -226, 1656, -159, 1640], [-250, 1796, -155, 1752, -39, 1743]);
  field(barley, [-49, 1668, 63, 1556, 170, 1542], [-6, 1712, 127, 1644, 232, 1608]);
  field(cut, [65, 1693, 178, 1620, 255, 1610], [149, 1728, 192, 1678, 280, 1651]);
  field(earth, [64, 1181, 234, 1224, 451, 1207], [105, 1283, 275, 1316, 414, 1282]);
  field(cut, [113, 1303, 294, 1330, 396, 1308], [161, 1443, 258, 1433, 364, 1361], true);
  field(flax, [1658, -38, 1895, -157, 2118, -159], [1717, 6, 1884, -59, 2129, -41], true);
  field(earth, [1780, 14, 2034, -40, 2254, -9], [1834, 76, 2074, 43, 2243, 88]);
  field(hemp, [2350, 682, 2434, 694, 2552, 784], [2328, 811, 2459, 849, 2514, 915], true);
  field(hemp, [2668, 775, 2733, 852, 3003, 880], [2601, 974, 2762, 998, 2912, 1045]);
  field(flax, [2605, 1000, 2764, 1024, 2913, 1060], [2695, 1101, 2751, 1098, 2841, 1111], true);
  field(hemp, [2807, 1322, 3036, 1352, 3132, 1305], [2964, 1450, 3115, 1406, 3187, 1388]);
  field(cut, [3046, 1443, 3262, 1409, 3515, 1302], [3160, 1523, 3332, 1516, 3539, 1426], true);
  field(barley, [3254, 1550, 3412, 1527, 3542, 1459], [3386, 1676, 3502, 1588, 3597, 1571]);
  field(
    earth,
    [1729, 1175, 1830, 1224, 1976, 1188],
    [1756, 1319, 1908, 1304, 1979, 1250],
    false,
    true,
  );
  field(
    hemp,
    [1761, 1344, 1955, 1311, 2132, 1288],
    [1783, 1423, 1913, 1427, 2057, 1379],
    true,
    true,
  );
  field(
    cut,
    [1789, 1446, 1943, 1462, 2021, 1407],
    [1864, 1540, 1963, 1477, 2014, 1461],
    false,
    true,
  );
}

function paintCurrent(brush, banks, patch, stroke, wash) {
  let state = 67811;
  const noise = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const channel = new Path2D();
  channel.rect(720, -540, 1140, 2700);
  for (const shape of banks) channel.addPath(new Path2D(shape));
  brush.save();
  brush.beginPath();
  brush.rect(720, -540, 1140, 2700);
  brush.clip();
  brush.clip(channel, "evenodd");
  brush.fillStyle = wash(-540, 2160, "#c0d6cc00", "#8caba37c", "#24515f66", "#12343c6a");
  brush.fillRect(720, -540, 1140, 2700);
  const contours = banks.map((outline) => {
    const contour = document.createElementNS("http://www.w3.org/2000/svg", "path");
    contour.setAttribute("d", outline);
    return contour;
  });
  for (const [index, contour] of contours.entries()) {
    const length = contour.getTotalLength();
    for (let cursor = 0; cursor < length; cursor += 3) {
      const { x: left, y: base } = contour.getPointAtLength(cursor);
      if (left < 850 || left > 1820 || base < -460 || base > 2160) continue;
      const reach = 42 + 17 * Math.sin(cursor / 45) + 13 * Math.cos(cursor / 19);
      for (let dab = 0; dab < 36; dab++) {
        const depth = noise() ** 2;
        const across = left + (index ? -1 : 1) * (depth * reach + 6);
        patch(
          across,
          base + noise() * 11 - 1,
          2 + noise() * 8,
          0.5 + noise() * 1.4,
          noise() < 0.76 ? "#142f3447" : "#40482442",
          noise() * 0.14 - 0.07,
        );
      }
    }
  }
  const glints = ["#ecf4da57", "#b9dbcd4a", "#10394153", "#18333746", "#f3ecc939"];
  for (let shoal = 0; shoal < 5800; shoal++) {
    const center = 960 + noise() * 790,
      level = -480 + noise() * 2590;
    const tone = glints[Math.floor(noise() * glints.length)];
    for (let dab = 0; dab < 12; dab++) {
      const left = center + noise() * 36 - 18,
        top = level + noise() * 15;
      patch(left, top, 1 + noise() * 7, 0.3 + noise() * 0.75, tone, noise() * 0.14 - 0.07);
    }
  }
  brush.restore();
  for (const [index, contour] of contours.entries()) {
    const length = contour.getTotalLength();
    for (let cursor = 0; cursor < length; cursor += 5 + noise() * 9) {
      const { x: left, y: base } = contour.getPointAtLength(cursor);
      if (left < 850 || left > 1820 || base < -460 || base > 2080) continue;
      const sign = index ? -1 : 1;
      const rushes = Math.sin(cursor / 32) + 0.7 * Math.sin(cursor / 11) > 0.4;
      for (let dab = 0; dab < 24; dab++) {
        const root = left + sign * (noise() * 19 - 6),
          foot = base + noise() * 10 - 4;
        const shade = noise();
        patch(
          root,
          foot,
          noise() * 4 + 1,
          1 + noise() * 2,
          shade < 0.35 ? "#232f2ca8" : shade < 0.8 ? "#536039ab" : "#99a15d94",
          -0.27,
        );
        if (rushes) {
          const high = foot - noise() * 16 - 3,
            tip = root + noise() * 7 - 3;
          stroke(
            root,
            foot,
            tip,
            high,
            shade < 0.3 ? "#3c442c" : shade < 0.8 ? "#85814b" : "#c3b973",
            0.8 + noise(),
          );
          if (shade > 0.91) patch(tip, high, 1, 3, "#75492d", 0.15);
        }
        if (dab % 3 === 0)
          patch(
            left + sign * (15 + noise() * 18),
            foot + 5,
            1 + noise() * 7,
            0.65,
            shade < 0.6 ? "#20373094" : "#d5dcaf9e",
          );
      }
    }
  }
}
