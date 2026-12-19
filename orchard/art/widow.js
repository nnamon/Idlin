function widowBeat(pack, clock, aim, left, base, depth, fall) {
  const age = clock - (pack.rush ?? -100);
  const broken = clock - (pack.broken ?? -100);
  const interrupted = broken < 5 && pack.interruptedCharge;
  const beat = interrupted
    ? -pack.interruptedCharge
    : age < 14
      ? age
      : pack.charge
        ? (clock % 1) - pack.charge
        : -25;
  const target = age < 14 ? pack.landing : aim;
  const pulse = (start, crest, end) =>
    smoothUnit((beat - start) / (crest - start)) *
    (1 - smoothUnit((beat - crest) / (end - crest))) *
    (1 - fall) *
    (interrupted ? 1 - smoothUnit(broken / 5) : 1);
  const draw = pulse(-18, -6, -1);
  const cast = pulse(-6, -0.8, 10);
  const trail = pulse(-4, 2, 13);
  const recoil = Math.sin(Math.PI * smoothUnit((clock - pack.lastHit) / 5)) * (1 - fall);
  const near = target ? snowStance(target[1]) : 0;
  const chill = target && !pack.spent && !fall && beat >= -5 && beat < 12 && !interrupted;
  // She sights the bank before her shoulders and train come to rest.
  const arrival = 1 - depth;
  const lift = smoothUnit((arrival - 0.11) / 0.49);
  const settle = smoothUnit((arrival - 0.56) / 0.31);
  return {
    lid: Math.max(1 - smoothUnit((arrival - 0.04) / 0.16), smoothUnit(fall / 0.55)),
    swing:
      0.11 * Math.sin(3 * Math.PI * arrival) * Math.sin(Math.PI * arrival) + 0.12 * (trail - cast),
    nod: -0.29 * (1 - lift) + 0.065 * (lift - settle),
    turn: 1 - smoothUnit((arrival - 0.29) / 0.65),
    left: left + depth * 68 + draw * 5 - cast * 10 + recoil * 6,
    base: base - depth * 33,
    rise: Math.sin(clock * 0.14) * 2.4 + draw * 7 + Math.sin(depth * Math.PI) * 4.5,
    wind:
      Math.sin(clock * 0.11) * 4 +
      trail * 13 -
      5 * draw +
      10 * (1 - smoothUnit((arrival - 0.49) / 0.51)) -
      2.5 * (settle - smoothUnit((arrival - 0.87) / 0.13)),
    draw,
    cast,
    trail,
    recoil,
    fall,
    clock,
    sink: fall ? smoothUnit((clock - pack.fall - 0.6) / 9) : 0,
    crown: fall ? smoothUnit((clock - pack.fall - 7) / 5.6) : 0,
    frost: chill ? smoothUnit((beat + 5) / 5) : 0,
    thaw: age < 12 ? smoothUnit((age - 3) / 9) : 0,
    target: chill ? [target[0] - 15 * near, target[1] + 10 * near] : null,
  };
}

