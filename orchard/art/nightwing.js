const nightwingFrames = new Map();

function nightwing(frame, matron) {
  const key = frame + (matron ? 24 : 0);
  if (nightwingFrames.has(key)) return nightwingFrames.get(key);
  const plate = new OffscreenCanvas(224, 192);
  const ink = plate.getContext("2d");
  ink.translate(96, 100);
  ink.scale(2, 2);
  const { path, disc, rod, wash } = ironwork(ink);
  const beat = (frame * Math.PI) / 12;
  const plum = "#231925",
    edge = "#f1d9a3",
    flame = matron ? "#b33020" : "#bb6736";
  function wing(far) {
    const angle = beat + (far ? 0.11 : 0);
    const height = -5 - 31 * Math.cos(angle) - 3 * Math.sin(2 * angle) + (far ? -9 : 7);
    const tip = 11 + 6 * Math.sin(angle) + (far ? 8 : -5);
    const tilt = -height / 38;
    const fold = 0.5 - 0.5 * Math.cos(angle - 0.52);
    const wrist = -9 + 6 * fold;
    const train = 32 - 8 * fold;
    const end = height * 0.62 + 3;
    const trailing = `M-6 0Q15 ${height} ${train} ${end}Q${train - 5} ${end + 7 * tilt} ${train - 14} ${end + 9 * tilt}Q31 5 47 ${8 + 7 * Math.sin(angle - 1.1)}Q33 17 9 8Z`;
    path(trailing, wash(11, end, 17, 9, "#362334", flame, "#51212a", plum));
    path(trailing, plum, 1.1);
    path(`M12 -1Q26 9 42 ${10 + 5 * Math.sin(angle - 1.1)}`, edge, 0.95);
    for (let stripe = 0; stripe < 4; stripe++)
      rod(1, 0, train - 4 - stripe * 3, end + stripe * 2, 0.75, "#ffc27480");
    const upper = `M-14 -1Q${wrist - 5} ${height * 0.8} ${tip} ${height}Q${tip + 2} ${height + 3 * tilt} ${tip + 12} ${height + 4 * tilt}L${tip + 10} ${height + 7 * tilt}Q${tip + 13} ${height + 11 * tilt} ${tip + 18} ${height + 10 * tilt}Q${tip + 11} ${height + 14 * tilt} 12 1L-3 4Z`;
    path(
      upper,
      wash(-8, 0, tip, height, "#231c2b", matron ? "#58222e" : "#423445", "#182330", "#575262"),
    );
    path(upper, plum, 1.4);
    ink.save();
    ink.clip(new Path2D(upper));
    path(
      `M-14 ${height * 0.72}Q4 ${height * 0.51} ${tip + 6} ${height + 2 * tilt}L${tip + 12} ${height + 4 * tilt}Q-3 ${height * 0.24} -14 ${height * 0.56}Z`,
      matron ? "#d08947" : "#d7bc8e",
    );
    for (let vein = 0; vein < 7; vein++)
      rod(-10, 1, tip + vein * 4 - 4, height + vein * 1.7 * tilt, 0.6, "#eccab474");
    const eye = height * 0.5;
    const opening = Math.abs(tilt);
    disc(6, eye, 6.8, 5.4 * opening, plum);
    disc(6, eye, 5.4, 4 * opening, flame);
    disc(5, eye + 0.6 * tilt, 4.2, 3.2 * opening, "#141624");
    disc(4, eye, 1.8, 1.3 * opening, edge);
    for (let spot = 0; spot < 5; spot++)
      disc(tip + spot * 3.3 - 1, height + (3 + spot * 2) * tilt, 1.1, 0.8, edge);
    // Pigment runs out from the root along each vein. The wing shows
    // less of its patterned face as it passes edge-on.
    ink.globalAlpha *= Math.min(1, opening * 1.6);
    for (let mark = 0; mark < 130; mark++) {
      const vein = 6 * ((mark * 0.41421) % 1);
      const t = 0.13 + 0.84 * ((mark * 0.61803) % 1);
      const dx = tip + vein * 4 + 6,
        dy = height + vein * 1.7 * tilt - 1;
      const end = t + 0.018 + 0.024 * Math.cos(mark) ** 2;
      rod(
        -10 + t * dx,
        1 + t * dy,
        -10 + end * dx,
        1 + end * dy,
        0.5 + (mark % 4) * 0.31,
        mark % 3 ? "#1b102c4c" : "#ffe1a743",
      );
    }
    ink.restore();
    path(`M-14 -1Q${wrist - 5} ${height * 0.8} ${tip} ${height}`, far ? "#ab8974" : edge, 1.4);
    if (far) path(upper, "#1d142b5e");
  }
  wing(true);
  path(
    "M-19 0Q-8 -10 4 -3Q16 -1 25 5Q12 8 -3 6Q-19 8 -19 0Z",
    wash(0, -5, 0, 7, "#cf9157", "#5b3630", plum),
  );
  for (let mark = 0; mark < 5; mark++)
    rod(3 + mark * 4, -2 + mark, 2 + mark * 4, 5, 1.4, "#ce9c5f");
  wing(false);
  path(
    "M-23 2Q-23 -6 -15 -7L-9 -9L-10 -6L-5 -8L-8 -2L-5 4L-13 6L-20 5Z",
    wash(-18, -7, -15, 7, edge, "#955333", plum),
  );
  disc(-20, 0, 2.8, 2.6, "#111321");
  disc(-21, -1, 0.9, 0.8, edge);
  path("M-20 -4Q-26 -16 -37 -12M-18 -4Q-28 -10 -34 -5", plum, 1.1);
  for (let leg = 0; leg < 3; leg++) path(`M${-13 + leg * 4} 4l-4 4l${-7 + leg * 4} 4`, plum, 1.2);
  nightwingFrames.set(key, plate);
  return plate;
}

