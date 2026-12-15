function otterBeat(beast, clock) {
  const age = clock - (beast.fall ?? Infinity);
  const since = clock - beast.rush;
  const interrupted = clock - beast.breakAt;
  const wind = beast.target
    ? clock - beast.impact
    : interrupted < 5
      ? beast.breakAt - beast.impact
      : since;
  const pulse = (time, start, peak, end) =>
    smoothUnit((time - start) / (peak - start)) * (1 - smoothUnit((time - peak) / (end - peak)));
  const fall = smoothUnit(age / 7);
  const alive = 1 - fall;
  const force = alive * (1 - smoothUnit(interrupted / 4));
  const gather = pulse(wind, -16, -6, -1) * force;
  const drive = pulse(wind, -5, 0, 9) * force;
  const lift = pulse(wind, -5, -2, 1) * force;
  const check = pulse(clock - beast.breakAt, 0, 2, 9) * alive;
  const knock = pulse(clock - beast.hit, 0, 1.4, 5) * alive;
  const side = beast.side || -1;
  const turn = beast.target ? smoothUnit((wind + 17) / 6) : 1;
  const lean = side * (1 - 2 * (1 - turn) * Number(beast.previousSide === -side));
  const across = lean * (drive * 21 - gather * 6 - check * 8) - (beast.hitSide || 0) * knock * 3;
  const crouch = 9 * gather + 6 * drive + 17 * fall - 6 * lift;
  return {
    age,
    fall,
    drive,
    gather,
    lean,
    check,
    lift,
    across,
    shoulder: -32 + crouch + Math.sin(clock * 0.21) * alive,
    haunch: -27 + gather * 3 + fall * 16 - drive * 4,
    chin:
      -45 +
      19 * gather +
      13 * drive -
      8 * check +
      36 * fall +
      2 * knock +
      Math.sin(clock * 0.21 - 0.5) * alive,
    gape: (pulse(wind, -6, -2, 1) + 0.35 * pulse(since, 0, 2, 5)) * force,
    tail: 4 * Math.sin(clock * 0.13) * alive + 10 * pulse(wind, -3, 2, 11) * force - 4 * gather,
  };
}

