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

function wardPart(key, paint) {
  const tile = casting("ward " + key, (ink, dab, noise) => paint(ink, dab, rake(ink, noise)));
  pen.drawImage(tile, -64, -64, 128, 128);
}

function irisLeaf(outer, lit) {
  wardPart(`leaf ${outer} ${lit}`, (ink, dab, pull) => {
    const tip = outer ? -49 : -41;
    dab(`M0 1C6 -10 -12 -23 3 ${tip}L6 -29Q10 -18 0 1Z`, "#394344");
    pull(-1, -10, -3, -27, 4, "#506868");
    pull(-3, -24, 3, tip, 3, "#95a594");
    pull(3, tip + 4, 5, -20, 4, "#776955");
    pull(-2, -26, 2, tip + 2, 1.5, "#e3d5ab");
    pull(1, -5, 5, -26, 3, "#99613a");
    for (const y of [-18, -23, -28, -33]) {
      pull(0, y, 5, y - 4, 2, "#594236");
      pull(0, y + 1, 4, y - 2, 1, "#d2b984");
    }
    const gold = lit ? "#ffecad" : "#b67b45";
    pull(0, -16, 2, tip + 2, 1.6, gold);
    dab("M-3 -12L0 -19L3 -14L1 -8Z", lit ? "#ffba51" : "#803e26");
    pull(-1, -11, 0, -17, 2, lit ? "#fffce0" : "#db9955");
  });
}

function amberLens(siege, clock) {
  const age = clock - wardStart;
  const level = 52 - smoothUnit(age / 21) * 82;
  pen.save();
  pen.translate(687, 336);
  pen.scale(0.83, 0.83);
  strut(pen, -30, 1, 30, 1, 7, "oak");
  if (!siege.spent) {
    pen.restore();
    return;
  }
  pen.save();
  pen.beginPath();
  pen.rect(-65, -100, 130, 100);
  pen.clip();
  for (const side of [-1, 1]) {
    strut(pen, side * 18, 0, side * 4, level + 3, 4);
    bearing(pen, side * 18, 0, 3);
  }
  strut(pen, 0, 1, 0, level, 6);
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
    pen.scale(side, 1);
    irisLeaf(outer, siege.charge > wardCapacity + slot);
    pen.restore();
  }
  wardPart("lantern", (_ink, dab, pull) => {
    dab("M-9 -8L-5 -15L0 -19L8 -10L7 6L0 13L-7 6Z", "#714531");
    pull(-8, -8, -1, -18, 3, "#c38d52");
    pull(-5, -10, 4, -12, 3, "#dcaa6a");
    pull(-2, -10, 1, 9, 9, "#c76f2f");
    pull(-3, -8, -2, 5, 4, "#eab964");
    pull(4, -9, 4, 7, 2, "#884028");
    pull(-5, 6, 0, 11, 2, "#e6bf7c");
  });
  if (siege.charge > wardCapacity) {
    const halo = pen.createRadialGradient(0, 0, 2, 0, 0, 21);
    halo.addColorStop(0, "#fff9c6e6");
    halo.addColorStop(0.36, "#ffb13e63");
    halo.addColorStop(1, "#f1952800");
    pen.fillStyle = halo;
    pen.fillRect(-21, -21, 42, 42);
  }
  for (const y of [-8, 6]) strut(pen, -9, y, 9, y, 2.6);
  for (const side of [-1, 1]) strut(pen, side * 3, -8, side * 2, 6, 1.6);
  bearing(pen, 0, -18, 2.4);
  pen.restore();
  strut(pen, -21, 0, 21, 0, 3);
  pen.restore();
}

