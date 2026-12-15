function silkBrush(ink, seed) {
  ink.lineCap = ink.lineJoin = "round";
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function wash(left, top, right, bottom, ...colors) {
    const paint = ink.createLinearGradient(left, top, right, bottom);
    for (const [index, color] of colors.entries())
      paint.addColorStop(index / (colors.length - 1), color);
    return paint;
  }
  function mark(path, color, width) {
    const shape = typeof path === "string" ? new Path2D(path) : path;
    if (width) {
      ink.strokeStyle = color;
      ink.lineWidth = width;
      ink.stroke(shape);
    } else {
      ink.fillStyle = color;
      ink.fill(shape);
    }
  }
  function oval(left, top, wide, tall, color, angle = 0) {
    const path = new Path2D();
    path.ellipse(left, top, wide, tall, angle, 0, Math.PI * 2);
    mark(path, color);
  }
  return { random, wash, mark, oval };
}

function silkMoth(ink, phase) {
  const { random, wash, mark, oval } = silkBrush(ink, 918);
  const { sin, cos, PI } = Math;
  const time = phase * 2 * PI;
  const beat = 3 * time + 0.35 * sin(time);
  const lift = sin(beat - 0.7);
  ink.save();
  ink.translate(0, -2 * cos(beat - 0.5) + 2 * sin(time));
  ink.rotate(-0.38 + 0.09 * sin(time));
  function vane(side, rear) {
    const bend = beat - (rear ? 0.52 : 0) + side * 0.09;
    const fold = 0.5 + 0.47 * sin(bend - 0.22 * cos(bend));
    function point(span, across) {
      const sweep = sin(bend - 0.74 * span);
      const edge = rear
        ? 42 - 27 * across + 9 * sin(PI * across)
        : 70 - 35 * across + 6 * sin(PI * across) - 3 * sin(2 * PI * across);
      const scallop = (rear ? 2.2 : 1.25) * sin(PI * across * 7) ** 2;
      const reach = span * (edge - scallop * span ** 5) * (1 - 0.47 * fold * span + side * 0.075);
      const height = rear
        ? -4 + across * 11 + span * (4 + 29 * across + 15 * sin(PI * across))
        : -5 + 11 * across + span * (-29 + 61 * across - 24 * across ** 3) - 8 * sin(PI * span);
      return [
        side * (2 + reach + 3 * span * sin(PI * span)),
        height - 21 * span * sweep + side * span * 3,
      ];
    }
    function stripe(start, end, color, width, from = 0, to = 1) {
      const path = new Path2D();
      for (let step = 0; step <= 48; step++) {
        const across = from + ((to - from) * step) / 48;
        path.lineTo(...point(start + (end - start) * across, across));
      }
      mark(path, color, width);
    }
    const outline = new Path2D();
    for (let step = 0; step <= 24; step++) outline.lineTo(...point(step / 24, 0));
    for (let step = 1; step <= 84; step++) outline.lineTo(...point(1, step / 84));
    for (let step = 24; step >= 0; step--) outline.lineTo(...point(step / 24, 1));
    outline.closePath();
    if (rear) {
      const [root, base] = point(0.88, 0.74);
      const trail = sin(bend - 1.45);
      for (let index = 0; index < 16; index++) {
        const offset = (index - 8) * 0.32;
        const tip = root + side * (8 + 5 * sin(time + side) + offset * 0.3);
        mark(
          `M${root + offset} ${base - 4} C${root + offset + side * 15} ${base + 8} ${tip - side * 12 + offset * 0.15} ${base * 0.6 + 26 - 6 * trail} ${tip + offset * 0.65} ${base * 0.53 + 36 - 3 * trail + random() * 2}`,
          ["#241f2e", "#c79b64", "#964c37", "#524047"][index % 4],
          0.85,
        );
      }
    }
    mark(outline, "#171c2c", 1.7);
    ink.save();
    ink.clip(outline);
    mark(
      outline,
      wash(
        0,
        0,
        ...point(1, 0.4),
        ...(rear
          ? ["#191b27", "#803433", "#c36a43", "#432437", "#162834"]
          : ["#221f2c", "#183745", "#397079", "#1a424c", "#131d2d"]),
      ),
    );
    stripe(0.96, 0.93, "#d4b484", 2.5);
    stripe(0.92, 0.88, "#34202a", 3);
    stripe(0.79, 0.69, "#131c29", 7);
    stripe(0.78, 0.67, rear ? "#e29159" : "#eddbad", 2.1);
    stripe(0.71, 0.59, "#c48a50", 0.9);
    stripe(0.42, 0.31, "#d1c1998c", 1.2);
    for (let rib = 0; rib <= 7; rib++) {
      const across = rib / 7;
      const path = new Path2D();
      for (let step = 0; step <= 20; step++)
        path.lineTo(...point(step / 20, across + 0.075 * sin((PI * step) / 20)));
      mark(path, "#151627a8", 1.15);
      mark(path, "#d5b787a0", 0.32);
      if (rib === 7) continue;
      const [left, top] = point(0.855, across + 0.07);
      oval(left, top, 1.65, 1.05, rib % 3 ? "#bb623f" : "#f6d892", side * -0.48);
    }
    const [left, top] = point(0.58, rear ? 0.6 : 0.38);
    const radius = (rear ? 5.3 : 7.5) * (1 - 0.32 * fold);
    for (const [size, color] of [
      [1.22, "#16202b"],
      [1.03, "#e5b269"],
      [0.91, "#a3422b"],
      [0.73, "#291729"],
      [0.52, "#101827"],
    ])
      oval(left, top, radius * size, radius * size * 0.84, color, -side * 0.65);
    oval(
      left - side * radius * 0.16,
      top - radius * 0.19,
      radius * 0.42,
      radius * 0.16,
      "#a4ded8",
      -side * 0.62,
    );
    oval(left + side * radius * 0.26, top - radius * 0.22, 0.84, 0.92, "#fff3d5");
    for (let index = 0; index < 2300; index++) {
      const span = random(),
        across = random();
      const [start, base] = point(span, across);
      mark(
        `M${start} ${base}l${side * random() * 1.4} ${random() - 0.7}`,
        ["#fff3c630", "#04132452", "#e9a04b36"][index % 3],
        0.13 + random() * 0.55,
      );
    }
    mark(
      outline,
      wash(0, 0, ...point(1, 0.25), "#160e21a0", "#ffe5bc04", rear ? "#32182942" : "#bbebea18"),
    );
    ink.restore();
    for (let step = 0; step < 90; step++) {
      const [left, top] = point(1, step / 90);
      mark(`M${left} ${top}l${side * (random() + 0.3)} ${random() - 0.3}`, "#eed2a48a", 0.42);
    }
    const leading = new Path2D();
    for (let step = 0; step <= 30; step++) leading.lineTo(...point(step / 30, 0));
    mark(leading, "#d6a561", 1);
    mark(leading, "#ffefcc", 0.39);
  }
  for (const rear of [true, false]) for (const side of [-1, 1]) vane(side, rear);
  for (let ring = 8; ring >= 0; ring--) {
    const width = 4.4 - 0.047 * ring ** 2;
    oval(
      0,
      ring * 2.5 - lift * ring * 0.18,
      width,
      3,
      wash(-width, 0, width, 0, "#231c2c", "#cd8d47", "#694337", "#16182a"),
    );
    mark(
      `M${-width} ${ring * 2.5 - lift * ring * 0.18} q${width} 3 ${width * 2} 0`,
      "#211728bb",
      0.82,
    );
  }
  for (const side of [-1, 1]) {
    for (let tuft = 0; tuft < 28; tuft++) {
      const progress = tuft / 28;
      const left = side * (2 + progress * 15),
        top = -10 - 13 * progress - 3 * sin(progress * PI) + progress * lift;
      mark(
        `M${left} ${top}l${side * 2.6 * sin(progress * PI)} ${3 * sin(progress * PI)}`,
        "#c39a5f",
        0.64,
      );
      oval(left, top, 0.62, 0.58, "#36212a");
    }
  }
  oval(0, -4, 5.5, 9, "#2e2023");
  for (let index = 0; index < 520; index++) {
    const angle = random() * PI * 2,
      radius = Math.sqrt(random());
    const left = cos(angle) * radius * 5,
      top = -5 + sin(angle) * radius * 7;
    mark(
      `M${left} ${top}l${left * 0.38} ${0.5 + random() * 2}`,
      ["#f9e8bd", "#bd8549", "#794127", "#5c3929"][index % 4],
      0.31,
    );
  }
  for (const side of [-1, 1]) {
    oval(side * 3, -10, 1.8, 2, "#181420");
    oval(side * 3 - 0.5, -11, 0.6, 0.5, "#f6f9eb");
  }
  ink.restore();
}