function mereOtter(beast, clock) {
  const pose = otterBeat(beast, clock);
  const { age, fall, drive, lean, lift, across, shoulder, haunch, chin, gape, tail } = pose;
  if (age > 20) return;
  pen.save();
  pen.translate(812, 828);
  pen.globalAlpha = 1 - smoothUnit((age - 11) / 8);
  const { path, rod, disc, wash } = ironwork(pen);
  const dark = "#191927",
    cream = "#eddbb5",
    rim = "#b4c9ce";
  const fore = across + lean * 19,
    rear = across * 0.55 - lean * 21;
  const head = across + lean * (30 + drive * 3);
  const frontality = 1 - lean * lean;
  disc(across * 0.7, -1, 42 + 6 * drive, 8, "#14273f65");
  disc(rear, -3, 19, 4, "#0b102b71");
  const root = haunch - 3;
  const curl = -lean * 48 + 5 * frontality;
  const tip = curl - lean * 27 + 7 * frontality;
  const depth = -26 * frontality;
  const sweep = `M${rear} ${root - 7}C${rear - 27 * lean} ${root - 4} ${curl + 17 * lean} ${depth - 6 - tail} ${curl} ${depth - 9 - tail}Q${tip + 9 * lean} ${depth - 11 - tail} ${tip} ${depth - 23 - tail + frontality * 9}`;
  const train = `${sweep}C${tip} ${depth - 8 - tail} ${curl} ${depth + 1} ${curl + 12 * lean} ${depth}Q${rear} ${depth - 1} ${rear + 5 * lean} ${root + 9}Z`;
  path(train, wash(29, -22, 35, 1, "#817778", "#443436", dark));
  pen.save();
  pen.clip(new Path2D(train));
  for (let i = 0; i < 82; i++) {
    const t = (i * 0.61803) % 1,
      u = 1 - t;
    const x =
      u ** 3 * rear +
      3 * u * u * t * (rear - 27 * lean) +
      3 * u * t * t * (curl + 17 * lean) +
      t ** 3 * curl;
    const y =
      u ** 3 * (root - 7) +
      3 * u * u * t * (root - 4) +
      3 * u * t * t * (depth - 6 - tail) +
      t ** 3 * (depth - 9 - tail);
    const offset = ((i * 0.41421) % 1) * (16 - 9 * t);
    rod(
      x,
      y + offset,
      x - lean * (2 + (i % 4)),
      y + offset + u * 2 - t * 2,
      0.65 + (i % 3) * 0.39,
      i % 3 ? "#24132463" : "#dfb58e5b",
    );
  }
  pen.restore();
  path(sweep, "#b4c9ce99", 1);
  function paw(front, near) {
    const hip = (front ? fore : rear) + (near ? -1 : 1) * (4 + 6 * frontality);
    const joint = (front ? shoulder : haunch) + (near ? 3 : -2);
    const step = front ? (near ? 1 : 0.6) : 0.25;
    const foot =
      (front ? 26 : -24) * lean +
      (near ? -1 : 1) * (6 + 7 * frontality) +
      across * step +
      lean * drive * 7;
    const ground =
      (near ? 1 : -6) -
      (front ? lift * (near ? 10 : 15) : 0) -
      frontality * (front ? (near ? 7 : -4) : 9);
    const elbow = hip + lean * (front ? -6 : 9);
    const bend = (joint + ground) / 2 - 1;
    const coat = near
      ? wash(hip - 6, joint - 6, hip + 5, ground, "#6a504400", "#62443b", "#38262e", dark)
      : dark;
    const leg = `M${hip - 8} ${joint}Q${elbow - 7} ${bend} ${foot - 3} ${ground}L${foot + 4} ${ground}Q${elbow + 6} ${bend} ${hip + 8} ${joint}Q${hip} ${joint - 18} ${hip - 8} ${joint}Z`;
    path(leg, coat);
    if (near) {
      pen.save();
      pen.clip(new Path2D(leg));
      for (let i = 0; i < 26; i++) {
        const t = (i * 0.618) % 1,
          u = 1 - t;
        const x = u * u * hip + 2 * u * t * elbow + t * t * foot + Math.sin(i * 4) * (7 - 4 * t);
        const y = u * u * joint + 2 * u * t * bend + t * t * ground;
        rod(x, y, x + lean, y + 2, 1.3, i % 3 ? "#26172545" : "#ceb89d4b");
      }
      pen.restore();
    }
    disc(foot + 2 * lean, ground, 6, 2.4, dark);
    if (near) {
      rod(elbow - 4, bend, foot - 3, ground - 3, 1.1, "#b68c68");
      for (const toe of [-3, 0, 3])
        rod(foot + toe, ground - 1, foot + toe + lean, ground + 0.6, 0.8, "#9b8271");
    }
  }
  paw(true, false);
  paw(false, false);
  const spine = Math.min(haunch - 17, shoulder - 12);
  const coat = wash(0, spine, 4, haunch + 17, "#8c989e", "#63433b", "#432b2c", "#271f2d", dark);
  if (frontality > 0) {
    const width = 18 * frontality;
    const breast = `M${across - width} -29C${across - width} -56 ${across + width} -56 ${across + width} -29S${across - width} 2 ${across - width} -29Z`;
    path(breast, coat);
    scumble(pen, breast, across - width, -52, width * 2, 52, 1.3);
  }
  const body = `M${rear} ${haunch - 16}C${rear - 21 * lean} ${haunch - 14} ${rear - 25 * lean} ${haunch + 14} ${rear} ${haunch + 17}Q${across} ${-9 + fall * 10} ${fore} ${shoulder + 16}C${fore + 19 * lean} ${shoulder + 12} ${head + 7 * lean} ${chin + 5} ${head} ${chin - 7}Q${fore} ${chin - 6} ${across} ${spine + 2}Z`;
  path(body, coat);
  pen.save();
  pen.clip(new Path2D(body));
  for (let mark = 0; mark < 83; mark++) {
    const offset = (mark * 0.61803) % 1;
    const start = rear + (fore - rear) * offset + 6 * Math.cos(mark * 42);
    const level = haunch + (shoulder - haunch) * offset - 16 + ((mark * 17) % 29);
    rod(
      start,
      level,
      start - lean * (1 + (mark % 5)),
      level + 1.5 * Math.sin(mark * 3.1) + 1,
      0.56 + (mark % 3) * 0.47,
      level < spine + 8 ? "#cfe4ec9c" : mark % 3 ? "#e6af8240" : "#200f217a",
    );
  }
  pen.restore();
  path(
    `M${rear - 14 * lean} ${haunch - 9}Q${rear - 11 * lean} ${haunch - 17} ${rear} ${haunch - 16}L${across} ${spine + 2}`,
    "#b2c3c6",
    1.2,
  );
  paw(false, true);
  paw(true, true);
  const bib = `M${head + 10 * frontality} ${chin - 6}Q${head + 13 * lean + 11 * frontality} ${chin + 5} ${fore + 6 * lean + 4 * frontality} ${shoulder + 12}L${fore + 5 * lean} ${shoulder + 7}L${fore + 2 * lean - 3 * frontality} ${shoulder + 10}Q${fore - 6 * lean - 12 * frontality} ${shoulder + 1} ${head - 8 * lean - 11 * frontality} ${chin - 4}Z`;
  path(bib, wash(head, chin, fore, shoulder + 10, cream, "#ba9776", "#735449"));
  pen.save();
  pen.clip(new Path2D(bib));
  for (let i = 0; i < 45; i++) {
    const t = (i * 0.618) % 1;
    const x = head + (fore - head) * t + Math.sin(i * 5) * (7 + 4 * frontality);
    const y = chin - 4 + (shoulder + 14 - chin) * t;
    rod(x, y, x - lean, y + 3, 1 + (i % 2), i % 3 ? "#6f423338" : "#fff2b67b");
  }
  pen.restore();
  pen.save();
  pen.translate(head, chin);
  pen.rotate(lean * (0.14 * pose.gather - 0.17 * lift + 0.28 * fall));
  const muzzle = 15 * lean;
  const mask = "M-15 -4C-15 -12 -4 -15 8 -13Q17 -11 14 2Q10 11 -3 9Q-16 8 -15 -4Z";
  path(mask, wash(0, -16, 3, 8, "#9fa7ac", "#684c41", "#382632", "#96775a"));
  scumble(pen, mask, -16, -17, 34, 28, 1.2);
  for (const side of [-1, 1]) {
    if (side * lean >= 0.82) continue;
    pen.save();
    pen.globalAlpha *= 1 - smoothUnit((side * lean - 0.43) / 0.39);
    pen.translate(side * 12, -8);
    pen.rotate(side * 0.62);
    path("M-3 2Q-5 -5 -1 -5Q4 -6 3 1L1 3Z", "#a18d7e");
    path("M-2 2Q-3 -4 0 -4Q4 -4 2 2L0 3Z", "#382535");
    rod(0, -4, 2, -3, 0.8, rim);
    pen.restore();
    const eye = side * 6.8 + lean * 8;
    disc(eye, -6, 3.7, 2.6, "#3b2730");
    disc(eye, -6, 2.1, 1.6 - fall * 1.2, "#140e16");
    if (fall < 0.55) disc(eye - 0.55, -6.7, 0.65, 0.65, "#ffedca");
    rod(eye - 2, -9, eye + 3, -9.6, 1, "#d7b394");
  }
  disc(muzzle, 4 + gape * 3, 8.7, 3 + gape * 4, "#251a27");
  disc(muzzle - lean * 2, 7 + gape * 7, 8.5, 2.6, "#c6ab8c");
  for (const side of [-1, 1]) {
    const fang = muzzle + side * 5;
    path(
      `M${fang - 1.8} 2Q${fang - 2} 10 ${fang - lean * 3} 13Q${fang + 2} 9 ${fang + 1.8} 2Z`,
      cream,
    );
    disc(
      muzzle + side * 3.8,
      1,
      6.3,
      4.6,
      wash(muzzle, -3, muzzle, 6, "#ad8765", cream, "#9d7356"),
    );
    for (const row of [0, 1, 2]) {
      const start = muzzle + side * (5 + row);
      disc(start, row, 0.56, 0.55, "#583632");
      path(
        `M${start} ${row}q${side * 7} ${row - 3} ${side * 14} ${row * 3 - 4}`,
        "#fff6dcbb",
        0.55,
      );
    }
  }
  disc(muzzle + 2 * lean, -2, 4.5, 2.8, dark);
  rod(muzzle + 2 * lean - 2, -3, muzzle + 2 * lean, -3.4, 0.9, rim);
  pen.restore();
  const skid = Math.min(
    clock - beast.rush,
    clock - beast.breakAt,
    age - 4 < 0 ? Infinity : age - 4,
  );
  if (skid >= 0 && skid < 6) {
    pen.globalAlpha *= 1 - smoothUnit(skid / 6);
    for (let chip = 0; chip < 14; chip++) {
      const left = lean * (39 + skid * (chip % 6) + 12 * Math.sin(chip * 7));
      const level = -1 - skid * (2 + (chip % 4)) + skid * skid * 0.65;
      if (level < 1) rod(left, level, left + lean * 1.5, level + 0.8, 1.1, "#d9f1fcce");
    }
  }
  pen.restore();
}