function chillIce(scene, pose, size) {
  const { left, base, fall, sink, target, frost, thaw } = pose;
  const { path, disc, rod } = ironwork(scene);
  scene.save();
  scene.globalAlpha *= 1 - sink;
  disc(left + 3, base, 26 * size, 4 * size, "#111e383f");
  disc(left, base - 1, 15 * size, 2 * size, "#12243874");
  for (const [start, end, level] of [
    [-23, 5, 1],
    [-7, 16, 3],
    [-10, 3, 5],
    [10, 24, 0],
  ])
    rod(left + start * size, base + level, left + end * size, base + level - 0.5, 0.9, "#dae5ef80");
  scene.restore();
  if (fall) {
    scene.save();
    scene.globalAlpha *= Math.sin(Math.PI * (sink + pose.crown) * 0.5);
    for (const width of [21, 36]) {
      const spread = width * (0.4 + 0.55 * (sink + pose.crown));
      path(
        `M${left - spread} ${base - 2}q${spread} ${spread * 0.35} ${spread * 2} 0`,
        "#d2e5e6",
        1.25,
      );
    }
    scene.restore();
  }
  if (!target || !frost) return;
  scene.save();
  scene.globalAlpha *= 1 - thaw;
  const point = (part, offset) => [
    left + (target[0] - left) * part,
    base + (target[1] - base) * part + offset,
  ];
  const ice = [
    [0, 0],
    [0.21, -2],
    [0.39, 1],
    [0.62, 2],
    [0.71, 1],
    [0.88, -1],
    [1, 0],
  ];
  for (let index = 1; index < ice.length; index++) {
    const [start, level] = ice[index - 1],
      [end, tip] = ice[index];
    if (frost <= start) break;
    const piece = Math.min(1, (frost - start) / (end - start));
    const from = point(start, level),
      to = point(start + (end - start) * piece, level + (tip - level) * piece);
    rod(...from, ...to, 6, "#42748840");
    rod(...from, ...to, 2, "#254263b8");
    rod(from[0], from[1] - 1, to[0], to[1] - 1, 1.2, "#e2ffff");
    if (index > 1) {
      const side = index % 2 ? 1 : -1;
      const [root, bed] = from;
      const spread = piece * (9 + (index % 3) * 3);
      path(
        `M${root} ${bed}l${-spread * 0.38} ${spread * side * 0.44}l${-spread * 0.8} ${spread * side * 0.24}l${spread * 0.7} ${-spread * side * 0.38}Z`,
        "#e4ffffd9",
      );
      rod(
        root - spread * 0.38,
        bed + spread * side * 0.44,
        root - spread * 0.48,
        bed + spread * side,
        1,
        "#dcf6f6",
      );
      rod(root, bed, root - spread * 0.76, bed - spread * 0.26 * side, 0.85, "#d2f5f9");
    }
  }
  scene.restore();
}

function rimeAtFeet(scene, age, stagger) {
  const { path, rod } = ironwork(scene);
  const life = stagger - 1;
  const bloom = smoothUnit(age / Math.min(2.5, life * 0.4));
  const thaw = smoothUnit((age - life * 0.48) / (life * 0.52));
  scene.save();
  scene.globalAlpha *= 1 - thaw;
  if (bloom) {
    for (const [root, tip, height] of [
      [-9, -17, 12],
      [-5, -8, 7],
      [6, 9, 18],
      [9, 19, 12],
      [11, 23, 5],
    ]) {
      const peak = -height * bloom + Math.min(4, thaw * height);
      const edge = root + (tip - root) * bloom;
      path(`M${root - 4} 0L${edge} ${peak}L${root + 5} 0Z`, "#385779cf");
      path(`M${root - 4} 0L${edge} ${peak}L${root} -2Z`, "#d9fcff");
      rod(root, 0, edge + 3, peak * 0.6, 1.1, "#87c7db");
    }
  }
  scene.restore();
}

