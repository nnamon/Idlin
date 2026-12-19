const commonDrakeSize = 0.52;
function drakeBeat(pack, clock, aim, left, base, elder, depth, fall, size) {
  const falling = pack.finalCharge != null;
  const motion = falling ? pack.fall : clock;
  const age = motion - (pack.rush ?? -100);
  const charge = pack.finalCharge ?? pack.charge;
  const fraction = motion < pack.rootUntil - 1 ? 0 : motion % 1;
  const beat = age < 10 ? age : charge ? fraction - charge : -20;
  const target = age < 10 ? pack.landing : aim;
  const facing = pack.west ? 1 : -1;
  const alive = 1 - fall;
  const pulse = (start, peak, end) =>
    smoothUnit((beat - start) / (peak - start)) *
    (1 - smoothUnit((beat - peak) / (end - peak))) *
    alive;
  const coil = pulse(-12, -5, -2);
  const leap = pulse(-4.5, -1.8, 0.8);
  const reach = pulse(-4, 0, 9);
  const settle = pulse(-0.6, 1.1, 5);
  const spring = pulse(1, 4, 8.8);
  const recoil = Math.sin(Math.PI * smoothUnit((clock - pack.lastHit) / 4.5)) * (1 - reach) * alive;
  const rest = left - facing * (elder ? 23 : 0);
  const nose = pack.west ? 53 : 62;
  const contact = target ? target[0] - facing * size * nose : rest;
  const springDrake = pack.springDrake;
  const travel = falling ? smoothUnit((beat + 4) / 4) * (1 - smoothUnit(beat / 9)) : reach;
  const climb = springDrake ? smoothUnit((beat + 10) / 6) * (1 - smoothUnit((beat + 4) / 4)) : 0;
  const flight = climb * (1 - fall * fall);
  const stroke =
    flight * Math.sin((motion - 0.7) * 1.48) +
    (elder ? 0.48 * Math.sin(depth * Math.PI) * Math.sin((depth - 0.52) * Math.PI * 3) : 0);
  const turn = climb * (1 - travel);
  // The head leads the bank. The wing and the tail follow on the next beats.
  const bank = (start, end) =>
    Math.max(
      springDrake ? smoothUnit((beat + start) / 5) * (1 - smoothUnit((beat + end) / end)) : 0,
      elder ? Math.sin(Math.PI * (depth + (10 - start) * depth * (1 - depth) * 0.28)) : 0,
    ) * alive;
  return {
    left: rest + (contact - rest) * travel - facing * (depth * 16 + turn * 48),
    base: base - 39 * depth + (target ? target[1] - base : 0) * travel - turn * 54,
    lift:
      Math.sin(depth * Math.PI) * 20 + size * (leap * 22 + spring * 10) + 49 * flight + stroke * 2,
    flight,
    stroke,
    springDrake,
    glance: bank(11, 5),
    bank: bank(10, 4),
    trail: bank(9, 3),
    fall,
    coil: springDrake ? pulse(-16, -10, -7) : coil,
    leap,
    reach,
    settle,
    recoil,
    fold:
      pulse(-5, -3, 0) * -0.35 + pulse(-3, 0.4, 4) * 0.68 - pulse(1.3, 4.4, 8) * 0.25 + fall * 0.96,
    tuck: Math.max(leap, spring, flight, Math.sin(depth * Math.PI)),
    jaw: pulse(-5, -1, 0.8) + 0.3 * pulse(0.8, 2, 4),
    sway: alive * Math.sin(clock * 0.23),
    lash: pulse(-3, 1, 5) - 0.52 * pulse(1, 5, 9) + 0.7 * flight,
  };
}

