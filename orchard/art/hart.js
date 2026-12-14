function reedHeron(brush, mantled, pose, phase) {
  const { sin, cos, PI } = Math;
  const ink = "#172539",
    silver = "#afc4c6",
    ivory = "#fff6dc",
    bronze = "#bc7135";
  const fill = (shape, color) => {
    brush.fillStyle = color;
    brush.fill(new Path2D(shape));
  };
  const stroke = (shape, color, width) => {
    brush.strokeStyle = color;
    brush.lineWidth = width;
    brush.stroke(new Path2D(shape));
  };
  function shade(top, bottom, ...colors) {
    const paint = brush.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, index) => {
      paint.addColorStop(index / (colors.length - 1), color);
    });
    return paint;
  }
  const frames = [
    [
      [0, 0, 0, 0, 0, 0],
      [0.45, -1, -2, -1, 0.04, 0.025],
      [1, 0, 0, 0, 0, 0],
    ],
    [
      [0, 0, 0, 0, 0, 0],
      [0.24, 4, 8, 5, 0.54, -0.24],
      [0.47, 7, 13, 7, 1.46, -0.25],
      [0.59, 2, 4, 6, 1.67, -0.14],
      [0.72, -5, -23, 25, 0.96, 0.15],
      [0.81, 2, -21, 28, 0.16, 0.08],
      [0.94, 4, -2, 6, -0.06, 0],
      [1, 0, 0, 0, 0, 0],
    ],
    [
      [0, 0, 0, 0, 0, 0],
      [0.24, -4, 11, -6, 0.68, 0.23],
      [0.52, 3, 7, 3, 0.85, 0.06],
      [1, 0, 0, 0, 0, 0],
    ],
    [
      [0, 0, 0, 0, 0, 0],
      [0.18, -3, 12, -4, 0.82, 0.28],
      [0.55, 17, 5, 11, 1.2, -0.2],
      [0.86, 25, -6, 32, 0.35, -0.33],
      [1, 25, -9, 34, 0.08, -0.37],
    ],
    [
      [0, 0, 0, 0, 0, 0],
      [0.25, -10, 5, 1, 1.47, -0.26],
      [0.56, -15, -7, 9, 0.78, -0.15],
      [0.81, 4, -9, 8, 0.14, -0.15],
      [1, 0, 0, 0, 0, 0],
    ],
  ][pose];
  const end = Math.max(
      1,
      frames.findIndex((frame) => frame[0] >= phase),
    ),
    first = frames[end - 1],
    last = frames[end];
  const fraction = (phase - first[0]) / (last[0] - first[0]);
  const [sink, reach, bend, spread, pitch] = first
    .slice(1)
    .map(
      (value, index) =>
        value + (last[index + 1] - value) * fraction * fraction * (3 - 2 * fraction),
    );
  const floor = mantled ? 39 : 32,
    level = sink - floor;
  for (const side of [-1, 1]) {
    const ankle = side * 10 + (pose === 3 ? sink * 0.68 : 0),
      knee = side * 6 + 6 + sink * 0.45;
    const path = `M${side * 6} ${level} L${knee} ${level * 0.47} L${ankle} -2 l-9 2 m9 -2 l-5 3`;
    stroke(path, ink, 2.6);
    stroke(path, side === 1 ? "#cd904e" : "#906038", 1.2);
  }
  brush.save();
  brush.translate(0, level);
  function wing(far) {
    brush.save();
    brush.translate(-8, far ? -6 : -3);
    brush.rotate(-(far ? 1.45 : 1) * spread - (far ? 0.1 : 0));
    const length = mantled ? 63 : 51;
    for (let index = 0; index < 12; index++) {
      const fan = index / 11,
        angle = -0.14 + fan * 0.45 + (fan - 0.32) * spread * 0.44;
      const tip = length - 14 * fan + sin(index * 3) * 2;
      brush.save();
      brush.rotate(angle);
      fill(
        `M2 -6 Q28 -11 ${tip} 1 Q${tip - 7} 6 7 4Z`,
        far ? ink : shade(-6, 4, "#43697a", ink, "#0f1929"),
      );
      stroke(`M16 -3 Q34 -4 ${tip - 1} 1`, far ? "#53627c" : "#85a2af", 0.58);
      stroke(`M${tip - 7} -1 l5 1.6`, far ? "#738391" : mantled ? "#e6ab60" : silver, 0.95);
      brush.restore();
    }
    fill(
      "M-8 4 Q-5 -24 27 -13 Q37 -9 46 1 Q24 16 1 11Z",
      far ? ink : shade(-14, 11, ivory, silver, mantled ? "#296268" : "#516582", ink),
    );
    if (!far)
      for (let row = 0; row < 3; row++)
        for (let index = 0; index < 9; index++) {
          const across = index * 3.8 + row * 2,
            top = -10 + row * 4 + (index - 3) ** 2 * 0.21;
          fill(
            `M${across - 4} ${top} q8 -5 14 5 q-6 -3 -14 -5`,
            row === 0 ? "#f8f3dfbd" : row === 1 ? "#d5e7d985" : "#7bb3ab8c",
          );
        }
    brush.restore();
  }
  wing(true);
  for (let index = 0; index < 8; index++) {
    const tip = 39 + sin(index * 3) * 4;
    fill(
      `M8 -8 Q29 -6 ${tip} ${index * 2 - 6} Q31 ${index * 2 - 3} 10 7Z`,
      index % 2 ? "#334857" : "#58707a",
    );
  }
  fill(
    "M-19 -12 Q-9 -22 15 -12 Q26 -6 24 3 Q-11 26 -19 -12",
    shade(-13, 15, silver, "#536784", ink),
  );
  for (let index = 0; index < 11; index++)
    stroke(`M${index * 2 - 5} 4 q2 5 6 ${9 - index * 0.4}`, index % 2 ? "#a3b3b4" : "#617885", 1.1);
  const head = -24 + reach,
    high = (mantled ? -40 : -31) + bend;
  const neck = `M-6 3 C-44 3 ${head + 31} ${high + 5} ${head} ${high}`;
  stroke(neck, ink, 14);
  stroke(neck, "#8c9eab", 12);
  stroke(neck, "#e9e0cb", 9);
  stroke(`M-10 3 C-46 0 ${head + 26} ${high + 5} ${head - 1} ${high - 2}`, ivory, 3.8);
  for (let index = 0; index < 11; index++) {
    const start = -19 + index * 1.3;
    stroke(
      `M${start} -5 q-3 9 ${sin(index) * 5 + 1} ${17 + 5 * cos(index * 4)}`,
      index % 3 === 0 ? ink : ivory,
      1.35,
    );
  }
  wing(false);
  brush.save();
  brush.translate(head, high);
  brush.rotate(pitch);
  if (mantled)
    for (let index = 0; index < 8; index++) {
      const tip = 24 + index * 2;
      fill(
        `M-4 -5 Q8 ${-22 + index} ${tip} ${index * 2 - 12} Q12 ${-14 + index} 4 -1Z`,
        index % 2 ? "#93262e" : "#d55134",
      );
    }
  fill("M-10 1 Q-8 -12 5 -8 L17 -3 L8 0 Q4 10 -10 1", shade(-9, 5, ivory, "#ede4cc", silver));
  fill("M-8 -2 Q2 -8 19 -5 L3 0 L-6 1Z", ink);
  fill("M-6 -3 L-35 2 L-6 2Z", bronze);
  stroke("M-6 -3 L-34 2", "#ffd783", 1.2);
  stroke("M-32 2 L-5 0", ink, 0.75);
  stroke("M-4 -2h.1", "#ffca52", 3.9);
  stroke("M-4 -2h.1", ink, 2);
  brush.restore();
  brush.restore();
}
function drawHart(brush, kind, pose, phase, stop = 0) {
  if (kind >= 4) return reedHeron(brush, kind === 5, pose, phase);
  const { sin, cos, PI } = Math,
    chief = kind % 2,
    winter = kind >= 2;
  const [ink, shade, coat, glint, bib, horn, leaf] = [
    ["#241c28", "#48302c", "#955336", "#dc955b", "#ffebc3", "#eed6a0", "#819055"],
    ["#141b23", "#253237", "#445357", "#87938c", "#fff1cc", "#fac479", "#be3533"],
    ["#181825", "#343040", "#654444", "#aa7971", "#efe1cb", "#cadce5", "#699ba4"],
    ["#151a2b", "#2c3045", "#534e65", "#a6a8b6", "#f6faf0", "#abebe7", "#80bbc3"],
  ][kind];
  const line = (shape, color, width) => {
    brush.strokeStyle = color;
    brush.lineWidth = width;
    brush.stroke(new Path2D(shape));
  };
  const fill = (shape, color) => {
    brush.fillStyle = color;
    brush.fill(new Path2D(shape));
  };
  const dot = (left, level, wide, tall, color, tilt = 0) => {
    brush.fillStyle = color;
    brush.beginPath();
    brush.ellipse(left, level, wide, tall, tilt, 0, 2 * PI);
    brush.fill();
  };
  function wash(top, base, ...colors) {
    const paint = brush.createLinearGradient(0, top, 0, base);
    colors.forEach((color, index) => {
      paint.addColorStop(index / (colors.length - 1), color);
    });
    return paint;
  }
  function joint(left, level, angle, paint) {
    brush.save();
    brush.translate(left, level);
    brush.rotate(angle);
    paint();
    brush.restore();
  }
  function keys(list) {
    const end = list.findIndex((point) => point[0] >= phase);
    if (end <= 0) return list[0].slice(1);
    const first = list[end - 1],
      last = list[end],
      part = (phase - first[0]) / (last[0] - first[0]);
    return first.slice(1).map((value, index) => value + part * (last[index + 1] - value));
  }
  const breath = sin(phase * PI * 2) * (1 - stop);
  const rest = [0, 0, 0, 0, 0, 0];
  const motion = [
    [
      [0, ...rest],
      [0.3, -1, 0.01, 0.07, 0.06, 0, 0],
      [0.7, 0.55, -0.01, -0.035, -0.07, 0, 0],
      [1, ...rest],
    ],
    [
      [0, ...rest],
      [0.23, 4, -0.09, -0.45, -0.27, 0, 0],
      [0.46, 7, -0.11, -0.79, -0.48, 2, 0],
      [0.59, -4, 0.09, -0.64, -0.42, -10, 3],
      [0.71, -6, 0.12, -0.45, -0.58, -15, 11],
      [0.79, 2, -0.08, -0.69, -0.3, -8, 12],
      [0.9, 4, -0.05, -0.38, -0.1, 1, 4],
      [1, ...rest],
    ],
    [
      [0, ...rest],
      [0.18, -2, 0.12, 0.32, 0.18, 4, 0],
      [0.38, -3, 0.14, 0.4, 0.25, 7, 0],
      [0.67, 3, -0.05, -0.16, -0.03, 2, 0],
      [1, ...rest],
    ],
    [
      [0, ...rest],
      [0.14, -3, 0.16, 0.26, 0.11, 6, 0],
      [0.33, 5, -0.21, -0.33, -0.25, 7, 2],
      [0.54, 16, -0.29, -0.85, -0.17, 15, 5],
      [0.76, 24, -0.12, -1.04, 0.05, 19, 12],
      [1, 26, 0, -1.1, 0.18, 22, 18],
    ],
    [
      [0, ...rest],
      [0.18, 5, -0.04, -0.27, -0.12, 0, 0],
      [0.43, -4, 0.16, -0.05, 0.06, -9, 9],
      [0.63, -6, 0.05, -0.12, 0, -14, 12],
      [0.82, 3, -0.11, -0.24, -0.21, -5, 4],
      [1, ...rest],
    ],
  ];
  const walking = pose === 5;
  const beat = phase * PI * 2;
  const settle = stop * stop * (3 - 2 * stop),
    stride = 1 - settle;
  const [down, tilt, bow, nod, fore, rear] = walking
    ? [
        stride * 1.15 * cos(2 * beat - 0.3) + sin(2 * PI * stop),
        stride * 0.044 * sin(beat),
        stride * (-0.15 + 0.1 * cos(beat - 0.65)) + 0.16 * sin(PI * stop),
        stride * (-0.11 + 0.08 * sin(beat - 0.35)) + 0.095 * sin(PI * stop),
        0,
        0,
      ]
    : keys(motion[pose]);
  const base = -40 + down;
  function leg(front, near) {
    const root = front ? -18 : 18,
      hip = base + root * sin(tilt) + 3;
    const swing = front ? fore : rear,
      fold = pose === 3 ? phase : 0;
    const step = (phase + (front ? 0 : 0.24) + (near ? 0 : 0.5)) % 1;
    const airborne = Math.max(0, (step - 0.61) / 0.39);
    const tuck = walking ? sin(airborne * PI) ** 2 * stride : 0;
    const advance = step <= 0.61 ? step / 0.61 : 1 - airborne * airborne * (3 - 2 * airborne);
    const tuckAt = Math.min(1, Math.max(0, (stop - (front === near ? 0 : 0.5)) / 0.5));
    const plant = tuckAt * tuckAt * (3 - 2 * tuckAt);
    const foot =
      root +
      (walking ? (advance - 0.5) * 25 * (1 - plant) + (near ? -5 : 6) * plant : near ? -5 : 6) +
      swing +
      (front ? -fold * 39 : -fold * 30);
    const sole =
      -2 -
      (near ? 0 : 1.5) -
      Math.max(0, -down - 1) -
      Math.abs(swing) * 0.35 * (1 - fold) -
      tuck * (front ? 7 : 5.8) * (1 - plant) -
      3.8 * sin(PI * tuckAt);
    const knee =
      root +
      (front ? -0.5 : -6) +
      (near ? -2 : 2) +
      (foot - root) * 0.35 +
      (front ? -fold * 9 : 0) -
      tuck * (front ? 8 : 4);
    const bend = hip + (sole - hip) * (front ? 0.52 : 0.32);
    const hock = knee + (front ? 1 : 9) + fold * 5 + tuck * (front ? 2 : 4),
      ankle = sole - 4,
      heel = bend + (sole - bend) * (front ? 0.19 : 0.42);
    const body = `M${root - 6} ${hip - 4}Q${root - 7} ${hip + 5} ${knee - 2.4} ${bend}Q${knee - 1.8} ${bend + 2} ${hock - 1.7} ${heel}L${foot - 1.2} ${ankle}L${foot - 3} ${sole}H${foot + 1}L${foot + 1.2} ${ankle}L${hock + 2} ${heel}Q${root + 10} ${hip + 5} ${root + 6} ${hip - 5}Z`;
    fill(body, near ? wash(hip, sole, coat, shade, ink, shade) : ink);
    line(`M${hock} ${heel}L${foot} ${ankle}L${foot - 1} ${sole}`, near ? shade : ink, 2.7);
    if (near) {
      line(
        `M${root - 4} ${hip + 2}Q${knee - 4} ${bend} ${hock - 0.8} ${heel}L${foot - 0.7} ${ankle}`,
        glint,
        0.92,
      );
      dot(root, hip - 1, 6.4, 8.8, wash(hip - 9, hip + 7, glint + "66", coat, shade + "55"), 0.26);
      for (let hair = 0; hair < 22; hair++)
        dot(
          root + sin(hair * 2.3) * 4,
          hip + cos(hair * 5) * 7,
          0.45,
          1.9,
          hair % 2 ? glint + "68" : ink + "38",
          0.31,
        );
    }
    dot(foot - 1, sole - 3, 1.7, 1.4, near ? bib : shade);
    fill(`M${foot - 2} ${sole - 3}l-4 4h7l-1 -4Z`, ink);
  }
  leg(false, false);
  leg(true, false);
  joint(0, base, tilt, () => {
    joint(24, -6, 0.22 * breath + tilt, () => {
      fill("M-4 3Q7 -9 13 -4Q8 -3 5 6L0 10Z", shade);
      fill("M0 9L8 -2L5 7Z", bib);
    });
    const torso =
      "M-26 -8C-13 -16 2 -5 14 -10Q28 -13 29 0Q29 8 20 12Q13 8 2 11Q-20 21 -26 10Q-32 1 -26 -8Z";
    fill(torso, wash(-13, 14, glint, coat, coat, shade, ink));
    brush.save();
    brush.clip(new Path2D(torso));
    line("M-19 -11Q-5 -6 15 -9", bib + "9b", 1.8);
    fill("M9 9Q11 -12 26 -7Q17 -5 16 11Z", glint + "8a");
    for (let mark = 0; mark < 215; mark++) {
      const left = sin(mark * 9.17) * 26,
        level = cos(mark * 21.9) * 12;
      dot(
        left,
        level,
        1.1 + 0.7 * cos(mark),
        0.36,
        mark % 4 ? ink + "36" : bib + "65",
        0.4 + 0.33 * sin(mark),
      );
    }
    for (let spot = 0; spot < 19; spot++)
      dot(-12 + spot * 1.6, -4 + 3 * sin(spot * 4.1), 1, 0.69, bib + "a8");
    brush.restore();
  });
  leg(false, true);
  leg(true, true);
  joint(-19, base - 18 * sin(tilt), bow, () => {
    const neck = chief
      ? "M7 -5Q-1 -15 -8 -24L-21 -22Q-23 -16 -19 -8L-24 0L-20 -1L-19 8L-16 4L-11 15L-8 11L-6 19Q8 10 7 -5Z"
      : "M7 -5Q-4 -12 -9 -23L-19 -21Q-17 -12 -15 -4L-15 6L-11 4L-8 13Q4 11 7 -5Z";
    fill(neck, wash(-23, 14, glint, coat, shade, ink));
    brush.save();
    brush.clip(new Path2D(neck));
    for (let tuft = 0; tuft < 80; tuft++) {
      const level = tuft * 0.4 - 22,
        left = -13 + sin(tuft * 3.31) * 9 + level * 0.25;
      line(
        `M${left} ${level}q.8 4 4 7`,
        left < -12 ? bib + "b7" : tuft % 2 ? glint + "93" : shade + "8c",
        1 + sin(tuft) * 0.6,
      );
    }
    brush.restore();
    joint(-14, -20, nod - bow * 0.74, () => {
      function branch(shape, width) {
        line(shape, shade, width + 1);
        line(shape, horn, width);
        line(shape, bib + "a8", width * 0.34);
      }
      branch("M-2 -6Q-9 -14 -6 -24M-7 -15Q-14 -18 -16 -24", 1.7);
      branch("M1 -4C6 -17 21 -10 25 -30M12 -14Q6 -20 9 -26M19 -19L18 -28", 2.3);
      fill(
        "M24 -29L25 -36L26 -29M8 -26L11 -31L10 -25M17 -28L19 -34L19 -28M-7 -24L-5 -30L-5 -24M-17 -23L-17 -28L-15 -23",
        horn,
      );
      if (chief) {
        branch(
          "M3 -5Q35 -11 39 -39M27 -16Q26 -22 30 -31M36 -28Q44 -29 48 -37M-4 -9Q-15 -22 -7 -36M-10 -24L-18 -33",
          2.1,
        );
        for (const [across, level] of [
          [39, -38],
          [27, -22],
          [47, -36],
          [-16, -31],
          [9, -25],
          [19, -25],
          [-7, -35],
        ]) {
          dot(across - 1, level, 3.7, 1.6, leaf, -0.72);
          dot(across + 1, level + 1, 2.9, 1.3, glint, 0.42);
          dot(across - 1, level - 1, 1.6, 1.4, winter ? bib : "#ed6860");
        }
      }
      fill(
        "M-8 -3L-11 -11Q-3 -10 0 -5L14 -13Q13 -5 6 -3L6 3Q0 7 -4 6L-14 11L-18 7Z",
        wash(-8, 9, glint, coat, shade, ink),
      );
      fill("M1 -4Q6 -9 12 -11L6 -5Z", bib);
      fill("M-16 7L-7 -2L-2 -3L-9 5L-5 6L-14 10Z", bib);
      dot(-16, 8, 2.6, 2.1, ink);
      dot(-5, 0, 2.9, 1.7, ink, -0.3);
      if (pose !== 3 || phase < 0.55) {
        dot(-6, 0, 1.25, 1.1, "#efb057");
        dot(-6.4, -0.4, 0.64, 0.51, bib);
      } else line("M-8 0Q-5 1 -2 -1", coat, 2.1);
    });
  });
}