const canopy = { left: 809, base: 462, width: 291, rise: 243 };

function mothFlight(moth, clock) {
  const { index, contact, wave, span, turned } = moth;
  const age = clock - contact;
  const leftBank = wave === 1;
  const side = leftBank ? -1 : 1;
  const seed = index * 2.39996 + wave;
  const angle = 0.18 + (((index * 37) % 59) / 59) * 1.25;
  const rimX = canopy.left + side * canopy.width * Math.cos(angle);
  const rimY = canopy.base - canopy.rise * Math.sin(angle);
  const remaining = Math.max(0, -age / span);
  const arc = Math.sin(Math.PI * remaining);
  const bend = Math.sin(seed) * arc * arc;
  const east = wave === 2 ? 2050 : 2700;
  const startY = [-220, 980, -910][wave] + Math.sin(seed) * 550;
  const travel = remaining * (0.78 + 0.22 * remaining);
  const bob = smoothUnit(remaining * 7);
  const flyX =
    rimX + side * (east * travel + 270 * bend + 40 * Math.sin(seed * 7 + remaining * 19) * bob);
  const flyY =
    rimY +
    (startY - rimY) * travel +
    arc * (wave === 2 ? 20 : wave === 1 ? -380 : -220) +
    bend * 285 +
    26 * bob * Math.sin(seed + remaining * 24);
  if (age < 0) return { left: flyX, base: flyY, rimX, rimY, side };
  const recoil = turned ? 1 : -1;
  return {
    left: rimX + side * recoil * age * (turned ? 5.1 : 3.1),
    base: rimY + (turned ? age * (age * 0.29 - 5) : age * 4.1),
    rimX,
    rimY,
    side,
  };
}

