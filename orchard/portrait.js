const residents = [
  ["#263846", "#50726d", "#bdc7ac", "#dbab68", 2, 2, 1, 0, 1.06],
  ["#422e34", "#a55135", "#eaa571", "#eee3c7", 1, 3, 0, 1, 0.99],
  ["#2e2a42", "#674e84", "#b99aaa", "#e6d4bc", 3, 1, 2, 2, 0.96],
  ["#523037", "#9d3636", "#ee7f5e", "#f4e9cf", 0, 0, 0, 3, 1.02],
  ["#202d3c", "#32537a", "#7f9bb4", "#d0a467", 2, 1, 1, 4, 1.08],
  ["#243c36", "#47705c", "#91ac73", "#e3bb74", 1, 4, 3, 5, 0.98],
  ["#30243a", "#6d3955", "#c68590", "#dfd1c9", 3, 1, 0, 6, 0.95],
  ["#3b2821", "#87502b", "#ce9350", "#8bb1b4", 0, 5, 1, 7, 1.02],
  ["#273e44", "#276775", "#65a9a4", "#e9d3a0", 2, 2, 2, 8, 1.03],
  ["#37332e", "#677043", "#b1ad6a", "#e3debd", 0, 4, 0, 9, 1.01],
  ["#24273e", "#404172", "#82799b", "#d2b477", 1, 1, 1, 10, 1.07],
  ["#23343d", "#306078", "#8bbfbf", "#eee1c2", 1, 0, 2, 11, 0.97],
  ["#4c2d23", "#b56b33", "#eeb95a", "#9dced0", 3, 1, 3, 12, 0.94],
  ["#392635", "#853955", "#de7985", "#d7bc86", 0, 3, 0, 13, 1.01],
  ["#29343a", "#41545d", "#a2aeb0", "#d07847", 2, 5, 1, 14, 1.09],
];
const cloakLengths = [28, 0, 35, 0, 48, 0, 27, 0, 44, 0, 33, 0, 0, 40, 25];
const faces = [
  ["#65332a", "#bb7251", "#e7a47d", "#ffd6a8", "#fff0d4"],
  ["#4b2421", "#8d4733", "#c87a50", "#e8ae77", "#ffe1a9"],
  ["#361d20", "#663526", "#9b5537", "#ca8758", "#efb37c"],
  ["#291b20", "#482321", "#7a4032", "#995d44", "#db9465"],
  ["#60332f", "#aa6452", "#dda382", "#f6d4ae", "#fff1d7"],
  ["#54282b", "#985748", "#d08e68", "#f1bf91", "#ffe7c4"],
];
const tresses = [
  ["#341b1d", "#632920", "#a44423", "#d67936", "#f5b869"],
  ["#17151b", "#23191c", "#3d2623", "#6a4031", "#af7350"],
  ["#221d1c", "#402b23", "#69402a", "#8f6241", "#c38b60"],
  ["#4d321f", "#825332", "#b48148", "#dba960", "#fae4a2"],
  ["#331f20", "#5e3329", "#7a4a31", "#ae6133", "#e2a962"],
  ["#44353a", "#716362", "#a69988", "#cdc1a1", "#ece4c9"],
  ["#121218", "#1c1920", "#29242a", "#48404a", "#8c7971"],
];
const principalStudies = {
  0: { tone: 5, hair: 2 },
  1: { tone: 0, hair: 3 },
  2: {
    tone: 4,
    hair: 6,
    nose: 4.94,
    bridge: 3.72,
    fold: 0.45,
    features: [4.56, 2.63, 4.06, 1.07, 0.35, 0.13, 0.19, 1.67, 0.06],
  },
  6: {
    tone: 4,
    hair: 1,
    nose: 4.89,
    bridge: 3.68,
    fold: 0.28,
    features: [4.28, 2.55, 4.22, 0.98, 0.4, 0.03, 0.24, 1.79, 0.17],
  },
  8: {
    tone: 5,
    hair: 6,
    nose: 5.06,
    bridge: 3.81,
    fold: 0.64,
    features: [4.51, 2.81, 4.49, 1.01, 0.34, 0.17, 0.09, 1.98, 0.26],
  },
  10: {
    tone: 4,
    hair: 6,
    nose: 5.14,
    bridge: 3.87,
    fold: 0.36,
    features: [4.91, 3.42, 4.33, 0.99, 0.3, 0.07, 0.16, 1.95, 0.37],
  },
  14: { tone: 0, hair: 5 },
};
const likenesses = [
  [4.78, 3.54, 4.34, 0.84, 0.32, 0.18, 0.28, 1.9, 0.34],
  [4.06, 2.32, 4.41, 0.95, 0.58, -0.09, -0.17, 1.69, 0.1],
  [4.64, 2.88, 3.84, 1.05, 0.47, 0.01, 0.24, 1.58, 0.03],
  [4.36, 2.53, 4.37, 1, 0.55, 0.14, 0.3, 1.99, 0.07],
  [4.95, 3.6, 4.31, 0.86, 0.39, 0.23, 0.32, 1.92, 0.42],
  [4.62, 2.92, 4.02, 0.92, 0.46, -0.08, 0.09, 1.67, 0.25],
  [4.17, 2.26, 4.3, 1.04, 0.55, -0.12, 0.2, 1.73, 0.13],
  [4.37, 3.34, 4.52, 0.86, 0.28, 0.03, -0.11, 1.84, 0.96],
  [4.25, 2.59, 4.63, 0.98, 0.49, 0.1, 0.01, 2.04, 0.16],
  [4.86, 3.01, 3.91, 1.03, 0.42, 0.01, 0.08, 1.49, 0.07],
  [4.74, 3.28, 4.44, 0.92, 0.34, 0.19, 0.1, 2.02, 0.39],
  [4.27, 2.22, 4.58, 0.96, 0.47, -0.06, -0.24, 1.74, 0.21],
  [4.81, 3.03, 3.94, 1.02, 0.58, -0.14, 0.03, 1.62, 0.04],
  [4.33, 2.56, 4.73, 0.9, 0.42, 0.07, -0.07, 1.93, 0.68],
  [4.93, 3.55, 4.46, 0.93, 0.39, -0.11, 0.29, 1.69, 0.87],
];
const footSwing = [0, 0.012, 0.046, 0.11, 0.21, 0.35, 0.51, 0.67, 0.81, 0.91, 0.97, 0.995];
function soleDepth(direction, turn) {
  const along = Math.sin(turn),
    down = Math.cos(turn);
  if (direction < 0)
    return Math.max(-3 * along + 2 * down, 1.7 * along + 2.5 * down, 5 * along - 0.75 * down);
  if (direction > 0)
    return Math.max(
      -2.9 * along + 1.6 * down,
      0.4 * along + 4.46 * down,
      3.96 * along + 4.8 * down,
      5.9 * along + 3.44 * down,
    );
  return Math.max(-3 * along + 2.7 * down, 7.8 * along + 2.46 * down);
}
function hemCurve(back, front, hem, train) {
  return `C${back + 4} ${train - 1.6} ${back + 5} ${hem + 1.4} ${back + 10} ${hem - 0.4}Q${back * 0.2} ${hem - 2.1} 0 ${hem - 0.9}Q${front * 0.62} ${hem + 0.9} ${front} ${hem - 3}`;
}
function dressEdge(back, front, hem, wind) {
  const apron = hem > 24;
  const sweep = apron
    ? `C${front - 1} ${hem * 0.65} ${front + 1} ${hem * 0.36} 7 -4`
    : `Q${front - 4} 4 7 -4`;
  const train = hem - wind * 0.54;
  return `M-6 -6C-12 2 ${back + 6} ${hem * 0.7} ${back} ${train}${hemCurve(back, front, hem, train)}${sweep}Z`;
}
let dryPigment;
function scumble(brush, shape, left, top, width, height, opacity = 1) {
  if (!dryPigment) {
    dryPigment = new OffscreenCanvas(192, 240);
    const paint = dryPigment.getContext("2d");
    let seed = 5381;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (const span of [20, 11, 5]) {
      for (let dab = 0; dab < Math.floor(180000 / (span * span)); dab++) {
        const across = random() * 192,
          level = random() * 240;
        const angle = 1.8 + 0.36 * Math.sin(level / 21 + across / 18) + random() * 0.83;
        paint.fillStyle = ["#160f2650", "#d2c7af33", "#485e742a", "#321f2f46", "#efc79a26"][
          dab % 5
        ];
        paint.beginPath();
        paint.ellipse(
          across,
          level,
          span * (0.27 + random() * 0.65),
          span * (0.09 + random() * 0.19),
          angle,
          0,
          Math.PI * 2,
        );
        paint.fill();
      }
    }
    const ground = new OffscreenCanvas(72, 90);
    const pigment = ground.getContext("2d");
    pigment.imageSmoothingQuality = "high";
    pigment.drawImage(dryPigment, 0, 0, 72, 90);
    dryPigment = ground;
  }
  brush.save();
  brush.clip(new Path2D(shape));
  brush.imageSmoothingEnabled = true;
  brush.globalAlpha *= opacity * 0.38;
  brush.drawImage(dryPigment, left, top, width, height);
  brush.restore();
}
function riverPendant(brush, swing, portrait = false) {
  brush.save();
  brush.rotate(swing);
  const cord = new Path2D(
    portrait ? "M-5 -3.8Q-3 -1 0 0Q0.9 -1 0.7 -2.8" : "M-4.3 -5.6Q-2 -1 0 0Q1 -1 2 -5.6",
  );
  for (const [colour, width] of [
    ["#33232a", 0.7],
    ["#ffe5a4", 0.29],
  ]) {
    brush.strokeStyle = colour;
    brush.lineWidth = width;
    brush.stroke(cord);
  }
  const brass = brush.createLinearGradient(-2, 0, 2, 2);
  ["#74452e", "#ffecb0", "#95572a", "#fae0a1", "#74452e"].forEach((c, i) => {
    brass.addColorStop(i / 4, c);
  });
  const glass = brush.createRadialGradient(-0.64, 1.46, 0, 0, 2, 1.8);
  ["#fffced", "#84d5cd", "#288484", "#29334c"].forEach((c, i) => {
    glass.addColorStop(i / 3, c);
  });
  brush.fillStyle = brass;
  brush.fill(new Path2D("M0 -1.28L1 -0.37L0 0.9L-1 -0.37Z"));
  for (const [x, y, w, h, colour] of [
    [0, 2, 2.24, 2.59, "#141723"],
    [0, 1.88, 2, 2.29, brass],
    [0, 1.9, 1.47, 1.8, glass],
    [-0.63, 1.07, 0.26, 0.52, "#f9ffeccc"],
  ]) {
    brush.beginPath();
    brush.ellipse(x, y, w, h, x ? 0.45 : 0, 0, Math.PI * 2);
    brush.fillStyle = colour;
    brush.fill();
  }
  brush.restore();
}

