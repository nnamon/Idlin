const guardSurface = new OffscreenCanvas(480, 400).getContext("2d");
// Short threads follow the same quadratic as the long fold beneath them.
function clothThread(ink, x, y, cx, cy, end, hem, shade) {
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.3 + 0.21 * Math.sin(i * 5)) / 12;
    const point = (a, b, c, s) => a * (1 - s) ** 2 + 2 * b * s * (1 - s) + c * s * s;
    const offset = 0.52 * Math.sin(i * 2.4);
    ink.beginPath();
    ink.moveTo(point(x, cx, end, t) + offset, point(y, cy, hem, t));
    ink.lineTo(point(x, cx, end, t + 0.032) + offset, point(y, cy, hem, t + 0.032));
    ink.lineWidth = i % 3 ? 0.8 : 1.3;
    ink.strokeStyle = i % 3 ? shade : "#1c183448";
    ink.stroke();
  }
}
function hatchlingPosition(pack, left, base, i) {
  return [left + (pack.west ? -1 : 1) * (i ? 28 : 46), base + (i ? 44 : -52)];
}
function drakeBrood(pack, left, base, clock, targets, facing, field) {
  const direction = pack.west ? 1 : -1;
  for (const [i, young] of pack.spirits.entries()) {
    const age = clock - (young.fall ?? Infinity);
    if (age >= 13) continue;
    const fall = smoothUnit(age / 9);
    const [x, y] = hatchlingPosition(pack, left, base, i);
    const spit = clock - (young.cast ?? -100);
    const pose = drakeBeat(
      { west: pack.west, lastHit: young.hit ?? -100 },
      clock + i * 2,
      null,
      x,
      y,
      0,
      0,
      fall,
      0.36,
    );
    pose.jaw = 1 - smoothUnit(spit / 6);
    const ink = guardSurface;
    ink.clearRect(0, 0, 480, 400);
    ink.save();
    ink.translate(224, 304);
    ink.scale(2, 2);
    paintDrake(ink, pose, false, pack.west);
    ink.restore();
    if (targets) targets[2 + i] = [x, y - 9];
    pen.save();
    pen.globalAlpha *= 1 - smoothUnit((age - 7) / 6);
    ironwork(pen).disc(x, y, 16, 3, "#26191969");
    pen.drawImage(ink.canvas, x - 40.32, y - 54.72, 86.4, 72);
    const mouth = x + direction * 18,
      top = y - 14 + fall * 10;
    if (young.cast === undefined || spit < 8) {
      const heat = pen.createRadialGradient(mouth, top, 0, mouth, top, 12);
      heat.addColorStop(0, "#ffef99");
      heat.addColorStop(0.28, "#fe7c25ca");
      heat.addColorStop(1, "#c3320900");
      pen.fillStyle = heat;
      pen.fillRect(mouth - 12, top - 12, 24, 24);
    }
    const hunter = (field ?? town).crew[young.aim];
    if (hunter && (!field || hunter.site === pack) && spit >= 0 && spit < 8) {
      const [tx, ty] = field ? basinAim(hunter) : shorePoint(hunter, hunter.progress);
      pen.globalAlpha *= 1 - smoothUnit((spit - 3) / 5);
      // The hot core follows the shot back. Cooler tongues lift off the arc.
      const flame = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
      flame.addColorStop(0, "#fff8bcdb");
      flame.addColorStop(0.28, "#ffb13abf");
      flame.addColorStop(0.6, "#e9491294");
      flame.addColorStop(1, "#b4321000");
      pen.fillStyle = flame;
      const dx = tx * facing - mouth,
        dy = ty - 26 - top;
      for (let j = 0; j < 50; j++) {
        const t = (j * 0.618034 + spit * 0.097) % 1;
        const gust = Math.sin(j * j * 1.17 + spit * 0.55);
        const width = 2 + 3 * t;
        const lift = j % 3 === 0 ? (gust + 1) * width * 1.7 : 0;
        pen.save();
        pen.translate(
          mouth + dx * t,
          top + dy * t - 13 * Math.sin(Math.PI * t) + gust * width - lift,
        );
        pen.rotate(Math.atan2(dy - 41 * Math.cos(Math.PI * t) - lift * 6, dx));
        pen.scale(10 + width + gust * 5, width * (0.86 + gust * 0.4));
        pen.fillRect(-1, -1, 2, 2);
        pen.restore();
      }
    }
    pen.restore();
  }
}
function drawGuard(scene, pack, left, base, clock, aim = null, targets, growth = 1, mouth) {
  const ink = guardSurface;
  function figure(rank, depth, fall, falling = false) {
    const drake = pack.guard === "drake";
    const size = (rank ? 1 : drake ? commonDrakeSize : 0.8) * growth;
    scene.save();
    ink.clearRect(0, 0, 480, 400);
    ink.save();
    ink.translate(224, 304);
    ink.scale(2, 2);
    let pose;
    if (drake) {
      pose = drakeBeat(pack, clock, aim, left, base, rank, depth, fall, size);
      scene.translate(pose.left, pose.base);
      const opacity = scene.globalAlpha;
      scene.globalAlpha = opacity * (1 - 0.65 * pose.flight);
      ironwork(scene).disc(0, 0, 44 * size, 6 * size, "#12162250");
      scene.globalAlpha = opacity;
      scene.translate(0, -pose.lift);
      paintDrake(ink, pose, rank, pack.west, mouth);
      if (mouth) {
        mouth[0] = pose.left + mouth[0] * size;
        mouth[1] = pose.base - pose.lift + mouth[1] * size;
      }
    } else if (pack.guard === "keeper") {
      pose = keeperBeat(pack, clock, aim, left, base, depth, fall, size, falling);
      scene.translate(pose.left, pose.base);
      ironwork(scene).disc(0, 0, (22 + fall * 10) * size, 5 * size, "#12162250");
      if (pose.brace) {
        scene.save();
        scene.globalAlpha *= pose.brace;
        for (const side of ["front", "rear"]) {
          const rise = pose[side + "Rise"];
          ironwork(scene).disc(
            (pose[side] - 3) * size,
            (rise - pose[side + "Lift"] - (side === "front" ? 3 : 0)) * size,
            (8 - rise / 2) * size,
            1.8 * size,
            "#12162255",
          );
        }
        scene.restore();
      }
      paintKeeper(ink, pose, rank);
    } else {
      pose = widowBeat(pack, clock, aim, left, base, depth, fall);
      chillIce(scene, pose, size);
      scene.translate(pose.left, pose.base);
      paintWidow(ink, pose, rank);
    }
    if (targets)
      targets[rank] = [
        pose.left,
        pose.base - (pose.lift ?? 0) - (drake ? 21 : 42) * size * (1 - fall * 0.68),
      ];
    scene.scale(size, size);
    ink.restore();
    scene.drawImage(ink.canvas, -112, -152, 240, 200);
    scene.restore();
  }
  if (!pack.spent)
    figure(pack.rank, pack.rank ? 1 - smoothUnit((clock - pack.entry) / leaderApproach) : 0, 0);
  if (clock - pack.fall < 13) figure(pack.fallenRank, 0, smoothUnit((clock - pack.fall) / 8), true);
}