// Each brush mark keeps its distance along the same anatomical curve.
function drakeArc(a, b, c, t) {
  const u = 1 - t;
  return u * u * a + 2 * t * u * b + t * t * c;
}
// Limit a spot to the projected space beside a curved spar. Start at the
// spot's station and project onto the tangent again as the rib bends away.
function ribGap(x, y, ax, ay, bx, by, cx, cy, t) {
  const dx = bx - ax,
    dy = by - ay;
  const bendX = cx - bx - dx,
    bendY = cy - by - dy;
  for (let n = 0; n < 3; n++) {
    const u = dx + t * bendX,
      v = dy + t * bendY;
    const gapX = x - drakeArc(ax, bx, cx, t),
      gapY = y - drakeArc(ay, by, cy, t);
    t = Math.max(0, Math.min(1, t + (u * gapX + v * gapY) / (2 * (u * u + v * v) || 1)));
  }
  return Math.hypot(x - drakeArc(ax, bx, cx, t), y - drakeArc(ay, by, cy, t));
}

function neckStation(head, level, shoulder, base, t) {
  const bend = head + (shoulder - head) * 0.38;
  const high = base + (level - base) * 0.18;
  const dx = (bend - head) * (1 - t) + (shoulder - bend) * t;
  const dy = (high - level) * (1 - t) + (base - high) * t;
  return [drakeArc(head, bend, shoulder, t), drakeArc(level, high, base, t), Math.atan2(dy, dx)];
}
function paintDrake(ink, pose, elder, right, mouth) {
  const { path, disc, rod, wash } = ironwork(ink);
  const { fall, coil, leap, reach, settle, recoil, fold, tuck, jaw, sway, lash } = pose;
  const { glance = 0, bank = 0, trail = 0 } = pose;
  const dark = "#342d32",
    bone = "#f4daad",
    edge = pose.springDrake ? "#e8e4b7" : elder ? "#cab679" : "#cfa779",
    copper = pose.springDrake ? "#497f79" : elder ? "#747353" : "#935941";
  const rump = 9 * fall + coil * 7 + settle * 6 - 2 * leap;
  const throat = 9 * coil + 5 * settle + 10 * fall - 3 * leap;
  const scales = wash(
    -8,
    -51 + throat,
    3,
    -6 + throat,
    edge,
    copper,
    elder || pose.springDrake ? "#43483c" : "#593f37",
    dark,
  );
  const breast = wash(-12, -45 + throat, -7, -12 + throat, bone, "#b68455", "#624032", dark);
  const swish = 9 * sway - 15 * lash + 6 * fall;
  ink.save();
  ink.translate(0, rump);
  const spine = right
    ? `M-8 -36C-42 -41 -47 ${-12 + swish} -76 -22Q-95 -28 -80 -51`
    : `M5 -32C41 ${-42 + 13 * trail} 39 ${-11 + swish + 16 * trail} ${79 - 21 * trail} ${-23 + 9 * trail}Q${96 - 16 * trail} ${-32 + 21 * trail} ${85 - 1 * trail} ${-44 + 26 * trail}`;
  const tail =
    spine +
    (right
      ? `Q-108 -28 -79 -17C-45 ${-1 + swish} -43 -33 -11 -14Z`
      : `Q${103 - 25 * trail} ${-30 + 22 * trail} ${82 - 22 * trail} ${-19 + 10 * trail}C49 ${-2 + swish + 17 * trail} 33 ${-19 + 8 * trail} 15 -11Z`);
  path(tail, scales);
  ink.save();
  ink.clip(new Path2D(tail));
  path(spine, copper, 8);
  path(spine, edge + "9e", 3);
  path(spine, bone, 0.84);
  const tailRoot = right ? [-8, -36] : [5, -32];
  const tailBend = right ? [-42, -41] : [41, -42 + 13 * trail];
  const tailSweep = right ? [-47, -12 + swish] : [39, -11 + swish + 16 * trail];
  const tailTip = right ? [-76, -22] : [79 - 21 * trail, -23 + 9 * trail];
  for (let i = 0; i < 100; i++) {
    const t = (i * 0.618) % 1,
      u = 1 - t;
    const at = (k) =>
      u ** 3 * tailRoot[k] +
      3 * u * u * t * tailBend[k] +
      3 * u * t * t * tailSweep[k] +
      t ** 3 * tailTip[k];
    const x = at(0),
      y = at(1) + (2 + ((i * 0.437) % 1) * 13) * (1 - t * 0.67);
    rod(
      x,
      y,
      x + (right ? -2 : 2),
      y + Math.sin(i) * 1.3,
      0.7 + (i % 3),
      i % 3 ? "#0f193129" : "#e5cdaa23",
    );
  }
  ink.restore();
  ink.restore();
  function leg(front, near) {
    // The wrist folds toward the breast. The hock trails behind the haunch.
    const lift = smoothUnit((tuck - (front ? 0 : 0.15)) / (front ? 0.88 : 0.85)) * (1 - fall);
    const hip = (front ? 15 : -16) + (near ? 0 : -6) + bank * (near ? -8 : 5);
    const top = -25 + (front ? throat : rump) + bank * (front ? 4 : -3);
    const sole = (near ? 0 : -4) - lift * (front ? 11 : 13) + bank * (front ? 1 : -1);
    const bend =
      hip + (front ? -8 - 4 * lift : 7 - 3 * lift) + (front ? -1 : 1) * (coil * 3 + fall * 4);
    const joint = top + (sole - top) * (front ? 0.53 : 0.61);
    const ankle = hip + (front ? 6 - 9 * lift : -7 - 5 * lift) + (front ? 3 : -3) * fall;
    const wrist = sole - 2.4;
    ink.save();
    ink.scale(right ? 1 : -1, 1);
    function segment(x, y, u, v, upper) {
      const length = Math.hypot(u - x, v - y);
      const angle = Math.atan2(v - y, u - x);
      const width = upper ? (front ? 0.9 : 1.14) : 0.72;
      // Project the overhead light onto this segment's local axes.
      const along = (Math.sin(angle) * length) / 16,
        across = Math.cos(angle) * width;
      const radius = (upper ? 7 : 4) / (along * along + across * across);
      const dx = along * radius,
        dy = across * radius;
      ink.save();
      ink.translate(x, y);
      ink.rotate(angle);
      ink.scale(length / 16, width);
      const outline = upper
        ? "M-4 -2C-2 -9 6 -9 11 -5Q19 -3 18 1C17 5 10 4 7 6Q-4 9 -4 -2Z"
        : "M-2 -2C1 -7 6 -4 11 -3L16 -3Q20 0 16 3C10 2 4 7 -1 3Z";
      path(
        outline,
        near
          ? wash(
              7 - dx,
              -dy,
              7 + dx,
              dy,
              copper,
              elder || pose.springDrake ? "#31474b" : "#602f29",
              dark,
            )
          : dark,
      );
      if (near) {
        path(upper ? "M-2 -4Q2 -9 9 -5Q5 -5 2 -3Z" : "M1 -4Q4 -6 12 -2L5 -2Z", edge + "45");
        path(upper ? "M0 4Q6 0 13 2Q7 3 4 5Z" : "M1 2L14 0L7 3Z", copper + "54");
        for (const [x, y] of upper
          ? [
              [1, -3],
              [5, -4],
              [9, -3],
              [3, 0],
              [7, -1],
              [11, -1],
            ]
          : [
              [4, -2],
              [7, -1],
              [10, -1],
              [13, -1],
            ]) {
          path(
            `M${x} ${y}q1 -1 3 0l-1 2q-2 0 -2 -2`,
            wash(
              x + 1 - dx / 4,
              y + 0.5 - dy / 4,
              x + 1 + dx / 4,
              y + 0.5 + dy / 4,
              edge + "78",
              copper + "7a",
              dark + "bf",
            ),
          );
        }
      }
      ink.restore();
    }
    segment(hip, top, bend, joint, true);
    segment(bend, joint, ankle, wrist, false);
    ink.translate(ankle, wrist);
    ink.rotate(lift * (front ? 0.73 : 1.17));
    path(
      "M-3 -1Q-2 -5 3 -3L9 -1Q10 2 5 2L-1 2Z",
      near ? wash(0, -4, 0, 2, copper, "#6a463a", dark) : dark,
    );
    for (const [x, y] of [
      [8, -1.6],
      [6, -0.8],
      [3.5, -0.3],
    ]) {
      ink.save();
      ink.translate(x, y);
      ink.rotate(lift * 0.35);
      disc(0, 0, 2.65, 1.45, near ? "#85553b" : dark);
      path(
        "M0 -1Q3 -1.7 4.2 2.5Q2 0.4 0 1Z",
        near ? wash(0, -1, 0, 2, bone, "#c8a471", "#6e473a") : "#493737",
      );
      ink.restore();
    }
    ink.restore();
  }
  leg(false, false);
  leg(true, false);
  function wing(far) {
    ink.save();
    ink.translate(
      right ? (far ? 9 : -4) : far ? -7 - 7 * bank : 6 * bank,
      -32 + throat - (far ? 5 : 0),
    );
    const close = Math.max(0, fold);
    const bearing = right ? -1 : 1;
    const sweep = pose.stroke ?? 0;
    const spread = pose.flight ?? 0;
    ink.rotate(
      bearing *
        ((far ? -0.26 : 0.08) +
          (far ? -0.24 : 0.2) * spread +
          (far ? -0.77 : 0.06) * bank +
          sway * 0.047 +
          Math.min(0.31, fold * 0.64) +
          coil * 0.12 +
          recoil * 0.1),
    );
    const palm = right ? [-21 - 12 * close, -55 + 39 * close] : [26 + 10 * close, -56 + 40 * close];
    const tips = right
      ? [
          [-78 + 4 * close, -15 - 10 * close],
          [-59, -8 - 8 * close],
          [-40, -1 - 9 * close],
          [-23, 2 - 4 * close],
        ]
      : [
          [86 - 5 * close, -22 - 4 * close],
          [68, -13 - 6 * close],
          [46, -4 - 6 * close],
          [26, -1 - 3 * close],
        ];
    palm[0] -= bearing * spread * 13;
    palm[1] += sweep * (far ? 17 : 22) - spread * 4;
    palm[0] += bank * (far ? -2 : 23);
    palm[1] += bank * (far ? 7 : 10);
    for (const [index, tip] of tips.entries()) {
      tip[0] += bearing * spread * (13 - index * 3);
      tip[1] += (sweep * 36 - spread * 8) * (1 - index * 0.2);
      tip[0] += bank * (far ? -25 + index * 5 : 5);
      tip[1] -= bank * (far ? 4 : 12 - index * 3);
    }
    const ridge = palm[1] + 14 - 18 * close;
    const skin = wash(
      palm[0],
      palm[1] - 3,
      right ? -49 : 44,
      2,
      pose.springDrake ? (far ? "#564153" : "#f1b99a") : far ? "#664741" : "#c99669",
      pose.springDrake ? (far ? "#352937" : "#a05158") : far ? "#4e2731" : "#865445",
      "#523c3c",
      dark,
    );
    let outline = `M${-6 * bearing} 4Q${4 * bearing} ${ridge} ${palm}Q${bearing * (right ? 54 : 62)} ${ridge - 10} ${tips[0]}`;
    for (const [tip, level] of tips.slice(1))
      outline += `Q${tip + 3 * bearing} ${level - 17 + 10 * close} ${tip} ${level}`;
    const membrane = `${outline}L${10 * bearing} 8Z`;
    path(membrane, skin);
    scumble(ink, membrane, -86, -110, 172, 135, 1.8);
    ink.save();
    ink.clip(new Path2D(membrane));
    for (const [index, [tip, level]] of tips.entries()) {
      const elbow = tip + (right ? 11 : -11);
      const spar = `M${palm}Q${elbow} ${ridge} ${tip} ${level}`;
      path(spar, "#30272745", 3);
      path(spar, far ? "#573541" : "#673c38", 2.2);
      path(spar, far ? "#b688677a" : "#dcb98e78", 0.84);
      if (index === 3) continue;
      const [nextX, nextY] = tips[index + 1];
      for (let mark = 0; mark < 42; mark++) {
        const t = 0.16 + 0.8 * ((mark * 0.618 + index * 0.13) % 1);
        const s = (mark * 0.371 + 0.23) % 1;
        const x = tip + (nextX - tip) * s;
        const y = level + (nextY - level) * s;
        const mid = x + (right ? 11 : -11);
        const end = t + 0.018 + 0.04 * s;
        rod(
          drakeArc(palm[0], mid, x, t),
          drakeArc(palm[1], ridge, y, t),
          drakeArc(palm[0], mid, x, end),
          drakeArc(palm[1], ridge, y, end),
          0.5 + s * 1.8,
          mark % 3 ? "#21132824" : "#ffd7a52e",
        );
      }
      // A strip between two curved ribs. Keep the pigment at fixed fractions
      // across the strip and along its length as the wrist turns.
      for (let vein = 1; vein <= 7; vein++) {
        const s = vein / 8;
        const x = tip + (nextX - tip) * s;
        const y = level + (nextY - level) * s;
        const mid = x - 11 * bearing;
        path(`M${palm}Q${mid} ${ridge} ${x} ${y}`, vein % 2 ? "#ffbf7229" : "#2e192239", 0.72);
        if (vein !== 4 || !pose.springDrake || far) continue;
        for (let spot = 0; spot < 4; spot++) {
          // The outer panel pinches near the wrist on the downstroke.
          const t = index === 0 ? 0.54 + spot * 0.05 : 0.45 + spot * 0.08;
          const px = drakeArc(palm[0], mid, x, t);
          const py = drakeArc(palm[1], ridge, y, t);
          const radius = Math.max(
            0,
            Math.min(
              ribGap(px, py, palm[0], palm[1], elbow, ridge, tip, level, t),
              ribGap(px, py, palm[0], palm[1], nextX - 11 * bearing, ridge, nextX, nextY, t),
            ) - 1.3,
          );
          disc(px, py, Math.min(radius, 1.8 - spot * 0.27), Math.min(radius, 1.2), "#e3bc879c");
        }
      }
    }
    ink.restore();
    const arm = `M${-8 * bearing} 2Q${2 * bearing} ${ridge} ${palm}`;
    const forearm = `${arm}l${2 * bearing} 4Q${14 * bearing} ${ridge + 14} ${9 * bearing} 3C${8 * bearing} 16 ${-13 * bearing} 11 ${-8 * bearing} 2Z`;
    path(forearm, wash(0, palm[1], bearing * 13, 9, far ? copper : edge, copper, dark));
    path(arm, far ? copper : edge, 1.15);
    path(`M${-3 * bearing} 1Q${7 * bearing} ${ridge + 2} ${palm}`, "#ffe8ba56", 1.8);
    ink.save();
    ink.clip(new Path2D(forearm));
    for (let i = 0; i < 58; i++) {
      const t = (i * 0.618) % 1,
        across = (i * 0.419 + 0.12) % 1;
      const x = drakeArc(
        (-8 + 17 * across) * bearing,
        (2 + 12 * across) * bearing,
        palm[0] + 2 * across * bearing,
        t,
      );
      const y = drakeArc(2 + across, ridge + 14 * across, palm[1] + 4 * across, t);
      rod(
        x,
        y,
        x + (1 + Math.sin(i) * 1.4) * bearing,
        y - 1.2 - (i % 3),
        0.7 + (i % 3),
        i % 3 ? "#11152527" : "#ffebbd26",
      );
    }
    ink.restore();
    ink.save();
    ink.translate(...palm);
    ink.scale(bearing, 1);
    path("M-3 2Q-3 -3 2 -4Q8 -6 9 -11Q9 -3 4 0L1 4Z", wash(-2, -6, 4, 2, bone, "#a6815e", dark));
    path("M-3 0Q-1 -4 3 -4Q6 -5 8 -8", far ? copper : bone, 1);
    ink.restore();
    ink.restore();
  }
  wing(true);
  const neck = right ? 28 : -34;
  const head = neck + (right ? 1 : -1) * (reach * 2 - coil * 8 - recoil * 5) + glance * 14;
  const level = -43 + throat + 13 * reach + 21 * fall - sway * 1.5 - 4 * recoil + glance * 9;
  const body = right
    ? `M${head + 7} ${level - 5}Q${head - 7} ${level - 10} 10 ${-39 + throat}C-27 ${-49 + rump} -38 ${-19 + rump} -13 ${-12 + rump}Q21 ${-5 + throat} ${head + 7} ${level + 5}Z`
    : `M${head - 8} ${level - 4}Q${head + 2} ${level - 12} -10 ${-39 + throat}C27 ${-51 + rump - 13 * bank} 41 ${-17 + rump - 8 * bank} 13 ${-13 + rump}Q-27 ${-3 + throat} ${head - 8} ${level + 6}Z`;
  path(body, scales);
  path(
    right
      ? `M${head + 6} ${level + 3}Q20 ${-13 + throat} -10 ${-14 + rump}Q18 ${-4 + throat} ${head + 6} ${level + 3}`
      : `M${head - 7} ${level + 2}Q-29 ${-13 + throat} 13 ${-15 + rump}Q-25 ${-3 + throat} ${head - 7} ${level + 2}`,
    breast,
  );
  leg(false, true);
  const shoulderX = right ? -4 : 6 * bank;
  const shoulderY = -32 + throat;
  ink.save();
  ink.clip(new Path2D(body));
  for (const [row, t] of [0.94, 0.79, 0.63, 0.46, 0.3, 0.15, 0.02].entries()) {
    const [x, y, angle] = neckStation(head, level, shoulderX, shoulderY, t);
    ink.save();
    ink.translate(x, y);
    ink.rotate(angle);
    if (right) ink.scale(1, -1);
    for (let i = 0; i < 15; i++) {
      const a = i + row * 15;
      const across = Math.sin(a * 32) * 3;
      const y = Math.cos(a * 4.1) * (7 + t * 6) + 2;
      rod(across, y, across + 1.5, y - 1.4, 1 + (a % 3), a % 3 ? "#0f193128" : "#f2daae33");
    }
    for (const [offset, h, span] of [
      [0, 5.6, 4.3],
      [-1.4, 1.2, 5.2],
      [0, -3.1, 4.6],
      [-1, -6.8, 4.1],
    ]) {
      ink.save();
      ink.translate(
        offset + 0.53 * Math.cos(row + h),
        h * (0.63 + 0.54 * t) + 0.8 * Math.sin(row * 2 + h),
      );
      ink.rotate(0.21 * Math.cos(h + row));
      const plate = `M-2 -1Q0 -3 ${span - 2} -0.6Q${span - 3} 3.6 -2 1Z`;
      path(plate, wash(0, -2, 0, 2.2, h > 4 ? copper : edge + "cc", copper + "aa", dark + "ab"));
      path("M-1 -1Q0 -1.8 1 -1.2", bone + "69", 0.53);
      ink.restore();
    }
    ink.restore();
  }
  ink.restore();
  wing(false);
  ink.save();
  ink.translate(shoulderX, shoulderY);
  ink.scale(right ? -1 : 1, 1);
  const shoulder = "M-15 1C-12 -5 -6 -7 -3 -10Q-2 -5 6 -7L4 -3L9 -5Q10 6 0 10C-9 12 -14 7 -15 1Z";
  path(shoulder, wash(-6, -9, 0, 11, edge, copper, dark));
  for (const [across, top, span] of [
    [-10, -6, 6],
    [-5, -7, 5],
    [-12, -2, 7],
    [-6, -3, 7],
    [0, -4, 5],
    [-14, 3, 6],
    [-9, 2, 7],
    [-3, 1, 6],
    [2, 0, 5],
    [-8, 6, 6],
    [-2, 5, 5],
  ]) {
    const plate = `M${across} ${top}q${span * 0.65} -2 ${span} 0q-1 5 -${span} 0`;
    path(plate, wash(across, top - 1, across + 1, top + 3, edge, copper, "#20242ae5"));
  }
  scumble(ink, shoulder, -18, -12, 31, 26, 1.4);
  ink.restore();
  leg(true, true);
  ink.save();
  ink.translate(head, level);
  const tilt = (right ? 1 : -1) * (0.12 + 0.18 * reach - 0.29 * coil - 0.17 * fall);
  ink.rotate(tilt);
  if (mouth) {
    const u = right ? 23 : -27 + glance * 9;
    const v = 3 + jaw * 5 + (right ? 0 : glance * 6);
    mouth[0] = head + u * Math.cos(tilt) - v * Math.sin(tilt);
    mouth[1] = level + u * Math.sin(tilt) + v * Math.cos(tilt);
  }
  const crest = wash(0, -20, 0, 2, bone, "#bf834d", "#4f302e");
  const mask = wash(-7, -13, -6, 5, edge, copper, dark);
  // The chin turns as one piece about the cheek. Only the soft palate opens out.
  function mandible(pivot, length, tilt, facing) {
    ink.save();
    ink.translate(pivot, 2);
    ink.scale(facing, 1);
    ink.rotate(tilt);
    const angle = 0.46 * jaw;
    const tip = length * Math.cos(angle);
    const drop = length * Math.sin(angle);
    path(`M-2 -2L${length - 1} -1L${tip - 1} ${drop}Q4 ${drop * 0.63 + 3} -2 1Z`, "#321c29");
    path(`M2 1Q6 ${drop * 0.38} ${tip - 2} ${drop}L7 ${drop * 0.6 + 1}Z`, "#a45851");
    ink.rotate(angle);
    const chin = `M-3 -1Q8 1 ${length} 0Q${length - 1} 4 ${length - 7} 4Q1 5 -3 1Z`;
    path(chin, wash(0, 0, 0, 4, "#bc8260", copper, dark));
    path(`M2 1Q10 2 ${length - 1} 0.5`, bone + "bb", 0.76);
    path("M-1 2L3 3M5 3L8 3.2", edge + "7c", 0.7);
    ink.restore();
    ink.save();
    ink.translate(pivot, 2);
    ink.scale(facing, 1);
    ink.rotate(tilt);
    for (const [x, h] of [
      [length - 4, 2.7],
      [length - 8, 1.6],
      [length - 11, 1.2],
    ]) {
      path(
        `M${x - 1} -1l1 ${Math.min(jaw * 5, h) + 0.8} 0.8 ${-Math.min(jaw * 5, h) - 0.8}Z`,
        bone,
      );
    }
    ink.restore();
  }
  if (right) {
    path(
      "M9 -7C1 -16 -10 -12 -18 -23Q-16 -14 -8 -11Q-16 -9 -21 -15Q-17 -7 -9 -5L-14 -2Q-8 -2 -3 4L5 6Z",
      crest,
    );
    path("M-15 -19Q-10 -14 -3 -14M-17 -11Q-12 -8 -6 -8", bone, 0.82);
    mandible(1, 23, 0, 1);
    const skull =
      "M-9 -3Q-6 -14 3 -13Q10 -13 14 -7Q17 -5 21 -6Q26 -6 25 1L23 3Q22 1 18 2L9 3Q2 8 -9 -3Z";
    path(skull, mask);
    scumble(ink, skull, -10, -14, 36, 23, 1.6);
    path("M-6 -8Q0 -16 10 -10M13 -8Q18 -4 22 -5M1 -4Q-2 -2 -6 -2M13 1L22 0", edge, 0.9);
    path("M3 -6Q8 -7 12 -5Q8 0 3 -6", dark);
    disc(8, -4.8, 1.85, 1.6, "#edb35c");
    disc(8.5, -4.8, 0.62, 1.48, dark);
    disc(7.5, -5.6, 0.6, 0.52, bone);
    path("M1 -9Q7 -6 12 -7M20 -3L23 -4", bone, 0.85);
    disc(21, -2, 1.45, 0.8, dark);
  } else {
    // The snout swings farther than the orbit. Keep the hinge under the
    // cheek and let the far horn come out from behind the crown.
    const g = glance,
      nose = -28 + 9 * g,
      lip = 2 + 6 * g,
      eye = -11 + 6 * g;
    if (g > 0) path(`M-6 -8Q-4 -11 ${-5 - 6 * g} ${-11 - 12 * g}Q${-9 - 7 * g} -10 -10 -6Z`, crest);
    path(
      `M-12 -9C-4 -17 7 -11 ${17 + 3 * g} -23Q${14 + 2 * g} -14 ${5 + 2 * g} -10Q14 -9 ${18 + g} -14Q15 -7 ${5 + g} -5L${12 + g} ${-2 + g}Q3 -2 -4 4Z`,
      crest,
    );
    path(`M${14 + 2 * g} -19Q${9 + g} -15 ${-2 + 2 * g} -14M${14 + g} -11L6 -8`, bone, 0.9);
    mandible(-4, Math.hypot(-nose - 5, lip - 2), Math.atan2(lip - 2, -nose - 5), -1);
    const skull = `M${-6 + 9 * g} ${4 - 2 * g}Q${-10 + 2 * g} ${1 + 7 * g} ${nose + 8} ${lip}Q${nose + 2} ${lip - 1 + 3 * g} ${nose} ${lip + 2 - 2 * g}Q${nose - 3} ${lip - 5} ${nose + 3} ${lip - 7}Q${-19 + 5 * g} ${-5 + 2 * g} ${-16 + 3 * g} -9C${-11 - 4 * g} -15 0 -15 ${7 + g} -5Q${3 + 7 * g} 3 ${-6 + 9 * g} ${4 - 2 * g}Z`;
    path(skull, mask);
    scumble(ink, skull, -32 + 9 * g, -15, 41 - 8 * g, 22 + 4 * g, 1.6);
    path(
      `M${nose} ${lip - 4}Q${nose + 1} ${lip - 7} ${nose + 5} ${lip - 6}L${-17 + 5 * g} ${-6 + 2 * g}M${-15 + 3 * g} -10Q${-8 + 4 * g} -15 ${5 * g} -10M${eye + 4} -4Q${-3 + 6 * g} -1 ${3 + 4 * g} -2M${nose + 4} ${lip - 2}L${-14 + 5 * g} ${1 + 3 * g}`,
      edge,
      0.84,
    );
    path(`M${eye - 4} -5Q${eye + 1} -9 ${eye + 5} -6Q${eye + 1} 0 ${eye - 4} -5`, dark);
    disc(eye, -5.6, 2, 1.76, "#edb35c");
    disc(eye - 0.5, -5.6, 0.72, 1.64, dark);
    disc(eye - 1.4, -6.4, 0.58, 0.54, bone);
    path(
      `M${eye - 4} -7Q${eye + 2} -7 ${eye + 7} -10M${nose + 2} ${lip - 5}L${nose + 5} ${lip - 5}`,
      bone,
      0.87,
    );
    disc(nose + 4 + g, lip - 4 + 2 * g, 1.5, 0.8, dark);
    if (g > 0) disc(nose + 0.6, lip - 2, 0.84 * g * g * g, g, dark);
  }
  ink.restore();
}