function widowFace(ink, lid, tilt, swing) {
  const { path, disc, wash } = ironwork(ink);
  const cheek = -7.7,
    lip = -8.2,
    chin = -6.5;
  const jaw = 1.8,
    temple = 0.4;
  const outline = `M-8 -2.3C-7.3 -10 2 -11 6 -6Q10 0 ${jaw} 5.8C${jaw - 1} 7.4 ${chin + 2} 9.6 ${chin} 9.65Q${chin - 1.38} 9.7 -7.68 8.62Q-7.25 7.8 -7.91 7.24Q-8.45 6.96 -8.1 6.45Q-8.38 6.15 -8.05 5.8L${cheek} 4Q${cheek - 0.32} 2.7 ${cheek} .35Q-8.23 -.65 -8 -2.3Z`;
  path(outline, wash(-8, -3, 5, 3, "#ebd5b7", "#dfbda9", "#bd9489", "#936871", "#503746"));
  function bloom(cx, cy, r, color) {
    const g = ink.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    disc(cx, cy, r, r, g);
  }
  ink.save();
  ink.clip(new Path2D(outline));
  bloom(-5, -4, 6, "#fff1d0ca");
  bloom(-4, 3, 4.5, "#fae3bfb8");
  bloom(-3.4, 4.4, 3.3, "#b14c5468");
  bloom(chin, 8.4, 2, "#ffe1bcac");
  const near = -5.54;
  scumble(ink, outline, near - 11, -10, 24, 21, 0.36);
  function eye(cx, cy, w) {
    ink.save();
    ink.translate(cx, cy);
    bloom(0.2, -0.22, w * 1.57, "#5e3149a3");
    path(`M${-w} -1.39Q-.17 -2.37 ${w + 0.62} -1.28Q.38 -1.75 ${-w} -.98Z`, "#4e3440");
    const upper = -0.93 + 1.9 * lid;
    const opening = `M${-w} .2Q0 ${upper} ${w} -.16Q.26 .98 ${-w} .2Z`;
    ink.save();
    ink.clip(new Path2D(opening));
    path(opening, "#ebe2cc");
    disc(-w * 0.22, 0.12, 0.56, 0.68, "#39404a");
    disc(-w * 0.28, 0.08, 0.32, 0.47, "#181324");
    disc(-w * 0.31, 0.02, 0.17, 0.16, "#fff6eb");
    ink.restore();
    path(
      `M${-w} .22Q-.26 ${upper - 0.17} ${w + 0.46} -.34Q.68 ${upper + 0.41} ${-w} .35Z`,
      "#281b2b",
    );
    path(`M${-w * 0.75} .68Q.11 1.14 ${w * 0.86} .32`, "#925f59", 0.22);
    ink.restore();
  }
  eye(near, 0.55, 1.42);
  ink.restore();
  const tip = -9.39,
    ridge = -7.69;
  path(
    `M${ridge} -.96Q${ridge + 0.24} .5 ${tip + 0.28} 3.07Q${tip - 0.32} 3.87 ${tip + 0.51} 4.06L${tip + 1.3} 4.24Q${tip + 2.08} 4.59 ${tip + 2.94} 3.78L${ridge + 1} 2.41Z`,
    wash(tip, 2, tip + 2.89, 3.1, "#fbe9cd", "#ebc3a6", "#c4907c", "#aa69684d"),
  );
  path(`M${tip + 0.28} 3.83q.74 .31 1.3 .03q.91 -.47 1.34 .13q-1.13 -.04 -1.79 .45Z`, "#844b4c");
  path(`M${ridge} .06Q${ridge - 0.16} 1.36 ${tip + 0.34} 3.21`, "#fff3d1bb", 0.28);
  const cupid = -8.1,
    corner = -5.44;
  path(
    `M${lip - 0.25} 6.19Q${cupid} 5.52 ${cupid + 0.47} 5.79Q${cupid + 1.1} 5.48 ${corner} 6.07Q${cupid + 1.55} 6.42 ${cupid + 0.4} 6.77Q${lip} 6.9 ${lip - 0.25} 6.19Z`,
    "#974a52",
  );
  path(`M${lip} 6.21Q${cupid + 1} 6.12 ${corner} 6.07`, "#592e3d", 0.23);
  disc(cupid + 0.62, 6.57, 0.69, 0.16, "#e49789");
  disc(temple, 2.8, 1.45, 2.25, "#bb8274");
  disc(temple, 2.6, 0.84, 1.36, "#84555a");
  const lock = wash(temple - 2, -5, temple + 6, 4, "#38232b", "#694044", "#2c2032", "#141529");
  path(
    `M-8 -3.42C-7 -12 8 -13 10 -3Q14 10 8 17Q${temple + 1} 12 ${temple + 0.6} 5Q${temple + 2} .39 ${temple - 1} 1.8Q${temple - 0.14} -1.82 ${temple - 4} -4.84Q-5 -6 -8 -3.42Z`,
    lock,
  );
  for (let i = 0; i < 5; i++)
    path(
      `M${-7 + 0.47 * i} ${-5 - 0.6 * i}Q${temple - 1.9 + i} ${-7 - i} ${temple + 0.26 * i} ${0.36 - 0.61 * i}`,
      i % 2 ? "#b7785969" : "#f2c99b51",
      0.23,
    );
  path(`M${temple + 0.34} 1.8q-1 -.17 -.8 1.5q.56 -1.06 1.06 -.26`, "#e1a18b", 0.22);
  path(
    `M${temple - 0.22} 1.18Q${temple - 1.7} 4.1 ${temple - 0.55} 5.1T${temple - 1.2} 8.6`,
    "#57323b9e",
    0.28,
  );
  ink.save();
  ink.translate(temple, 4.5);
  ink.rotate(-tilt + swing);
  ink.translate(-temple, -4.5);
  path(`M${temple} 4.5q-.54 2.12 .09 3.7`, "#daa971", 0.29);
  disc(temple, 8.25, 0.64, 0.93, "#dab885");
  disc(temple - 0.14, 8.08, 0.43, 0.61, "#fff2d6");
  ink.restore();
}