function quartzWheel(siege, clock, fraction) {
  const lift = siege.fitted == null ? 1 : smoothUnit((clock - siege.fitted) / 19);
  const flash = 1 - smoothUnit((clock - (siege.released ?? -100)) / 6);
  pen.save();
  pen.translate(623, 410);
  pen.scale(0.78, 0.78);
  strut(pen, -27, 0, 12, 31, 8, "oak");
  strut(pen, 14, 31, 49, 0, 8, "oak");
  strut(pen, 12, 30, 7, 0, 6);
  strut(pen, 8, 5, 54, 1, 6);
  bearing(pen, 8, 5, 6);
  strut(pen, -31, -2, 28, -2, 9, "oak");
  pen.beginPath();
  pen.rect(-40, -82, 80, 79);
  pen.clip();
  pen.translate(0, 28 - 65 * lift);
  const crank = (((siege.angle ?? 0) + (siege.speed ?? 0) * fraction) * Math.PI) / 500;
  for (const side of [-1, 1]) strut(pen, 0, 0, side * 20, 38, 8, "oak");
  bearing(pen, 0, 0, 26, crank, 6);
  const slots = wheelSlots(town);
  wardPart("sockets " + slots, (ink, _dab, pull) => {
    for (const radius of slots > 6 ? [30, 39] : [30]) {
      const span = radius === 39 && slots === 9 ? 0.53 : 1.22;
      for (let i = 0; i < 18; i++) {
        ink.save();
        ink.rotate(span * (i / 8.5 - 1));
        const w = (radius * span) / 10;
        pull(-w, -radius, w, -radius + 0.5, 6, "#463a35");
        pull(-w, -radius - 1, w, -radius, 3, i % 3 ? "#657770" : "#917357");
        pull(-w, -radius - 2, w / 2, -radius - 2, 1, "#d4b788");
        ink.restore();
      }
    }
  });
  for (const side of [-1, 1]) {
    pen.save();
    pen.scale(side, 1);
    if (town.flywheel === 5) {
      const live = siege.charge >= orchardRules.ward.windingThreshold;
      pen.save();
      pen.rotate(0.48);
      wardPart("coil " + live, (_ink, dab, pull) => {
        dab("M-9 -25L9 -24L7 -16L-7 -15Z", "#773e29");
        for (let i = -6; i <= 6; i += 2) {
          pull(i, -24, i - 1, -16, 1.7, "#b7643c");
          pull(i, -24, i - 0.4, -20, 1.3, live ? "#ffe4a1" : "#dc9961");
        }
        pull(6, -17, 10, -8, 2.4, live ? "#f7c16b" : "#ae6541");
      });
      pen.restore();
    }
    if (town.flywheel >= 4) {
      pen.translate(-2 * flash, 0);
      wardPart("jaw " + Boolean(flash), (_ink, dab, pull) => {
        dab("M5 -14Q21 -6 14 9L6 15L5 10Q14 0 5 -9Z", "#634133");
        pull(6, -12, 14, -4, 4, flash ? "#fff6ce" : "#d7a459");
        pull(14, -6, 13, 7, 4, "#98613d");
        pull(14, 6, 6, 13, 3, "#b38954");
      });
      bearing(pen, 12, 4, 2);
    }
    pen.restore();
  }
  for (let i = 0; i < slots; i++) {
    const angle = (i < 6 ? i - 2.5 : i - 6 - (slots - 7) / 2) * 0.423;
    pen.save();
    pen.rotate(angle);
    if (i >= 6) pen.translate(0, -9);
    const lit = i < siege.reserve;
    wardPart("crystal " + lit, (_ink, dab, pull) => {
      dab("M-4 -30L0 -35L4 -30L2 -26H-2Z", lit ? "#78c8be" : "#435755");
      pull(-3, -29, 0, -34, 2.5, lit ? "#fffbdb" : "#849a93");
    });
    pen.restore();
  }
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
    pen.fillStyle = glow;
    pen.fillRect(-25, -25, 50, 50);
  }
  pen.restore();
}
// The outer winches sit beyond the curving edge of the foredeck.
// Split the planking where the gangway comes through the front rail.
function winchApron() {
  const boards = casting("ward planks", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    for (let row = 0; row < 8; row++) {
      const y = -41 + row * 11;
      pull(-85, y + 3, 85, y + 2, 14, "#3f302e");
      pull(-85, y, 85, y - 1, 10, ["#77523c", "#67473a", "#785841"][row % 3]);
      for (let i = 0; i < 9; i++) {
        const x = noise() * 155 - 91;
        const seam = y + noise() * 7 - 4;
        pull(
          x,
          seam,
          x + noise() * 55 + 9,
          seam - 1,
          noise() * 3 + 1,
          i % 2 ? "#bc915985" : "#382d306b",
        );
      }
      pull(-71, y - 4, noise() * 93 - 13, y - 5, 1.7, "#c09361");
    }
    for (const x of [-48, 12]) {
      pull(x, 29, x + 2, 59, 13, "#3d3532");
      pull(x - 2, 32, x, 56, 6, "#777265");
      pull(x - 2, 35, x + 2, 34, 4, "#d4ad78");
    }
  });
  for (const [west, east] of [
    [628, 933],
    [946, 999],
  ]) {
    const count = Math.ceil((east - west) / 51);
    const span = (east - west) / count;
    for (let i = 0; i < count; i++) {
      const x = west + i * span;
      pen.drawImage(boards, x, 432, span, 52);
      strut(pen, x, 476, x + span, 476, 5);
    }
  }
}

function wardMachinery(world, fraction) {
  if (wideWard(world.crew.length)) winchApron();
  if (world.siege.reserve != null) quartzWheel(world.siege, world.tick + fraction, fraction);
  amberLens(world.siege, world.tick + fraction);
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
    for (const [slot, [left, base]] of anchors.entries()) {
      const next = anchors[slot + 1];
      if (next) strut(pen, left - 1, base, next[0] + 1, next[1], 4);
      if (slot && next && slot % 3) continue;
      const foot = left + (slot === 0 ? -4 : 4);
      strut(pen, foot, base + 1, foot - 2, base + 21, 5, "oak");
      strut(pen, foot - 4, base + 20, foot + 5, base + 20, 3);
      bearing(pen, foot, base, 3.3);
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
  const angle = phase * Math.PI * 2;
  bearing(pen, 16, -50, 14, angle, 4);
  bearing(pen, 16 + 7 * Math.cos(angle), -50 + 7 * Math.sin(angle), 3, angle);
  if (charge) {
    const glow = casting("ward spark", (ink, _dab, noise) => {
      const pull = rake(ink, noise);
      pull(-56, 12, 53, -8, 76, "#ee923395");
      pull(-32, 6, 28, -12, 40, "#fff2bd");
    });
    pen.drawImage(glow, 10, -56, 12, 12);
  }
}