function drawSiege(world, clock) {
  if (clock < 1690 || clock > 2644) return;
  const { siege } = world;
  const { disc, path, rod } = ironwork(pen);
  pen.save();
  if (clock >= 1930 && clock < 2638) {
    pen.save();
    pen.globalAlpha =
      (siege.charge ? 0.72 + (0.26 * siege.charge) / siege.capacity : 0.08) *
      smoothUnit((clock - 1930) / 12) *
      (1 - smoothUnit((clock - 2620) / 18));
    const { left, base, width, rise } = canopy;
    const weight = 1 / Math.min(1, basinCamera(world).zoom);
    const rim = `M${left - width} ${base}A${width} ${rise} 0 0 1 ${left + width} ${base}`;
    path(rim, "#25313ca8", 5 * weight);
    path(rim, "#ffc47b54", 3.5 * weight);
    path(rim, "#fff1c7", 1.9 * weight);
    path(
      `M${left - width + 3} ${base}A${width - 3} ${rise - 3} 0 0 1 ${left + width - 3} ${base}`,
      "#fbebcf42",
      0.7,
    );
    pen.restore();
  }
  for (const moth of siege.flight) {
    const age = clock - moth.contact;
    if (clock < moth.start || age >= 26) continue;
    const { left, base, rimX, rimY, side } = mothFlight(moth, clock);
    const large = moth.size === 2;
    const size = large ? 0.96 : 0.53 + 0.055 * (moth.index % 4);
    const phase = (clock - moth.start) * (large ? 0.118 : 0.16 + 0.009 * (moth.index % 5));
    const frame = Math.floor(24 * (phase % 1));
    pen.save();
    pen.globalAlpha = smoothUnit((clock - moth.start) / 15) * (1 - smoothUnit((age - 14) / 12));
    if (age < 0) disc(left + 20, base + 74, 23 * size, 6 * size, "#1e182346");
    if (age >= 0 && age < 13) {
      pen.save();
      pen.translate(rimX, rimY);
      pen.globalAlpha = 1 - smoothUnit(age / 13);
      const gleam = moth.turned ? "#ffeaba" : "#ed8953";
      if (moth.turned) {
        pen.rotate(
          Math.atan2(
            (rimX - canopy.left) * canopy.rise ** 2,
            (canopy.base - rimY) * canopy.width ** 2,
          ),
        );
        const spread = 10 + age * 4;
        path(
          `M${-spread} ${(spread * spread) / 520}Q0 ${(-spread * spread) / 520} ${spread} ${(spread * spread) / 520}`,
          gleam,
          2.2,
        );
      }
      for (let fleck = 0; fleck < 12; fleck++) {
        const turn = fleck * 2.4;
        const span = age * (1 + (fleck % 4));
        const dx = Math.cos(turn),
          dy = Math.sin(turn);
        rod(
          dx * span,
          dy * span + 0.18 * age * age,
          dx * (span + 3),
          dy * (span + 3) + 0.18 * age * age,
          1.7,
          gleam,
        );
      }
      pen.restore();
    }
    pen.translate(left, base);
    pen.scale(side * size, size);
    pen.rotate(age > 0 && moth.turned ? -age * 0.13 : -0.16 + 0.11 * Math.sin(phase * 6.28));
    pen.drawImage(nightwing(frame, large), -48, -50, 112, 96);
    pen.restore();
  }
  pen.restore();
}

