let towLine;
function iceTowLine() {
  towLine ??= route([
    [1468, 315],
    [1431, 394],
    [1402, 469],
    [1392, 539],
  ]);
  return towLine;
}
function towHitch(unit) {
  const { member, left, base, travel, size } = unit;
  if (
    member.role !== 5 ||
    !member.load ||
    member.grip ||
    member.direction !== -1 ||
    travel <= 335 ||
    member.rescue ||
    member.transfer ||
    member.returnRoad
  )
    return null;
  const way = iceTowLine();
  const start = way.points[0][1],
    end = way.points.at(-1)[1];
  const [, trailLevel] = position(member.road, travel);
  const along = (trailLevel + member.lane - start) / (end - start);
  const [hook, level] = position(way, Math.max(0, along) * way.length);
  const belt = base - ridgeRise - 25 * size;
  const length = Math.hypot(left - hook, belt - level + 12);
  const tension =
    smoothUnit((member.road.length - travel - 14) / 28) *
    smoothUnit((end + 12 - trailLevel - member.lane) / 40) *
    smoothUnit((84 - length) / 22);
  if (!tension) return null;
  return { hook, level: level - 12, belt, tension };
}

function iceTowStand(left, base, terminal, drive, light) {
  pen.save();
  pen.translate(left, base);
  const { disc } = ironwork(pen);
  if (light) {
    pen.save();
    pen.globalAlpha *= light;
    const glow = pen.createRadialGradient(0, 0, 2, 0, 0, 43);
    glow.addColorStop(0, "#ffd59496");
    glow.addColorStop(1, "#dfae7500");
    pen.scale(1, 0.43);
    disc(0, 8, 44, 44, glow);
    pen.restore();
    for (const [offset, level, span] of [
      [-3, 6, 9],
      [2, 9, 5],
      [-2, 12, 7],
      [1, 16, 2],
    ]) {
      pen.save();
      pen.globalAlpha *= light;
      disc(offset, level, span, 0.75, "#ffdf9a98");
      pen.restore();
    }
  }
  const stand = casting(terminal ? "tow house" : "tow guide", (ctx, dab, noise) => {
    const pull = rake(ctx, noise);
    const span = terminal ? 19 : 11;
    pull(-span, 0, span + 28, 8, 8, "#26394e52");
    pull(-span - 4, -2, span + 6, -1, 10, "#485464");
    pull(-span - 4, -6, span + 4, -6, 7, "#94a5b4");
    pull(-span - 3, -8, span, -7, 4, "#e1ecf1");
    for (const side of [-1, 1]) {
      const foot = side * (span - 3);
      pull(foot, -4, side * 2, -30, 7, "#463b39");
      pull(foot - 1, -6, side * 2 - 1, -29, 3, "#927456");
      if (!terminal) continue;
      pull(foot, -4, foot + side, -38, 7, "#443637");
      pull(foot - 1, -9, foot - 1, -35, 4, "#986241");
      pull(foot - 2, -13, foot - 2, -28, 1.6, "#cea571");
      pull(foot, -20, side * 4, -36, 4, "#685345");
    }
    if (terminal) {
      dab("M-20 -33L-5 -51 21 -38 17 -32Z", "#4e3931");
      for (let i = 0; i < 4; i++)
        pull(
          -16 + i * 4,
          -35 - i * 4,
          19 - i * 6,
          -36 - i * 3,
          5,
          ["#3f3436", "#885438", "#a36d48", "#69544b"][i],
        );
      for (const [x, y] of [
        [-26, -33],
        [25, -37],
      ]) {
        pull(-5, -51, x, y, 7, "#36333a");
        pull(-5, -54, x, y - 3, 6, "#a4b8c6");
        pull(-4, -56, x - 1, y - 5, 3, "#eef6fa");
      }
      for (const x of [-18, -15, 11, 16]) pull(x, -34, x - 1, -28 + noise() * 4, 1.5, "#c1d9e3");
    } else {
      pull(0, -5, 0, -36, 8, "#483b36");
      pull(-2, -7, -2, -34, 3, "#997657");
      pull(-8, -33, 8, -34, 4, "#ccdae0");
    }
    pull(-span - 7, 1, -2, 0, 4, "#b6c7d2");
    pull(4, -1, span + 6, 1, 3, "#dce5eb");
  });
  pen.drawImage(stand, -64, -64, 128, 128);
  if (terminal) bearing(pen, 0, -18.5, 14, drive * 0.39, 7);
  else for (const height of [12, 25]) bearing(pen, 0, -height, 5.5, drive * 0.95);
  pen.restore();
}
let millPlate;
function winterFoundations() {
  const board = new OffscreenCanvas(600, 560),
    brush = board.getContext("2d");
  brush.scale(2, 2);
  brush.translate(120, 205);
  let seed = 1183;
  function scatter() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function fill(path, tone) {
    brush.fillStyle = tone;
    brush.fill(new Path2D(path));
  }
  function stroke(path, tone, width) {
    brush.strokeStyle = tone;
    brush.lineWidth = width;
    brush.stroke(new Path2D(path));
  }
  function dab(left, top, wide, high, tone, tilt = 0) {
    brush.beginPath();
    brush.ellipse(left, top, wide, high, tilt, 0, 6.284);
    brush.fillStyle = tone;
    brush.fill();
  }
  const shade = brush.createRadialGradient(21, 1, 8, 21, 1, 132);
  shade.addColorStop(0, "#142136ce");
  shade.addColorStop(0.56, "#2f415e91");
  shade.addColorStop(1, "#56688400");
  brush.save();
  brush.scale(1, 0.35);
  dab(21, 1, 137, 124, shade);
  brush.restore();
  fill("M-74 -17H46L87 -38V-6L46 17H-74Z", "#242534");
  for (let row = 0; row < 4; row++)
    for (let slot = -1; slot < 10; slot++) {
      const left = Math.max(-74, -74 + slot * 17 + (row % 2) * 8),
        end = Math.min(86, -58 + slot * 17 + (row % 2) * 8);
      if (end <= left) continue;
      const top = 15 - row * 7 - Math.max(0, left - 44) * 0.54,
        far = top - Math.max(0, end - Math.max(44, left)) * 0.54;
      fill(
        `M${left} ${top}L${end} ${far}v-6l-3 -1L${left + 1} ${top - 6}Z`,
        ["#666272", "#484655", "#766b6b", "#524f5a"][Math.floor(scatter() * 4)],
      );
      stroke(`M${left + 1} ${top - 6}L${end - 1} ${far - 6}`, "#bab2a4aa", 0.85);
    }
  fill("M-67 -81H44L80 -109V-21L44 0H-67Z", "#352633");
  for (let row = 0; row < 11; row++) {
    const top = -row * 7.4;
    fill(`M-66 ${top}H44v-7H-66Z`, ["#815243", "#8f5d4c", "#67433e"][row % 3]);
    for (let grain = 0; grain < 14; grain++)
      dab(
        scatter() * 104 - 60,
        top - 6 * scatter(),
        scatter() * 11,
        0.55,
        grain % 2 ? "#e5b58444" : "#35243866",
      );
    stroke(`M44 ${top}l35 -21`, "#ab756379", 1.2);
  }
  for (const left of [-65, -29, 40, 74]) {
    const top = left === 74 ? -21 : 0;
    stroke(`M${left} ${top}v-79`, "#2e2130", 7);
    stroke(`M${left - 2} ${top}v-79`, "#bb865c", 1.3);
  }
  for (const left of [-48, 58]) {
    brush.save();
    brush.translate(left, left < 0 ? -35 : -49);
    const glow = brush.createRadialGradient(0, 0, 0, 0, 0, 41);
    glow.addColorStop(0, "#ffb64bba");
    glow.addColorStop(1, "#e9833000");
    dab(0, 0, 41, 41, glow);
    fill("M-11 17V-8Q-11 -16 0 -23Q11 -16 11 -8V17Z", "#30222a");
    fill("M-8 14V-8Q-8 -13 0 -19Q8 -13 8 -8V14Z", "#ffce79");
    stroke("M0 -20V16M-8 -6H8M-9 5H9", "#65391e", 2);
    stroke("M-13 16H12", "#eaeded", 2.5);
    brush.restore();
  }
  fill("M-82 -69L-22 -139L23 -155L93 -99L45 -69Z", "#272638");
  // The ridge recedes towards the river. Keep the gable in timber and let
  // the thaw expose the slates beneath the lee side of the roof.
  const gable = "M-79 -72Q-44 -97 -22 -138Q4 -96 47 -72Z";
  fill(gable, "#422e33");
  brush.save();
  brush.clip(new Path2D(gable));
  for (let x = -79; x < 47; x += 5 + scatter() * 4) {
    stroke(`M${x} -73v-60`, scatter() < 0.5 ? "#855548" : "#65433e", 5.6);
    stroke(`M${x - 2} -75v-54`, "#daa67287", 0.8);
  }
  stroke("M-64 -76L-23 -121L27 -76M-23 -120V-74M-52 -89H12", "#34242d", 4);
  brush.restore();
  const roof = "M-23 -139L23 -156Q50 -117 94 -100L45 -74Q4 -96 -23 -139Z";
  fill(roof, "#354354");
  brush.save();
  brush.clip(new Path2D(roof));
  for (let n = 0; n < 1800; n++) {
    const x = scatter() * 122 - 26,
      y = scatter() * 86 - 157;
    const drift =
      Math.sin(x * 0.12 + y * 0.17) + Math.cos(y * 0.22) + 0.67 * Math.sin(x * 0.47 - y * 0.26);
    dab(
      x,
      y,
      1 + scatter() * 5,
      0.4 + scatter() * 2.1,
      drift > 0.65 ? "#cfdae3a3" : drift > -0.1 ? "#879aac88" : "#19253669",
      -0.39,
    );
  }
  for (let row = 0; row < 12; row++) {
    const t = row / 12;
    const x = -22 + 52 * t + 16 * t * t,
      y = -139 + 84 * t - 20 * t * t;
    stroke(`M${x} ${y}l52 ${-19 - 8 * t}`, "#17253683", 1);
    for (let p = scatter() * 8; p < 48; p += 7 + scatter() * 6)
      dab(x + p, y - p * (0.37 + 0.14 * t) - 0.9, 2.8 + scatter() * 3, 0.75, "#e1ebf08c", -0.4);
  }
  brush.restore();
  stroke("M-83 -74Q-48 -97 -23 -139Q6 -94 46 -75L94 -100", "#251c29", 6);
  stroke("M-83 -74Q-48 -97 -23 -139Q6 -94 46 -75L94 -100", "#aa7553", 2.2);
  fill(
    "M-86 -75Q-48 -100 -24 -143L24 -159Q53 -119 95 -102L86 -101Q49 -116 22 -148L-15 -136Q12 -97 48 -77Q12 -93 -23 -134Q-50 -92 -86 -75Z",
    "#e2eaf0",
  );
  const halo = brush.createRadialGradient(-22, -96, 4, -22, -96, 24);
  halo.addColorStop(0, "#ffac45a8");
  halo.addColorStop(1, "#d97c2900");
  dab(-22, -96, 24, 24, halo);
  for (const [r, tone] of [
    [12, "#352531"],
    [10.5, "#be8556"],
    [9, "#422633"],
    [7.5, "#ffc579"],
  ])
    dab(-22, -96, r, r, tone);
  stroke("M-22 -104V-88M-30 -96H-14M-27 -101L-17 -91M-27 -91L-17 -101", "#763e24", 1.15);
  dab(-22, -96, 2.8, 2.8, "#ffe6aa");
  stroke("M-35 -82L-31 -84H-13L-9 -82", "#463042", 3);
  stroke("M-35 -84L-30 -86H-14L-9 -85", "#cedbe2", 1.6);
  for (let n = 0; n < 600; n++) {
    const x = scatter() * 111 - 67,
      y = -3 - scatter() * 66;
    if (x < -35 && y > -59) continue;
    dab(x, y, 0.7 + scatter() * 3, 0.3 + scatter() * 0.55, n % 2 ? "#e8c79b38" : "#241c2b42");
  }
  for (let mark = 0; mark < 520; mark++) {
    const left = scatter() * 172 - 82,
      top = left < 45 ? -73 : -73 - (left - 45) * 0.53;
    dab(
      left,
      top + scatter() * 4 - 5,
      scatter() * 4,
      0.4 + scatter(),
      mark % 3 ? "#edf3f5aa" : "#adc3d099",
    );
    if (mark % 11 === 0) fill(`M${left} ${top}l1 ${3 + scatter() * 12}l1 -14Z`, "#d7ecf1b3");
  }
  for (let mark = 0; mark < 670; mark++) {
    const left = scatter() * 217 - 90,
      top = 16 - Math.max(0, left - 39) * 0.45 + Math.sin(left * 0.13) * 2 + scatter() * 14;
    dab(
      left,
      top,
      scatter() * 7,
      scatter() * 2.3,
      ["#9eb1c6ab", "#d3dee691", "#edf3f7b5", "#7086a081"][mark % 4],
      -0.13,
    );
  }
  for (let tuft = 0; tuft < 42; tuft++) {
    const left = 53 + scatter() * 62,
      top = 25 - (left - 39) * 0.42;
    stroke(
      `M${left} ${top}q-1 -7 ${scatter() * 15 - 8} ${-scatter() * 19}`,
      tuft % 2 ? "#876649" : "#b38a53",
      1,
    );
  }
  return board.transferToImageBitmap();
}
let belfryPlate;
function mereBelfry() {
  const board = new OffscreenCanvas(600, 560);
  const brush = board.getContext("2d");
  brush.scale(2, 2);
  brush.translate(120, 205);
  const { path, rod, disc, wash } = ironwork(brush);
  const ice = "#c4d6e2",
    dark = "#131a2c",
    slate = "#3b4258";
  const stone = wash(-70, -60, 54, -36, "#68758a", "#444a61", "#29283a");
  brush.save();
  brush.scale(1, 0.23);
  const grounding = brush.createRadialGradient(11, 20, 48, 11, 20, 123);
  grounding.addColorStop(0, "#101324e7");
  grounding.addColorStop(1, "#10132400");
  disc(11, 20, 123, 123, grounding);
  brush.restore();
  function wall(shape, pigment) {
    path(shape, pigment);
    brush.save();
    brush.clip(new Path2D(shape));
    for (let row = 0; row < 26; row++) {
      const top = 17 - row * 8;
      rod(-90, top, 110, top, 0.85, "#14132972");
      for (let left = -95 + ((row * 13) % 23); left < 108; left += 19 + ((row + left + 100) % 9)) {
        rod(left, top, left, top - 8, 0.9, "#15152783");
        rod(left + 1, top - 7, left + 12, top - 7, 0.8, "#c3dae435");
      }
    }
    brush.restore();
    scumble(brush, shape, -85, -188, 195, 210, 1.1);
  }
  wall("M45 10L94 -12V-83L79 -77V-154L45 -172Z", wash(40, -140, 62, -8, slate, dark));
  wall(
    "M-66 11V-66H-47V-112L-35 -115V-159L-25 -159V-169H-13V-161H6V-175H23V-167L47 -173V11Z",
    stone,
  );
  for (const [left, top] of [
    [-35, -159],
    [-25, -169],
    [-13, -161],
    [6, -175],
    [23, -167],
    [-67, -66],
  ])
    rod(left, top, left + 12, top - 1, 3, ice);
  const arch = "M-21 -86V-119Q-21 -135 4 -151Q29 -135 29 -119V-86Z";
  path(arch, dark, 10);
  path(arch, "#8591a2", 7);
  path(arch, slate, 4);
  path(arch, wash(0, -144, 0, -84, "#0e1322", "#343551", "#aa7354"));
  rod(-21, -123, 28, -123, 6, "#31242a");
  rod(-20, -125, 28, -125, 1.5, "#987860");
  path("M-14 -124L3 -134L21 -124M3 -135V-119", dark, 3);
  path("M-20 -122Q-18 -135 4 -149Q24 -137 28 -122", "#b0c0cd", 1.4);
  path("M-25 -85V-108L-20 -113V-86M34 -85V-111L28 -116V-86", slate);
  for (const left of [-17, 23]) rod(left, -122, left, -86, 1.4, "#362632");
  for (const [left, top] of [
    [-39, -115],
    [-31, -155],
    [35, -165],
    [41, -92],
  ]) {
    rod(left, top, left, top + 14, 3, "#2f3346");
    rod(left - 1, top, left - 1, top + 12, 1, "#99adc3");
    disc(left, top, 3, 2, ice);
  }
  rod(-46, -84, 49, -84, 7, dark);
  rod(-48, -87, 50, -87, 3, ice);
  rod(50, -87, 80, -101, 2, "#8a9eb9");
  for (const left of [56, 71]) {
    path(`M${left} -104v-27l5 -14 4 10v27Z`, dark);
    rod(left, -105, left, -130, 1.5, "#67728a");
  }
  path("M-40 5V-28Q-40 -59 0 -76Q40 -59 40 -28V5Z", dark);
  for (const left of [-53, 47]) {
    wall(`M${left - 8} 10v-26l5 -8v-39l4 -7v-37h9v37l4 6v41l5 8v25Z`, stone);
    for (const [top, width] of [
      [-107, 6],
      [-68, 10],
      [-20, 13],
      [9, 16],
    ])
      rod(left + 4 - width, top, left + 4 + width, top - 1, 2.4, ice);
  }
  for (const level of [-74, -68, -62]) rod(-34, level, 32, level, 4, "#30252c");
  for (const left of [-33, 32]) {
    rod(left, -78, left, 8, 6, "#211e2c");
    rod(left - 2, -77, left - 2, 5, 1.4, "#896b56");
    rod(left, -42, 0, -21, 6, "#5a3b31");
  }
  for (const left of [-33, -28, -23, 29, 32, 38, 43, 47]) {
    const end = -85 + ((left * left) % 21);
    path(`M${left} -86l3 0L${left + 1} ${end}Z`, "#a9cadcaf");
  }
  for (const [left, base] of [
    [-71, 13],
    [-54, 15],
    [47, 14],
    [70, 9],
    [84, 3],
  ]) {
    path(`M${left - 11} ${base}l8 -8 10 3 9 6Z`, slate);
    rod(left - 5, base - 6, left + 6, base - 5, 3, ice);
  }
  let salt = 831;
  const random = () => {
    salt = (salt * 16807) % 2147483647;
    return salt / 2147483647;
  };
  for (let flake = 0; flake < 420; flake++) {
    const left = random() * 187 - 82;
    const top = 18 + random() * 9 - Math.max(0, left - 44) * 0.46;
    if (left < -39 || left > 39 || flake % 5 === 0)
      disc(
        left,
        top,
        1 + random() * 6,
        random() * 2,
        ["#becfe6ac", "#717e98ac", "#27304498", "#8d9dab"][flake % 4],
      );
  }
  for (let stem = 0; stem < 37; stem++) {
    const left = 72 + random() * 27,
      top = 1 + random() * 6 - (left - 72) * 0.36;
    const tip = left + random() * 14 - 5,
      high = top - random() * 28 - 7;
    rod(left, top, tip, high, 1.3, "#292637");
    if (stem % 3 === 0) rod(tip, high, tip - 1, high - 6, 2.6, "#523e40");
  }
  return board.transferToImageBitmap();
}
const votiveStones = [];
function carvedVotive(index, height) {
  const board = new OffscreenCanvas(180, 156);
  const brush = board.getContext("2d");
  brush.scale(2, 2);
  brush.translate(45, 65);
  const { path, rod, disc, wash } = ironwork(brush);
  const slate = wash(-18, -20, 12, 0, "#778797", "#4d5369", "#303245", "#222638");
  const ice = "#c3d6e2";
  const dark = "#202338";
  function masonry(shape) {
    path(shape, dark, 2);
    path(shape, slate);
    scumble(brush, shape, -42, -60, 84, 65, 1.45);
  }
  disc(-1, 2, 28, 4, "#16233b66");
  if (index === 0) {
    masonry("M-29 1V-9L-22 -12V-20H-10V-31L5 -39L10 -35V-14L20 -11V-5L29 -4V0Z");
    path("M-29 -9L-21 -13V-20L-10 -21V-18L-19 -17L-20 -10Z", ice);
    path("M-10 -31L5 -40L11 -35L4 -37Z", ice);
    path("M-19 -2V-11L-15 -15L-12 -11V-3M12 -2V-8L15 -11L18 -8V-2", dark);
    rod(-8, -15, 8, -15, 1.4, "#b7a17e");
  } else if (index === 1) {
    masonry("M-15 0L-12 -9V-22L-9 -24L-8 -39L0 -52L8 -39L9 -21L12 -16V0Z");
    path("M-9 -37L0 -53L8 -39L0 -48L-6 -36L-7 -23L-10 -20Z", ice);
    path("M-7 -1L-6 -20L-2 -23V-2M4 -1V-20L8 -16V-3", dark);
    rod(-10, -24, 10, -24, 2, "#acb7c1");
    rod(0, -51, 0, -58, 1.7, dark);
    disc(0, -57, 2, 2, "#c5b293");
    path("M11 -2Q13 -15 23 -17L16 -10L15 -2M-11 -4L-21 -21L-17 -11L-26 -17L-14 0", "#3a3540");
  } else {
    masonry("M-24 0L-21 -7H-14L-12 -16L0 -23L14 -17L18 -6L27 -5V1Z");
    path("M-24 -4L-21 -8H-15L-12 -17L0 -24L13 -18L-1 -21L-10 -14L-12 -5Z", ice);
    rod(14, -4, 24, -4, 1.5, ice);
  }
  brush.translate(0, -height);
  path("M-5 1V-4Q-4 -8 0 -10Q5 -7 5 -4V1Z", dark);
  path("M-6 0V-5Q-5 -9 0 -11Q6 -7 6 -4", "#95a8b8", 1.2);
  rod(-6, 1, 6, 1, 1.6, "#988771");
  brush.translate(0, height);
  path("M-27 0L-19 -2L-15 0L-4 -1L4 2L18 -1L26 1L10 3L-12 2Z", "#8ea8ba");
  rod(-23, 2, -12, 2, 1.3, ice);
  rod(8, 3, 18, 1, 1, ice);
  return board.transferToImageBitmap();
}
function mereLights(age, clock) {
  const { path, rod, disc } = ironwork(pen);
  for (const [index, [left, base, height]] of [
    [569, 317, 19],
    [725, 422, 27],
    [828, 458, 7],
  ].entries()) {
    const light = smoothUnit((age - 4 - index * 3.75) / 2.5);
    pen.save();
    pen.translate(left, base);
    votiveStones[index] ??= carvedVotive(index, height);
    pen.drawImage(votiveStones[index], -45, -65, 90, 78);
    pen.translate(0, -height);
    if (light) {
      pen.globalAlpha = light;
      const glow = pen.createRadialGradient(0, -2, 1, 0, -2, 32);
      glow.addColorStop(0, "#f5f9d9d4");
      glow.addColorStop(0.29, "#94d6d953");
      glow.addColorStop(1, "#7ebfc600");
      disc(0, -2, 32, 32, glow);
      path("M-3 0Q-4 -5 0 -7Q4 -5 3 0Z", "#fffbe2");
      pen.translate(0, height);
      for (let stroke = 0; stroke < 12; stroke++) {
        const drift = Math.sin(stroke * 7 + index + clock * 0.09) * 2;
        const level = stroke * 2.6 + 3;
        const width = 1 + Math.sin(stroke * 4.1 + index) * 1.7 + stroke * 0.34;
        pen.globalAlpha = light * (0.63 - stroke * 0.045);
        rod(drift - width, level, drift + width, level - 0.4, 1.7, "#ccfff0");
      }
    }
    pen.restore();
  }
}
function ringMereBell(age, power) {
  const { path, rod, disc, wash } = ironwork(pen);
  const time = Math.max(0, age);
  const swing = Math.sin(time * 0.38) * smoothUnit(time / 3) * Math.exp(-time / 21);
  const dark = "#181727";
  const bronze = wash(-15, 0, 15, 0, "#332731", "#c49a6c", "#66948c", "#27444b", dark);
  pen.save();
  pen.translate(4, -123);
  pen.rotate(swing * 0.84);
  path("M-16 25C-7 18 -15 3 0 3C15 3 7 18 16 25Z", bronze);
  path("M-14 22Q0 24 14 22M-9 10Q0 12 9 10", "#c6b28b", 1.1);
  disc(0, 26, 16, 3.3, "#cd9b67");
  disc(0, 26, 15, 2.2, dark);
  const clapper = Math.sin(time * 0.38 - 1) * smoothUnit(time / 3) * Math.exp(-time / 19) * 10;
  rod(0, 26, clapper, 30, 2, dark);
  disc(clapper, 30, 3, 3.7, "#aa7549");
  disc(clapper - 1, 29, 1, 1, "#f2bb84");
  pen.restore();
  const lift = 29 * smoothUnit(time / 9);
  for (const side of [-1, 1]) {
    const left = 20 * side;
    const top = -58 + (side < 0 ? lift : 29 - lift);
    rod(left, -79, left, top, 2, "#b29975");
    path(`M${left - 5} ${top}l5 -6 5 6v23l-5 3 -5 -3Z`, dark);
    rod(left - 2, top, left - 2, top + 21, 3, "#766351");
    rod(left - 5, top + 3, left + 5, top + 3, 2, "#d1a16b");
    rod(left - 5, top + 18, left + 5, top + 18, 2, "#96744f");
  }
  const glow = pen.createRadialGradient(0, -20, 2, 0, -20, 40);
  glow.addColorStop(0, "#bdffe7b0");
  glow.addColorStop(1, "#79d0d500");
  pen.save();
  pen.globalAlpha = power;
  disc(0, -20, 40, 40, glow);
  pen.restore();
  rod(0, -69, 0, -22, 3, "#98755a");
  disc(0, -21, 10, 10, dark);
  disc(0, -21, 7, 7, "#917455");
  disc(0, -21, 4, 4, power ? "#cefff3" : "#394351");
}
function snowMill(mill, clock, travel = false, terrain = terrainIndex()) {
  pen.save();
  if (terrain !== 3) pen.translate(0, ridgeRise);
  drawSnowMill(mill, clock, travel, terrain);
  pen.restore();
}
function drawSnowMill(mill, clock, travel, terrain) {
  const age = clock - (mill.started ?? Infinity),
    power = smoothUnit(age / 12);
  const drive = Math.max(0, age - 6) * power;
  const shape = (path, tone) => {
    pen.fillStyle = tone;
    pen.fill(new Path2D(path));
  };
  function lamp(left, base, amount) {
    const housing = casting("tow lamp", (ctx, dab, noise) => {
      const pull = rake(ctx, noise);
      pull(0, 2, -1, -26, 5, "#453a36");
      pull(-1, 1, -2, -22, 2, "#a4865a");
      dab("M-6 -30L5 -31 6 -22 3 -16 -5 -17Z", "#393a40");
      pull(-1, -29, 0, -18, 7, "#778a89");
      pull(-3, -28, -2, -22, 2, "#c7ccc0");
      pull(-9, -31, 8, -32, 5, "#594438");
      pull(-8, -34, 6, -35, 3, "#ddeaf0");
    });
    pen.drawImage(housing, left - 64, base - 64, 128, 128);
    if (amount) {
      pen.save();
      pen.globalAlpha = amount;
      const light = pen.createRadialGradient(left, base - 24, 0, left, base - 24, 38);
      light.addColorStop(0, "#fffac0");
      light.addColorStop(0.27, "#ffb83696");
      light.addColorStop(1, "#ff892400");
      ellipse(left, base - 24, 38, 38, light);
      ellipse(left, base - 24, 4, 7, "#fffcd7");
      pen.restore();
    }
  }
  if (terrain === 3) mereLights(age, clock);
  else {
    const way = iceTowLine();
    for (const [index, [left, base]] of way.points.entries()) {
      for (const height of [12, 25]) {
        if (index) {
          const [last, level] = way.points[index - 1];
          strut(pen, last, level - height, left, base - height, 2.4);
        }
      }
    }
    for (let at = (drive * 5.2) % 38; at < way.length; at += 38) {
      const [left, base] = position(way, at);
      strut(pen, left, base - 13, left + 1, base - 5, 4, "oak");
      bearing(pen, left, base - 12, 2.5);
    }
    for (const [index, [left, base]] of way.points.entries()) {
      const terminal = index === 0 || index === way.points.length - 1;
      const light = smoothUnit((age - index * 4) / 7);
      iceTowStand(left, base, terminal, drive, light);
      lamp(left, base - (terminal ? 47 : 31), light);
    }
    if (power && !travel)
      for (const unit of visible) {
        const hitch = towHitch(unit);
        if (!hitch) continue;
        const { hook, level, belt, tension } = hitch;
        pen.save();
        pen.globalAlpha = power * tension;
        const { member, travel } = unit;
        for (
          let step = Math.ceil(travel / 13);
          step * 13 < Math.min(member.road.length, travel + 86);
          step++
        ) {
          const [across, foot] = shorePoint(member, step * 13);
          const offset = step % 2 ? 3 : -3;
          pen.globalAlpha = power * tension * (1 - smoothUnit((step * 13 - travel) / 86));
          line(across + offset, foot, across + offset + 1.6, foot - 4, "#22405777", 3.4);
          line(across + offset + 1, foot, across + offset + 2.6, foot - 4, "#e3f5ffac", 1.4);
        }
        pen.globalAlpha = power * tension;
        const middle = (hook + unit.left) / 2,
          sag = (level + belt) / 2 + 2 + 4.5 * (1 - tension);
        strut(pen, hook, level, middle, sag, 3, "oak");
        strut(pen, middle, sag, unit.left, belt, 3, "oak");
        bearing(pen, hook, level, 4);
        pen.restore();
      }
  }
  pen.save();
  const west = terrain === 3 && (travel || trails(town) === lakeTrails);
  pen.translate(west ? 285 : 1695, west ? 627 : 739);
  if (terrain === 3) {
    belfryPlate ??= mereBelfry();
    pen.drawImage(belfryPlate, -120, -205, 300, 280);
    ringMereBell(age, power);
  } else {
    millPlate ??= winterFoundations();
    pen.drawImage(millPlate, -120, -205, 300, 280);
    strut(pen, -18, -132, -18, -167, 4, "oak");
    bearing(pen, -18, -167, 4);
    shape("M-17 -164 Q0 -169 21 -158 L9 -156 L15 -149 Q-2 -159 -17 -153Z", "#933143");
    lamp(-62, -3, power);
    pen.save();
    pen.translate(0, -21);
    pen.scale(1.25, 1.25);
    const turn = drive * 0.085;
    pen.save();
    pen.translate(6, -2);
    millWheel(pen, turn);
    pen.restore();
    millWheel(pen, turn);
    if (power) {
      pen.globalAlpha *= power;
      const heat = pen.createRadialGradient(0, 0, 1, 0, 0, 14);
      heat.addColorStop(0, "#fff6bc");
      heat.addColorStop(0.35, "#ffb64bce");
      heat.addColorStop(1, "#fc893000");
      ellipse(0, 0, 14, 14, heat);
    }
    pen.restore();
    if (town.capstan) {
      const { disc } = ironwork(pen);
      const sill = casting("tow sill", (ctx, _dab, noise) => {
        const pull = rake(ctx, noise);
        pull(-40, 14, 36, 13, 15, "#3d3940");
        pull(-36, 9, 33, 8, 9, "#899292");
        pull(-35, 6, 15, 5, 4, "#dce2dc");
        pull(-46, 21, 46, 18, 7, "#a2b2c0");
        pull(-41, 19, 9, 16, 4, "#e1ebef");
      });
      pen.drawImage(sill, -94, -64, 128, 128);
      for (const y of [0, 6]) strut(pen, -40, y - 10, -4, y - 24, 4);
      disc(-38, 8, 22, 4, "#241e28aa");
      pen.save();
      pen.translate(-38, -8);
      castPart(pen, salvageParts.get("Capstan"), 0.5 + drive * 0.27);
      pen.restore();
    }
  }
  pen.restore();
  if (west) {
    for (const lane of [-14, 14]) {
      const worker = !travel && town.crew.find((m) => m.role === 6 && m.lane === lane);
      const wheel = 366,
        base = 632 + lane;
      strut(pen, wheel, base, wheel, base - 34, 6, "oak");
      bearing(pen, wheel, base - 33, 11, ((worker?.turns || 0) * Math.PI) / 9, 5);
    }
    return;
  }
  for (const lane of [-14, 14]) {
    const member = travel
      ? null
      : town.crew.find((person) => person.role === 6 && person.lane === lane);
    const [left, base] = member ? shorePoint(member, member.road.length) : [1599, 744 + lane],
      wheel = left + 15;
    const angle =
      (((member?.turns || 0) + (member?.winding ? clock - town.tick - 1 : 0)) * Math.PI) / 9;
    strut(pen, wheel, base - 33, 1695, 718, 2.5);
    strut(pen, wheel, base, wheel, base - 34, 6, "oak");
    bearing(pen, wheel, base - 33, 11, angle, 5);
  }
}