function paintWidow(ink, pose, elder) {
  const { path, disc, rod, wash } = ironwork(ink);
  const { wind, rise, draw, cast, recoil, trail, sink, crown, clock } = pose;
  const dark = "#15172b",
    pearl = "#f1f0d8",
    edge = "#bad6d8";
  const hair = wash(-12, -72, 12, -28, "#493644", "#241d32", "#111527");
  const velvet = wash(-14, -42, 15, -37, "#728997", "#2c4459", "#192034", "#383149");
  const lace = wash(-13, -70, 21, -10, "#eff1de", "#a9c2cced", "#556985c7", "#22243f5e");
  const turn = pose.turn;
  const head = -7 + 2.5 * turn + draw * 4 - 7 * cast + 4 * recoil;
  const level = -72 - rise + cast * 6 - 4 * recoil;
  const waist = -34 - rise * 0.62;
  const end = 42 + wind;
  const reach = -25 + 19 * turn + 12 * draw - 26 * cast + recoil * 5;
  const wrist = -40 + 10 * turn - 22 * draw + 15 * cast - rise;
  const fringe = 4 * Math.sin(clock * 0.17 - 0.7) + 10 * trail;
  ink.save();
  ink.beginPath();
  if (!pose.ashore) {
    ink.rect(-112, -152, 240, 154);
    ink.clip();
  }
  if (pose.ashore) {
    ink.translate(0, -28);
  }
  ink.save();
  ink.translate(0, 105 * sink);
  const train = `M${head} ${level - 7}C26 ${level - 8} 6 -29 ${end + 7} ${-16 + fringe * 0.4}Q${end - 2} -11 ${end - 13} -14L${end - 7} -7Q8 -10 -9 -27Z`;
  path(train, lace);
  const farHand = -19 - 9 * turn - 14 * cast + 3 * draw;
  const farLevel = -30 - 15 * draw - 6 * trail - rise;
  path(
    `M${head - 4} ${level + 17}Q-14 -44 ${farHand} ${farLevel - 2}L${farHand - 1} ${farLevel + 2}Q-16 -11 0 -33Z`,
    velvet,
  );
  ink.save();
  ink.translate(farHand, farLevel);
  ink.rotate(0.25 + 0.29 * draw - 0.18 * cast);
  path(
    "M1 -1.6Q-3 -2.15 -5.74 -.87L-6 .87Q-4.8 1.68 .8 1.4Z",
    wash(-3, -2, -3, 1.5, "#b2c8ca", "#7695a7", "#48677d"),
  );
  for (let i = 0; i < 4; i++)
    path(
      `M-5 ${i * 0.51 - 0.86}q-2.1 ${i * 0.3 - 0.72} ${[-3.6, -4.4, -4, -3][i]} ${i * 0.48 - 1}`,
      i === 0 ? "#c2d2ce" : "#87a6b5",
      0.71,
    );
  path("M-2 .4Q-4 -2 -5.4 -2.44", "#a4c2cb", 0.86);
  ink.restore();
  path(`M${head + 7} ${level - 5}C26 -55 12 -27 ${end + 5} ${-16 + fringe * 0.4}`, edge, 1.2);
  path(
    `M${head - 5} ${level}Q${head - 6} ${level + 16} -15 ${waist - 15}L-5 ${waist}L12 ${waist - 8}L${head + 11} ${level}Z`,
    hair,
  );
  const gown = `M${head - 4} ${level + 12}Q${head - 13} ${level + 20} -9 ${waist}C-8 -23 -21 -10 -27 -5Q-13 -9 -7 -4L-3 -7Q15 0 ${end} -6Q17 -13 9 ${waist}L${head + 16} ${level + 16}Z`;
  path(gown, velvet);
  if (pose.ashore) {
    const skirt =
      "M-10 -35Q-16 -5 -19 7L-31 26Q-23 25 -19 28L-7 26Q-5 30 4 27Q14 23 18 28L40 25Q26 13 19 -6L9 -35Z";
    path(skirt, wash(-23, 4, 27, 16, "#a3b4b1", "#536778", "#34384c", "#667383", "#37364a"));
    ink.save();
    ink.clip(new Path2D(skirt));
    for (let i = 0; i < 47; i++) {
      const side = ((i * 0.618) % 1) - 0.5;
      const root = side * 18,
        tip = side * 62 + wind * 0.25;
      path(
        "M" + root + " -27 Q" + side * 25 + " 8 " + tip + " " + (26 + 3 * Math.cos(i)),
        ["#eff1d425", "#2d293e77", "#a4b0ae66", "#5153696e"][i % 4],
        0.6 + (i % 4) * 0.5,
      );
    }
    ink.restore();
    scumble(ink, skirt, -31, -34, 69, 65, 0.68);
  }
  path(`M-8 ${waist - 3}Q-4 -20 -20 -8L-12 -10L-10 -6L0 ${waist}Z`, "#798e9e9c");
  path(`M3 ${waist}Q4 -13 18 -6L${end - 8} -6Q13 -10 3 ${waist}`, "#101729");
  for (const [root, tip, hem] of [
    [-7, -21, -6],
    [-4, -10, -7],
    [0, -5, -4],
    [3, 9, -5],
    [6, 18, -7],
    [9, 30, -6],
  ]) {
    clothThread(
      ink,
      root,
      waist,
      root + wind * 0.2,
      -16,
      tip + fringe * 0.39,
      pose.ashore ? hem + 30 : hem,
      "#c4d9d971",
    );
    path(
      `M${root} ${waist}Q${root + wind * 0.2} -16 ${tip + fringe * 0.39} ${pose.ashore ? hem + 30 : hem}`,
      "#90b4bf80",
      1.15,
    );
  }
  path(`M-11 ${waist - 2}Q-3 ${waist + 2} 10 ${waist - 4}`, "#ab9271", 2);
  path(`M-8 ${waist}Q-3 -17 -10 -12`, "#d8c698", 0.85);
  disc(-10, -11, 1.1, 1.7, pearl);
  const tilt = -0.085 + pose.nod + 0.25 * draw - 0.29 * cast + 0.13 * recoil - 0.34 * sink;
  ink.save();
  ink.translate(head, level);
  const roll = () => {
    ink.translate(2, 5);
    ink.rotate(tilt);
    ink.translate(-2, -5);
  };
  // The hair falls behind the nape. Keep the collar on the shoulders.
  ink.save();
  roll();
  path("M-9 -1C-12 -14 7 -15 10 -6Q15 4 10 17Q4 12 -3 8Z", hair);
  ink.restore();
  const throat = 2 - 5.9 * Math.cos(tilt) - tilt;
  const nape = 2 + 5.14 * Math.cos(tilt) + 2 * Math.sin(tilt);
  const neck = `M${throat} 4Q${throat + 1.1} 11 -3.8 13.5Q-4.5 15 -10 17.6Q-3 24 9.8 18Q5.7 15 ${nape} 3Z`;
  path(neck, wash(-3, 11, 7, 13, "#c79887", "#e3caaf", "#c0a197", "#674655"));
  scumble(ink, neck, -11, 3, 22, 20, 0.39);
  ink.save();
  ink.clip(new Path2D(neck));
  path("M-6 6L8 2L7 9Q2 8 -4 14Z", wash(-1, 7, 1, 13, "#472932", "#71455298", "#73394c00"));
  path("M5 6Q4 11 -2 18Q2 15 6 9Z", "#82565334");
  path("M-9 17Q-4 16 -2 18Q3 16 7 17", "#fff1d068", 0.37);
  ink.restore();
  path(
    "M-10 17Q-4 23 10 17L11 20Q0 26 -10 19Z",
    wash(-9, 17, 9, 19, "#46506a", "#27253b", "#131d34"),
  );
  path("M-10 17Q-5 23 10 17", "#bc9b74", 0.65);
  path("M-9 17Q-4 25 8 18", "#ebce9a", 0.28);
  disc(-2, 21, 1.1, 1.65, "#947858");
  disc(-2.2, 20.75, 0.76, 1.25, pearl);
  roll();
  widowFace(ink, pose.lid, tilt, pose.swing);
  path("M-12 3Q-13 -14 2 -13Q18 -13 17 16L11 21Q10 -13 -4 -8Q-10 -7 -12 3Z", lace);
  path("M-12 2Q-11 -11 0 -11Q10 -10 13 5", pearl, 0.71);
  ink.restore();
  const elbow = -14 + 16 * turn + 4 * draw - 9 * cast;
  const bend = -34 - rise - 6 * draw;
  const sleeve = `M${head + 11} ${level + 17}Q${head + 4} ${level + 11} ${elbow} ${bend - 5}L${reach} ${wrist - 3}L${reach - 2} ${wrist + 3}Q${elbow - 2} ${bend + 20 + 6 * trail} ${elbow + 10} ${bend + 7}L${head + 16} ${level + 27}Z`;
  path(sleeve, lace);
  path(
    `M${head + 10} ${level + 17}Q${head} ${level + 18} ${elbow} ${bend - 3}L${reach} ${wrist - 2}`,
    edge,
    1.9,
  );
  path(`M${reach + 1} ${wrist + 1}Q${elbow} ${bend + 7} ${elbow + 6} ${bend + 5}`, "#40566f", 1.8);
  ink.save();
  ink.translate(reach, wrist);
  ink.rotate(0.19 + draw * 0.73 - cast * 0.72);
  path(
    "M1.4 -1.9Q-.6 -1.52 -2.3 -2.35C-4 -3.23 -5 -2.41 -6.35 -1.42L-6.03 .85Q-4.84 1.93 -3.17 1.52Q-.66 1.1 .93 1.9Z",
    wash(-4, -2, -4, 2, pearl, edge, "#70909e"),
  );
  for (const [x, y, dx, dy] of [
    [-5, 0.85, -2.22, 1.28],
    [-5.5, 0.46, -3.24, 0.63],
    [-5.74, -0.19, -3.88, -0.35],
    [-5.59, -1.32, -3.65, -1.33],
  ]) {
    const digit = `M${x} ${y}q${dx * 0.44} ${dy - 0.32} ${dx} ${dy}`;
    path(digit, "#668798", 0.97);
    path(digit, edge, 0.68);
  }
  path("M-2.16 -.55Q-3.33 -.98 -4.32 -2.66L-5.63 -3.79", "#7c949a", 1.3);
  path("M-2.45 -.83Q-3.33 -1 -4.28 -2.9L-5.63 -3.87", pearl, 0.86);
  rod(0, -3, -1, 3, 2, "#b19e80");
  ink.restore();
  const veil = `M${head + 5} ${level - 9}C${head + 28} ${level} ${14 + wind} -25 ${end - 1} -10Q${end - 21} -8 9 -21L14 -14Q4 -15 0 -26Q14 -47 ${head + 5} ${level - 9}`;
  path(veil, lace);
  for (const [root, tip, height] of [
    [8, 13, -16],
    [11, 17, -19],
    [14, end - 9, -12],
    [16, end, -11],
  ]) {
    clothThread(ink, head + root, level + 1, root + wind * 0.5, -27, tip, height, "#fffbea96");
    path(
      `M${head + root} ${level + 1}Q${root + wind * 0.5} -27 ${tip} ${height}`,
      "#d4e3e191",
      0.85,
    );
  }
  ink.restore();
  ink.translate(head, level + 105 * sink + 33 * crown);
  roll();
  ink.translate(1, -10);
  ink.rotate(0.007 * wind + 0.09 * trail + 0.46 * crown);
  if (elder) {
    for (const stem of [
      "M2 3Q-18 3 -25 -18L-28 -34M-20 -10Q-28 -12 -35 -24M-24 -15L-20 -29M-11 -3Q-16 -12 -12 -20",
      "M2 4Q23 -4 24 -19L32 -33M20 -9L35 -18L39 -26M25 -19L22 -32M10 -1L9 -19L14 -28",
    ]) {
      path(stem, "#62524a", 1.42);
      path(stem, "#c1a474", 0.58);
    }
    for (const [root, tip, length] of [
      [-28, -32, 12],
      [-13, -20, 12],
      [35, -18, 10],
      [14, -28, 8],
    ]) {
      const sway = Math.sin(clock * 0.23 + root) * 1.3 + trail * 4;
      rod(root, tip, root + sway, tip + length, 0.8, "#e4d5a6");
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4;
        rod(
          root + sway + Math.sin(a) * 2,
          tip + Math.cos(a) * 4,
          root + sway + Math.sin(a) * 6,
          tip + Math.cos(a) * 8,
          1.7,
          ["#93a4a0", "#d8d4bd", "#8a7359"][i % 3],
        );
      }
      disc(root + sway, tip + length, 1.24, 1.75, pearl);
    }
  }
  path("M-11 5Q-1 -5 10 3", wash(-9, 3, 8, 3, "#785445", "#ebcd91", "#845441", "#55323b"), 1.68);
  path("M-11 4.4Q-1 -5.6 10 2.4", "#fff2c2a6", 0.27);
  for (const [root, tip] of [
    [-8, 3],
    [-4, 1],
    [0, 0],
    [4, 1],
  ]) {
    disc(root, tip, 1.36, 1.65, "#77523f");
    disc(
      root,
      tip,
      1.14,
      1.47,
      wash(root - 0.67, tip - 0.8, root + 0.72, tip + 0.93, "#fff9da", "#dbcba9", "#827374"),
    );
    disc(root - 0.38, tip - 0.72, 0.36, 0.4, "#fffbea");
  }
  ink.restore();
}