const irisLeaves = new Map();
function irisLeaf(side, outer, lit) {
  const key = side * (1 + Number(outer) + 2 * Number(lit));
  if (irisLeaves.has(key)) return irisLeaves.get(key);
  const plate = new OffscreenCanvas(112, 240);
  const ink = plate.getContext("2d");
  ink.translate(56, 220);
  ink.scale(4, 4);
  const { path, rod, disc, wash } = ironwork(ink);
  const tip = outer ? -49 : -41;
  const shape = `M0 1C${side * 6} -10 ${-side * 12} -23 ${side * 3} ${tip}Q${side * 2} ${tip + 8} ${side * 6} -28C${side * 10} -14 ${side * 2} -11 0 1Z`;
  path(shape, "#211c29", 1.55);
  path(shape, wash(-6, -20, 7, -19, "#283841", "#718784", "#ada991", "#495e5a", "#404044"));
  scumble(ink, shape, -11, tip, 22, 52, 1.35);
  const vein = `M0 0Q${side * 3} -12 0 -21T${side * 3} ${tip + 2}`;
  path(vein, "#483637", 2.5);
  path(vein, lit ? "#ffe4a1" : "#b88a51", 1.1);
  for (const level of [-17, -22, -27, -32]) {
    rod(0, level, side * 4, level - 4, 0.85, "#50463e");
    rod(0, level + 1, side * 3.6, level - 2.7, 0.5, "#eee4c4");
  }
  disc(0, -13, 2.9, 4.9, "#33232a");
  disc(0, -13, 2.1, 3.9, lit ? "#ffda82" : "#8a4428");
  disc(-0.7, -14, 0.8, 1.5, lit ? "#fffce0" : "#ecad66");
  const image = plate.transferToImageBitmap();
  irisLeaves.set(key, image);
  return image;
}
function amberLens(siege, clock) {
  const { path, rod, disc, wash } = ironwork(pen);
  const age = clock - wardStart;
  const lift = smoothUnit(age / 21);
  const level = 52 - lift * 82;
  const dark = "#261e25";
  pen.save();
  pen.translate(687, 336);
  pen.scale(0.83, 0.83);
  path("M-31 4L-22 -2L-15 -4H15L22 -2L31 4Z", dark);
  rod(-22, -2, 22, -2, 1.3, "#a98859");
  if (!siege.spent) {
    pen.restore();
    return;
  }
  pen.save();
  pen.beginPath();
  pen.rect(-65, -100, 130, 100);
  pen.clip();
  const brass = wash(-6, 0, 5, 0, "#4a2b25", "#d5ad6e", "#805338", "#29232b");
  for (const side of [-1, 1]) {
    const buttress = `M${side * 19} 0Q${side * 8} -2 ${side * 6} ${level + 2}`;
    path(buttress, dark, 3.4);
    path(buttress, "#8b6643", 1.7);
    path(`M${side * 17} -1Q${side * 7} -3 ${side * 5} ${level + 2}`, "#dfc18a", 0.6);
    rod(0, level + 6, side * 10, -2, 1.2, "#433e32");
    disc(side * 17, 0, 2.4, 2, dark);
  }
  path(`M-2 0V${level}H2V0Z`, brass);
  pen.translate(0, level);
  for (const [slot, side] of [-1, 1, -1, 1].entries()) {
    const outer = slot < 2;
    const start = age - 15 - slot * 1.6;
    const open = smoothUnit(start / 13);
    const settle = Math.max(0, start - 13);
    const tilt =
      (outer ? 1.23 : 0.56) * open + 0.068 * Math.sin(settle * 0.65) * Math.exp(-settle * 0.22);
    pen.save();
    pen.rotate(side * (0.06 + tilt));
    pen.drawImage(irisLeaf(side, outer, siege.charge > wardCapacity + slot), -14, -55, 28, 60);
    pen.restore();
  }
  const lantern = "M-8 -8Q-6 -15 0 -18Q6 -15 8 -8L6 7L0 13L-6 7Z";
  path(lantern, dark, 3.2);
  path(lantern, brass);
  path(
    "M-6 -8L0 -13L6 -8L4 5L0 9L-4 5Z",
    wash(-5, -8, 3, 7, "#6a3124", "#b96929", "#e1a457", "#813e23"),
  );
  if (siege.charge > wardCapacity) {
    const halo = pen.createRadialGradient(0, 0, 2, 0, 0, 21);
    halo.addColorStop(0, "#fff9c6e6");
    halo.addColorStop(0.36, "#ffb13e63");
    halo.addColorStop(1, "#f1952800");
    disc(0, 0, 21, 21, halo);
  }
  path("M-8 -8H8M-7 6H7M-3 -8L-2 6M3 -8L2 6", dark, 1.2);
  path("M-8 -9H7M-6 5H6M-5 -12L0 -17", "#d2b789", 0.9);
  disc(0, -18, 1.7, 2.4, "#c8985f");
  pen.restore();
  rod(-20, 0, 20, 0, 2.1, dark);
  rod(-19, -1, 19, -1, 0.7, "#ac7e4c");
  pen.restore();
}

