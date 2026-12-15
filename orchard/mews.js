// All four pieces share a bottom-centre mount at (0, 0). Each maker
// finishes one detail per work cycle before lifting the piece off the bench.
const postPaint = new Map();
function postPiece(slot, stage = postTrades[slot].beats) {
  const key = slot * 10 + stage;
  if (postPaint.has(key)) return postPaint.get(key);
  const layer = new OffscreenCanvas(144, 120);
  const ink = layer.getContext("2d");
  ink.scale(6, 6);
  ink.translate(12, 18);
  const { path, rod, disc, wash } = ironwork(ink);
  const shade = "#301e24";
  const brass = wash(-6, -9, 5, 0, "#5e392e", "#edc77e", "#9a5d2e", "#c79648", "#71422c");
  if (slot === 0) {
    const loop = "M-6 -3Q-9 -9 -2 -10L0 -12L2 -10Q9 -9 6 -3Q4 0 0 -1Q-5 0 -6 -3Z";
    path(loop, shade, 3.5);
    path(loop, brass, 2.35);
    path("M-6.8 -5Q-5 -.4 -.1 -1.1Q4.8 -1 6.1 -4.4", "#4c302d99", 0.55);
    path(
      "M-6 -4Q-5 -1 -2 -1.7Q-4 -1.5 -3 -3Q-5 -2 -6 -4M5.8 -4Q4 0 1 -2Q3 -2 3 -4Q4 -3 5.8 -4",
      "#795339",
    );
    path("M-5 -4L-4 -3M-4 -4L-3 -3M3 -3L4 -4M4 -3L5 -4", "#f8daa3", 0.23);
    path("M-6 -6Q-6 -9 -2 -9L0 -11M1 -2Q5 -1 6 -5", "#ffe1a6", 0.52);
    path("M-6 -7L0 -4L6 -7L0 -5Z", brass);
    for (const [x, y] of [
      [-6, -6],
      [6, -6],
      [0, -10],
      [0, -3],
    ].slice(0, stage)) {
      disc(x, y, 1.7, 1.65, shade);
      disc(x, y, 1.45, 1.4, brass);
      disc(x, y, 0.9, 0.9, "#377272");
      disc(x - 0.3, y - 0.4, 0.35, 0.32, "#d7e6ca");
    }
    ink.globalCompositeOperation = "source-atop";
    scumble(ink, "M-10 -15H10V2H-10Z", -10, -15, 20, 17, 1.15);
  } else if (slot === 1) {
    const wood = wash(-6, 0, 5, 0, shade, "#9f5736", "#d89c60", "#673428", shade);
    path("M-4 -12H4V-2H-4Z", wood);
    disc(0, -1.6, 6.7, 1.6, wood);
    for (let i = 0; i < 3 + stage * 3; i++) {
      const y = -3 - i * 0.67,
        width = 4.8 + Math.sin(i * 0.38) * 0.83;
      disc(
        0,
        y,
        width,
        1.06,
        wash(-5, 0, 5, 0, "#60533e", "#ddbb87", "#f3ead0", "#a8916a", "#574134"),
      );
      path(`M${-width + 0.3} ${y}q${width} 1.6 ${width * 2 - 0.5} 0`, "#633c294d", 0.22);
      rod(-3, y - 0.24, 2, y + 0.34, 0.18, "#fff5d3b0");
    }
    disc(0, -11.7, 6.45, 1.75, wood);
    disc(0, -12, 4.9, 1.08, "#b78052");
    disc(0, -12, 1.85, 0.81, shade);
    path("M-6 -11Q-4 -9 3 -10M-5 -12Q-2 -14 3 -13M-6 -1Q-4 .1 2 -.4", "#eeb87e", 0.32);
    path("M-4 -6Q4 -9 6 -4Q8 0 10 -2", "#55362691", 1.16);
    path("M-4 -6Q4 -9 6 -4Q8 0 10 -2", "#e8d9ae", 0.73);
    ink.globalCompositeOperation = "source-atop";
    scumble(ink, "M-10 -15H10V2H-10Z", -10, -15, 20, 17, 0.92);
  } else if (slot === 2) {
    const hide = "M-9 -10L7 -11L9 -8L8 -1Q1 1 -8 -.8Z";
    path("M-6 -8Q-2 -20 6 -9", shade, 2);
    path("M-6 -8Q-2 -20 6 -9", "#b78055", 0.8);
    path(hide, shade, 1.3);
    path(hide, wash(-9, -4, 9, -6, "#422429", "#813837", "#9d4831", "#492329"));
    const flap = "M-9 -10Q-6 -12 7 -11L8 -6Q2 -2 -8 -5Z";
    path(flap, shade, 1.2);
    path(flap, wash(0, -12, 1, -4, "#c76c48", "#873b2b", "#69312b"));
    path("M-8 -9Q-4 -11 6 -10M-7 -4L-7 -2L-3 -1.4M7 -5L6 -2", "#d6915c", 0.42);
    scumble(ink, hide, -10, -12, 20, 14, 0.97);
    for (let i = 0; i < stage * 3; i++) {
      const x = -7 + i * 1.22;
      rod(x, -4.71 - x * x * 0.026, x + 0.68, -4.71 - (x + 0.68) ** 2 * 0.026, 0.29, "#eac491");
    }
    path("M-1 -9L1 -10L2 -3L0 -1L-1 -3Z", "#4d2724");
    disc(0.4, -4, 1.1, 0.84, brass);
    path("M-.5 -8.7L.3 -5M-.4 -4.3Q0 -5 1 -4.6", "#e2ac73", 0.35);
  } else {
    const cloth = "M-9 -8Q-6 -11 0 -9L8 -11L9 -2L2 0L-9 -2Z";
    path(cloth, shade, 1.2);
    path(cloth, wash(-9, -9, 8, -1, "#2a3338", "#4d7771", "#94ad91", "#345654", "#182c37"));
    path("M-9 -8L2 -6L8 -10L8 -7L2 -4L-8 -6Z", "#203c42");
    path("M-8 -8L2 -6L8 -10M-8 -3L2 -1L8 -3", "#d3bc80", 0.59);
    for (let i = 0; i < stage; i++) {
      const x = -6 + i * 3;
      path(`M${x} ${-8 + i * 0.38}q1.5 1 .4 4.8`, "#a47742", 0.82);
      path(`M${x} ${-8 + i * 0.38}q1.1 1 .4 4.8`, "#edd097", 0.29);
    }
    path("M3 -5L7 -7M4 -3L7 -5M-7 -4L-1 -2.4", "#bec4a4", 0.42);
    scumble(ink, cloth, -10, -12, 20, 14, 1.1);
  }
  postPaint.set(key, layer);
  return layer;
}
function showPostPiece(ink, slot, x, y, size, stage) {
  ink.drawImage(postPiece(slot, stage), x - 12 * size, y - 18 * size, 24 * size, 20 * size);
}
function mewsCourt(camera, point = mews, age = 40) {
  const [left, base] = camera.project(...point);
  pen.save();
  pen.translate(left, base);
  pen.scale(camera.zoom, camera.zoom);
  ellipse(4, 0, 17, 3, "#241e2999");
  for (const [top, width, tone] of [
    [0, 11, "#3c2928"],
    [-2, 11, "#d7b17b"],
    [-5, 8, "#634035"],
    [-7, 6, "#ebc182"],
  ])
    ellipse(0, top, width, 2.5, tone);
  if (age < 8) {
    pen.restore();
    return;
  }
  for (const side of [-1, 1]) {
    line(side * 4, -6, side * 2, -33, "#2a2730", 4);
    line(side * 4 - 1, -7, side * 2 - 1, -32, "#c99051", 1);
    line(0, -20, side * 10, -34, "#6f462f", 2);
    line(0, -21, side * 10, -35, "#e7b665", 0.8);
  }
  if (age < 21) {
    pen.restore();
    return;
  }
  if (age >= 34) {
    pen.fillStyle = "#742634";
    pen.fill(new Path2D("M-8 -34H8L6 -13L0 -9L-6 -13Z"));
    pen.strokeStyle = "#d7a557";
    pen.lineWidth = 1;
    pen.stroke(new Path2D("M-7 -32L-5 -14L0 -11L5 -14L7 -32M-5 -27L0 -22L5 -27M0 -22V-16"));
  }
  line(-13, -34, 13, -34, "#231f21", 4);
  line(-13, -35, 13, -35, "#f4cb80", 1.2);
  if (point === mews && town.post) {
    ellipse(26, 1, 19, 3, "#201d2466");
    for (const x of [13, 38]) {
      line(x, -1, x, -13, "#36242a", 3);
      line(x - 0.6, -2, x - 0.6, -13, "#ac7543", 0.85);
    }
    line(10, -12, 41, -12, "#3b2224", 4);
    line(10, -14, 41, -14, "#c5955e", 1.6);
    const table = [
      [21, -14],
      [28, -14],
      [13, -14],
      [37, -14],
    ];
    for (const slot of [3, 1, 2, 0])
      if (
        (town.post.flight == null || town.tick === town.post.flight) &&
        town.post.delivered.includes(slot)
      )
        showPostPiece(pen, slot, ...table[slot], 0.67);
  }
  pen.restore();
}
function courierPose(fraction) {
  const age = town.tick - 1 + fraction - town.hawk.start,
    practice = town.tick - 1 + fraction - town.post?.flight;
  const flight = town.travel - 132 + fraction;
  let across = mews[0],
    height = mews[1] - 36,
    face = -1,
    bank = 0,
    wing = 0,
    phase = 0,
    brake = 0,
    rest = true;
  if (practice >= 0 && practice < 110) {
    const returning = practice >= 66,
      part = Math.min(1, (returning ? practice - 66 : practice) / 44);
    const progress = smoothUnit(part),
      arc = Math.sin(Math.PI * part);
    across += (fieldPost[0] - across) * (returning ? 1 - progress : progress);
    height +=
      (fieldPost[1] - 36 - height) * (returning ? 1 - progress : progress) -
      arc * (returning ? 141 : 98);
    face = practice >= 53 ? -1 : 1;
    rest = part === 1;
    bank = arc * (returning ? -0.32 : 0.3) - 0.19 * Math.sin(part * Math.PI * 2);
    phase = part * 9;
    wing = 1 - smoothUnit((part - 0.24) / 0.18) + smoothUnit((part - 0.66) / 0.16);
    brake = smoothUnit((part - 0.82) / 0.18);
  } else if (town.phase === "travel" && flight >= 0 && flight < 132) {
    const eased =
      flight < 8
        ? (flight * flight) / 16
        : flight > 124
          ? 124 - (132 - flight) ** 2 / 16
          : flight - 4;
    const angle = (eased * Math.PI) / 62,
      velocity = Math.cos(angle);
    across += 318 * Math.sin(angle);
    height -= 125 * (1 - velocity) * 0.5 + 53 * Math.sin(angle) ** 2;
    face = Math.sign(velocity) * smoothUnit(Math.abs(velocity) / 0.61);
    bank = Math.sin(angle) * 0.41;
    rest = false;
    phase = flight * 0.22;
    wing =
      1 -
      smoothUnit((flight - 13) / 9) +
      smoothUnit((flight - 52) / 8) -
      smoothUnit((flight - 74) / 10) +
      smoothUnit((flight - 112) / 9);
    brake = smoothUnit((flight - 122) / 10);
  } else if (age >= 0 && age < 80) {
    const returning = age >= 38,
      part = returning ? (age - 38) / 42 : age / 38;
    const arc = Math.sin(Math.PI * part),
      [target, floor] = town.hawk.point;
    const approach = returning ? 1 - smoothUnit(part) : smoothUnit(part);
    across += (target - 43 - across) * approach;
    height += (floor - 41 - height) * approach - arc * (returning ? 157 : 118);
    face = 1 - 2 * smoothUnit((age - 35) / 6);
    bank = (returning ? -0.16 : 0.16) - 0.25 * Math.cos(part * Math.PI);
    rest = false;
    phase = age * 0.245;
    wing = 1 - smoothUnit((part - 0.2) / 0.2) + smoothUnit((part - 0.62) / 0.22);
    brake = smoothUnit((age - 73) / 7);
  }
  return { across, height, face, bank, phase, wing, brake, rest, age, practice };
}
function riverGlass(left, top) {
  pen.save();
  pen.translate(left, top);
  const body = new Path2D("M-2 -5L-2 -3Q-5 -1 -3 4Q0 6 3 4Q5 -1 2 -3V-5Z");
  const sheen = pen.createLinearGradient(-4, -1, 4, 1);
  ["#112c37", "#4eafa6", "#c1e3cd", "#29716e", "#0d3541"].forEach((tone, index) => {
    sheen.addColorStop(index / 4, tone);
  });
  pen.strokeStyle = "#312528";
  pen.lineWidth = 1.3;
  pen.stroke(body);
  pen.fillStyle = sheen;
  pen.fill(body);
  line(-2.6, -5, 2.6, -5, "#67432a", 2.2);
  line(-2.2, -5.6, 2, -5.6, "#ffdc94", 0.86);
  line(-2, -2, -2, 0.6, "#e3ffff", 0.76);
  line(-3.1, 2, 3.1, 2, "#66402b", 1.45);
  line(-2.6, 1.55, 1, 1.55, "#edbe72", 0.63);
  pen.restore();
}
let courierSocket;
function snatchPoint(age, face, left, base, zoom) {
  const reach = smoothUnit((age - 32) / 5) * (1 - smoothUnit((age - 38) / 8));
  const tip = -6 * face + Math.sin((age - 38) * 0.8) * Math.exp(-Math.max(0, age - 38) * 0.19) * 4;
  if (!reach || !courierSocket) return [tip, 5];
  return [
    tip * (1 - reach) + ((courierSocket[0] - left) * reach) / zoom,
    5 * (1 - reach) + ((courierSocket[1] - base) * reach) / zoom,
  ];
}
function courtHawk(camera, fraction) {
  const hawk = town.hawk;
  if (!hawk) return;
  const { across, height, face, bank, phase, wing, brake, rest, age, practice } =
    courierPose(fraction);
  const [left, base] = camera.project(across, height);
  pen.save();
  pen.translate(left, base);
  pen.scale(camera.zoom, camera.zoom);
  const fill = (shape, color) => {
    pen.fillStyle = color;
    pen.fill(new Path2D(shape));
  };
  const shade = (start, top, end, bottom, ...tones) => {
    const wash = pen.createLinearGradient(start, top, end, bottom);
    tones.forEach((tone, index) => {
      wash.addColorStop(index / (tones.length - 1), tone);
    });
    return wash;
  };
  const front = 1 - Math.abs(face),
    beat = phase * Math.PI * 2,
    ink = "#241f29",
    cream = "#f8e6bf";
  function plume(root, level, tip, end, width, light, dark, barred) {
    const length = Math.hypot(tip - root, end - level);
    pen.save();
    pen.translate(root, level);
    pen.rotate(Math.atan2(end - level, tip - root));
    const outline = `M0 0Q${length * 0.36} ${-width * 1.64} ${length * 0.82} ${-width * 0.51}Q${length} ${-width * 0.21} ${length} .3Q${length * 0.73} ${width * 1.65} 0 0`;
    fill(outline, shade(0, -width, length * 0.28, width, dark, light, dark));
    if (barred) {
      for (const part of [0.42, 0.63, 0.85]) {
        const mark = length * part;
        fill(`M${mark - 1} ${-width * 0.45}q2 .1 2 ${width * 0.86}l-1.4 .08Z`, "#271e2a74");
      }
    }
    line(0.5, 0, length * 0.88, 0.22, "#ffdfab43", 0.22);
    pen.restore();
  }
  function ermine(start, top, rows) {
    for (let row = 0; row < rows; row++)
      for (let slot = 0; slot < 5 - row; slot++) {
        const phase = row * 4 + slot * 2.7,
          root = start + slot * 1.67 + row * 0.59,
          level = top + row * 1.89 + Math.cos(phase) * 0.52;
        const width = 0.42 + 0.19 * Math.sin(phase),
          drop = 1.28 + 0.67 * Math.cos(phase);
        fill(
          `M${root} ${level}q${width} .6 ${width - 0.5} ${drop}q${-width * 2} -.28 ${0.5 - width} ${-drop}`,
          slot % 2 ? "#65352aa6" : "#512629c9",
        );
      }
  }
  function crown(turn) {
    pen.save();
    pen.translate(turn * 10, rest ? -21 : -11 + front * 5);
    pen.scale(turn < 0 ? -1 : 1, 1);
    if (Math.abs(turn) < 0.42) {
      ellipse(0, 0, 5.4, 5.1, shade(0, -5, 0, 5, "#916444", "#4b352c", ink, cream));
      for (const side of [-1, 1]) {
        line(side, 0, 4.6 * side, -1.6, cream, 1.1);
        ellipse(2.9 * side, 0.42, 1.2, 1.1, "#ba751c");
        ellipse(2.9 * side, 0.49, 0.78, 0.83, ink);
        ellipse(2.9 * side - 0.28, 0.13, 0.27, 0.25, "#fff9ec");
      }
      fill("M-1.7 1Q0 -.3 1.7 1L.1 4.5Z", "#e3a641");
      fill("M-1 2.6L1 2.6L0 5Z", ink);
    } else {
      fill(
        "M-7 1Q-4 -6 1 -5.6Q5 -5.5 6 -1L4 3L-1 6L-2 3L-6 5Z",
        shade(-2, -5, 1, 5, "#af7753", "#664638", "#382b2c", "#a78261", cream),
      );
      fill(
        "M-4 .1Q1 -2 5 -.2L4.5 3Q2 6 -.8 6L.1 4L-3 5L-1 2Z",
        shade(0, 0, 1, 6, "#a58263", cream, "#d0aa7d"),
      );
      fill("M-4 .3L3 -2.5L5 -.4L2 1L.4 3L-.2 .9Z", ink);
      for (let mark = 0; mark < 6; mark++)
        line(
          -4 + mark,
          -2.7 - Math.sin(mark * 0.53),
          -2 + mark,
          -3.4 - Math.sin(mark * 0.53),
          "#e5b67985",
          0.48,
        );
      fill("M-4 -.5Q.5 -3.8 5 -2.2L4.2 -1.2Q1 -2.2 -4 -.5", cream);
      ellipse(2, -0.3, 1.19, 1.12, "#c98b37");
      ellipse(2.12, -0.24, 0.77, 0.91, "#100f18");
      ellipse(2.42, -0.68, 0.28, 0.3, "#fff");
      fill(
        "M4 -1.5Q10 -1.2 8.4 3.6L7 1.7L4 1Z",
        shade(4, 0, 9, 1, "#ffdc75", "#c58b36", "#342d2c"),
      );
      fill("M6.6 -.6Q9.8 .4 8.3 3.9L7.5 2.1Z", ink);
    }
    pen.restore();
  }
  if (practice >= 0 && practice < 110 && town.post.delivered.length === postTrades.length) {
    pen.save();
    pen.translate(0, -6);
    const pass = practice < 66 ? practice : practice - 66;
    const trail = Math.sin(Math.PI * Math.min(1, pass / 44));
    pen.rotate(face * trail * (0.52 + 0.09 * Math.sin(pass * 0.64)));
    line(0, 0, 0, 7, "#362324", 1.8);
    line(-0.4, 0, -0.4, 7, "#e4c98c", 0.74);
    showPostPiece(pen, 2, 0, 15, 0.65);
    showPostPiece(pen, 0, 0, 13, 0.32);
    pen.restore();
  }
  if (rest) {
    pen.scale(face, 1);
    for (const side of [-1, 1]) {
      line(side * 2 - 1, -7, side * 3, -0.7, "#ac692a", 1.5);
      line(side * 3, -1, side * 3 + 2, -0.2, "#f9be63", 1.1);
      for (let toe = 0; toe < 3; toe++)
        line(side * 3 + toe, -0.8, side * 3 + toe + 0.5, 0.8, ink, 0.54);
    }
    for (let feather = 0; feather < 4; feather++)
      plume(-4, -12, -17 + feather * 1.8, 6 + feather * 0.5, 2.7, "#a66b43", ink, true);
    fill(
      "M-9 -12Q-7 -23 5 -25Q11 -24 11 -16Q9 -4 1 -4L-6 -7Z",
      shade(-8, -16, 11, -11, ink, "#784534", "#c08a5d", cream, "#9f7450"),
    );
    ermine(2, -16, 4);
    for (let feather = 0; feather < 7; feather++)
      plume(1, -18, -14 + feather * 1.5, -1 - feather * 0.92, 3.9, "#896050", ink, true);
    for (let feather = 0; feather < 6; feather++)
      plume(
        1,
        -19,
        -9 + feather * 1.8,
        -10 + Math.sin(feather) * 1.4,
        2.9,
        "#be8153",
        "#542f2d",
        false,
      );
    pen.translate(-4, 0);
    crown(1);
    pen.restore();
    return;
  }
  const tether = age > 32 && age < 46;
  if (tether || hawk.carrying) {
    const [tip, drop] = snatchPoint(age, face, left, base, camera.zoom);
    line(0, -6, tip, drop, "#382727", 1.9);
    line(0, -6, tip, drop, "#f8d395", 0.85);
    if (hawk.carrying) {
      riverGlass(tip, drop);
    } else ellipse(tip, drop, 2, 2, "#edc079");
  }
  pen.translate(0, -10);
  pen.rotate(bank);
  pen.translate(0, 10);
  const spread = Math.sin(beat) * wing,
    lift = Math.sin(beat - 0.88) * wing;
  function fan(side) {
    const near = side * face <= 0,
      shadow = near ? "#322733" : "#202332";
    const wrist = side * (23 * front + (near ? 10 : 7) * (1 - front)) - face * 2;
    const rise = -10 - (1 - front) * (6 + spread * 13) - front * 4;
    const outer = side * (41 * front + (near ? 23 : 19) * (1 - front)) - face * (near ? 8 : 2);
    const level = -10 - (1 - front) * (12 + 24 * lift) - front * 8;
    const seam = front * 10 + 6;
    fill(
      `M${face * 4} -12Q${wrist * 0.53} ${rise - 3} ${wrist} ${rise - 1}L${outer * 0.79 + wrist * 0.21} ${level * 0.79 + rise * 0.21}L${wrist - face * 9} ${rise + seam}Q${wrist * 0.4} ${rise + seam} ${-face * 6} -7Z`,
      shade(0, -10, wrist, rise, shadow, near ? "#9e6746" : "#49373a", shadow),
    );
    for (let feather = 0; feather < 10; feather++) {
      const part = feather / 9,
        curve = Math.sin(part * Math.PI),
        span = [0.87, 0.98, 1.04, 1.015, 0.97, 0.91, 0.86, 0.78, 0.71, 0.64][feather];
      const tip = outer * span - face * part * 14,
        edge = level * span - 10 * (1 - span) + part * (14 * front + 5) + curve * 4;
      plume(
        wrist * 0.78 - face * part * 6,
        rise + part * 4,
        tip,
        edge,
        feather < 4 ? 2.24 : 3.1,
        near ? (feather % 3 ? "#796056" : "#997459") : "#52434a",
        shadow,
        true,
      );
    }
    for (let rank = 0; rank < 2; rank++)
      for (let feather = 0; feather < 10; feather++) {
        const part = feather / 9,
          along = 0.22 + part * 0.78;
        const root = wrist * part * 0.78,
          top = -11 + (rise + 11) * part * 0.81;
        const tip = wrist * along - face * (12 - rank * 4) + side * part * 3;
        const edge =
          rise * along - 10 * (1 - along) + front * 12 + 4 - rank * 3 + Math.sin(part * 3) * 2;
        plume(
          root,
          top,
          tip,
          edge + 0.66 * Math.sin(feather * 1.96),
          3.7,
          near ? (rank ? (feather % 3 ? "#b88355" : "#cf9765") : "#935937") : "#80594b",
          near ? "#512f2b" : "#3c2b30",
          false,
        );
      }
    for (let index = 0; index < 14; index++) {
      const part = index / 14,
        root = wrist * part,
        top = -12 + (rise + 12) * part;
      plume(
        root,
        top,
        root - face * 4 + side * 2,
        top + 3 + Math.sin(index) * 1.18,
        1.95,
        near ? (index % 2 ? "#bb8254" : "#d09862") : "#825848",
        shadow,
        false,
      );
    }
    line(0, -12, wrist, rise, near ? "#e5b37e" : "#96674b", 0.75);
  }
  for (let index = -4; index <= 4; index++) {
    const end = -10 - front * 14 + brake * 11 + index * (1.2 + brake * 0.56) * (1 - front);
    plume(
      -face * 7,
      -10,
      -face * (28 - Math.abs(index) * 0.63) + index * front * 2.1,
      end,
      2.9,
      "#ac7355",
      ink,
      true,
    );
  }
  fan(face < 0 ? -1 : 1);
  pen.save();
  pen.scale(face < 0 ? -1 : 1, 1);
  const rump = -19 + front * 13;
  fill(
    `M${rump} -10Q-4 -18 9 -14Q14 -9 8 -5C2 0 -7 -5 ${rump} -10`,
    shade(0, -15, 0, -3, ink, "#754531", "#ba8559", cream, "#ac8360"),
  );
  ermine(-1, -9, 3);
  pen.restore();
  fan(face < 0 ? 1 : -1);
  crown(face);
  pen.restore();
}
