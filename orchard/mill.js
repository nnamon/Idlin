let towLine;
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
  fill("M-21 -138L23 -155Q49 -115 93 -99L45 -76Z", "#405164");
  for (let row = 0; row < 13; row++) {
    const level = -77 - row * 4.75;
    for (let slot = 0; slot < 14; slot++) {
      const left = -76 + row * 4.4 + (slot * (116 - row * 8)) / 14;
      dab(
        left,
        level,
        6 - row * 0.26,
        3.5,
        ["#8192a1", "#b3c4cd", "#899eae", "#dce3e4"][Math.floor(scatter() * 4)],
        -0.09,
      );
    }
  }
  fill(
    "M-85 -74Q-48 -98 -23 -140L25 -156Q49 -118 95 -100L86 -99Q47 -111 21 -144L-17 -129Q-31 -99 -65 -80Q-5 -86 45 -79L46 -72Z",
    "#e6eef2",
  );
  fill("M-33 -78L-8 -114L13 -121L39 -91L20 -78Z", "#352e37");
  fill("M-29 -78L-8 -108L14 -78Z", "#814e3b");
  stroke("M-35 -78L-9 -114L14 -122L41 -92M-9 -114L21 -78", "#faf8ef", 4);
  dab(-8, -89, 7, 8, "#372932");
  dab(-8, -89, 5, 6, "#ffce75");
  stroke("M-8 -95V-83M-14 -89H-2", "#553025", 1.5);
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
function snowMill(mill, clock, travel = false) {
  const age = clock - (mill.started ?? Infinity),
    power = smoothUnit(age / 12);
  const drive = Math.max(0, age - 6) * power;
  const shape = (path, tone) => {
    pen.fillStyle = tone;
    pen.fill(new Path2D(path));
  };
  function lamp(left, base, amount) {
    line(left, base, left, base - 23, "#212830", 5);
    line(left - 1, base, left - 1, base - 23, "#c28c59", 1);
    ellipse(left, base - 24, 6, 10, "#212930");
    ellipse(left, base - 24, 4, 7, "#749199");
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
    line(left - 7, base - 32, left + 7, base - 32, "#45302c", 4);
    line(left - 6, base - 34, left + 5, base - 34, "#fffafa", 2);
  }
  towLine ??= route([
    [1525, 242],
    [1441, 259],
    [1358, 294],
    [1294, 326],
  ]);
  const way = towLine;
  for (const [index, [left, base]] of way.points.entries()) {
    ellipse(left + 5, base + 1, 12, 3, "#21334455");
    line(left, base, left, base - 30, "#333038", 7);
    line(left - 2, base, left - 2, base - 29, "#bb8b58", 2);
    for (const height of [12, 25]) {
      if (index) {
        const [last, level] = way.points[index - 1];
        line(last, level - height, left, base - height, "#3c3130", 2);
      }
      ellipse(left, base - height, 5, 5, "#312c31");
      ellipse(left, base - height, 3, 3, "#cd9561");
    }
    lamp(left, base - 27, smoothUnit((age - index * 4) / 7));
  }
  for (let at = (drive * 5.2) % 38; at < way.length; at += 38) {
    const [left, base] = position(way, at);
    line(left, base - 13, left, base - 6, "#672738", 4);
    line(left, base - 13, left, base - 10, "#d7a25e", 3);
  }
  if (power && !travel)
    for (const { member, left, base, size, travel: along } of visible) {
      if (
        member.role !== 5 ||
        !member.load ||
        member.grip ||
        member.direction !== -1 ||
        along <= 335 ||
        member.rescue
      )
        continue;
      const part = (member.road.length - along) / (member.road.length - 335);
      const [hook, floor] = position(way, Math.min(way.length, part * way.length + 72));
      const belt = base - 25 * size;
      pen.save();
      pen.globalAlpha = power * smoothUnit(part * 10) * smoothUnit((1 - part) * 12);
      line(hook, floor - 12, left, belt, "#322633", 4);
      line(hook, floor - 13, left, belt - 1, "#ecae5b", 1.6);
      ellipse(hook, floor - 12, 5, 5, "#3c2830");
      ellipse(hook, floor - 12, 3, 3, "#ffd47a");
      pen.restore();
    }
  pen.save();
  pen.translate(1695, 739);
  millPlate ??= winterFoundations();
  pen.drawImage(millPlate, -120, -205, 300, 280);
  line(-18, -132, -18, -167, "#302c32", 4);
  ellipse(-18, -167, 4, 5, "#c68841");
  shape("M-17 -164 Q0 -169 21 -158 L9 -156 L15 -149 Q-2 -159 -17 -153Z", "#933143");
  lamp(-62, -3, power);
  pen.save();
  pen.translate(0, -21);
  pen.rotate(drive * 0.085);
  for (const [radius, color] of [
    [42, "#2a2228"],
    [39, "#ad784a"],
    [36, "#342a30"],
  ])
    ellipse(0, 0, radius, radius, color);
  for (let index = 0; index < 16; index++) {
    pen.rotate(Math.PI / 8);
    line(4, 0, 36, 0, "#855338", 6);
    line(6, -2, 36, -2, "#d59760", 1.5);
    line(31, -7, 31, 7, "#b28a58", 2);
    ellipse(39, 0, 1.5, 1.5, "#eec899");
  }
  ellipse(0, 0, 13, 13, "#211f29");
  ellipse(0, 0, 10, 10, "#ce955a");
  ellipse(0, 0, 7, 7, power ? "#fff5b9" : "#354050");
  pen.restore();
  pen.restore();
  for (const lane of [-14, 14]) {
    const member = travel
      ? null
      : town.crew.find((person) => person.role === 6 && person.lane === lane);
    const [left, base] = member ? shorePoint(member, member.road.length) : [1599, 744 + lane],
      wheel = left + 15;
    const angle =
      (((member?.turns || 0) + (member?.winding ? clock - town.tick - 1 : 0)) * Math.PI) / 9;
    line(wheel, base - 33, 1695, 718, "#493530", 2);
    line(wheel, base, wheel, base - 34, "#402e2b", 6);
    ellipse(wheel, base - 33, 10, 10, "#332934");
    ellipse(wheel, base - 33, 8, 8, "#a77843");
    for (let spoke = 0; spoke < 5; spoke++) {
      const turn = angle + (spoke * 2 * Math.PI) / 5;
      line(
        wheel,
        base - 33,
        wheel + 8 * Math.cos(turn),
        base - 33 + 8 * Math.sin(turn),
        "#482a29",
        2,
      );
    }
  }
}