function quartzWheel(siege, clock, fraction) {
  const { rod, path, disc, wash } = ironwork(pen);
  const lift = siege.fitted == null ? 1 : smoothUnit((clock - siege.fitted) / 19);
  const flash = 1 - smoothUnit((clock - (siege.released ?? -100)) / 6);
  const shade = "#191e25";
  pen.save();
  pen.translate(623, 410);
  pen.scale(0.78, 0.78);
  path("M-29 1L7 32H22L52 1Z", shade, 3.7);
  path("M-25 2L8 30H21L35 3M-8 2L13 29L19 2M-15 12H26", "#876047", 2);
  path("M-21 4L5 26M-11 11L21 11M19 4L14 27", "#c19560", 0.8);
  rod(8, 5, 54, 1, 5, shade);
  rod(8, 4, 54, 0, 2, "#a98153");
  disc(8, 5, 6, 6, shade);
  disc(8, 5, 4, 4, "#886039");
  disc(7, 4, 1.8, 1.8, "#dbb579");
  const oak = wash(-21, -20, 19, 4, "#281f23", "#986548", "#604033", "#321f21");
  path("M-31 1L-24 -7H19L28 -2L28 3H-31Z", shade);
  path("M-28 0L-22 -6H20L26 -2Z", oak);
  rod(-24, -5, 20, -5, 1, "#be9265");
  pen.beginPath();
  pen.rect(-40, -82, 80, 79);
  pen.clip();
  pen.translate(0, 28 - 65 * lift);
  const tin = wash(-18, -24, 14, 21, "#ddd8b4", "#6b8580", "#27383f", "#907c61", "#392f2a");
  for (const side of [-1, 1]) {
    rod(0, 0, side * 20, 38, 8, shade);
    rod(0, 0, side * 20, 38, 5, oak);
    rod(-2, 0, side * 20 - 2, 38, 0.9, "#bb8858");
  }
  const rim = "M-23 0A23 23 0 1 0 23 0A23 23 0 1 0 -23 0";
  pen.save();
  pen.translate(3, 1);
  path(rim, shade, 7);
  path(rim, "#71503a", 3);
  pen.restore();
  path(rim, shade, 6);
  path(rim, tin, 3.6);
  path("M-21 4Q-23 -11 -9 -18M17 12Q11 21 2 21", "#ba9765", 0.8);
  pen.save();
  pen.rotate((((siege.angle ?? 0) + (siege.speed ?? 0) * fraction) * Math.PI) / 500);
  for (let i = 0; i < 6; i++) {
    path("M-2 -4Q1 -12 -3 -20M-1 -13L6 -20", shade, 4.5);
    path("M-2 -4Q1 -12 -3 -20M-1 -13L6 -20", i === 3 ? "#866853" : "#946039", 2.4);
    path("M-3 -5Q0 -12 -4 -20M-2 -14L4 -20", "#d6ae74", 0.76);
    rod(5, -23, 6, -21, 1, shade);
    rod(-8, -22, -5, -23, 0.8, "#af9066");
    disc(0, -23, 1.2, 1.2, "#261e1d");
    disc(-0.3, -23.5, 0.65, 0.65, "#c6ae86");
    pen.rotate(Math.PI / 3);
  }
  pen.restore();
  disc(0, 0, 8, 8, shade);
  disc(0, 0, 6.5, 6.5, tin);
  disc(0, 0, 4.4, 4.4, "#44332b");
  disc(-1, -1, 2.5, 2.5, flash ? "#fff6ce" : "#b7884d");
  path("M-27 -6Q-21 -35 3 -29Q21 -26 26 -9", shade, 7);
  path("M-27 -7Q-21 -36 3 -30Q21 -27 26 -10", tin, 4);
  if (town.flywheel === 5) {
    const live = siege.charge >= orchardRules.ward.windingThreshold;
    const copper = wash(-6, -21, 6, -12, "#452b24", "#b7633b", "#e6a268", "#8c442a", "#402426");
    for (const side of [-1, 1]) {
      pen.save();
      pen.scale(side, 1);
      pen.rotate(0.48);
      path("M-8 -25L9 -24L7 -16L-7 -15Z", shade);
      path("M-7 -24L8 -23L6 -17L-6 -16Z", copper);
      for (let i = -5; i <= 6; i += 2) {
        rod(i, -23, i - 1, -17, 1, "#633627");
        rod(i + 0.7, -23, i + 0.2, -20, 0.9, live ? "#ffe2a5" : "#d79261");
      }
      path("M6 -16Q11 -12 10 -7", shade, 3);
      path("M6 -17Q11 -12 10 -7", live ? "#f5bb69" : "#aa673b", 1.5);
      pen.restore();
    }
  }
  if (town.flywheel >= 4) {
    // A pair of brass jaws around the hub, inside the twelve quartz lights.
    for (const side of [-1, 1]) {
      pen.save();
      pen.scale(side, 1);
      pen.translate(-2 * flash, 0);
      path("M5 -14Q21 -6 14 9L6 15L5 10Q14 0 5 -9Z", shade);
      path("M7 -11Q18 -4 13 8L7 12L7 10Q15 0 7 -9Z", oak);
      path("M7 -11Q15 -7 15 1L12 -3L7 -9Z", flash ? "#fff6ce" : "#ebbc75");
      disc(12, 4, 1.7, 1.7, tin);
      pen.restore();
    }
  }
  const slots = wheelSlots(town);
  if (slots > 6) {
    const arch = slots === 9 ? "M-19 -34Q0 -44 19 -34" : "M-35 -17A39 39 0 0 1 35 -17";
    path(arch, shade, 6);
    path(arch, tin, 3);
  }
  for (let i = 0; i < slots; i++) {
    const angle = (i < 6 ? i - 2.5 : i - 6 - (slots - 7) / 2) * 0.423;
    pen.save();
    pen.rotate(angle);
    if (i >= 6) pen.translate(0, -9);
    path("M-4 -30L0 -35L4 -30L2 -26H-2Z", shade);
    path("M-3 -30L0 -34L3 -30L1 -27H-2Z", i < siege.reserve ? "#8cd7ce" : "#45605f");
    path("M-3 -30L0 -34L-1 -29Z", i < siege.reserve ? "#fffbdb" : "#829990");
    pen.restore();
  }
  const crank = (((siege.angle ?? 0) + (siege.speed ?? 0) * fraction) * Math.PI) / 500;
  const pinX = 6 * Math.cos(crank),
    pinY = 6 * Math.sin(crank);
  const slider = pinY + Math.sqrt(27 ** 2 - (8 - pinX) ** 2);
  strut(pen, 8, slider, 8, 42, 4.5);
  strut(pen, pinX, pinY, 8, slider, 4);
  bearing(pen, 8, slider, 2.6);
  bearing(pen, pinX, pinY, 2.2, crank);
  if (flash) {
    pen.globalAlpha *= flash;
    const glow = pen.createRadialGradient(0, 0, 1, 0, 0, 25);
    glow.addColorStop(0, "#ffefc9ce");
    glow.addColorStop(1, "#7cf4d900");
    disc(0, 0, 25, 25, glow);
  }
  pen.restore();
}
// The outer winches sit beyond the curving edge of the foredeck.
// Split the planking where the gangway comes through the front rail.
function winchApron() {
  const { rod, disc } = ironwork(pen);
  for (const [west, east] of [
    [628, 933],
    [946, 999],
  ]) {
    for (let x = west + 4; x < east; x += 24) {
      rod(x, 474, x + 5, 480, 4, "#27242a");
      rod(x + 5, 480, x + 12, 474, 3, "#594030");
    }
    for (let y = 443; y <= 473; y += 5) {
      rod(west, y, east, y, 5, "#372724");
      rod(west, y - 1, east, y - 1, 3.6, y % 2 ? "#765136" : "#885b38");
      rod(west, y - 2, east, y - 2, 0.8, "#b8844f");
    }
    rod(west, 475, east, 475, 5, "#25242a");
    rod(west, 473, east, 473, 1.3, "#ca9959");
    for (let x = west + 4; x < east; x += 24) {
      rod(x, 469, x, 477, 3, "#3e4140");
      disc(x, 474, 1, 1, "#c99857");
    }
  }
}
function wardMachinery(world, fraction) {
  if (wideWard(world.crew.length)) winchApron();
  if (world.siege.reserve != null) quartzWheel(world.siege, world.tick + fraction, fraction);
  amberLens(world.siege, world.tick + fraction);
  const { path, rod, disc, wash } = ironwork(pen);
  const stations = Array.from({ length: Math.max(15, world.crew.length) }, (_, i) =>
    wardStation(i, world.crew.length),
  );
  const wide = wideWard(world.crew.length);
  const rows = wide
    ? orchardRules.ward.wideRails
    : [
        [0, 5, 1, 6],
        [2, 7, 3, 17],
        [4, 18, 19],
        [10, 11, 12, 13, 14],
        [15, 8, 9, 16],
      ];
  // Run feed pipes along each occupied rail, with no new floors above the city.
  for (let i = 20; !wide && i < stations.length; i++) {
    if (i === 20 || stations[i][1] !== stations[i - 1][1]) rows.push([]);
    rows.at(-1).push(i);
  }
  for (const row of rows) {
    const group = row.filter((index) => index < stations.length);
    if (!group.length) continue;
    const anchors = group.map((index) => [stations[index][0] + 7, stations[index][1] - 21]);
    const feed = `M${anchors[0][0] - 5} ${anchors[0][1]}L${anchors.map((point) => point.join(" ")).join(" ")}h5`;
    path(feed, "#1f2026", 4);
    path(feed, "#644b38", 2.6);
    path(feed, "#af8958", 0.75);
    for (const [slot, [left, base]] of anchors.entries()) {
      if (slot && slot !== group.length - 1 && slot % 3) continue;
      const stance = slot === 0 ? -4 : 4;
      pen.save();
      pen.translate(left + stance, base);
      path("M-6 21L-3 17L-1 -1H2L4 17L6 21Z", wash(-4, 0, 4, 0, "#141927", "#725239", "#33272a"));
      rod(-2, 16, 0, 1, 0.7, "#d2aa75");
      rod(-5, 20, 5, 20, 1.7, "#302328");
      disc(0, 0, 3, 3, "#30272d");
      disc(0, -0.5, 1.6, 1.6, "#96764d");
      pen.restore();
    }
  }
  for (const [index, [left, base]] of stations.entries()) {
    const member = world.crew[index];
    const active = member && tendingWard(member, world.tick);
    const phase = active ? (wardStroke(member, world.tick) + fraction) / wardCycle : 0;
    pen.save();
    pen.translate(left, base);
    pen.scale(basinScale, basinScale);
    wardWinch(phase, active && world.siege.charge);
    pen.restore();
  }
}

function wardWinch(phase, charge) {
  const { disc, rod, wash } = ironwork(pen);
  const brass = wash(8, -62, 21, -37, "#e1c38d", "#7d5f42", "#392a27", "#b18353"),
    shadow = "#312331";
  disc(16, -50, 13, 13, shadow);
  disc(16, -50, 11, 11, brass);
  disc(16, -50, 9, 9, "#303338");
  for (let spoke = 0; spoke < 4; spoke++) {
    const angle = phase * Math.PI * 2 + (spoke * Math.PI) / 2;
    rod(16, -50, 16 + 10 * Math.cos(angle), -50 + 10 * Math.sin(angle), 2, brass);
  }
  disc(16, -50, 3, 3, charge ? "#fff3bb" : "#976546");
  disc(
    16 + 7 * Math.cos(phase * Math.PI * 2),
    -50 + 7 * Math.sin(phase * Math.PI * 2),
    2.5,
    2.5,
    brass,
  );
}
