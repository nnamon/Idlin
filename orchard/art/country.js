// A continuous strip under the treads. The west margin overlaps the previous
// region. Leave the skyline transparent for the slower mountain panorama.
function paintCountry(region, { brush, rand, pick, patch, mist, spray, tree, orchardTree }) {
  const snow = region === 1;
  const marsh = region === 3;
  const slag = region === 2;
  const chalk = region === 4;
  const [shade, mid, light, sun, grit] = [
    ["#36473d", "#748052", "#a4aa68", "#dcd391", "#c3a378"],
    ["#536578", "#97afc1", "#c4d5df", "#fff8e9", "#a6afb6"],
    ["#413935", "#846245", "#b88855", "#eec485", "#b49670"],
    ["#213040", "#42586b", "#697d97", "#b8cada", "#68788e"],
    ["#555444", "#a78b58", "#d1b378", "#fae1a2", "#dbbf91"],
  ][region];
  const ridge = (x) => 330 + 37 * Math.sin(x / 180 + region) + 21 * Math.cos(x / 83);
  for (let x = -55; x < 3900; x += 11) {
    const y = ridge(x) + rand(16);
    patch(x, y + 75, 55, 91, mid, 0.12);
    spray(x, y, 56, 23, [shade, mid, light], 58, 11, -0.16);
  }
  brush.fillStyle = mid;
  brush.fillRect(0, 405, 3840, 680);
  function outcrop(x, y, size) {
    const slope = rand(0.36) - 0.27;
    mist(x + size * 0.28, y, size * 1.6, size * 0.29, "#10182383");
    brush.save();
    brush.translate(x, y);
    brush.scale(size, size);
    brush.transform(1, slope, 0, 1, 0, 0);
    // Fractures follow the bedding. The top planes catch the sky and
    // the undersides disappear into a common pool of cold shadow.
    for (let i = 0; i < 5; i++) {
      const h = 0.24 + rand(0.72);
      const left = -0.9 + i * 0.33 + rand(0.1);
      const w = 0.24 + rand(0.33);
      const fall = rand(0.18);
      brush.fillStyle = shade;
      brush.beginPath();
      brush.moveTo(left, 0);
      brush.lineTo(left + 0.12, -h);
      brush.lineTo(left + w, -h + fall);
      brush.lineTo(left + w + 0.07, -h * 0.45);
      brush.lineTo(left + w + 0.24, 0);
      brush.fill();
      for (let j = 0; j < 80; j++) {
        const u = rand(),
          v = rand();
        const across = left + 0.12 + u * (w - 0.12) - v * 0.1;
        const level = -h + h * v + u * fall;
        patch(
          across,
          level,
          0.034 + rand(0.072),
          0.015 + rand(0.032),
          (u + v + rand(0.52) < 0.96 ? mid : shade) + "bc",
          -1.35 + rand(0.2),
        );
      }
      for (let j = 0; j < 42; j++) {
        const u = rand();
        patch(
          left + 0.12 + u * (w - 0.12),
          -h + u * fall + rand(0.075),
          0.023 + rand(0.08),
          0.009 + rand(0.02),
          pick([sun, light, mid]),
          fall - 0.05 + rand(0.18),
        );
      }
    }
    brush.restore();
    spray(x, y, size * 1.05, size * 0.11, [shade, mid, light], 98, size * 0.068, -0.06);
  }
  for (let i = 0; i < 1300; i++) {
    const x = rand(3840),
      y = 370 + rand(760);
    mist(x, y, 60 + rand(250), 9 + rand(58), pick([shade, light, sun, mid]) + "79");
  }
  for (let i = 0; i < 130; i++) {
    const x = rand(3840),
      y = ridge(x) + rand(42);
    if (slag || chalk)
      outcrop(x, y, 20 + rand(46) + (slag ? 85 : 44) * (1 + Math.sin(x / 191)) * 0.5);
    else if (snow) tree(x, y, 32 + rand(89), false, true);
    else if (!marsh && i % 3 === 0) orchardTree(x, y, 0.39 + rand(0.5), 0.12, i % 4 === 0);
    else spray(x, y, 55, 35, [shade, mid, light], 240, 9, 0.05);
  }
  // Wind-scoured shelves lie across the direction of travel. Keep the
  // contact band clear and expose the compacted soil in shallow patches.
  for (let i = 0; i < 14500; i++) {
    const x = rand(3840),
      y = 373 + rand(730);
    const tilt = Math.sin(x / 182 + y / 66) * 0.105;
    const lane = Math.abs(y - 471 - 17 * Math.sin(x / 137)) < 58 + rand(24);
    const tone = lane ? pick([grit, grit, light, shade]) : pick([mid, sun, light, shade]);
    const width = 4 + rand(48);
    for (let j = 0; j < 5; j++)
      patch(
        x + rand(width),
        y + rand(8),
        width * rand(),
        0.5 + rand(2.9),
        tone + (lane ? "49" : "29"),
        tilt + rand(0.16) - 0.08,
      );
  }
  if (marsh) {
    for (let i = 0; i < 42; i++) {
      const x = rand(3840),
        y = 632 + rand(510);
      mist(x, y, 365, 62, "#132b40ce");
      for (let j = 0; j < 105; j++)
        patch(
          x + rand(390) - 195,
          y + rand(44) - 22,
          rand(38),
          rand(1.6),
          pick(["#bfd7df58", "#10273875", "#92bfd669"]),
        );
    }
  }
  for (let i = 0; i < (marsh ? 170 : 320); i++) {
    const x = rand(3840),
      y = 555 + rand(550);
    const size = 12 + rand(44) + (y - 555) * 0.06;
    if (i % 5 === 0 || (slag && i % 2 === 0)) outcrop(x, y, size);
    else {
      mist(x + 13, y, size * 1.6, size * 0.23, shade + "90");
      spray(x, y - size * 0.23, size, size * 0.36, [shade, mid, light, sun], 84, 6, -0.04);
      if (!snow)
        for (let j = 0; j < 52; j++) {
          const across = x + rand(size * 1.6) - size * 0.8;
          const h = 2 + rand(marsh ? 14 : 6);
          patch(
            across,
            y - h - rand(size * 0.38),
            h,
            0.6 + rand(1.2),
            pick([shade, mid, light, sun]),
            -1.8 + rand(0.7),
          );
        }
    }
  }
  for (let i = 0; i < 31; i++) {
    const x = rand(3840),
      y = 780 + rand(380);
    if (snow) tree(x, y, 88 + rand(142), false, true);
    else if (!region) orchardTree(x, y, 0.75 + rand(0.8), 0.08, i % 3 === 0);
    else outcrop(x, y, 48 + rand(135));
  }
  const blend = brush.createLinearGradient(0, 0, 560, 0);
  blend.addColorStop(0, "#0000");
  blend.addColorStop(1, "#000");
  brush.globalCompositeOperation = "destination-in";
  brush.fillStyle = blend;
  brush.fillRect(0, 0, 3840, 1080);
}
