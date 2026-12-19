function keeperBeat(
  pack,
  clock,
  aim,
  left,
  base,
  depth,
  fall,
  size,
  falling = pack.spent || fall > 0,
) {
  const stopped = falling && pack.lastShove;
  const motion = falling ? (pack.fall ?? clock) : clock;
  const age = motion - (pack.rush ?? -100);
  const fraction = motion < pack.rootUntil - 1 ? 0 : motion % 1;
  const beat = stopped ? stopped.beat : age < 10 ? age : pack.charge ? fraction - pack.charge : -20;
  const target = stopped ? stopped.target : age < 10 ? pack.landing : aim;
  const pulse = (start, peak, end) =>
    smoothUnit((beat - start) / (peak - start)) *
    (1 - smoothUnit((beat - peak) / (end - peak))) *
    (1 - fall);
  const set = pulse(-11, -4, -1);
  const drive = pulse(-4, 0, 8);
  const after = pulse(-1, 1.6, 5);
  const gust = pulse(-3, 1.7, 8) - 0.4 * pulse(2, 6, 10);
  const hit = Math.sin(Math.PI * smoothUnit((clock - pack.lastHit) / 5)) * (1 - drive) * (1 - fall);
  // Footprints in ground coordinates, measured from the final stance.
  // Keep one foot planted while the other passes it on the diagonal.
  function footstep(x, y, contacts) {
    let lift = 0;
    for (const [start, end, to, level] of contacts) {
      const progress = Math.max(0, Math.min(1, (1 - depth - start) / (end - start)));
      x += (to - x) * smoothUnit(progress);
      y += (level - y) * smoothUnit(progress);
      lift += Math.sin(progress * Math.PI) * 6;
    }
    return [x - 65 * depth, -32 * depth - y + lift, lift];
  }
  const [leading, leadLift, leadRise] = footstep(55, -28, [
    [0.24, 0.5, 24, -12],
    [0.74, 1, -12, 0],
  ]);
  const [trailing, trailLift, trailRise] = footstep(73, -35, [
    [0, 0.24, 42, -22],
    [0.5, 0.74, 11, 0],
  ]);
  const turn = smoothUnit(depth / 0.45);
  const knee = smoothUnit(fall / 0.6);
  const bow = smoothUnit((fall - 0.29) / 0.71);
  // A short shove pivots on the rear boot. Longer runs start
  // with the trailing foot, which depends on the direction of travel.
  const dx = target ? (target[0] - left) / size + 43 : 0;
  const dy = target ? (target[1] - base) / size : 0;
  const travel = Math.hypot(dx, dy);
  // Uphill the planted boot hangs below the hip, using more of the leg's reach.
  const strides =
    travel <= 16 && dy >= 0
      ? 1
      : 2 * Math.ceil(Math.max(travel / 48, Math.abs(dy) / (dy < 0 ? 10 : 22)));
  const duration = Math.min(8, 4.5 + Math.max(0, strides - 2) * 0.6);
  const time = Math.max(0, 1 - Math.abs(beat) / (beat < 0 ? duration : 9));
  const moving = depth === 0 && !!target && time > 0;
  // Longer runs spend most of the approach at a steady pace. Ease the
  // first and last strides so the boots come to rest at both ends.
  const ramp = Math.min(0.5, 1 / strides);
  const edge = Math.min(time, 1 - time);
  const covered = (edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
  const progress = !moving
    ? 0
    : strides <= 2
      ? smoothUnit(time)
      : time < 0.5
        ? covered
        : 1 - covered;
  const x = dx * progress,
    y = dy * progress;
  // Contacts are fixed points along the route. Read the same footprints
  // in reverse on the way back. Only the airborne foot changes position.
  function boot(front) {
    const finalStep = front !== (dx > 0 && strides > 1);
    let groundX = front ? -12 : 11,
      groundY = 0,
      rise = 0;
    for (let i = finalStep ? strides : strides - 1; i > 0; i -= 2) {
      const phase = progress * strides - (i - 1);
      if (phase <= 0) continue;
      const at = (i + 0.5) / strides;
      const toX = i === strides ? dx + (front ? -12 : 11) : dx * at;
      const toY = i === strides ? dy : dy * at;
      if (i > 2) {
        groundX = (dx * (i - 1.5)) / strides;
        groundY = (dy * (i - 1.5)) / strides;
      }
      groundX += (toX - groundX) * smoothUnit(phase);
      groundY += (toY - groundY) * smoothUnit(phase);
      if (phase < 1) rise = 6 * Math.sin(Math.PI * phase) * (1 - fall);
      break;
    }
    return [groundX - x, y - groundY + rise, rise];
  }
  const [front, frontLift, frontRise] = moving ? boot(true) : [leading, leadLift, leadRise];
  const [rear, rearLift, rearRise] = moving ? boot(false) : [trailing, trailLift, trailRise];
  const brace = smoothUnit(progress * strides * 2) * (1 - fall);
  return {
    left: left + depth * 65 + x * size,
    base: base - depth * 32 + y * size,
    turn,
    front,
    rear: rear + 7 * knee,
    frontLift,
    rearLift,
    frontRise,
    rearRise,
    brace,
    hip: 4 * set + 3 * hit - 4 * drive + 6 * knee,
    waist:
      -34 + 3 * brace + 5 * set + 3 * after + 21 * knee + 4 * bow - (frontRise + rearRise) * 0.34,
    lean: 0.06 + 0.14 * set + 0.31 * drive - 0.28 * hit + 1.03 * bow,
    shield: -15 + turn * 8 + 4 * set + 4 * hit - 15 * drive - 13 * bow,
    level: -34 - 6 * set + 3 * after + 11 * knee + 23 * bow,
    wind: gust * 9 + Math.sin(clock * 0.21) * 2 * (1 - fall),
    set,
    drive,
    hit,
    knee,
    bow,
    fall,
  };
}

function paintKeeper(ink, pose, elder) {
  const { path, disc, rod, wash } = ironwork(ink);
  const { hip, waist, front, rear, knee, bow, lean, wind, drive, set, hit, shield, level } = pose;
  const shadow = "#373336",
    light = "#dac597",
    ochre = "#bc8855",
    rust = "#633f37";
  const bronze = wash(-10, -27, 7, -12, "#fff0c4", "#b38757", "#625048", "#312e36");
  const cloth = wash(-10, waist, 8, waist + 16, "#eee4cd", "#abb2b1", "#455267", shadow);
  const mantle = wash(
    5,
    waist - 19,
    24,
    waist + 14,
    elder ? "#b27754" : "#82775a",
    elder ? "#794538" : "#4b534b",
    elder ? "#431f32" : "#1b3444",
    shadow,
  );
  const shoulder = hip - 20 * Math.sin(lean),
    top = waist - 20 * Math.cos(lean);
  const train = 34 - pose.turn * 9 + wind + 7 * drive - 9 * bow;
  const hem = -9 - 0.37 * wind + 10 * bow;
  path(
    `M${shoulder - 3} ${top}Q${shoulder + 18} ${top - 6} ${train - 7} ${hem - 15}L${train} ${hem}Q${train - 9} ${hem - 4} ${train - 14} ${hem + 2}Q7 ${hem + 7} ${hip - 8} ${waist + 6}Z`,
    mantle,
  );
  path(
    `M${shoulder + 5} ${top + 1}Q${train - 11} ${hem - 21} ${train - 4} ${hem - 2}L${train - 13} ${hem}`,
    "#e4a0759c",
    1.3,
  );
  path(
    `M${shoulder + 4} ${top + 4}Q${train - 15} ${hem - 18} ${train - 16} ${hem + 1}L${train - 26} ${hem + 3}Z`,
    "#1a19295b",
  );
  clothThread(ink, shoulder + 5, top + 1, train - 11, hem - 21, train - 4, hem - 2, "#ffe9b569");
  clothThread(ink, shoulder + 4, top + 4, train - 15, hem - 18, train - 16, hem + 1, "#dda27956");
  function leg(foot, lift, near) {
    const ankle = (near ? -3 : 0) - lift;
    const start = hip + (near ? -4 : 5);
    const flex = pose.brace;
    const rest = near ? foot - 3 - 5 * set + 9 * knee : foot - 6 - 12 * knee;
    const middle = (foot + start) / 2 - 5 - 0.7 * (near ? pose.frontRise : pose.rearRise);
    const joint = rest + (middle - rest) * flex;
    const level = near ? Math.min(-12, waist + 15) : waist + 16 - 6 * knee;
    const bend = level + ((ankle + waist) / 2 - level) * flex;
    path(
      `M${start - 5} ${waist}L${joint - 4} ${bend}L${foot - 3} ${ankle - 3}L${foot - 10} ${ankle - 1}Q${foot - 9} ${ankle + 2} ${foot + 3} ${ankle}L${joint + 4} ${bend}L${start + 5} ${waist + 3}Z`,
      shadow,
    );
    path(
      `M${joint - 3} ${bend}Q${joint + 3} ${bend - 3} ${joint + 4} ${bend + 1}L${foot + 2} ${ankle - 5}L${foot - 2} ${ankle - 4}Z`,
      wash(joint - 4, bend, joint + 4, bend + 1, ochre, rust, shadow),
    );
    rod(joint - 3, bend, foot - 2, ankle - 5, 1.2, near ? ochre : light);
    rod(foot - 8, ankle - 1, foot - 3, ankle - 3, 1.2, "#a37153");
  }
  leg(rear, pose.rearLift, false);
  leg(front, pose.frontLift, true);
  const skirt = Math.min(-3, waist + 18);
  const rightHem =
    rear + 5 + (Math.max(hip + 10, Math.min(hip + 18, rear + 5)) - (rear + 5)) * pose.brace;
  const leftHem =
    front - 4 + (Math.min(hip - 10, Math.max(hip - 18, front - 4)) - (front - 4)) * pose.brace;
  path(
    `M${hip - 9} ${waist - 5}L${hip + 8} ${waist - 4}Q${hip + 11} ${skirt - 6} ${rightHem} ${skirt + 1}Q${hip + 4} ${skirt + 5} ${leftHem} ${skirt - 2}Z`,
    cloth,
  );
  for (const fold of [-10, -4, 2, 6, 11]) {
    const end = fold + hip + fold * 0.38 - 4 * knee;
    path(
      `M${hip + fold * 0.6} ${waist + 1}L${end} ${skirt + 1}l3 -1Z`,
      fold < 0 ? "#37465688" : "#1516309c",
    );
    rod(hip + fold * 0.6, waist + 2, end - 1, skirt - 1, 0.8, "#fff3ce95");
  }
  ink.save();
  ink.translate(hip, waist);
  ink.rotate(-lean);
  path("M-7 -28L1 -30L5 -18L-6 -17Z", "#553830");
  path("M-9 1Q-13 -14 -8 -22Q-1 -26 9 -20L7 1Z", bronze);
  path("M-11 -17Q-5 -13 0 -18L6 -14L4 -5L-8 -4Z", "#453839");
  for (const row of [-14, -11, -8]) path(`M-9 ${row}q6 3 15 0`, ochre, 1.25);
  path("M-10 -4Q0 -1 9 -5L9 -1Q-4 3 -10 0Z", shadow);
  disc(-5, -1, 2, 1.6, ochre);
  path("M-11 -23Q-4 -19 8 -24L13 -18Q4 -17 -3 -12Z", elder ? "#953934" : "#28535b");
  path("M-12 -23Q-6 -18 8 -22", light, 1.35);
  ink.save();
  const facing = smoothUnit(pose.turn * 1.45);
  ink.translate(-3 + facing * 2, -23);
  ink.rotate(-0.18 * set + 0.13 * drive + 0.22 * hit - 0.23 * bow);
  const nose = -10 + 4 * facing;
  path("M-7 -9Q-7 -18 3 -16Q11 -13 8 -4L2 2L-5 1L-7 -2Z", shadow);
  path(
    `M-7 -10L${1 + 2 * facing} -9L${-1 + facing} -3L-5 0L-7 -1L-7 -3L${nose} -3Z`,
    wash(-9, -6, 1, -2, "#f9c89a", "#ad6b50", "#483237"),
  );
  path(`M${nose + 1} -7l4 .3l-2.5 1ZM${-8 + 2 * facing} -2l3 0l-2 1Z`, shadow);
  if (facing > 0.25) disc(-7, -6.6, facing, 0.53, shadow);
  path(`M${nose + 2} -6L${nose} -3l1.6 -.3`, light, 0.52);
  path(
    "M-10 -10Q-6 -21 4 -16Q11 -14 9 -5L12 -2L5 -3L1 -8L-1 -1L-4 -4L-2 -9Z",
    wash(-7, -17, 4, -5, light, "#ac8156", "#383238", rust),
  );
  path("M-11 -10Q-2 -12 6 -8M-2 -9L-3 -4", light, 1.1);
  // A rolled leather cap with a spray of willow leaves.
  path(
    "M-9 -12Q-7 -20 2 -17Q10 -15 8 -7Q3 -14 -9 -12",
    wash(-5, -17, 2, -8, "#bc9865", "#756349", "#433635"),
  );
  for (let k = 0; k < (elder ? 26 : 8); k++) {
    const x = 4 + k * 0.43,
      y = -13 - 3 * Math.sin(k * 0.16) + wind * k * 0.016;
    rod(
      x,
      y,
      x + 3,
      y - 4 * Math.sin(k * 2.3),
      1.6,
      ["#4c5744", "#878559", "#ba9b5a", "#6b693f"][k % 4],
    );
  }
  ink.restore();
  ink.restore();
  const elbow = shoulder + 8 - 7 * drive - 6 * bow,
    joint = top + 14 - 5 * bow;
  rod(shoulder + 4, top + 3, elbow, joint, 9, shadow);
  rod(elbow, joint, shield + 3, level, 7, shadow);
  rod(elbow, joint - 2, shield + 3, level - 1, 3, ochre);
  disc(
    shoulder + 5,
    top + 4,
    7,
    6,
    wash(shoulder, top - 1, shoulder + 9, top + 9, light, ochre, rust, shadow),
  );
  path(`M${shoulder - 1} ${top + 5}q7 -1 13 2`, ochre, 1.7);
  ink.save();
  ink.translate(shield, level);
  ink.rotate(-0.14 - 0.18 * set + 0.18 * drive + 1.65 * bow);
  const rim = wash(-15, -20, 11, 18, light, ochre, "#604040", "#9f714a");
  const tilt = smoothUnit((bow - 0.38) / 0.62);
  const width = 4.5 * pose.turn - 7 * tilt;
  // A hammered sluice plate. The oak ribs and brass hinges turn with the hand.
  ink.scale(1 + width / 22, 1);
  const plate = "M-13 -14Q-4 -23 10 -16L12 5Q10 15 -2 22Q-12 15 -13 4Z";
  path(plate, wash(-12, -11, 9, 18, "#c5a16c", "#61503b", "#413e38", "#826549"));
  const oak = "M-11 -13Q-2 -19 9 -14L10 4Q9 13 -2 19Q-11 13 -11 3Z";
  path(oak, wash(-10, -11, 10, 5, "#72775b", "#515e52", "#364442", "#443d36"));
  ink.save();
  ink.clip(new Path2D(oak));
  for (let k = 0; k < 68; k++) {
    const u = ((k * 7.39) % 22) - 11,
      v = ((k * 23.6) % 36) - 19;
    rod(
      u,
      v,
      u + 0.6 * Math.sin(k),
      v + 3 + (k % 9),
      0.4 + (k % 3) * 0.5,
      ["#b3b18147", "#34322e78", "#67594777"][k % 3],
    );
  }
  for (const v of [-9, 6]) {
    path("M-12 " + v + "q9 -3 24 0", rust, 2.6);
    path("M-12 " + (v - 1) + "q9 -3 24 0", ochre, 1.4);
    for (const u of [-8, 4, 8]) disc(u, v - 1.6, 0.63, 0.68, light);
  }
  disc(-3, -2, 4, 5, bronze);
  disc(-4, -4, 1.5, 1, light);
  ink.restore();
  scumble(ink, plate, -15, -20, 30, 43, 1.35);
  ink.restore();
}