// Leave the keeper visible between the tracks and the lower stair.
const gardenArc = [
  [121, -17],
  [32, 69],
  [186, 21],
  [121, 65],
  [249, 47],
  [199, 103],
];
function spiritPose(pack, spirit, i, left, base, clock, facing) {
  const moths = pack.guard === "keeper";
  const sign = i % 2 ? 1 : -1;
  const age = clock - (spirit.fall ?? Infinity);

  const cast = clock - (spirit.cast ?? -100);
  const rise = spirit.windup ? smoothUnit((16 - spirit.windup) / 15) : 0;
  const fall = smoothUnit(age / 8);
  // The garden backs onto the tracks. Keep the upper moth in the clearing.
  const upper = moths && !i && facing < 0;
  const arc = moths && pack.spirits.length > 2 ? gardenArc[i] : null;
  const x =
    left +
    (arc ? arc[0] : (upper ? 96 : 36) - sign * 5) +
    Math.sin(clock * 0.13 + i) * 4 +
    fall * 12;
  const y =
    base +
    (arc ? arc[1] : sign * (upper ? 22 : 65)) +
    Math.sin(clock * 0.19 + i) * 3 -
    24 -
    rise * 10 +
    fall * 20;

  return { x, y, sign, age, cast, rise, fall, arc };
}
function frostHost(pack, left, base, clock, targets, facing = 1, field) {
  const moths = pack.guard === "keeper";
  const glow = (x, y, radius, alpha) => {
    const light = pen.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, moths ? "#fffcd2" : "#ecffff");
    light.addColorStop(0.32, moths ? "#ffba3daa" : "#82e7fcaa");
    light.addColorStop(1, moths ? "#f8591400" : "#54dbff00");
    pen.save();
    pen.globalAlpha *= alpha;
    pen.fillStyle = light;
    pen.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    pen.restore();
  };
  for (const [i, spirit] of pack.spirits.entries()) {
    const { x, y, sign, age, cast, rise, fall, arc } = spiritPose(
      pack,
      spirit,
      i,
      left,
      base,
      clock,
      facing,
    );
    if (age >= 16) continue;
    if (targets) targets[2 + i] = [x, y];
    // Each surviving spirit feeds one side of the ward.
    if (spirit.health) {
      for (let n = 0; n < 12; n++) {
        const t = (n / 12 + clock * 0.042) % 1;
        glow(
          x + (left + 49 - x) * t,
          y + (base - 31 - y) * t + sign * 10 * Math.sin(t * Math.PI),
          3 + 3 * t,
          0.58 * t,
        );
      }
      glow(left + 50, base - 30, 29, 0.22);
    }
    const target = (field ?? town).crew[field && cast < 6 ? spirit.castAim : spirit.aim];
    if (
      (field
        ? target?.site === pack && (target.state === "fight" || cast < 6)
        : target?.fighting) &&
      ((spirit.health && rise) || cast < 6)
    ) {
      const [px, ty] = field ? basinAim(target) : shorePoint(target, target.progress);
      const tx = facing * px;
      glow(tx, ty, 25, rise * 0.75);
      for (let n = 0; n < 8; n++) {
        const t = (n / 8 + clock * 0.075) % 1;
        glow(
          x + (tx - x) * t,
          y + (ty - y - 18) * t - 25 * Math.sin(t * Math.PI),
          4 + rise * 3,
          rise * 0.76,
        );
      }
      if (cast >= 0 && cast < 6) glow(tx, ty - 16, 46, 1 - cast / 6);
    }
    pen.save();
    pen.globalAlpha *= 1 - fall;
    pen.translate(x, y);
    if (moths) {
      const frame = Math.floor(clock * 2 + i * 9) % 24;
      if (arc) pen.scale(0.78, 0.78);
      pen.drawImage(nightwing(frame, false), -36, -37.5, 84, 72);
    } else {
      const tile = casting("rime" + i, (ink, dab, noise) => {
        const pull = rake(ink, noise);
        for (let n = 0; n < 34; n++) {
          const side = noise() * 2 - 1;
          pull(
            side * 10,
            -17 + noise() * 12,
            side * 23 + 13,
            18 + noise() * 36,
            6 + noise() * 7,
            ["#253b57", "#405a78", "#7194a9", "#c8e5ea", "#7188a2"][n % 5],
          );
        }
        dab("M-17 -3Q-18 -27 1 -41Q16 -28 17 -6L4 9Z", "#adcedb");
        dab("M-14 -5Q-8 -26 1 -30L10 -13L5 2L-6 8Z", "#233753");
        pull(-14, -8, -3, -34, 5, "#e1f3fa");
        pull(12, 10, 3, -32, 6, "#63859e");
        pull(-10, -12, 1, -15, 4, "#dcffff");
      });
      pen.drawImage(tile, -36, -36, 72, 72);
    }
    glow(-2, -6, 10 + rise * 12, 0.55 + rise * 0.45);
    if (clock - spirit.hit < 5) glow(0, 0, 25, 1 - (clock - spirit.hit) / 5);
    pen.restore();
  }
}
