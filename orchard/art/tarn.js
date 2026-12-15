function paintTarn(tools, checkShore) {
  const {
    brush,
    local,
    patch,
    path,
    stroke,
    wash,
    mist,
    spray,
    scatter,
    orchardTree,
    rand,
    pick,
    ivy,
    column,
    arch,
  } = tools;
  const slate = ["#17252d", "#333744", "#495263", "#757f89", "#b1b1a4"];
  const heath = ["#18292b", "#39373a", "#6c4758", "#9f5d78", "#d298aa"];
  const rush = ["#12282a", "#293f35", "#555e40", "#898644", "#b9ac65"];
  function scrub(left, base, span, depth, tones) {
    mist(left, base + 2, span * 1.35, depth * 2, "#142129d4");
    for (let tuft = 0; tuft < span * 0.6; tuft++) {
      const offset = rand(2) - 1;
      const root = left + offset * span,
        foot = base + Math.sin(offset * 7) * depth * 0.36 + rand(depth * 0.55);
      spray(
        root,
        foot,
        4 + rand(12),
        2 + rand(depth) * Math.sqrt(1 - offset ** 2),
        rand() < 0.26 ? rush : tones,
        47,
        2.6,
        -0.16,
      );
    }
  }
  function ridge(left, foot, width, rise, crest) {
    local(left, foot, 1, () => {
      mist(width * 0.5, 0, width * 0.69, rise * 0.39, "#10232ae3");
      const outline = `M${crest.join("L")}L${width - 29} 12L${width * 0.65} 5L${width * 0.44} 17L25 8Z`;
      path(outline, wash(-rise, 11, "#898d8a", "#575c62", "#434954", "#172931"));
      brush.save();
      brush.clip(new Path2D(outline));
      for (let face = 1; face < crest.length; face++) {
        const [edge, high] = crest[face - 1],
          [end, top] = crest[face];
        const dip = rise * 0.44;
        path(
          `M${edge} ${high}L${end} ${top}l-9 25 3 5 -17 19 3 11L${end - dip} 24H${edge - dip}Z`,
          top < high ? "#d3dbd028" : "#1a1a2b37",
        );
        path(`M${edge} ${high}L${end} ${top}l-12 10 -13 -1Z`, "#dad7be86");
      }
      for (let seam = -rise - 10; seam < width * 0.4 + 50; seam += 2 + rand(5)) {
        const slope = 0.19 + rand(0.11);
        for (let across = 0; across < width; ) {
          const span = 3 + rand(18),
            level = seam - slope * across + Math.sin(across * 0.032) * 2 + rand(3);
          stroke(
            across,
            level,
            across + span,
            level - span * slope,
            pick(["#20273770", "#141e2747", "#ced0ce36"]),
            rand(2) + 0.6,
          );
          patch(across, level - 1, rand(9), rand(1.2), "#eae0c546", -slope);
          across += span + rand(3);
        }
      }
      for (let cloud = 0; cloud < width / 4; cloud++) {
        const across = rand(width),
          top = 5 - rand(rise);
        mist(
          across,
          top,
          9 + rand(42),
          5 + rand(32),
          pick(["#1a253787", "#7b755389", "#323e32ac", "#adb5a273"]),
        );
        scatter(across, top, 16, 8, ["#1f242b56", "#ead8b234", "#59755844"], 43, 2.7, -0.26);
      }
      for (let seam = 0; seam < width / 12; seam++) {
        const across = rand(width),
          top = -rand(rise),
          span = 6 + rand(49);
        path(`M${across} ${top}l${span} ${-span * 0.27} -7 8 -10 1 -7 6Z`, "#141e2a62");
        stroke(across, top - 1, across + span, top - span * 0.27 - 1, "#c4c2a66b", 1.1);
        if (rand() < 0.36) scrub(across, top, 15, 4, rush);
      }
      for (let crack = 0; crack < width / 15; crack++) {
        let edge = rand(width),
          high = -rand(rise);
        for (let step = 0; step < 5; step++) {
          const tip = edge - rand(12) + 3,
            base = high + rand(14);
          stroke(edge, high, tip, base, "#18212d85", rand(2));
          edge = tip;
          high = base;
        }
      }
      brush.restore();
      for (const [index, [edge, top]] of crest.entries()) {
        if (!index) continue;
        const [prior, level] = crest[index - 1];
        for (let along = prior; along < edge; along += 4 + rand(10)) {
          const high = level + ((top - level) * (along - prior)) / (edge - prior);
          spray(along, high + 1, 6, 2 + rand(5), rush, 26, 2.2, -0.08);
          if (rand() < 0.13) scrub(along, high + 5, 7 + rand(14), 4 + rand(8), heath);
        }
      }
      scatter(width / 2, 7, width / 2, 13, slate, width * 3, 3, -0.12);
      scrub(width / 2, 9, width / 2, 9, rush);
    });
  }
  ridge(-430, -238, 501, 132, [
    [0, -42],
    [80, -77],
    [115, -68],
    [171, -122],
    [211, -130],
    [230, -108],
    [283, -119],
    [301, -79],
    [365, -68],
    [412, -35],
    [456, -41],
    [501, 0],
  ]);
  ridge(-90, -227, 388, 96, [
    [0, -13],
    [57, -38],
    [74, -33],
    [99, -61],
    [181, -93],
    [212, -76],
    [261, -90],
    [294, -38],
    [327, -33],
    [388, 0],
  ]);
  mist(-54, -260, 486, 137, "#abc1c494");
  ridge(-441, -204, 333, 93, [
    [0, -32],
    [65, -60],
    [113, -91],
    [162, -87],
    [195, -41],
    [252, -52],
    [286, -23],
    [333, 0],
  ]);
  function chapel() {
    const wall =
      "M-96 0V-68L-83 -71V-109L-72 -116 -65 -100 -49 -110 -37 -141 -9 -172 -4 -185 12 -180 16 -165 63 -127 72 -128 83 -85 98 -80V0Z";
    const doors =
      "M-29 0V-41Q-28 -66 0 -85Q28 -66 29 -41V0ZM-67 -18V-56Q-67 -70 -56 -78Q-45 -70 -45 -56V-18ZM45 -18V-56Q45 -70 56 -78Q67 -70 67 -56V-18ZM-28 -121a28 28 0 1 0 56 0a28 28 0 1 0 -56 0Z";
    path(
      "M-95 0L-148 -19V-53L-141 -70 -125 -64 -122 -80 -105 -77 -92 -95Z",
      wash(-91, -4, "#7a6954", "#363433"),
    );
    for (let level = -64; level < -6; level += 7)
      stroke(-145, level, -94, level + 13, "#a392724f", 1.2);
    path("M-124 -16V-48Q-125 -60 -116 -67Q-106 -52 -107 -43V-10Z", "#242729");
    path("M-126 -17V-48Q-125 -60 -116 -67Q-106 -52 -106 -43V-10", "#96826a", 2.5);
    stroke(-116, -65, -116, -15, "#604e3c", 2.1);
    column(-147, -15, 12, 57);
    ivy(-130, -68, 46, 14);
    const face = new Path2D(wall + doors);
    brush.save();
    brush.clip(face, "evenodd");
    brush.fillStyle = wash(-186, 0, "#d5c29e", "#a69b81", "#847157", "#44443d");
    brush.fillRect(-102, -190, 203, 190);
    for (let top = -186; top < 0; top += 7) {
      for (let edge = -110; edge < 103; ) {
        const width = 7 + rand(16);
        brush.fillStyle = pick(["#3c353440", "#e0d6ae5b", "#5044403d", "#c49a7659"]);
        brush.fillRect(edge, top, width - 0.7, 6.2);
        stroke(edge, top, edge + width, top, "#322f2e69", 0.74);
        stroke(edge, top, edge, top + 7, "#473b3298", 0.66);
        edge += width;
      }
    }
    scatter(0, -85, 130, 118, ["#39423756", "#7e714671", "#fff3c441"], 4600, 1.85, -0.2);
    brush.restore();
    for (const side of [-1, 1]) {
      column(84 * side, 2, 21, side < 0 ? 111 : 95);
      column(35 * side, 1, 10, 60);
      local(56 * side, -42, 0.23, () => arch(-52, 0, 104, 156));
    }
    local(0, -14, 0.41, () => arch(-77, 0, 154, 180));
    local(0, -121, 1, () => {
      for (const [width, tone] of [
        [10, "#332c29"],
        [8, "#897960"],
        [4, "#ccb58b"],
        [1.5, "#62533f"],
      ])
        path("M-30 0A30 30 0 1 1 30 0A30 30 0 1 1 -30 0", tone, width);
      for (let petal = 0; petal < 8; petal++) {
        brush.rotate(Math.PI / 4);
        const shape = "M0 -5Q-13 -19 0 -27Q13 -19 0 -5Z";
        path(shape, "#433c30", 4.6);
        path(shape, "#cfb790", 2.3);
      }
      patch(0, 0, 6, 6, "#b2a079");
      patch(0, 0, 3, 3, "#333932");
    });
    for (const [edge, high, length] of [
      [-82, -110, 63],
      [-60, -105, 23],
      [6, -180, 18],
      [49, -133, 51],
      [73, -105, 70],
      [90, -78, 35],
    ]) {
      spray(edge, high, 17, 6, rush, 150, 3, -0.1);
      ivy(edge, high, length, 9);
    }
    scrub(0, -4, 118, 12, heath);
  }
  mist(255, -266, 227, 139, "#98b4ac9c");
  for (const [edge, top, size] of [
    [105, -230, 0.57],
    [169, -224, 0.94],
    [416, -246, 0.86],
  ])
    orchardTree(edge, top, size, -0.26);
  local(312, -215, 1, chapel);
  orchardTree(426, -198, 0.72, 0.22, true);
  const lake =
    "M-418 -210C-294 -186 -278 -221 -202 -215Q-137 -196 -76 -216T55 -229C120 -244 151 -204 205 -209Q286 -200 370 -209L418 -198Q436 -176 422 -160Q462 -130 395 -122L373 -101Q320 -105 272 -84Q245 -63 203 -69C139 -88 117 -27 63 -42L-19 -65Q-64 -91 -128 -57L-173 -40C-207 -11 -151 45 -224 73Q-292 72 -314 126Q-341 163 -417 153Z";
  checkShore("Slate", lake);
  const shore = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shore.setAttribute("d", lake);
  const source = document.createElement("canvas");
  source.width = 840;
  source.height = 212;
  const origin = brush.getTransform();
  source
    .getContext("2d")
    .drawImage(brush.canvas, origin.e - 385, origin.f - 414, 840, 212, 0, 0, 840, 212);
  path(lake, wash(-227, 128, "#1a3038", "#40596a", "#69858c", "#43606b", "#21454a"));
  brush.save();
  brush.clip(new Path2D(lake));
  mist(57, -98, 313, 113, "#b9d8c6a8");
  for (let row = 0; row < 188; row++) {
    brush.globalAlpha = 0.69 * (1 - row / 213);
    brush.drawImage(
      source,
      0,
      210 - row,
      840,
      1,
      -385 + (rand(2) - 1) * (1 + row / 17),
      -207 + row,
      840,
      1,
    );
  }
  brush.globalAlpha = 1;
  for (let wave = 0; wave < 5400; wave++) {
    const left = rand(850) - 400,
      top = rand(382) - 230;
    patch(
      left,
      top,
      1 + rand(11),
      0.3 + rand(0.84),
      pick(["#18334155", "#f3f1d65c", "#abd4cf6b", "#1528364f"]),
      rand(0.12) - 0.06,
    );
  }
  brush.restore();
  const length = shore.getTotalLength();
  for (let along = 0; along < length; along += 2 + rand(4)) {
    const { x: left, y: base } = shore.getPointAtLength(along);
    if (left < -397) continue;
    const spread = 4 + rand(8) + Math.sin(along * 0.039) * 3;
    scatter(left, base, spread, 4, slate, 28, 2.7, -0.18);
    spray(left, base - 4, spread, spread * 0.55, rush, 32, 2.6, -0.15);
    if (base > -120 && Math.cos(along * 0.07) > 0.28)
      for (let stem = 0; stem < 12; stem++) {
        const root = left + rand(10),
          tip = root + rand(7) - 1,
          top = base - 7 - rand(19);
        stroke(root, base, tip, top, pick(rush), 0.85);
        if (rand() < 0.24) stroke(tip, top, tip + 0.8, top - 4, "#724733", 1.7);
      }
  }
  local(-283, -65, 1, () => {
    mist(0, 7, 100, 19, "#15232ccf");
    for (let mark = 0; mark < 340; mark++) {
      const across = rand(130) - 65;
      patch(
        across,
        rand(18) + 5 - across * 0.1,
        rand(8),
        0.8,
        pick(["#17263598", "#65463883", "#e4cf9961"]),
      );
    }
    path(
      "M-68 -12Q-9 -9 63 -25Q54 -5 37 1L-42 9Q-56 4 -68 -12Z",
      wash(-22, 9, "#bd8453", "#764137", "#31232a"),
    );
    path("M-68 -12Q-48 -34 63 -25Q17 -8 -68 -12Z", "#25252a");
    path("M-68 -12Q-48 -34 63 -25Q17 -8 -68 -12Z", "#c29767", 2.5);
    for (const edge of [-42, -21, 2, 36]) stroke(edge, -14, edge + 6, -24, "#906545", 3.5);
    path("M-64 -7Q-8 -3 57 -18M-59 -2Q-3 1 54 -13M-51 4Q0 6 49 -7", "#2e2426", 1.4);
    path("M-68 -12Q-10 -9 63 -25", "#e3bd87", 1.6);
    for (const edge of [-71, 56]) {
      stroke(edge, 12, edge, -17, "#32282a", 5);
      stroke(edge - 1, 9, edge - 1, -16, "#98694c", 1.5);
      patch(edge, -17, 3, 1.3, "#d1ad74");
      patch(edge, 12, 7, 0.75, "#ccd9c4");
    }
    path("M63 -25Q49 -5 56 -10M-66 -11Q-68 -6 -71 -10", "#d5b680", 1.3);
  });
  ridge(-231, -14, 171, 79, [
    [0, -20],
    [25, -42],
    [39, -68],
    [82, -77],
    [104, -62],
    [125, -54],
    [142, -59],
    [151, -26],
    [171, -12],
  ]);
  ridge(241, -29, 177, 64, [
    [0, -6],
    [34, -30],
    [62, -28],
    [93, -49],
    [115, -61],
    [148, -49],
    [177, -10],
  ]);
  mist(-38, -6, 107, 32, "#363c36ea");
  scatter(-16, -7, 88, 14, ["#30374288", "#4b5057b8", "#94988a66"], 390, 3, -0.18);
  const spit =
    "M-342 96L-332 69 -301 56 -296 40 -232 35 -184 7 -128 23 -154 87 -221 105 -276 114 -311 108Z";
  path("M-341 96Q-319 108 -276 114L-221 105", "#15282b", 4);
  path(spit, wash(17, 111, "#526048", "#374334", "#233433", "#151f28"));
  mist(-149, 38, 92, 41, "#485539e8");
  scatter(-174, 39, 91, 35, ["#20352d66", "#73794a77", "#acac7280"], 620, 3, -0.28);
  scrub(-159, 17, 57, 12, rush);
  scrub(-126, 39, 30, 9, rush);
  for (let plank = 0; plank < 14; plank++) {
    const across = -289 + plank * 6,
      top = -44 + plank * 0.41;
    stroke(across, top, across - 3, top + 21, "#221f22", 6.8);
    stroke(across, top, across - 3, top + 20, plank % 3 ? "#735343" : "#87654d", 5.2);
    stroke(across - 2, top, across - 5, top + 18, "#c3a17a", 0.87);
    patch(across - 1, top + 4, 0.92, 0.73, "#2c2621");
  }
  for (const across of [-293, -246]) {
    stroke(across, -35, across, -11, "#27262a", 5);
    stroke(across - 1, -33, across - 1, -15, "#765038", 2);
    patch(across, -35, 3, 1.5, "#c0a47d");
    patch(across, -11, 7, 0.68, "#c4d8d1");
  }
  orchardTree(-274, 91, 1.24, -0.17, true);
  scrub(-202, 67, 119, 17, heath);
  scrub(311, -5, 54, 11, heath);
  for (const [left, base] of [
    [71, 60],
    [92, 72],
    [316, 91],
    [352, 87],
  ])
    scrub(left, base, 20 + rand(14), 7 + rand(7), heath);
  for (const [left, foot] of [
    [-340, 95],
    [-314, 105],
    [-284, 111],
    [-256, 107],
    [-240, 101],
  ]) {
    scatter(left, foot, 21, 7, slate, 91, 3, -0.14);
    spray(left, foot - 6, 22, 8, rush, 135, 3.5, -0.12);
    for (let ripple = 0; ripple < 8; ripple++)
      patch(left + rand(22) - 20, foot + rand(9) + 7, rand(10), 0.6, "#d5e0d08c");
  }
}
