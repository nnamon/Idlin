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
function drawGuard(scene, pack, left, base, clock, aim = null, targets, growth = 1) {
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
      paintDrake(ink, pose, rank, pack.west);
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