function silkGoods(ink, kind) {
  const { random, mark, wash, oval } = silkBrush(ink, 511);
  const gold = wash(
    -27,
    -25,
    24,
    29,
    "#562b25",
    "#f6d993",
    "#a85d32",
    "#ffedbc",
    "#95603c",
    "#3c1e20",
  );
  const blue = wash(-16, -18, 18, 18, "#152938", "#579694", "#193b49", "#101b32");
  function metal(curve, thickness) {
    mark(curve, "#241627", thickness + 1.6);
    mark(curve, gold, thickness);
    ink.save();
    ink.translate(-0.26, -0.48);
    mark(curve, "#fff6cbbd", thickness * 0.25);
    ink.restore();
  }
  function cocoon() {
    const shell = "M-5 -23 Q-2 -32 4 -25 C12 -16 18 3 12 15 C7 30 -8 29 -13 12 Q-17 -1 -5 -23Z";
    mark(shell, "#41252b", 2);
    mark(shell, wash(-13, -4, 14, 2, "#42606b", "#a8cbc8", "#ffefcb", "#e6b57d", "#59322d"));
    ink.save();
    ink.clip(new Path2D(shell));
    for (let index = 0; index < 390; index++) {
      const top = random() * 60 - 30;
      mark(
        `M-16 ${top}q${random() * 20 + 6} ${random() * 17 - 5} 32 ${random() * 36 - 18}`,
        ["#71372244", "#ffffdea6", "#17495858"][index % 3],
        random() * 0.63,
      );
    }
    ink.restore();
    for (let index = 0; index < 12; index++)
      mark(
        `M-3 -22 Q${random() * 13 - 6} ${-30 - random() * 11} ${random() * 12 - 4} -34`,
        "#edd3a9a0",
        0.63,
      );
    for (const side of [-1, 1]) {
      ink.save();
      ink.scale(side, 1);
      mark("M0 27 Q-22 21 -20 -9 Q-14 5 -7 6 Q-2 24 0 27", blue);
      mark("M0 27 Q-12 14 -20 -9", "#d9ac64", 0.9);
      for (let index = 0; index < 8; index++)
        mark(`M${-3 - index * 1.8} ${23 - 3 * index}l-5 -4`, "#ccdcba8c", 0.54);
      ink.restore();
    }
  }
  ink.save();
  if (kind === "bough") {
    for (const [left, top, size, turn] of [
      [-15, -3, 0.54, 0.28],
      [13, 2, 0.67, -0.23],
      [-5, 11, 0.76, 0.06],
    ]) {
      ink.save();
      ink.translate(left, top);
      ink.rotate(turn);
      ink.scale(size, size);
      cocoon();
      ink.restore();
    }
    const branch = "M-32 -6 Q-11 -22 31 -24";
    mark(branch, "#2f2025", 4);
    mark(branch, "#bc8453", 1);
    for (let index = 0; index < 150; index++) {
      const left = random() * 61 - 30,
        top = -20 - left * 0.29 + 0.006 * left * left;
      mark(
        `M${left} ${top}l${random() * 16 - 8} ${random() * 22 - 12}`,
        ["#132931", "#31504a", "#53736a", "#91aea0"][index % 4],
        1.1,
      );
    }
    for (let index = 0; index < 95; index++) {
      const left = random() * 56 - 30;
      oval(
        left,
        -23 - left * 0.29 + 0.006 * left * left - random() * 5,
        random() * 3,
        random() * 2,
        index % 4 ? "#eaf5fa" : "#b2c5d8",
      );
    }
  } else if (kind === "cocoon") {
    ink.rotate(0.35);
    cocoon();
  } else if (kind === "reel") {
    ink.rotate(0.47);
    mark("M-4 -33L4 -33L5 32L-4 32Z", gold);
    oval(0, 21, 21, 6, "#321926");
    oval(0, 19, 21, 6, gold);
    mark("M-15 -21L15 -21L15 18Q0 25 -15 18Z", blue);
    for (let index = 0; index < 240; index++) {
      const top = random() * 32 - 18;
      mark(
        `M-15 ${top}q14 ${random() * 11} 30 ${random() * 7 - 3}`,
        ["#b0e5dc8f", "#ffefc794", "#05243882"][index % 3],
        0.54,
      );
    }
    oval(0, -18, 21, 6, "#351c22");
    oval(0, -20, 21, 6, gold);
    oval(0, -20, 14, 3, "#582d28");
    oval(0, -21, 8, 3, gold);
    oval(0, -22, 4, 2, "#241924");
    mark("M14 1C36 13 8 27 19 28 Q28 30 31 17", "#abe6db", 0.65);
    mark("M-18 -19Q0 -11 18 -19M-17 21Q0 27 17 21", "#fff2b5", 0.6);
    for (let index = 0; index < 36; index++) {
      const angle = (index * Math.PI) / 18;
      oval(17 * Math.cos(angle), -20 + 4.4 * Math.sin(angle), 0.64, 0.36, "#4b251ec7");
    }
  } else if (kind === "clasp") {
    for (const side of [-1, 1]) {
      ink.save();
      ink.scale(side, 1);
      const wing = "M0 -4 Q12 -22 35 -18 C28 -12 32 -6 25 -3 Q23 8 13 6 Q18 18 5 19 L0 7Z";
      mark(wing, blue);
      metal(wing, 2.4);
      for (const tip of [
        [30, -15],
        [26, -7],
        [21, 0],
        [11, 14],
      ])
        metal(`M2 1Q12 -4 ${tip[0]} ${tip[1]}`, 1.1);
      for (let index = 0; index < 7; index++)
        oval(11 + index * 3, -9 - index * 1.25, 1.25, 1.2, index % 2 ? "#fce7af" : "#c77e49");
      oval(17, -5, 5.7, 5.1, gold);
      oval(17, -5, 4.2, 3.7, "#872e20");
      oval(17, -5, 2.8, 2.5, "#271931");
      oval(16, -6, 1.5, 0.7, "#f2e6b3", -0.52);
      metal("M5 -5 Q1 -15 9 -18", 1.45);
      oval(9, -18, 1.9, 1.9, gold);
      ink.restore();
    }
    metal("M0 7L0 21", 2.1);
    oval(0, 23, 4.6, 6, gold);
    oval(0, 23, 3.4, 4.8, "#b74a2d");
    oval(-1, 21, 1.5, 1.7, "#ffdc9a");
    oval(0, 0, 9, 12, gold);
    oval(0, 0, 7, 10, "#241622");
    oval(0, 0, 6.4, 9, blue);
    const stone = ink.createRadialGradient(1, 5, 0, 0, 1, 9);
    for (const [stop, tint] of [
      [0, "#a5ead2"],
      [0.32, "#388480"],
      [0.68, "#0d3038"],
      [1, "#0b1627"],
    ])
      stone.addColorStop(stop, tint);
    oval(0, 0, 6.4, 9, stone);
    for (let index = 0; index < 70; index++)
      oval(random() * 7 - 3.5, random() * 7 - 1, 0.13, 0.32, "#d7ffeb50", -0.6);
    oval(-2, -4, 2.7, 3.5, "#aff2dc86", 0.54);
    oval(-3, -5, 1.3, 1.5, "#fffee4");
    mark("M-4 5Q1 11 5 2", "#54b9ad", 0.46);
    for (let index = 0; index < 28; index++) {
      const angle = (index * Math.PI) / 14;
      const left = 7.8 * Math.cos(angle),
        top = 10.7 * Math.sin(angle);
      oval(left, top, 0.86, 0.95, "#65321e");
      oval(left - 0.19, top - 0.31, 0.65, 0.62, "#ffdf89");
    }
  } else throw Error(`Unknown silk asset: ${kind}`);
  ink.globalCompositeOperation = "source-atop";
  for (let index = 0; index < 7800; index++)
    oval(
      random() * 80 - 40,
      random() * 80 - 40,
      random() * 0.48,
      random() * 0.24,
      index % 2 ? "#28102846" : "#ffedaa4d",
      -0.7,
    );
  ink.restore();
}

globalThis.silkArt = { silkMoth, silkGoods };
