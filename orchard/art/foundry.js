// Bake brush marks in part coordinates. A telescoping rod stretches one
// plate, so neither the cache nor the grain changes with its stroke.
const castings = new Map();
function casting(key, paint) {
  if (!castings.has(key)) {
    const tile = new OffscreenCanvas(256, 256);
    const ink = tile.getContext("2d");
    ink.translate(128, 128);
    ink.scale(2, 2);
    let seed = 837;
    const noise = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    function dab(shape, color) {
      ink.fillStyle = color;
      ink.fill(new Path2D(shape));
    }
    paint(ink, dab, noise);
    castings.set(key, tile);
  }
  return castings.get(key);
}

function strut(ctx, x, y, end, base, width, material = "iron") {
  const tile = casting(material, (ink, dab, noise) => {
    const wood = material === "oak";
    dab("M-64 -39L-60 -59L-11 -61L2 -58L60 -63L64 -42V54L56 62L-61 58Z", "#302a2b");
    dab("M-63 -42L-58 -55L58 -56L63 -38V29L36 34L-56 31Z", wood ? "#885935" : "#65534a");
    dab("M-63 18L-13 10L9 17L60 5V35L-59 41Z", wood ? "#51362b" : "#393b3e");
    dab("M-59 -54L59 -58L45 -39L11 -43L-3 -36L-58 -32Z", wood ? "#c69459" : "#b29a78");
    for (let n = 0; n < 115; n++) {
      ink.fillStyle = ["#281f2566", "#e1b97872", "#ad562cc9", wood ? "#462d2099" : "#77948a99"][
        n % 4
      ];
      ink.fillRect(
        noise() * 124 - 62,
        noise() * 104 - 56,
        1 + noise() * (wood ? 15 : 6),
        1 + noise() * 10,
      );
    }
    for (const x of [-54, 49]) {
      ink.fillStyle = "#312725a8";
      ink.fillRect(x, -53, 6, 103);
      ink.fillStyle = "#e4bd857d";
      ink.fillRect(x, -48, 1.5, 64);
    }
  });
  const dx = end - x,
    dy = base - y;
  ctx.save();
  ctx.imageSmoothingQuality = "medium";
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.drawImage(tile, 0, -width / 2, Math.hypot(dx, dy), width);
  ctx.restore();
}

function bearing(ctx, x, y, radius, angle = 0, spokes = 0) {
  const tile = casting(spokes, (ink, dab, noise) => {
    function ring(r, color) {
      ink.beginPath();
      for (let i = 0; i < 48; i++) {
        const turn = (i * Math.PI) / 24,
          reach = r * (1 - noise() * 0.024);
        ink.lineTo(Math.cos(turn) * reach, Math.sin(turn) * reach);
      }
      ink.fillStyle = color;
      ink.fill();
    }
    ring(64, "#302b2c");
    ring(59, "#865636");
    ring(53, "#575652");
    if (spokes) {
      ring(47, "#25272a");
      for (let i = 0; i < spokes; i++) {
        ink.rotate((Math.PI * 2) / spokes);
        dab("M-6 -9L-4 -38L-10 -49L9 -49L4 -41L6 -10Z", i % 3 ? "#896044" : "#756152");
        dab("M-6 -13L-4 -40L-8 -48L-3 -48L-2 -32Z", "#d2a36c");
        dab("M2 -12L1 -39L5 -42L7 -13Z", "#473531");
        dab("M-3 -56L1 -58L4 -53L-1 -51Z", "#e2bc85");
      }
      ring(22, "#332b2b");
      ring(17, "#b68855");
      ring(10, "#493c36");
    } else {
      ring(44, "#ac7645");
      ring(34, "#443532");
      dab("M-22 -5L-8 -24L17 -17L23 7L5 24L-18 17Z", "#827260");
      dab("M-22 -5L-8 -24L17 -17L-5 -13Z", "#e3bc81");
    }
    for (let n = 0; n < 175; n++) {
      ink.rotate(noise() * 0.36);
      ink.fillStyle = ["#e5c18d79", "#a24d2fb8", "#2c282be0", "#71918580"][n % 4];
      ink.fillRect(
        -3,
        (spokes ? 46 : 22) + noise() * (spokes ? 14 : 37),
        2 + noise() * 7,
        1 + noise() * 4,
      );
    }
  });
  ctx.save();
  ctx.imageSmoothingQuality = "medium";
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(tile, -radius, -radius, radius * 2, radius * 2);
  ctx.rotate(-angle);
  // The sky reflection stays above the axle as the rim turns.
  ctx.scale(radius / 64, radius / 64);
  ctx.fillStyle = "#ffdda580";
  ctx.fill(new Path2D("M-58 -17Q-38 -68 14 -59L-13 -54L-19 -49L-31 -46Z"));
  ctx.restore();
}