function miniature(
  brush,
  identity,
  mode,
  phase,
  direction = 0,
  mounts = [],
  palette,
  look,
  cargo,
  backgroundStudy = false,
  technique = "",
  stair = null,
  pathFeet = null,
) {
  const [shadow, cloth, light, trim] = palette ?? residents[identity];
  const [, , , , originalTone, originalHair, cut, faceStyle] = residents[identity];
  const study = backgroundStudy ? undefined : principalStudies[identity];
  const tone = study?.tone ?? originalTone,
    hair = study?.hair ?? originalHair;
  const features = study?.features ?? likenesses[faceStyle];
  const style = look?.garment ? garments[look.garment] : faceStyle;
  const locks = look?.hair ? hairstyles[look.hair] : faceStyle;
  const [deep, shade, skin, warm, pale] = faces[tone],
    [root, dark, lock, curl, ray] = tresses[hair];
  const { sin, cos, PI } = Math,
    beat = phase * PI * 2,
    heavy = cut === 1,
    long = residents[style][6] === 0;
  const ink = "#201c23",
    gold = "#d4a663";
  const linen = [1, 3, 5, 9, 11, 12].includes(style),
    smock = [1, 5, 7, 12, 14].includes(style),
    mail = [0, 4, 10].includes(style);
  const mantle = cloakLengths[style] > 0;
  const flax = ["#59463c", "#948474", "#d6c9a9", "#eee3cc", "#b6a58c"];
  const leather = ["#291d23", "#693b2c", "#975837", "#60352b", "#382327"];
  function paint(shape, color) {
    brush.fillStyle = color;
    brush.fill(new Path2D(shape));
  }
  function line(shape, color, width) {
    brush.lineWidth = width;
    brush.strokeStyle = color;
    brush.stroke(new Path2D(shape));
  }
  function dot(left, top, width, height, color, angle = 0) {
    brush.fillStyle = color;
    brush.beginPath();
    brush.ellipse(left, top, width, height, angle, 0, 2 * PI);
    brush.fill();
  }
  function at(left, top, turn, draw) {
    brush.save();
    brush.translate(left, top);
    brush.rotate(turn);
    draw();
    brush.restore();
  }
  function glaze(left, top, right, base, ...colors) {
    const gradient = brush.createLinearGradient(left, top, right, base);
    colors.forEach((color, index) => {
      gradient.addColorStop(index / (colors.length - 1), color);
    });
    return gradient;
  }
  function bloom(left, top, width, height, color) {
    at(left, top, 0, () => {
      brush.scale(width, height);
      const tint = brush.createRadialGradient(0, 0, 0, 0, 0, 1);
      tint.addColorStop(0, color);
      tint.addColorStop(1, color.slice(0, 7) + "00");
      dot(0, 0, 1, 1, tint);
    });
  }
  function within(shape, draw) {
    brush.save();
    brush.clip(new Path2D(shape));
    draw();
    brush.restore();
  }
  function weave(shape, left, top, width, height, weight) {
    scumble(brush, shape, left, top, width, height, 0.84);
    let state = 941 + identity * 77;
    const noise = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    within(shape, () => {
      for (let dab = 0; dab < weight / 4; dab++) {
        const across = left + noise() * width,
          level = top + height * noise();
        dot(
          across,
          level,
          0.055 + noise() * 0.18,
          0.09 + noise() * 0.34,
          [shadow + "24", "#160f221c", trim + "19", light + "2e"][dab % 4],
          noise() * 0.75 - 0.4,
        );
      }
    });
  }
  function head(away, turn, wind) {
    const style = faceStyle;
    let seed = identity * 191 + 1027;
    const noise = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const braid = [0, 3, 9, 11, 13].includes(locks),
      braided = locks === 11 || locks === 0;
    const hood = locks === 6 || locks === 8,
      knotted = locks === 2 || locks === 5 || locks === 12;
    const beard = heavy && style !== 10;
    const nose =
      study?.nose ??
      [5.32, 5.24, 5.15, 5.19, 5.51, 5.21, 5.12, 5.57, 5.32, 5.18, 5.44, 5.15, 5.24, 5.37, 5.6][
        style
      ];
    const [width, chinDepth, faceLength, eyeWidth, lid, slant, gaze, corner] = features;
    const jaw = faceLength + (heavy ? 0.29 : 0);
    const lip = (heavy ? 4.61 : 4.16) + (width - 4.4) * 0.36;
    const throat =
      turn || heavy
        ? "M-3 -1Q-1.9 3.7 -4.85 6.2Q-1.3 8.4 2.67 6.4Q1.24 4.7 2.6 2Z"
        : "M-2.94 -.6C-2.55 2.2 -2.52 5 -4.72 6.32Q-1.84 8.2 2.38 6.57C1.14 5.63 .92 4.1 1.43 2.45Z";
    paint(throat, glaze(-3, 6, 2, 4, deep, shade, skin, shade));
    within(throat, () => {
      bloom(1, 3.2, 3, 2.4, deep + "dc");
      bloom(0.83, 6.3, 1.44, 1.1, warm + "80");
    });
    if (braid && !away) {
      const end = -9 - wind,
        length = locks === 3 ? 24 : 18;
      const mane = `M-1 -6C-9 -6 -5 3 -9 7C-13 12 ${end + 3} 16 ${end} ${length}Q${end + 5} ${length - 2} -4 15Q-1 11 -3 6L1 0Z`;
      paint(mane, glaze(-9, -5, -4, 18, dark, lock, root, dark));
      for (let index = 0; index < 13; index++) {
        const across = -7 + index * 0.32;
        const wave = `M-3 -5C${across - 1} -3 ${across + 1} 3 ${across - 2} 8S${end + index * 0.45 + 2} 16 ${end + index * 0.44} ${length - (index % 4)}`;
        line(wave, [root + "76", lock + "ce", dark + "a3", curl + "82"][index % 4], 0.54);
        line(wave, index % 3 ? curl + "63" : ray + "71", 0.095);
      }
      if (braided)
        for (let link = 0; link < 12; link++) {
          const across = -5 - (wind * link) / 16 - link * 0.36;
          dot(across, 4 + link * 1.29, 1.45, 1, root);
          dot(
            across - 0.2,
            3.8 + link * 1.29,
            1.17,
            0.74,
            link % 2 ? curl : lock,
            link % 2 ? 0.48 : -0.5,
          );
        }
    }
    // Use the same sitter's proportions on the front and the profile.
    const brow = 3.89 + (width - 4.4) * 0.29,
      bridge = study?.bridge ?? brow - (heavy ? 0.08 : 0.14),
      tip = nose - (heavy ? 0.26 : 0.57),
      chin = 2.66 + (chinDepth - 2.5) * 0.43;
    const ridge = `C${bridge + 0.05} -.69 ${tip - 0.14} -.01 ${tip} .34`;
    const face = `M-4 0C-5 -7 1 -8 3.61 -4.43C${brow} -3.68 ${brow + 0.03} -2.55 ${brow} -2.03Q${bridge - 0.05} -1.62 ${bridge} -1.29${ridge}Q${tip + 0.21} .8 ${lip + 0.19} .83Q${lip - 0.25} 1.02 ${lip - 0.03} 1.47Q${lip + 0.23} 1.68 ${lip - 0.09} 1.86Q${lip + 0.19} 2.28 ${lip - 0.26} 2.42Q${lip - 0.48} 2.58 ${lip - 0.34} 2.93Q${lip - 0.05} ${jaw - 0.26} ${chin} ${jaw - 0.24}C1.78 ${jaw - 0.26} -.28 2.99 -1.14 2.32L-3.7 1.77Z`;
    if (turn > 0) {
      const [edge, chin, length, eye, lid, slant, gaze, corner, age] = features;
      const oval = `M-3.1 -1.6C-3 -7.3 3.4 -7.3 ${edge} -3.66Q${edge + 0.47} -2.5 ${edge} -.89Q${edge + 0.3} .66 ${edge - 0.34} 1.6Q${edge - 0.55} 2.66 ${chin} ${length - 0.25}Q1.82 ${length + 0.41} .78 ${length - 0.24}Q${2.1 - chin} ${length - 1.18} -2.33 .55Z`;
      paint(oval, glaze(-2, 1, 4, -2, deep, shade, skin, warm, skin));
      within(oval, () => {
        bloom(1.8, -3.1, 3.4, 2.42, pale + "cb");
        bloom(1.14, 0.2, 2.85, 3.6, warm);
        bloom(3.59, 0.06, 1.4, 2.85, shade + "ba");
        bloom(0.47, 0.74, 1.93, 1.4, "#b336354b");
        bloom(1.12, 0.28, 1.59, 0.72, pale + "98");
        bloom(4.06, 0.48, 0.92, 1.33, warm);
        bloom(2.11, 3.42, 1.4, 1.06, warm);
        bloom(1.7, 3.36, 0.75, 0.54, pale + "72");
        bloom(-0.6, 1.65, 2.13, 1.32, deep + "6e");
        bloom(0.51, 0.35, 1.88, 0.62, warm + "c4");
        if ([1, 3, 9, 11].includes(style))
          for (let freckle = 0; freckle < 31; freckle++)
            dot(
              0.6 + noise() * 2,
              noise() * 0.56 + 0.31,
              0.025 + noise() * 0.053,
              0.04,
              shade + "89",
            );
        if (age > 0.3) {
          brush.save();
          brush.globalAlpha = age * 0.68;
          for (let fold = 0; fold < 3; fold++) {
            at(0.46, -3.18 + fold * 0.33, 0, () => {
              line("M0 0Q1.3 -.15 2.53 -.06", shade + "9a", 0.061);
              line("M.1 .06Q1.1 -.04 2.24 .02", pale + "86", 0.047);
            });
            line(`M-.15 -.83l-.71 ${-0.4 + fold * 0.39}`, deep + "92", 0.067);
          }
          line(
            "M-.04 -.54Q.94 .29 1.87 -.28M1.98 .79Q.98 1.26 .88 2.32M1.23 2.7Q1.94 2.92 2.89 2.69",
            shade + "ba",
            0.11,
          );
          line("M1.79 .81Q1.1 1.02 .74 2M.34 -.09Q1.07 .23 1.64 -.03", pale + "97", 0.093);
          brush.restore();
        }
        for (const far of [true, false]) {
          const width = (far ? 0.63 : 0.93) * eye,
            level = -0.94 + 0.13 * cos(style * 4) + (far ? 0.025 : 0);
          at(far ? edge - 0.87 : 0.96, level, far ? -slant * 0.36 : slant * 0.42, () => {
            bloom(0, -0.21, 1.67 * width, 1.15, shade + "de");
            const arch = heavy ? -1.02 : -1.22 + 0.19 * sin(style);
            paint(
              `M${-1.42 * width} -.56Q${-0.72 * width} ${arch - 0.29} ${0.94 * width} -.84L${0.88 * width} -.65Q${-0.54 * width} ${arch} ${-1.42 * width} -.56`,
              dark + "c9",
            );
            if (study?.fold)
              line(
                `M${-width} -.14Q${-width * 0.33} ${-study.fold} ${0.55 * width} -.15`,
                shade + "92",
                0.075,
              );
            else line(`M${-0.9 * width} -.2Q0 -.65 ${0.86 * width} -.08`, deep + "88", 0.095);
            const downward = style === 3 || style === 13;
            const archHeight = lid * 0.66 + (downward ? -0.1 : 0.19);
            const irisY = downward ? 0.16 : style === 11 ? -0.035 : 0.045;
            const opening = `M${-width} .07Q${-width * 0.14} ${-archHeight} ${width} .11Q.04 ${lid * 0.83} ${-width} .07`;
            paint(opening, glaze(0, -0.24, 0, 0.22, shade, "#e0c8ad", warm));
            within(opening, () => {
              dot(
                gaze * width,
                irisY,
                width * 0.38,
                0.36,
                study?.fold ? "#372523" : ["#503426", "#3c5043", "#452c24", "#344550"][style % 4],
              );
              dot(gaze * width, irisY, width * 0.21, 0.24, ink);
              dot((gaze + 0.13) * width, irisY - 0.071, 0.075, 0.064, "#fff8de");
            });
            line(
              `M${-1.09 * width} .04Q${-0.14 * width} ${-archHeight} ${width} .11`,
              ink + "db",
              0.097,
            );
            line(`M${-0.78 * width} .21Q0 .47 ${0.57 * width} .24`, warm + "b3", 0.083);
          });
        }
        bloom(2.39, 0.27, 0.87, 1.23, shade + "aa");
        bloom(2.92, -0.49, 0.5, 1.45, pale + "96");
        const tip = 3.43 + (edge - 4.36) * 0.48,
          nostril = 2.16 - (edge - 4.36) * 0.64;
        at(0, (length - 4.15) * 0.39, 0, () => {
          bloom(2.77, 0.79, 0.84, 0.34, deep + "cd");
          bloom(2.65, -0.13, 0.38, 1.44, warm + "cf");
          bloom(tip - 0.4, 0.39, 0.61, 0.52, warm);
          bloom(tip - 0.31, 0.36, 0.32, 0.22, pale + "c0");
          bloom(nostril, 0.52, 0.42, 0.35, skin);
          line(`M${nostril} .69Q2.33 .56 2.54 .76`, deep + "b0", 0.1);
          line(`M${tip - 0.08} .39Q${tip + 0.04} .62 ${tip - 0.26} .7`, shade + "a1", 0.083);
          bloom(2.44, 1.19, 0.22, 0.41, shade + "77");
        });
        at(0, (length - 4.13) * 0.49, 0, () => {
          bloom(2.44, 1.78, 1.68, 0.8, "#9b403d87");
          const start = 1.14 + (corner - 1.8) * 0.61 + 0.14 * sin(style),
            end = 3.54 + (edge - 4.4) * 0.37;
          paint(
            `M${start} ${corner}Q2 1.57 2.42 1.46L2.65 1.59L2.93 1.49L${end} ${1.8 + (corner - 1.8) * 0.47}Q2.33 ${2.67 + 0.35 * cos(style * 2)} ${start} ${corner}`,
            glaze(2, 1.54, 2, 2.34, shade, "#743431", "#bd6860", shade),
          );
          line(
            `M${start} ${corner}Q2.08 1.9 2.49 1.81L${end} ${1.8 + (corner - 1.8) * 0.47}`,
            deep + "db",
            0.094,
          );
          dot(2.61, 2.02, 0.32, 0.051, pale + "a1");
        });
        bloom(0.32, 0.55, 1.8, 1.06, "#af505238");
        bloom(0.75, -0.36, 1.18, 0.38, shade + "51");
        bloom(2.35, 2.55, 0.9, 0.29, deep + "65");
        bloom(2.22, 3.21, 0.94, 0.41, pale + "64");
        for (let spot = 0; spot < 480; spot++) {
          const across = noise() * 7 - 2,
            top = noise() * 10 - 5;
          dot(
            across,
            top,
            0.04 + noise() * 0.21,
            0.025 + noise() * 0.04,
            spot % 2 ? pale + "1e" : deep + "16",
            noise() - 0.46 + sin(across) * 0.4,
          );
        }
      });
    } else if (!away) {
      paint(face, glaze(-2, 2, 4, -1, deep, shade, skin, warm));
      within(face, () => {
        bloom(2, 0.55, 2.6, 2.7, warm);
        bloom(1.9, 1.26, 2.5, 1.55, "#cb4f4066");
        bloom(3.5, -3.6, 2.8, 1.8, pale + "ca");
        bloom(2.65, -1.12, 2.15, 1.38, shade);
        bloom(0.42, 2.68, 2.8, 1.05, shade + "bd");
        bloom(2.12, 3.32, 1.44, 0.86, skin);
        bloom(3.6, 2.82, 1.18, 0.4, deep + "a4");
        line(`M${bridge} -1.29${ridge}`, pale + "73", 0.09);
        bloom(4.08, 0.59, 1.04, 0.47, shade);
        dot(tip - 0.62, 0.69, 0.165, 0.064, deep + "c0", -0.17);
        const smile = (corner - 1.82) * 0.63;
        bloom(3.87, 1.94, 0.95, 0.65, "#ab4640ba");
        paint(`M3 ${1.82 + smile}Q3.75 1.41 ${lip} 1.51L${lip} 1.88Z`, "#80342e99");
        line(`M${lip} 1.86Q3.75 1.85 3 ${1.82 + smile}`, deep + "d2", 0.095);
        dot(lip - 0.36, 2.19, 0.24, 0.074, pale + "ca");
        bloom(3.6, 3.5, 1.1, 0.7, warm);
        const tilt = mode === 1 ? -0.18 : mode === 5 ? 0.27 : 0.09 * sin(style * 2.4);
        at(bridge - 1.32, -0.81 + slant * 0.31, tilt * 0.63, () => {
          const iris = 0.25 + gaze * 0.31;
          const crest = -1.16 - slant * 0.68;
          const arch = `M-1.54 -.67Q-.86 ${crest} .77 -.82`;
          line(arch, root + "70", 0.16);
          line(arch, dark + "91", 0.095);
          brush.scale(eyeWidth * 0.95, 0.53 + lid);
          const lidEdge = "M-.79 -.015Q-.49 -.04 -.19 -.2Q.27 -.42 .72 .04";
          const opening = lidEdge + "Q.17 .48 -.61 .04Z";
          paint(opening, pale + "9d");
          within(opening, () => {
            dot(iris, 0, 0.255, 0.33, study?.fold ? "#45342c" : style % 2 ? "#536154" : "#46586a");
            dot(iris + 0.055, -0.02, 0.144, 0.23, "#251e22");
            dot(iris + 0.11, -0.088, 0.063, 0.06, "#fff8db");
          });
          line("M-.87 -.39Q-.09 -.76 .59 -.35", shade + "af", 0.085);
          line(lidEdge, root + "e2", 0.119);
          line("M-.43 -.105Q-.7 -.06 -.91 -.15", root + "98", 0.06);
          line("M-.47 .18Q.16 .46 .58 .16", shade + "b7", 0.074);
        });
        bloom(2.08, 0.49, 1.42, 0.48, pale + "87");
        for (let spot = 0; spot < 245; spot++)
          dot(
            noise() * 6 - 1,
            noise() * 10 - 5,
            noise() * 0.28,
            0.029,
            spot % 2 ? pale + "27" : deep + "1a",
            noise() - 0.46,
          );
      });
    }
    const crown = away
      ? "M-5 3Q-8 -5 -2 -6.6Q5 -8 5.5 -1C5 1 4.8 3.6 2.8 4.47Q-.5 7 -5 3Z"
      : turn > 0
        ? "M-4.3 4C-7 -1 -5 -6.9 -.39 -6.8Q4.03 -6.82 4.67 -3.57Q2.73 -4.13 1.71 -4.87C.8 -3.44 -1.61 -3.28 -1.52 .23L-2.16 3.3Z"
        : "M-4.55 4.72C-7.64 -.36 -5.48 -7.25 -.3 -6.7Q2.93 -6.6 3.85 -4.16Q1.52 -4.44 .12 -1.9L-.42 .32 -1.64 .55Q-1.66 2.48 -2.81 3.51L-2.72 2.61Q-3.37 4.11 -4.55 4.72Z";
    paint(crown, glaze(-5, 2, 1, -6, root, dark, lock, curl));
    within(crown, () => {
      for (let index = 0; index < 38; index++) {
        const along = 5.6 - noise() * 10;
        const wave = `M${along} -7Q${along + noise() * 2.5} -4.5 ${along - 2.2} -3.16C${along - 4} -1.9 ${along - 3 - noise() * 3} .4 ${along - 3.7} ${1 + noise() * 4}`;
        line(
          wave,
          [root + "57", lock + "69", curl + "7a", dark + "6a"][index % 4],
          0.15 + noise() * 0.7,
        );
        line(wave, index % 3 ? ray + "66" : curl, 0.06);
      }
      bloom(-0.8, -5.6, 3.5, 0.88, ray + "71");
      bloom(-3.76, 2, 3.5, 3.1, root + "c2");
    });
    if (away) {
      within(crown, () => {
        for (let index = 0; index < 69; index++) {
          const across = noise() * 11 - 5,
            level = -5 + noise() * 3;
          const wave = `M${across} ${level}C${across + 1.6} ${level + 3} ${across * 0.8 - 0.4} 1 ${across * 0.63 - 1.4} 2.1Q${across * 0.7 - 3} 4 ${across * 0.47 - 1.9} 5.6`;
          line(wave, index % 2 ? root + "48" : curl + "54", 0.13 + noise() * 0.34);
          line(wave, index % 3 ? ray + "5c" : dark, 0.055);
        }
        bloom(1, 0.21, 4, 1.4, ray + "53");
        bloom(-2, 3.5, 4, 2, root + "ae");
      });
    } else {
      at(turn > 0 ? -1.21 : 0.27, turn > 0 ? 0 : -0.18, 0, () => {
        dot(-0.86, 0.45, 0.74, 1.08, skin, -0.3);
        bloom(-0.84, 0.24, 0.68, 0.77, deep);
        line("M-1.1 1.1Q-1.86 -.89 -.4 -.2L-.58 .46", warm + "86", 0.14);
        dot(-0.86, 1.65, 0.35, 0.36, gold);
        dot(-0.87, 1.52, 0.16, 0.16, pale);
        if (!heavy) dot(-0.79, 2.53, 0.29, 0.62, trim);
      });
      if (beard) {
        const depth = style === 4 ? 4.7 : style === 0 ? 5.6 : style === 7 ? 6.3 : 7.1;
        const front = turn > 0;
        const shape = front
          ? `M-1.72 -.3Q-.83 1.82 .38 2.39Q1.02 2.75 1.35 2.11Q2.33 2.89 3.49 2.21L4.1 1.72Q4.8 ${depth - 0.9} 2.68 ${depth - 0.1}Q2.15 ${depth + 0.24} 1.38 ${depth - 0.08}Q-1.7 ${depth - 0.33} -1.72 2.05Z`
          : `M-.36 .3Q.42 2.6 2.46 2.73L3.23 2.22Q3.72 2.81 4.47 2.52Q5.35 ${depth - 0.8} 3.35 ${depth}Q-.35 ${depth - 0.13} -.76 2.06Z`;
        paint(shape, glaze(-1, 4, 4.5, 2, root, dark, lock, curl, lock));
        within(shape, () => {
          bloom(1.76, 2.75, 1.75, 1.19, root + "db");
          bloom(1.25, depth, 3.7, 1.62, root + "ec");
          for (let tuft = 0; tuft < 116; tuft++) {
            const left = noise() * 7 - 2,
              top = 0.36 + noise() * (depth - 0.36);
            const flow = (front ? 2.3 - left : 4.2 - left) * 0.35;
            const hook = (noise() - 0.52) * (style === 14 ? 0.77 : 1.22);
            const strand = `M${left} ${top}q${flow + hook} .48 ${flow} .93t${hook * 0.52} .61`;
            line(strand, tuft % 3 ? dark + "46" : root + "6e", 0.22);
            line(strand, tuft % 4 ? curl + "5a" : ray + "86", 0.075);
          }
        });
        const mouthY = front ? 1.86 + (features[2] - 4.13) * 0.49 : 1.85;
        at(front ? 2.62 : 4.51, mouthY, 0, () => {
          bloom(-0.4, 0.04, 1.1, 0.48, deep + "ab");
          const sweep =
            "M.05 -.67C-.73 -.83 -1.3 -.49 -1.71 .21Q-2.05 .72 -2.29 .52Q-1.68 1.03 -.96 .31Q-.71 -.05 -.14 -.14Z";
          paint(sweep, glaze(-0.98, -0.69, -0.8, 0.55, lock, curl, dark, root));
          if (front)
            paint(
              "M.03 -.66Q.92 -.71 1.24 .16L1.37 .51Q.94 .47 .62 .04L.13 -.12Z",
              glaze(0.68, -0.69, 0.65, 0.45, lock, curl, dark),
            );
          line("M-.21 -.49Q-1 -.38 -1.44 .32M-.51 -.61Q-1.13 -.44 -1.36 -.09", ray + "86", 0.069);
          line(front ? "M-.99 .06Q-.28 -.04 .79 .05" : "M-1.08 .08Q-.5 -.03 .12 .01", deep, 0.11);
          dot(-0.24, 0.24, 0.39, 0.07, warm + "b2");
        });
      }
    }
    if (!hood && !away && !braid) {
      for (let curlIndex = 0; curlIndex < 9; curlIndex++) {
        const start = -5 + noise() * 2.2,
          tip = start + noise() - 0.5;
        const tendril = `M${start} ${-1 - noise()}Q${start + noise()} 1.4 ${tip} ${3.2 + noise() * 1.5}`;
        line(tendril, lock + "ac", 0.16);
        line(tendril, curl + "6c", 0.053);
      }
    }
    if (knotted) {
      dot(-5, -4, 3.6, 3.7, dark);
      for (let ring = 0; ring < 56; ring++) {
        const radius = noise() * 3;
        at(-5 + cos(ring * 2) * radius, -4 + sin(ring * 2) * radius, ring * 0.57, () => {
          dot(0, 0, 1.3, 0.93, ring % 2 ? lock : dark);
          line("M-1 .4Q-.6 -1.2 .54 -.55T1 .3", curl + "ab", 0.18);
        });
      }
      line("M-7 -.7L-3 -7.8", gold, 0.28);
      dot(-3, -7.8, 0.59, 0.55, trim);
    }
    if (hood && away) {
      const wrap = "M-8 7C-6 4 -10 -6 -3 -7.52Q4 -9 5.9 -3C6.6 .4 3.2 2.3 4.9 7Q-1 9 -8 7Z";
      paint(wrap, glaze(-6, -6, 4, 6, light, cloth, shadow, cloth, shadow));
      within(wrap, () => {
        for (let crease = 0; crease < 9; crease++)
          line(
            `M-8 ${crease - 4}Q-3 ${crease + 3} 6 ${crease * 0.56 - 2}`,
            crease % 2 ? shadow + "78" : light + "60",
            0.42,
          );
      });
      weave(wrap, -8, -8, 15, 15, 92);
    } else if (hood) {
      const cowl = "M-9 10Q-7 5 -7 -2Q-6 -9 2 -7L6 -4Q-.8 -5 -.1 2Q.58 6 3.2 7L-3.2 10Z";
      paint(cowl, glaze(-7, -5, 1, 5, cloth, light, cloth, shadow, cloth));
      weave(cowl, -8, -8, 12, 18, 130);
      paint("M-6 7Q-2 5 -2 -1Q-1 6 2 7L-3 9Z", shadow + "91");
      line("M5 -4Q-1.1 -4.5 -.7 1T3.2 7", trim, 0.53);
    } else if (locks === 12 || locks === 1) {
      at(-1, -4.5, style === 12 ? -0.12 : 0.11, () => {
        const width = style === 12 ? 10.8 : 7.2;
        const cap =
          style === 12
            ? ["#603723", "#c68442", "#dfb668", "#9e5f2f", "#50311e"]
            : ["#322432", "#6c3335", "#b36450", "#663332", "#341f2a"];
        dot(-0.5, 0.5, width, 1.36, cap[0]);
        paint("M-5.9 .2Q-5.3 -4 -3.8 -4.2Q.5 -5.2 4 -3.6L5.7 .3Z", glaze(-6, 0, 6, 0, ...cap));
        for (let row = 0; row < 7; row++)
          line(`M-4.57 ${-3.21 + row * 0.42}q4.6 .75 8.78 .11`, cap[2] + "84", 0.16);
        line("M-5.54 -1Q.35 .2 5.1 -.66", style === 12 ? "#39514a" : "#3c2326", 1.25);
        line(`M${-width} .18Q-3 1.55 ${width} -.12`, cap[2], 0.47);
        if (style === 12)
          for (let petal = 0; petal < 6; petal++)
            dot(-3 + cos(petal) * 0.72, -0.9 + sin(petal) * 0.68, 0.6, 0.44, "#fff0cc", petal);
      });
    } else if (locks === 4 || locks === 10) {
      paint(
        "M-6 2Q-8 -6 -2 -7.6Q4 -8 5 -3L-2 -2L-3 2Z",
        glaze(-6, 0, 5, 0, "#25262b", "#707a78", "#38444c", "#d6c7a6", "#555861"),
      );
      line("M-6 -.9L5.65 -3", gold, 0.91);
      line("M-3 -6Q.3 -6 1.1 -2.43", trim, 0.47);
      if (style === 10) {
        paint(
          "M-2 -6C-3 -13 -12 -10 -14 -3Q-10 -8 -6 -5L-3 -4Z",
          glaze(-9, -11, -8, -3, "#4c2132", "#b9453d", "#df7760", "#741f36"),
        );
        for (let barb = 0; barb < 14; barb++)
          line(
            `M-3 -7Q-10 ${-12 + barb * 0.47} ${-13 + barb * 0.35} ${-4 + sin(barb)}`,
            barb % 2 ? "#efaf7f88" : "#60253988",
            0.13,
          );
      }
    } else if (locks === 9 || locks === 3) {
      const band = turn > 0 ? "M-5 -1.8Q-2 -5 1.47 -5.24" : "M-5 -1.29Q-1 -3.4 3.7 -4.2";
      line(band, dark, 0.56);
      line(band, gold, 0.28);
      dot(1.35, turn > 0 ? -5.2 : -3.76, 0.38, 0.45, trim);
      for (let bud = 0; bud < (locks === 9 ? 10 : 4); bud++) {
        const across = -5.2 + bud * 0.72,
          level = -2 - bud * 0.39 + sin(bud * 3) * 0.38;
        dot(across, level, 0.92, 0.47, "#414b2c", -0.54);
        for (let petal = 0; petal < 5; petal++)
          dot(
            across + cos(petal * 1.26) * 0.41,
            level + sin(petal * 1.26) * 0.41,
            0.37,
            0.27,
            locks === 9 ? "#faf0d6" : "#e79a7e",
            petal * 1.26,
          );
        dot(across, level, 0.23, 0.24, "#ce8a3b");
      }
    }
    if (locks === 12 || locks === 5) {
      const tie = locks === 12 ? "#467474" : "#862b2c";
      const knot = away ? -2 : -5;
      for (let ring = 0; ring < 8; ring++) {
        const across = knot + 1.55 * cos(ring * 0.79),
          level = -5 + 1.6 * sin(ring * 0.79);
        dot(
          across,
          level,
          1.38,
          0.86,
          glaze(across, level - 1, across, level + 1, ray, lock, root),
          ring * 0.79,
        );
        line(`M${across - 1} ${level}q1 -1 2 0`, curl, 0.14);
      }
      const end = knot - 2 - wind;
      const ribbon = `M${knot - 2} -5Q${knot} -2 ${knot + 2} -4L${end} 3L${end - 1} 1L${end - 2} 2Z`;
      paint(ribbon, glaze(knot - 3, -5, knot, -1, trim, tie, shadow, tie));
      line(`M${knot - 2} -5q1 2 4 1`, trim, 0.33);
    }
    if (!turn && braid && !hood && !braided) {
      const wave =
        "M-4.48 -1.67C-4.93 .28 -2.44 2.08 -3.55 3.89Q-4.37 5.44 -3.6 6.37C-4.09 4.32 -1.47 3.79 -2.53 1.74Q-3.61 .1 -3.07 -1.99Z";
      paint(wave, glaze(-4.71, 1.2, -2.39, 0.42, root, lock, dark, root));
      line("M-4.16 -1.18C-4.36 .33 -2.02 2.22 -3.44 4.19Q-4.1 5.2 -3.82 5.86", curl + "99", 0.103);
      line("M-3.61 -.36Q-3.45 .87 -2.81 1.81Q-2.31 3.21 -3.42 4.43", lock, 0.18);
      line("M-3.97 1.16Q-3.59 1.8 -3.45 2.5M-3.31 4.41Q-3.7 4.86 -3.7 5.32", ray + "87", 0.079);
    }
    if (braid && !hood && !away) {
      const tendril =
        locks === 3
          ? "M1.43 -4.91C1.2 -3.14 -1.58 -3.95 -1.03 -1.24S-2.12 1.19 -1.54 3.15Q-.82 4.72 -2.2 5.09"
          : locks === 9
            ? "M.85 -4.6C-2.46 -3.07 -1.34 -1.9 -1.81 -.65Q-2.11 .22 -1.63 .67"
            : "M.52 -4C-3 -1 .2 .72 -1.64 3.88Q-2.5 5.1 -1.75 6.5";
      line(tendril, dark + "b4", 0.54);
      line(tendril, curl, 0.29);
      line(tendril, ray + "ab", 0.072);
    }
  }
  if (mode === 10) {
    head(false, 0, 0);
    return;
  }
  const armed = mode <= 2 || mode === 11,
    walking = mode === 0 || mode === 3 || mode === 6,
    carrying = mode === 6 || mode === 8;
  const attack = mode === 1,
    striking = mode === 5,
    collecting = mode === 7,
    winching = mode === 9;
  const quarter = !!direction,
    away = direction < 0;
  const stowed = armed ? "" : technique;
  if (stowed) technique = "";
  const stride = carrying ? 13 : 16,
    reach = quarter ? 0.58 : 1;
  const rest = [0, 40, 0.055 + (faceStyle % 4) * 0.021, 16, -13, -0.73 - 0.13 * (faceStyle % 3)];
  function key(keys) {
    const end = keys.findIndex((point) => point[0] >= phase);
    if (end <= 0) return keys[0].slice(1);
    const from = keys[end - 1],
      to = keys[end],
      unit = (phase - from[0]) / (to[0] - from[0]);
    return from.slice(1).map((value, index) => value + (to[index + 1] - value) * unit);
  }
  const drive = 1.6 * cos(beat - 0.48),
    rise = 38 - 1.8 * sin(beat - 0.32);
  // One step, sampled by distance. Heel contact, load, pass and push off.
  // The spare foot trails the knee. The wrist trails the shoulder.
  const frame = Math.floor(phase * 24 + 1e-6) % 24;
  const step = frame % 12;
  const sign = frame < 12 ? 1 : -1;
  const [drift, riseAtHip, pitch, turn, follow, train] = [
    [0, 38.6, 0.058, 1, 0.86, 5.1],
    [-0.26, 37.8, 0.056, 1, 0.96, 5.6],
    [-0.42, 37.3, 0.066, 0.92, 1, 6.5],
    [-0.35, 37.55, 0.082, 0.78, 0.94, 7.2],
    [-0.14, 38.3, 0.095, 0.56, 0.82, 7.6],
    [0.12, 39.2, 0.1, 0.29, 0.64, 7.4],
    [0.36, 40, 0.095, -0.03, 0.37, 6.9],
    [0.48, 40.6, 0.086, -0.34, 0.05, 6.2],
    [0.5, 40.9, 0.078, -0.61, -0.25, 5.6],
    [0.42, 40.8, 0.071, -0.81, -0.49, 5.1],
    [0.28, 40.25, 0.065, -0.93, -0.66, 4.8],
    [0.13, 39.55, 0.061, -0.99, -0.78, 4.8],
  ][step];
  const swingArm = sign * turn,
    trail = sign * follow;
  const strolling = mode === 3;
  const walkPose = [
    drift * reach,
    carrying ? 38 + (riseAtHip - 39) * 0.64 : riseAtHip,
    carrying ? pitch * 0.52 - 0.09 : pitch,
    carrying ? 12 : 15 - 4.3 * swingArm,
    carrying ? -6 : -7.4 + 1.65 * trail,
    armed ? -0.78 + 0.105 * trail : 0,
  ];
  if (stair) {
    // Lean into the climb before straightening the loaded knee. Downhill
    // the hips sit back as the forward foot takes the weight.
    const load = away
      ? [3.4, 4, 4.2, 4, 3.5, 2.6, 1.7, 1.2, 1.1, 1.4, 2, 2.8]
      : [2.8, 3.7, 4.1, 3.6, 2.6, 1.8, 1.5, 1.7, 2, 2.2, 2.4, 2.6];
    walkPose[0] += away ? 1.2 : -1.4;
    walkPose[1] = 39 - load[step];
    walkPose[2] += away ? 0.058 + load[step] * 0.013 : -0.094;
  }
  if (pathFeet) {
    walkPose[0] += sign * (0.7 - 0.11 * step);
    walkPose[1] -= 2.4;
    walkPose[2] += 0.044;
  }
  const sewing = mode === 12,
    receiving = mode === 13;
  if (technique && walking) {
    const [, , , , grip, level, tilt] = basinPoses[technique][0];
    walkPose[3] = grip + 1.2 * swingArm;
    walkPose[4] = level + sin(beat);
    walkPose[5] = tilt + 0.04 * cos(beat - 0.6);
  }
  const [shift, height, lean, hand, wrist, angle] =
    mode === 14
      ? key([
          [0, 0, 40, 0.1, 17, -10, 0],
          [0.13, -4, 37, -0.26, 12, -13, -0.5],
          [0.25, -6, 33, -0.31, 9, -10, -0.4],
          [0.39, -6, 30, -0.04, 10, -4, -0.1],
          [0.57, -4, 18, 0.53, 18, 5, 0.5],
          [0.66, -3, 15, 0.89, 24, 10, 0.84],
          [0.75, -2, 17, 0.81, 22, 9, 0.9],
          [0.91, 1, 15, 1.06, 28, 12, 1],
          [1, 2, 14, 1.11, 29, 12, 1],
        ])
      : technique && attack
        ? key(basinPoses[technique])
        : receiving
          ? key([
              [0, 0, 40, 0.04, 4, 2, 0],
              [0.13, 1, 39, 0.17, 11, 1, 0.05],
              [0.31, 3, 37, 0.42, 22, 1, 0.12],
              [0.4, 3, 37, 0.44, 22, 1, 0.11],
              [0.53, 2, 39, 0.21, 18, -8, -0.24],
              [0.63, 1, 40, 0.12, 15, -10, -0.31],
              [0.72, 1, 40, 0.13, 14, -10, -0.28],
              [0.86, 0, 38, 0.29, 10, 1, 0.22],
              [1, 0, 40, 0.04, 4, 2, 0],
            ])
          : sewing
            ? key([
                [0, 1, 39, 0.31, 16, -8, 0.44],
                [0.18, 2, 38, 0.41, 18, -5, 0.76],
                [0.28, 2, 38, 0.42, 17, -4, 0.65],
                [0.43, 1, 39, 0.33, 14, -9, 0.32],
                [0.62, -1, 40, 0.11, 6, -16, 0.15],
                [0.72, -1, 40, 0.08, 4, -17, 0.23],
                [0.81, 0, 40, 0.11, 7, -16, 0.38],
                [1, 1, 39, 0.31, 16, -8, 0.44],
              ])
            : mode === 11
              ? key([
                  [0, ...rest],
                  [0.16, -4, 36, -0.22, 14, -11, -1.3],
                  [0.34, -6, 32, -0.35, 11, -8, -1.5],
                  [0.51, -5, 30, -0.06, 13, -2, -0.63],
                  [0.73, -2, 34, 0.22, 17, -5, -0.27],
                  [1, ...rest],
                ])
              : winching
                ? [
                    drive,
                    rise,
                    0.31 + 0.15 * cos(beat - 0.23),
                    16 + 7 * cos(beat) - drive,
                    rise - 50 + 7 * sin(beat),
                    0.12 + 0.4 * sin(beat),
                  ]
                : attack
                  ? key([
                      [0, ...rest],
                      [0.13, -1, 39, 0.03, 15, -14, -0.91],
                      [0.28, -5, 36, -0.06, 8, -24, -1.86],
                      [0.38, -7, 34, -0.1, 1, -32, -2.44],
                      [0.46, -8, 32, -0.14, -6, -38, -2.91],
                      [0.51, -7, 31, -0.03, 4, -39, -2.82],
                      [0.55, -3, 30, 0.25, 17, -36, -2.36],
                      [0.59, 3, 29, 0.48, 28, -28, -1.51],
                      [0.625, 8, 29, 0.65, 34, -16, -0.12],
                      [0.665, 10, 29, 0.73, 35, -11, 0.22],
                      [0.74, 10, 30, 0.63, 30, -5, 0.65],
                      [0.83, 6, 35, 0.33, 22, -4, 0.48],
                      [0.94, 1, 39, 0.14, 16, -11, -0.44],
                      [1, ...rest],
                    ])
                  : striking
                    ? key([
                        [0, 0, 39, 0.24, 16, -6, -0.58],
                        [0.1, 1, 38, 0.28, 17, -5, -0.36],
                        [0.24, -1, 39, 0.13, 15, -15, -0.83],
                        [0.37, -3, 41, -0.08, 9, -26, -1.64],
                        [0.43, -2, 41, -0.04, 10, -26, -1.84],
                        [0.49, 0, 40, 0.13, 15, -21, -1.47],
                        [0.54, 2, 37, 0.32, 19, -12, -0.62],
                        [0.57, 3, 36, 0.41, 19, -4, 0.14],
                        [0.61, 3, 35, 0.46, 19, -5, 0.14],
                        [0.68, 2, 36, 0.4, 18, -8, -0.29],
                        [0.75, 2, 37, 0.36, 18, -6, -0.06],
                        [0.84, 1, 38, 0.31, 17, -5, -0.15],
                        [1, 0, 39, 0.24, 16, -6, -0.58],
                      ])
                    : collecting
                      ? key([
                          [0, 0, 40, 0.1, 4, 2, 0],
                          [0.35, 3, 31, 0.74, 18, 7, 0.71],
                          [0.54, 3, 29, 0.85, 20, 9, 0.6],
                          [0.77, 1, 35, 0.38, 15, 1, 0.23],
                          [1, 0, 40, -0.04, 12, -6, 0.1],
                        ])
                      : walking
                        ? walkPose
                        : armed
                          ? rest
                          : [
                              0,
                              40,
                              carrying ? -0.04 : 0.04,
                              carrying ? 12 : 4,
                              carrying ? -6 : 2,
                              0,
                            ];
  const weight = [
    0.57, 0.75, 0.98, 1.24, 0.84, 0.68, 1, 0.48, 1.21, 0.88, 0.9, 1, 0.52, 1.15, 0.41,
  ][faceStyle];
  const wind =
    weight *
    (walking ? train - 1.25 * trail : attack ? 10 * Math.max(0, sin((phase - 0.36) * 5.3)) : 0);
  brush.save();
  brush.lineJoin = brush.lineCap = "round";
  brush.translate(shift, -height);
  const feet = [],
    knees = [];
  for (const side of [-1, 1]) {
    const free = walking && side !== sign;
    // Ankle travel in sixteenths of a stride radius, toe clearance,
    // boot angle and how far the bent knee leads the shin.
    const [ankle, clearance, tip, lead] = [
      [-16, 0, 0.43, 2],
      [-17, 1, 0.59, 3.4],
      [-16.6, 2.5, 0.68, 5.6],
      [-14.5, 4, 0.72, 7.5],
      [-11.3, 5.2, 0.65, 8.9],
      [-7, 5.8, 0.52, 9.4],
      [-1.9, 5.4, 0.35, 9],
      [3.6, 4.4, 0.15, 7.1],
      [8.8, 3.5, -0.04, 4.7],
      [13.4, 2.7, -0.19, 2.8],
      [16.5, 1.85, -0.28, 1.4],
      [17.5, 0.9, -0.3, 0.6],
    ][step];
    const collapse = mode === 14 ? smoothUnit((phase - 0.27) / 0.39) : 0;
    const forward = walking
      ? stride * (free ? ankle / 16 : 1 - step / 6)
      : side * (attack ? 16 : armed ? 11 : 6) - shift - collapse * (side < 0 ? 6 : 12);
    let roll = !walking
      ? collapse * (side < 0 ? 1.02 : 0.76)
      : free
        ? tip
        : [-0.23, -0.11, -0.03, 0, 0, 0, 0, 0, 0.02, 0.06, 0.14, 0.27][step];
    if (stair) roll = free ? (away ? 0.65 : 0.43) * tip : 0;
    const pivot = soleDepth(direction, roll);
    const lift = (free ? clearance * (carrying ? 0.7 : 1) : 0) + pivot - 2.62;
    let foot = forward * reach - (walking ? shift : 0) + (quarter ? -side * 4 : 0),
      level = height - 2.9 - lift + (quarter ? direction * forward * 0.36 + side * 1.36 : 0);
    if (stair) {
      // Each stance spans two treads. The free boot must clear the lip
      // early uphill and stay above the drop until late downhill.
      const advance = free ? -1 + 4 * footSwing[step] : 1;
      const along = advance - step / 6;
      const lift = free
        ? (away
            ? [0, 2.7, 5.8, 8.6, 10.8, 11.5, 11, 9.3, 7.2, 4.5, 2.1, 0.55]
            : [0, 1.6, 3.4, 5, 6.4, 7.2, 7.8, 8.2, 7.7, 6, 3.5, 1.3])[step]
        : 0;
      const lateral = side * 3.4;
      foot = along * stair.run - direction * lateral - shift;
      level = height + direction * along * stair.rise + lateral * stair.edge - pivot - 0.28 - lift;
    }
    if (pathFeet) {
      const [along, base] = pathFeet[Number(free)];
      foot = along - side * 3.6 - shift;
      level = height + base - pivot - 0.28 - (free ? clearance * 1.2 : 0);
    }
    const hip = side * (stair ? -direction * 3.4 : quarter ? -3.7 : 2.2);
    const span = Math.hypot(foot - hip, level);
    const fold =
      mode === 14 || stair ? Math.sqrt(Math.max(0, 19.1 ** 2 - span ** 2 / 4)) / span : 0;
    const knee =
      mode === 14 || stair
        ? (hip + foot) / 2 + level * fold
        : pathFeet
          ? (hip + foot) * 0.5 + (free ? lead * 0.34 : 1.2)
          : foot * 0.51 + 4 + (free ? lead * reach : 0) + (40 - height) * 0.53;
    feet.push(foot);
    knees.push(knee);
    const bend = Math.min(height - 4, level * 0.5 - (foot - hip) * fold);
    const leg = `M${hip - 4.6} -2Q${hip - 4.2} ${bend * 0.57} ${knee - 3.5} ${bend}L${foot - 2.5} ${level}H${foot + 2.7}Q${foot + 3.5} ${level * 0.75} ${knee + 3} ${bend + 2}Q${knee + 4.4} ${bend} ${knee + 2.9} ${bend - 3}Q${hip + 5.1} ${bend * 0.4} ${hip + 4.3} -2Z`;
    if (mode === 14) {
      const thigh = `M${hip} -1Q${hip * 0.58 + knee * 0.42} ${bend * 0.58} ${knee} ${bend}`;
      line(
        thigh,
        glaze(hip, 0, knee, bend, "#30222c", side < 0 ? "#392732" : "#634738", "#382a30"),
        7.6,
      );
      line(`M${knee - 3} ${bend - 2}q3 -2 5 0m-4 1l2 -.7`, "#bd946641", 0.47);
    } else {
      paint(leg, glaze(hip - 4, 0, hip + 4, 0, ink, side < 0 ? "#392732" : "#725344", "#312632"));
      within(leg, () => {
        bloom(knee + 1, bend - 2, 4, 5, side < 0 ? "#a379571e" : "#c094674f");
        line(`M${knee - 3} ${bend + 1}q2 -2 4 -1M${knee - 3} ${bend + 2}l4 -1`, "#211723a8", 0.51);
        line(`M${hip - 2} 0Q${hip - 1} ${bend * 0.6} ${knee - 2} ${bend - 1}`, "#bd966c52", 0.43);
      });
    }
    at(
      foot,
      level,
      Math.atan2(knee - foot, mode === 14 || stair ? level - bend : level * 0.5),
      () => {
        const leatherBoot = "M-2 0Q-4 -7 -3.6 -12L-4.2 -17Q-.3 -16 3.7 -18L3.4 -9 2.3 -3 2 0Z";
        paint(leatherBoot, glaze(-4, -14, 3, -8, "#312328", "#654638", "#443032", "#32242a"));
        line("M-3.9 -15Q-.2 -14 3.5 -16M-3 -5L2 -4", "#ab78567d", 0.64);
        scumble(brush, leatherBoot, -5, -18, 10, 19);
        line("M-2 -3L2 -5M-3 -7L2 -6", ink, 0.6);
      },
    );
    at(foot, level, roll, () => {
      mounts.push(shift + foot, level - height, roll);
      if (quarter) {
        const toe = away
          ? "M-2.9 -3Q-.2 -4 2.6 -3L5.1 -2.4Q6 -.9 4.4 .2L1.7 2.5Q-.6 3.2 -3 2Z"
          : "M-2.8 -3Q0 -4 2.3 -3Q2.5 -.66 5.7 1.7Q7 4.4 3.96 4.8L.4 4.46L-2.9 1.6Z";
        paint(toe, glaze(-3, 1, 5, 0, "#291b21", "#724635", "#a06c47", "#3c2426"));
        line(
          away ? "M-2.8 1.6Q-.35 3.4 1.9 2L5 -.75" : "M-2.73 1.39L.7 4.15Q4.61 5.2 5.9 3.44",
          ink,
          1.03,
        );
        line(away ? "M-2.6 -.1L1.43 .18" : "M.2 1.68Q1.87 .52 3.64 .87", "#d19962", 0.38);
        return;
      }
      paint(
        "M-2.7 -3L2 -3Q3.4 -.2 6.6 .1Q9 1 7.8 2.46H.6L-.2 1.9 -.8 2.7H-3Z",
        glaze(0, -2, 0, 3, "#86543b", "#4b302a", "#201823"),
      );
      line("M-2.6 2.48H7.4", "#201820", 0.65);
      line("M3 -.47L6 .45", "#c18462", 0.41);
    });
  }
  const hem = Math.min(
    mode === 14 ? height - 1 : stair ? height - (away ? 10 : 8) : Infinity,
    [
      13,
      26,
      19,
      height - 4 - (walking ? train * 1.08 - 1.8 : 0),
      16,
      17,
      height - 7,
      11,
      23,
      height - 6,
      14,
      12,
      24,
      height - 3,
      9,
    ][style],
  );
  const fullness = Math.min(1, hem / 30);
  const back = Math.min(-9, Math.min(...feet) * fullness - 4) - wind - (long ? 3 : 0);
  const front = Math.max(
    9,
    Math.max(...feet) * fullness + 3,
    hem > 24 ? Math.max(...knees) + 6 + (walking ? 1.8 * (train - 5) : 0) : 0,
  );
  const skirt = dressEdge(back, front, hem, wind);
  const shoulder = 21 * sin(lean),
    upper = -21 * cos(lean),
    broad = quarter ? (heavy ? 7.5 : 6.4) : heavy ? 5 : 3;
  mounts.push(shift + shoulder, upper - height, lean, wind, quarter ? direction : 0);
  mounts.push(shift, -height, back, front, hem);
  function fieldKit() {
    at(0, 0, lean, () => {
      const bounce = walking ? 0.035 * sin(beat - 0.74) : 0;
      paintTravelKit(brush, stowed, direction, bounce, look?.weapon);
    });
  }
  if (stowed && !away) fieldKit();
  function passingArm(side) {
    const turn = -side * swingArm,
      sweep = -side * trail;
    const width = quarter ? 7.66 : 3.3;
    const start = shoulder - side * width + turn * 1.7,
      top = upper + side * (quarter ? 1.2 : 0.4) + 0.5 * turn;
    const upperAngle = -0.15 + 0.48 * turn,
      lowerAngle = 0.41 + 0.39 * sweep + 0.12 * Math.max(0, turn);
    const bendAcross = start + 12.8 * sin(upperAngle) * reach;
    const bendLevel = top + 12.8 * (cos(upperAngle) + direction * 0.36 * sin(upperAngle));
    const goal = bendAcross + 12.8 * sin(lowerAngle) * reach;
    const base = bendLevel + 12.8 * (cos(lowerAngle) + direction * 0.36 * sin(lowerAngle));
    sleeve(start, top, goal, base, side < 0, [bendAcross, bendLevel]);
    at(goal, base, -0.32 - 0.34 * sweep, () => {
      const palm =
        "M-1.47 -1.1Q-.9 -.46 1.18 -.85L1.78 1.06Q1.86 2.2 1.18 3.1L-.47 4.78Q-1.18 5.34 -1.37 4.46L-1.84 2.96Q-2.31 1.31 -1.47 -1.1Z";
      paint(palm, glaze(-2, 1, 1.88, 2, deep, shade, skin, side < 0 ? skin : warm, shade));
      line("M-.94 2.55L-1.26 3.62M-.23 2.83L-1 4.24M.59 2.87L-.62 4.56", deep + "ae", 0.18);
      line("M1.2 .48Q2.27 1.72 1.75 2.65", shade, 1.04);
      line("M1.14 .54Q2.03 1.61 1.67 2.47", side < 0 ? skin : warm, 0.53);
      line("M-.94 .12L.44 -.06", warm + "87", 0.28);
    });
    return [goal, base];
  }
  const balance = attack ? shoulder - 5 + sin(beat) * 8 : walking ? 3 + 10 * reach * swingArm : 2;
  const farGrip = away && armed && !technique;
  const drum = cargo?.unit ? cargo : null;
  const drumX = drum && 18 * reach * (1 - drum.t) + (17 * drum.unit - shift) * drum.t;
  const drumY =
    drum && -9 * (1 - drum.t) + (height - 26 * drum.unit) * drum.t - 4 * Math.sin(drum.t * Math.PI);
  const drumSize = drum && 0.76 * drum.unit;
  const looseArm = strolling || (mode === 0 && !technique && !heavy && !farGrip);
  const [farX, farY] = looseArm
    ? passingArm(-1)
    : sleeve(
        shoulder + (farGrip ? -broad : broad),
        upper,
        technique === "Musket"
          ? hand + 16 * cos(angle)
          : technique === "Bow"
            ? 23 + 14 * lean
            : technique === "Briar"
              ? 20 + 12 * lean
              : receiving
                ? hand + 5
                : sewing
                  ? 20 - shift
                  : winching
                    ? 19 - drive
                    : carrying
                      ? drum
                        ? drumX + 6
                        : 15 * reach + 6
                      : collecting
                        ? hand + 4
                        : heavy && armed
                          ? hand * reach - 5
                          : balance,
        technique === "Musket"
          ? wrist + 16 * sin(angle)
          : technique === "Bow"
            ? wrist - 2
            : technique === "Briar"
              ? wrist - 5
              : receiving
                ? wrist - 3
                : sewing
                  ? height - 43
                  : winching
                    ? rise - 55
                    : carrying
                      ? drum
                        ? drumY
                        : -9
                      : collecting
                        ? wrist
                        : heavy && armed
                          ? wrist + 2
                          : 0,
        true,
      );
  if (!carrying && !looseArm)
    at(farX, farY, -0.34, () => {
      paint(
        "M-1.7 -1.1Q-.9 -2.91 .65 -2.13L2.1 -.36Q2.42 1.82 1.04 2.35L-.86 1.72Z",
        glaze(-2, 0, 2, 0, deep, shade, skin),
      );
      line("M.75 -.72L1.8 .33M.13 -.12L1.4 1", deep + "a9", 0.19);
    });
  paint(skirt, glaze(back, hem * 0.8, front, 0, shadow, cloth, cloth, shadow));
  within(skirt, () => {
    if (hem > 24) {
      bloom(front - 4, hem * 0.49, 11, 9, light + "75");
      bloom(front - 2, hem * 0.68, 10, 5, shadow + "bc");
      bloom(-5, 3, 12, 7, "#1b122958");
    }
    for (const [fold, portion] of [0.05, 0.19, 0.29, 0.51, 0.59, 0.81, 0.96].entries()) {
      const edge = back + (front - back) * portion;
      const root = portion * 13 - 6.6;
      const bend = sin(style + fold * 4.37) * 1.6;
      const knee = edge * 0.67 + root * 0.33 + bend;
      const width = 1.7 + cos(fold * 2.81) * 0.65;
      const ridge = `M${root} -2C${root + bend} ${hem * 0.25} ${knee - width} ${hem * 0.65} ${edge} ${hem + 1}`;
      paint(
        `${ridge}q${width} 1 ${width * 1.7} 0Q${knee + width} ${hem * 0.7} ${root} -2`,
        glaze(root, 0, edge, hem, shadow + "bf", shadow + "56", "#190f2677", shadow + "a6"),
      );
      line(
        ridge,
        glaze(root, 0, edge, hem, light + "09", light + "58", trim + "24", light + "38"),
        width,
      );
      line(ridge, trim + "22", 0.28);
    }
    const lift = hem * 0.53 + (feet[0] - feet[1]) * 0.12;
    paint(
      `M${back} ${hem}Q-8 ${lift} -1 ${lift - 5}Q-6 ${lift + 5} ${back + 10} ${hem}Z`,
      shadow + "6a",
    );
    paint(
      `M-7 ${lift + 4}Q2 ${lift - 6} ${front} ${lift - 8}Q3 ${lift - 4} -7 ${lift + 4}`,
      light + "3d",
    );
    bloom(2, lift - 1, 7, 3, shadow + "62");
    bloom(-5, hem * 0.78, 10, hem * 0.32, "#20334770");
    bloom(-1, 0.5, 12, hem * 0.46, "#190f2799");
    bloom(front * 0.52, hem * 0.53, 8, hem * 0.35, light + "64");
    if (!away && (smock || style === 11 || style === 6)) {
      const apron = `M-5 -2Q-4 ${hem * 0.42} ${back * 0.52} ${hem - 4}Q1 ${hem - 0.5} ${front - 1} ${hem - 6}L6 -3Z`;
      paint(
        apron,
        glaze(back * 0.42, 0, front, 3, ...(style === 7 || style === 14 ? leather : flax)),
      );
      within(apron, () => {
        for (let fold = 0; fold < 7; fold++)
          line(
            `M${fold * 1.58 - 5} -2Q${fold * 2 - 7} 7 ${fold * 3 - 9} ${hem}`,
            fold % 2 ? "#41283349" : "#ffebce59",
            0.4 + cos(fold) * 0.28,
          );
        line(apron, "#52382e9b", 1);
        line(apron, "#f3d3a678", 0.33);
      });
    }
    if (look?.floweringHem) {
      // Keep the woven band on the moving lower edge, including the lifted train.
      const train = hem - wind * 0.54;
      const edge = `M${back} ${train}${hemCurve(back, front, hem, train)}`;
      const silk = glaze(
        back,
        hem,
        front,
        hem,
        "#91675c",
        "#e4c397",
        "#886453",
        "#ecd7af",
        "#b48a66",
      );
      at(0, -1.9, 0, () => line(edge, shadow + "af", 3.5));
      for (const rise of [0.65, 3.55]) at(0, -rise, 0, () => line(edge, silk, 0.34));
      const blooms = long ? 7 : 5;
      for (let i = 0; i < blooms; i++) {
        const t = (i + 0.5) / blooms;
        const x = back + (front - back) * t;
        const y =
          hem -
          2.1 -
          0.54 * wind * (1 - t) ** 6 -
          0.95 * Math.sin(t * Math.PI) ** 2 -
          3 * Math.max(0, x / front) ** 3;
        at(x, y, 0, () => {
          const span = (front - back) / blooms / 2;
          line(`M${-span} 0Q${-span / 2} 1.4 0 0T${span} 0`, "#caab79c9", 0.31);
          dot(-1, 0.24, 0.65, 0.27, "#a1a17b", -0.65);
          dot(0.98, -0.25, 0.67, 0.28, "#827e51", -0.65);
          for (const angle of [0, 2.1, 4.2])
            dot(
              cos(angle) * 0.43,
              sin(angle) * 0.43,
              0.49,
              0.33,
              i % 3 === 0 ? "#cf8e7c" : "#ebcba5",
              angle,
            );
          dot(0, 0, 0.28, 0.31, "#873239");
        });
      }
    } else if ([2, 3, 9, 10, 13].includes(style)) {
      line(skirt, shadow + "dc", 2.6);
      line(skirt, glaze(back, hem, front, hem, trim + "77", gold, shadow, trim, gold + "7e"), 1.04);
      for (let stitch = 0; stitch < 14; stitch++) {
        const across = back + ((front - back) * stitch) / 14,
          top = hem - 3.36 + sin(stitch * 0.67) * 0.56 - wind * 0.57 * (1 - stitch / 14) ** 5;
        dot(across, top, 0.31, 0.65, gold + "ba", stitch % 2 ? 0.64 : -0.64);
        if (long) dot(across + 0.46, top - 0.58, 0.39, 0.33, trim + "ce");
      }
    } else line(skirt, shadow + "97", 1);
  });
  weave(skirt, back, -4, front - back, hem + 6, 310);
  function sleeve(start, top, goal, base, far, projected) {
    const gap = Math.max(0.01, Math.hypot(goal - start, base - top)),
      span = Math.min(25.4, gap);
    const across = (goal - start) / gap,
      down = (base - top) / gap,
      bend = Math.sqrt(Math.max(0, 12.8 ** 2 - (span * 0.5) ** 2));
    const drawBack =
      technique === "Bow" && attack && !far
        ? smoothUnit((phase - 0.12) / 0.26) * (1 - smoothUnit((phase - 0.66) / 0.24))
        : 0;
    const [elbow, crease] =
      projected ??
      (drawBack
        ? [
            start + 12.8 * Math.cos(1.06 + drawBack * 1.94),
            top + 12.8 * Math.sin(1.06 + drawBack * 1.94),
          ]
        : [start + across * span * 0.5 - down * bend, top + down * span * 0.5 + across * bend]);
    const palm = projected ? goal : start + across * span,
      knuckle = projected ? base : top + down * span;
    at(start, top, Math.atan2(crease - top, elbow - start), () => {
      if (look?.wornCoat) {
        const padded = "M-2.7 -1Q-1.6 -5 3 -4.4Q8 -4.1 12 -3L13 2.6Q8 3.9 3 4Q-3 4.4 -2.7 -1Z";
        paint(
          padded,
          glaze(
            1,
            -4,
            3,
            4,
            "#192c35",
            far ? "#385d63" : "#65908e",
            "#396169",
            "#203943",
            "#142631",
          ),
        );
        within(padded, () => {
          for (const x of [0, 3.5, 7, 10.5]) {
            const seam = `M${x} -5l2 5 -2 5`;
            line(seam, "#152830b8", 0.76);
            at(0.52, 0, 0, () => line(seam, "#c2dfce6b", 0.32));
          }
          line(padded, "#141723", 1.25);
          line("M10 -3.8Q12 0 10.6 3.6", "#251e26", 1.47);
          line(
            "M10 -3.8Q12 0 10.6 3.6",
            glaze(10, -3, 11, 3, "#825236", "#f3da96", "#92552b"),
            0.68,
          );
        });
        scumble(brush, padded, -3, -5, 17, 10, 0.84);
        return;
      }
      const fabric =
        "M-2.4 -1.2Q-1.7 -4.2 2.7 -3.47Q6.4 -2.85 8.8 -2.9L11.9 -2.5Q15.9 -1.7 14.1 1.94Q12.9 3.61 10.3 2.73L7 3.06Q4.8 2.77 3.58 3.43Q-1.16 4.45 -2.4 1.3Z";
      paint(
        fabric,
        glaze(-1, -3, 0, 3.5, shadow, far ? shadow : cloth, far ? cloth : light, cloth, shadow),
      );
      within(fabric, () => {
        for (let fold = 0; fold < 12; fold++) {
          const along = fold * 0.97;
          const crease = `M${along} -3.5q${sin(fold) * 1.8} 1.89 ${cos(fold) * 2} ${3.1 + sin(fold) * 1.3}`;
          line(crease, shadow + "47", 0.36);
          line(crease, trim + "33", 0.09);
        }
        bloom(3, 0.3, 3.9, 2, light + "85");
        bloom(10, 2.5, 3, 1.4, shadow + "ac");
      });
      weave(fabric, -2, -4, 17, 8, 86);
      if (mail) {
        for (let ridge = 2; ridge >= 0; ridge--)
          at(1.9 * ridge, 0, 0, () => {
            const plate =
              "M-2 -3.1Q-.5 -4.47 3 -3.36Q4.1 -1.6 3.5 2.4Q1.7 4.39 -.74 3.23Q-3.6 1.06 -2 -3.1Z";
            paint(plate, glaze(0, -4, 2, 4, "#272b32", "#88918b", "#6c7879", "#474b52", "#26313c"));
            scumble(brush, plate, -3, -5, 8, 10);
            line("M2.96 -3.1Q4 -.16 3.33 2.37", ink, 0.35);
            line("M2.67 -3Q3.61 -.17 3.04 2.55", gold, 0.19);
            dot(2.4, 1.84, 0.31, 0.32, trim);
          });
      } else {
        if (linen) {
          const puff = style === 3 || style === 9 || style === 11 ? 5.1 : 4;
          const linenShape = `M-1 -2Q1 ${-puff - 2} 6 ${-puff}Q11 ${-puff + 0.5} 12 -2L11 2Q9 ${puff} 4 ${puff}Q-2 ${puff} -1 -2Z`;
          paint(
            linenShape,
            glaze(0, -puff, 3, puff, "#887161", "#dcd1ba", "#d0c1a7", "#b4a595", "#5b4642"),
          );
          within(linenShape, () => {
            for (const fold of [0, 1, 3.4, 5, 9, 10, 13])
              line(
                `M-.5 ${fold * 0.28 - 2}Q4 ${fold * 0.89 - 6.8} 11 ${fold * 0.31 - 2.2}`,
                fold % 2 ? "#fff6df9a" : "#56392955",
                0.38 + cos(fold * 3) * 0.19,
              );
            bloom(4, -2, 5, 2.8, "#fff6dbac");
            bloom(9, 2, 4, 2, "#5c443c80");
          });
          scumble(brush, linenShape, -2, -7, 16, 14, 0.86);
          line("M10 -2.85Q12 0 10 2.9", cloth, 1.47);
          line("M10 -2.85Q12 0 10 2.9", trim, 0.29);
          return;
        }
        line("M6 -2.96Q7.54 -.3 6.36 2.94", shadow, 1.24);
        for (const across of [5.69, 6.36]) line(`M${across} -2.9q1.5 2.55 .29 5.83`, trim, 0.19);
        for (let bead = 0; bead < 7; bead++)
          dot(6.19 + 0.59 * sin(bead * 0.51), bead * 0.84 - 2.53, 0.18, 0.21, gold);
      }
    });
    at(elbow, crease, Math.atan2(knuckle - crease, palm - elbow), () => {
      const length = Math.hypot(palm - elbow, knuckle - crease);
      const cuff = `M-1.4 -2.24Q1 -3.52 5 -2.6L${length} -1.47L${length} 1.48Q6 2.28 3 2.95Q-2 3.5 -1.4 -2.24Z`;
      paint(cuff, glaze(0, -3, 1, 3, shadow, cloth, far ? cloth : light, cloth, shadow));
      weave(cuff, -1, -3, 13, 6, 57);
      paint(
        `M4 -2.9Q6 -1 4.4 2.89L${length - 1} 1.68Q${length} 0 ${length - 1} -1.9Z`,
        glaze(0, -3, 0, 3, "#442720", "#995838", "#b57f55", "#633b30", "#312326"),
      );
      line("M4 -2.8Q5.4 -.1 4.5 2.7M10 -2Q11 0 10 1.9", gold, 0.28);
      line("M5.4 -1.4L9.7 .8M5.5 1L9.5 -1.4", ink + "ac", 0.34);
    });
    return [palm, knuckle];
  }
  if (farGrip) workingArm();
  at(0, 0, lean, () => {
    const waist =
      (quarter ? 8 : heavy ? 8 : 6) +
      [0.5, 0, -0.6, -0.8, 1.5, -0.6, 0.2, 1.4, 0.3, 0, -0.4, -0.3, 0, -0.9, 1.8][faceStyle];
    // When the near shoulder draws back, more of the chest comes into view.
    // Keep the waist centred over the planted leg as the ribs turn.
    const chest = walking ? swingArm * (carrying ? 0.32 : quarter ? 0.75 : 1.12) : 0;
    const dip = walking ? (39 - riseAtHip) * 0.31 : 0;
    const torso = `M${-waist} 0Q${-waist + 1} -8 ${-waist - 3 - chest} ${-20 + dip}Q-6 ${-26 + dip} -2 -26Q4 -26 ${waist + chest * 0.55} ${-21 - dip}L${waist + 2 + chest * 0.52} -16Q${waist - 1} -10 ${waist} 0Z`;
    if (!look?.wornCoat) {
      paint(torso, glaze(-waist, -23, waist, -4, cloth, cloth, shadow, cloth, shadow));
      if (!away && mantle) {
        const chemise = "M-4 -24Q.4 -21.5 4 -25L6.1 -20Q4.91 -16.2 3 -12Q.9 -18 -4 -24Z";
        paint(chemise, glaze(-2, -20, 6, -22, "#70534a", trim, "#9e765b", trim, "#735448"));
        within(chemise, () => {
          for (let pleat = 0; pleat < 10; pleat++)
            line(
              `M${pleat - 3} -24Q${pleat * 0.56 - 0.3} -19 3 -12`,
              pleat % 2 ? "#fff4cf85" : "#59372760",
              0.23,
            );
        });
        for (let button = 0; button < 4; button++) dot(3.6, -15 + button * 2.5, 0.55, 0.5, gold);
        if (mail)
          for (let plate = 0; plate < 4; plate++)
            at(0, -19 + plate * 3.1, 0, () =>
              paint(
                "M-7 0Q3 2 9 -2L8 1Q4 4 -6 3Z",
                glaze(-6, 0, 8, 0, "#394552", "#60737a", "#b3b9a7", "#544940"),
              ),
            );
      }
      within(torso, () => {
        if (away && !mantle) {
          bloom(-5, -20, 9, 6, light + "92");
          bloom(3, -22, 8, 6, "#2918259e");
          paint("M-10 -19Q-5 -14 2 -15L-6 -12Q-4 -16 -10 -19", shadow + "88");
          paint("M-8 -6Q-4 -10 5 -11Q-2 -8 -8 -6", light + "79");
          line("M-6 -22Q0 -18 7 -22M-7 -4Q-1 -5 5 -8", shadow + "ad", 1.3);
          line("M-7 -23Q0 -19 7 -23", trim + "a6", 0.78);
          if (smock) {
            for (const side of [-1, 1]) {
              const strap = `M${side * 6} -25Q${side * 1.2} -10 ${-side * 7} -2`;
              line(strap, ink, 2.8);
              line(strap, "#8e5740", 2.3);
              line(strap, "#c6996d", 0.42);
            }
            dot(0, -12, 1.14, 1.28, "#452e2a");
            dot(-0.2, -12.2, 0.72, 0.76, gold);
          } else {
            line("M0 -19Q-1 -11 0 -3", ink + "ab", 2.1);
            for (let seam = 0; seam < 7; seam++)
              line(
                `M${-1.3 - 0.4 * sin(seam * 0.5)} ${-19 + seam * 2.1}l2.6 1.9m-2.6 0l2.6 -1.9`,
                trim + "92",
                0.36,
              );
          }
          return;
        }
        if (linen) {
          paint("M-10 -26H10V-17Q6 -14 -10 -18Z", glaze(-9, -19, 8, -24, ...flax));
          for (let tuck = 0; tuck < 16; tuck++)
            line(
              `M${tuck - 8} -24q${sin(tuck) * 1.8} 3 ${tuck * 0.14 - 1} 8`,
              tuck % 2 ? "#47312a5c" : "#fff6dc94",
              0.39,
            );
          line("M-11 -18Q-1 -13 10 -17", shadow, 1.88);
          line("M-11 -18Q-1 -13 10 -17", trim, 0.46);
          if (!away)
            for (let lace = 0; lace < 4; lace++)
              line(
                `M${2 - chest * (1 - lace * 0.23)} ${-14 + lace * 2}l3 2m-3 0l3 -2`,
                trim + "c4",
                0.28,
              );
        }
        if (smock || style === 10) {
          paint(
            "M-9 -27L-5 -27L-2 -17L7 -18L6 -23H9L11 3H-8Q-2 -14 -9 -27Z",
            glaze(-5, -10, 9, -14, ...(style === 10 ? flax : leather)),
          );
          line("M-6 -23L-2 -16L9 -17", "#f5cf966e", 0.58);
          for (let stitch = 0; stitch < 11; stitch++)
            dot(stitch - 2, -15.2 - stitch * 0.11, 0.23, 0.13, "#ffe0a698");
        }
      });
      const tilt = walking ? 0.85 * swingArm : 0;
      line(`M${-waist} ${-5 + tilt}Q0 -2 ${waist} ${-5 - tilt}`, "#462c25", 3.5);
      line(
        `M${-waist} ${-6 + tilt}Q0 -3 ${waist} ${-6 - tilt}`,
        glaze(-waist, 0, waist, 0, "#5c4037", "#b48e60", "#654936", "#41282a"),
        0.63,
      );
      if (!away) {
        dot(4 + tilt * 0.52, -4 - tilt * 0.55, 1.4, 1.65, gold);
        dot(4 + tilt * 0.52, -4 - tilt * 0.55, 0.8, 1, ink);
      } else if (smock) {
        const tie = `M-1 -4Q-9 -9 -7 -5Q-6 -3 -1 -4Q3 -9 6 -6Q6 -4 -1 -4M-1 -4Q-4 1 ${-6 - wind} 5M-1 -4Q1 0 ${1 - wind * 0.5} 8`;
        line(tie, "#412a29", 2);
        line(tie, "#d1b899", 1.3);
        line(tie, "#fff1d0", 0.33);
      }
      weave(torso, -10, -25, 20, 25, 127);
    }
    const centre = (quarter ? 2.6 : waist - 1.6) + chest * 0.3;
    if (look?.wornCoat) {
      const fold = walking ? 1.25 * sin(beat - 0.65) : 0;
      const hem = away
        ? `M${-waist} -5Q${-waist - 1} 1 ${-waist - 3 + fold} 6Q0 9 ${waist + 2 + fold} 6L${waist} -5Z`
        : `M${-waist} -5Q${-waist - 1} 1 ${-waist - 3 + fold} 7Q-3 9 ${centre - 1} 7L${centre} 3L${centre + 1} 7L${waist + 2 + fold} 5L${waist} -5Z`;
      const padding = glaze(
        -waist - 2,
        -12,
        waist + 1,
        -17,
        "#1a2e39",
        "#47787a",
        "#244049",
        "#518183",
        "#1a2e39",
      );
      for (const panel of [hem, torso]) {
        paint(panel, padding);
        within(panel, () => {
          for (let y = panel === hem ? -5 : -25; y < (panel === hem ? 9 : 5); y += 4) {
            const seam = `M-15 ${y - 5}L${away ? 0 : centre} ${y + 2}L14 ${y - 5}`;
            line(seam, "#152830a8", 0.93);
            at(0, 0.58, 0, () => line(seam, "#c2dfce61", 0.38));
          }
          // Leave the waist open where the coat continues into the skirt.
          line(panel === torso ? torso.slice(0, -1) : panel, "#141723", 1.55);
        });
        weave(panel, -14, -26, 28, 36, 92);
      }
      const facing = glaze(-5, -22, 7, -8, "#95572a", "#ffecb0", "#b66a39", "#fae0a1", "#74452e");
      if (!away) {
        const collar = `M-5 -24Q-2 -19 ${centre} -16L${waist - 1} -21M${centre} -16V4`;
        line(collar, "#17222c", 2.1);
        line(collar, facing, 1.17);
        for (let y = -13; y < -5; y += 3) dot(centre, y, 0.57, 0.63, "#ffedba");
      }
      if (away) line(`M0 -23Q-0.4 -11 0 -4L${fold * 0.45} 7`, "#142631", 0.88);
      const tilt = walking ? 0.85 * swingArm : 0;
      const belt = `M${-waist} ${-5 + tilt}Q0 -2 ${waist} ${-5 - tilt}`;
      line(belt, "#231b23", 3.6);
      line(belt, "#612f1f", 2.75);
      at(0, -1, 0, () => line(belt, "#ca875f", 0.46));
      if (!away) {
        dot(centre, -3.9 - (tilt * centre) / waist, 1.9, 1.6, facing);
        dot(centre, -3.9 - (tilt * centre) / waist, 1.19, 0.93, "#432523");
      }
    }
    if (away && look?.wornCharm) line("M-6 -24Q0 -21 6 -23", "#ddb378", 0.52);
    if (away && mantle) {
      const edge = -10 - wind * 0.28,
        drop = -3;
      const panel = `M-10 -21Q-4 -28 8 -23L10 -18Q7 -9 8 ${drop - 5}Q1 ${drop + 1} ${edge} ${drop - wind * 0.6}Q-9 -6 -10 -21Z`;
      paint(panel, glaze(edge, 2, 10, -21, shadow, cloth, light, cloth, shadow));
      within(panel, () => {
        for (let fold = 0; fold < 7; fold++)
          line(
            `M${fold * 1.6 - 5} -22Q${fold * 2 - 9} -8 ${edge + fold * 4} ${drop + 3}`,
            fold % 2 ? shadow + "98" : light + "8a",
            0.82,
          );
        line(panel, shadow, 2.8);
        line(panel, trim + "b8", 0.87);
        line(
          "M-2 -18Q-1 -13 -4 -5M-3 -8Q-8 -12 -6 -15Q-2 -14 -3 -8M-2 -10Q3 -11 4 -16Q0 -16 -2 -10",
          gold,
          0.54,
        );
      });
      weave(panel, edge, -23, 11 - edge, drop + 24, 142);
    } else if (mantle) {
      const tail = -12 - wind * 0.28,
        drop = -5 - wind * 0.17;
      const cape = `M-4 -25Q-12 -24 -11 -13Q-11 -9 ${tail} ${drop}Q${tail + 5} ${drop + 3} -5 ${drop - 2}L-3 -21Z`;
      paint(cape, glaze(tail, 9, 1, -15, shadow, cloth, shadow, cloth, light, cloth));
      weave(cape, tail, -23, 13 - tail, drop + 25, 225);
      within(cape, () => {
        for (let fold = 0; fold < 16; fold++)
          line(
            `M-5 -22Q-11 -4 ${tail + fold * 1.9} ${drop + 4}`,
            fold % 3 ? "#2416303f" : "#e4c6a747",
            0.78,
          );
        line(cape, shadow, 1.7);
        line(cape, trim + "a4", 0.57);
      });
    }
    if (!look?.wornCoat && (style === 0 || style === 14)) {
      const wool = style === 0 ? flax : ["#251c24", "#482c29", "#93613e", "#bc8960", "#65402f"];
      paint(
        "M-14 -15Q-12 -29 -3 -27L7 -25L11 -18Q7 -21 3 -15Q-4 -19 -14 -15",
        glaze(-12, -15, 8, -24, ...wool),
      );
      for (let tuft = 0; tuft < 235; tuft++) {
        const left = -11 + tuft * 0.084,
          top = -23.1 + sin(tuft * 24) * 2.65 + Math.abs(left) * 0.15;
        const end = 1.9 + sin(tuft * 7) * 1.08;
        dot(left, top + 0.7, 0.44, end * 0.61, wool[1 + (tuft % 4)] + "96", -left * 0.043);
        line(
          `M${left} ${top}q${sin(tuft) * 0.4} .7 ${left * 0.095} ${end}`,
          wool[tuft % 5] + "8b",
          0.095,
        );
      }
    }
    at(
      0.65,
      -30.42,
      (mode === 14 ? -0.15 : -0.64) * lean +
        (receiving
          ? 0.32 * sin(phase * PI)
          : striking || collecting
            ? 0.26
            : walking
              ? 0.016 * trail - 0.014 * drift
              : 0),
      () => head(away, direction, wind),
    );
    if (away && [0, 3, 9, 11, 13].includes(locks)) {
      const tip = -2 - wind * 0.84,
        end = locks === 3 ? -3 : locks === 13 ? -8 : -12;
      if (locks === 11 || locks === 0) {
        for (let knot = 0; knot < 12; knot++) {
          const along = knot / 11,
            across = -1 + (tip + 1) * along ** 2,
            level = -28 + along * 16;
          at(across, level, 0.37 * (knot % 2 ? 1 : -1), () => {
            dot(0, 0, 1.7 - along * 0.55, 1.52, root);
            dot(-0.16, 0, 1.38 - along * 0.45, 1.28, glaze(-1, 0, 1, 0, dark, curl, lock));
            line("M-.82 -.64Q-.9 .34 .72 .94", ray + "8a", 0.15);
          });
        }
        line(`M${tip - 1.1} -11.8h2.2`, gold, 0.96);
      } else {
        const fall = `M-4 -32Q-6 -26 -4 -23C-2 -17 ${tip - 6} ${end - 6} ${tip - 4} ${end}Q${tip - 3} ${end - 2} ${tip + 2} ${end + 1}Q${tip + 8} ${end - 2} 4 -28Z`;
        paint(fall, glaze(-6, -18, 4, -16, root, lock, curl, dark, lock));
        within(fall, () => {
          for (let strand = 0; strand < 54; strand++) {
            const offset = strand * 0.18 - 4.8;
            const path = `M${offset} -32C${offset + 1.73} -23 ${offset - 1} -25 ${offset} -19S${tip + offset - 1} ${end - 4} ${tip + offset} ${end + 2}`;
            line(
              path,
              [root + "aa", ray + "8a", curl + "bc"][strand % 3],
              0.13 + 0.08 * sin(strand),
            );
          }
          bloom(-0.66, -23, 6, 1.44, ray + "45");
        });
      }
      return;
    }
    if (linen || style === 7) {
      const neckline = "M-6 -25Q-.4 -21.66 5 -24Q1 -17 -6 -25Z";
      paint(neckline, glaze(-4, -24, 3, -19, ...flax));
      line("M-5 -24Q.4 -20 5 -23", shadow + "9a", 0.28);
      if (!away && !smock && !look?.wornCharm && !look?.wornCoat) {
        line("M-4 -24Q-.3 -19 2 -17Q4 -19 4 -23", "#70533b", 0.44);
        line("M-4 -24Q-.3 -19 2 -17Q4 -19 4 -23", "#f2cf86", 0.17);
        dot(2, -17, 0.86, 1.16, gold);
        dot(2, -17, 0.61, 0.85, "#22504b");
        dot(1.8, -17.4, 0.22, 0.26, "#fff6d3");
      }
    } else {
      const scarf =
        "M-6.6 -24.5Q-5.34 -27 -3.7 -26.74Q-.31 -24.46 3.43 -25.02Q5.57 -24.85 5.2 -22.91Q2.4 -20.82 -1.18 -22.28Z";
      paint(scarf, glaze(-1, -26, 0, -21, shadow, cloth, light, cloth, shadow));
      within(scarf, () => {
        line("M-5.4 -26Q-2.44 -23.19 5.12 -24.1", shadow + "bf", 0.63);
        line("M-4.9 -26.34Q-.5 -23.7 4.84 -24.59", trim, 0.26);
        line("M-5.64 -25.16Q-.47 -21.64 4.92 -23.12", trim + "dc", 0.19);
      });
      if (!away)
        at(3.54, -23.5, 0.22, () => {
          dot(0, 0, 1, 1.32, shadow);
          dot(0, 0, 0.86, 1.21, glaze(-0.8, -1, 0.7, 0.93, "#876340", "#ffda88", "#ab683e"));
          dot(0, 0, 0.54, 0.83, glaze(-0.31, -0.5, 0.41, 0.48, light, shadow, cloth));
          dot(-0.25, -0.47, 0.16, 0.19, "#fff7d2");
        });
    }
    if (!away && look?.wornCharm && !look.portrait)
      at(centre, -14.5, 0, () => riverPendant(brush, walking ? 0.15 * sin(beat - 0.85) : 0));
  });
  if (stowed && away) fieldKit();
  if (drum) {
    at(drumX, drumY, -0.19 * (1 - drum.t), () => {
      brush.scale(drumSize, drumSize);
      castPart(brush, salvageParts.get("Winch drum"), 0);
    });
  } else if (carrying || (collecting && phase > 0.48)) {
    at(
      carrying ? 15 * reach : hand + 2,
      carrying ? -5 : wrist,
      carrying ? 0.03 * cos(beat) : 0.06,
      () => {
        if (cargo?.postSlot !== undefined) showPostPiece(brush, cargo.postSlot, 0, -5, 0.86);
        else if (carrying && cargo) brush.drawImage(harvestLoad(cargo), -12, -24, 24, 24);
        const basket = "M-8 -7Q0 -5.6 8 -7L6.8 1.2Q1 3.2 -6 1.6Z";
        paint(basket, glaze(-8, 0, 8, 0, "#392325", "#875031", "#c48347", "#5e382a"));
        within(basket, () => {
          for (let rib = -7; rib <= 7; rib += 2)
            line(`M${rib} -7L${rib * 0.85} 2`, "#482624", 0.65);
          for (let row = 0; row < 6; row++) {
            const level = -6.4 + row * 1.28;
            line(`M-8 ${level}q8 1.8 16 0`, "#3b222299", 0.48);
            for (let reed = -8 + (row % 2) * 2; reed < 8; reed += 4)
              line(
                `M${reed} ${level + 0.33 - reed ** 2 * 0.011}q1.35 -.22 2.9 .04`,
                reed < -3 ? "#b87b49" : "#ebba76",
                0.46,
              );
          }
        });
        line("M-8 -7Q0 -5.6 8 -7", "#5a3326", 1.64);
        line("M-8 -7.4Q0 -6 8 -7.4", "#dfab6d", 0.61);
        line("M-7 -6Q1 -15 7 -6", "#53382b", 1.26);
        line("M-7 -6Q1 -15 7 -6", "#e0b272", 0.48);
        if (carrying) {
          paint("M4 -6Q5 -9 7 -7.5L8 -5Q7 -3 5 -4Z", glaze(4, -8, 7, -4, warm, skin, shade));
          for (let finger = 0; finger < 3; finger++)
            line(
              `M${4.6 + finger} -6.7l.2 ${1.48 + finger * 0.16}`,
              finger === 0 ? warm : skin,
              0.73,
            );
        }
      },
    );
  }
  if (sewing)
    at(farX, farY, 0, () => {
      paint(
        "M-6 -1L4 -2Q9 4 8 13L1 10L-5 14Q-3 6 -6 -1Z",
        glaze(-6, 1, 8, 8, shadow, light, cloth, shadow),
      );
      line("M-5 0L4 -1M-4 11L1 8L7 11", trim, 1.1);
    });
  if (strolling) {
    passingArm(1);
    brush.restore();
    return;
  }
  if (!farGrip) workingArm();
  function workingArm() {
    const [palm, knuckle] = sleeve(
      shoulder + (farGrip ? broad : -broad) - (walking && !carrying ? swingArm * 1.55 : 0),
      upper,
      drum ? drumX - 9 * drumSize : hand * reach + (farGrip ? 6 : 0),
      drum ? drumY + 5 * drumSize : carrying ? -3 : wrist,
      false,
    );
    if (receiving) mounts.push(shift + palm, knuckle - height, angle);
    if (sewing)
      line(
        `M${farX - 3} ${farY}Q${palm + 5} ${farY + 4 * cos(beat)} ${palm} ${knuckle}`,
        "#ffe4ae",
        0.85,
      );
    const gripAngle = angle + (!attack && technique === "Briar" && look?.weapon ? 0.42 : 0);
    if (mode === 14) {
      const open = smoothUnit((phase - 0.35) / 0.45);
      at(palm, knuckle, angle * (1 - open), () => {
        paint("M-2 -1.4Q.6 -2.3 2 -.4L3 1.7Q.5 2.2 -1 1.4Z", glaze(0, -2, 0, 2, warm, skin, shade));
        for (let i = 0; i < 4; i++) {
          const x = 1.6 + open * [2.7, 3.8, 4, 3.5][i],
            y = 0.15 + i * 0.53;
          const digit = `M1 ${y - 0.4}Q${x - 0.8} ${y - 0.45} ${x} ${y + 0.16}`;
          line(digit, deep, 0.86);
          line(digit, i < 2 ? skin : shade, 0.63);
        }
        line("M-.4 .5Q.4 2.1 2 2.1", skin, 0.79);
      });
    } else
      at(palm, knuckle, gripAngle, () => {
        if (technique) {
          paintBasinArm(
            brush,
            technique,
            farX - palm,
            farY - knuckle,
            angle,
            attack ? phase : 0,
            look?.weapon,
          );
          if (technique === "Musket") {
            const support = (farX - palm) * cos(angle) + (farY - knuckle) * sin(angle);
            at(support, 0, 0, () => {
              paint(
                "M-3 .4Q-3.1 2.6 -.8 2.7Q1.8 2.4 2.7 .1L2.1 -.8L-1 -.3Z",
                glaze(-2, 2, 0, -0.4, deep, shade, skin),
              );
              for (let finger = 0; finger < 4; finger++) {
                at(finger * 1.02 - 1.4, finger === 3 ? 0.49 : 0, -0.13, () => {
                  paint(
                    "M-.6 1.3Q-.8 -.1 -.4 -1.4Q.1 -2 .46 -1.28L.46 .5Q.36 1.18 -.6 1.3",
                    glaze(-0.6, -0.9, 0.56, -0.6, shade, skin, warm, shade),
                  );
                });
              }
            });
          }
        } else if (armed) {
          const bladeGear = look?.weapon?.family === "blade" ? look.weapon : null;
          const length =
            (quarter ? 32 : heavy ? 43 : 48) *
            (bladeGear?.index === 0 ? 0.76 : bladeGear?.index === 2 ? 1.11 : 1);
          brush.save();
          if (bladeGear?.index === 2) brush.scale(1, 1.25);
          mounts.push(shift + palm, knuckle - height, angle, length);
          const blade = `M4 -2L${length - 8} -1.55L${length} 0L${length - 8} 1.5L4 2Z`;
          paint(
            blade,
            glaze(4, 0, length, 0, "#45454a", "#65767b", "#38434d", "#7b8685", "#303941"),
          );
          paint(
            `M5 -1.9L${length - 8} -1.55L${length} 0L5 -.25Z`,
            glaze(5, 0, length, 0, "#857a67", "#cac6b3", "#82969d", "#bdc5bb", "#697b85"),
          );
          line(`M6 -.4L${length - 9} -.2`, "#292c37b0", 0.44);
          scumble(brush, blade, 4, -2, length - 4, 4, 0.66);
          line(
            `M9 -1.83L14 -1.74M${length - 11} -1.57L${length - 8} -1.55L${length} 0`,
            "#e6dfc2",
            0.42,
          );
          line("M-8 0H5", bladeGear?.rare ? "#d6ab63" : "#483026", 2.6);
          paint(
            "M3 -6Q6 -5 6 -2L7 0L6 2Q6 5 3 6L4 2L3 0L4 -2Z",
            glaze(4, -6, 5, 6, "#604632", "#d4b781", "#745138", "#44302a", "#95754d"),
          );
          line("M3 -6Q5 -5 5 -3M4 -.8L5.7 0", "#ead7a3", 0.55);
          dot(-8, 0, 1.6, 1.6, "#805f43");
          dot(-8.4, -0.6, 0.72, 0.51, "#d0b78b");
          brush.restore();
        }
        if (striking) {
          line("M-4 0H11", "#4b3024", 2.7);
          line("M-4 -.5H11", "#c5864a", 1.3);
          paint("M8 -5L13 -5L14 4L8 4Z", glaze(8, 0, 14, 0, "#222b35", "#839299", "#394550"));
          line("M8 -5H13M8 3.5H14", "#e0d7bb", 1);
        }
        if (armed || striking || winching) {
          paint(
            "M-3.4 1.2Q-3 -1.6 -1.2 -2.2Q1 -2.8 2.1 -1.5L1.6 1.6Q-.2 2.6 -3.4 1.2",
            glaze(-3, 1, 1, -2, shade, skin, warm),
          );
          for (let finger = 0; finger < 4; finger++)
            at(1.57 - finger * 0.99, -1.28 + finger * 0.16, -0.16 - finger * 0.06, () => {
              const tip = 2.3 + 0.54 * sin(finger * 1.25);
              paint(
                `M-.59 .3Q-.58 -.64 .02 -.64Q.61 -.57 .59 .28L.5 ${tip - 0.32}Q.24 ${tip + 0.31} -.38 ${tip}Z`,
                glaze(0, -0.5, 0, tip, pale, warm, skin, shade),
              );
              line(`M.51 .42L.44 ${tip - 0.2}`, deep + "ac", 0.14);
            });
          line("M-2.41 -.13Q-1.02 -2.74 .89 -1.39", shade, 1.19);
          line("M-2.13 -.52Q-.94 -2.37 .89 -1.54", warm, 0.89);
        } else if (carrying) {
          paint(
            "M-2.1 -.8Q-.6 -2.2 1 -1.2L3.6 -.8Q4.7 .1 3.6 .9L.4 1.9Q-2 2 -2.1 -.8Z",
            glaze(-1, -1, 1, 2, warm, skin, shade, deep),
          );
          for (let finger = 0; finger < 4; finger++) {
            const start = 0.25 + finger * 0.92;
            const level = -1.7 + (finger - 1) ** 2 * 0.21;
            line(`M${start} .6q.65 -.41 .4 ${level}`, deep, 1.1);
            line(`M${start} .6q.65 -.41 .4 ${level}`, finger === 3 ? skin : warm, 0.79);
          }
          line("M-1.3 -.37Q-.1 -2.7 1 -2.65", skin, 1.18);
          line("M-1.3 -.66Q-.1 -2.8 1 -2.87", warm, 0.56);
        } else {
          paint(
            "M-2 1.6Q-3 -.3 -1.3 -2.4L.5 -2.5Q2.4 -2.8 2.6 -1.1L1.82 1.5Q1.58 2.55 -.45 2.21Z",
            glaze(0, -2, 0, 2, warm, skin, shade),
          );
          for (let finger = 0; finger < 3; finger++)
            line(`M${finger * 0.86 - 0.72} -.72l-.23 2.28`, shade, 0.23);
          line("M-1.8 -1.35Q.36 -3.2 1.2 -1.46", warm, 0.83);
        }
      });
  }
  brush.restore();
}
