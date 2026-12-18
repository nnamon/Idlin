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

// Pull a loaded brush along a seam. The outer bristles run dry before
// the belly of the stroke. Build the silhouette with the same brush.
function rake(ink, noise) {
  return (x, y, end, base, width, colour) => {
    const dx = end - x,
      dy = base - y,
      length = Math.hypot(dx, dy);
    ink.save();
    ink.translate(x, y);
    ink.rotate(Math.atan2(dy, dx));
    ink.fillStyle = colour;
    for (let i = 0; i < 9; i++) {
      const side = (i - 4) / 9,
        a = side * width,
        b = a + (noise() - 0.5) * width * 0.19;
      const h = width * (0.06 + noise() * 0.077),
        start = length * noise() * 0.18,
        stop = length * (1 - noise() * 0.21);
      ink.beginPath();
      ink.moveTo(start, a);
      ink.lineTo(length * 0.39, a - h);
      ink.lineTo(stop, b - h * 0.38);
      ink.lineTo(stop + noise() * length * 0.09, b);
      ink.lineTo(length * 0.61, b + h);
      ink.lineTo(start * 0.55, a + h * 0.48);
      ink.fill();
    }
    ink.restore();
  };
}

function strut(ctx, x, y, end, base, width, material = "iron") {
  const tile = casting(material, (ink, dab, noise) => {
    const pull = rake(ink, noise),
      oak = material === "oak";
    pull(-75, 0, 77, 0, 113, oak ? "#493026" : "#333038");
    pull(-75, -12, 78, -15, 78, oak ? "#815132" : "#675148");
    pull(-73, -37, 73, -40, 32, oak ? "#b9874e" : "#938470");
    for (let i = 0; i < 34; i++) {
      const x = noise() * 155 - 89,
        y = noise() * 88 - 48;
      pull(
        x,
        y,
        x + noise() * 71 + 14,
        y + noise() * 10 - 7,
        3 + noise() * 12,
        (oak ? ["#46281f77", "#d8a55f77", "#663521a8"] : ["#36293b85", "#74897a99", "#ab582f9c"])[
          i % 3
        ],
      );
    }
    pull(-67, -48, 11, -52, 10, "#e2bc86");
    pull(23, -46, 67, -51, 7, "#c4b092");
    for (const edge of [-52, 51]) {
      pull(edge, -48, edge - 2, 50, 11, "#37272ad1");
      pull(edge + 3, -52, edge + 5, 13, 6, "#c79a67");
    }
  });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(base - y, end - x));
  ctx.drawImage(tile, 0, -width / 2, Math.hypot(end - x, base - y), width);
  ctx.restore();
}

function bearing(ctx, x, y, radius, angle = 0, spokes = 0) {
  const tile = casting(spokes, (ink, dab, noise) => {
    const pull = rake(ink, noise);
    // Overlap short tangent strokes around the tyre and the recessed web.
    function sweep(r, w, colours, count) {
      for (let i = 0; i < count; i++) {
        ink.rotate((Math.PI * 2) / count);
        const reach = r * Math.tan(Math.PI / count) * 1.7,
          level = -r + noise() * 1.8;
        pull(
          -reach,
          level,
          reach,
          level + noise() * 2 - 1,
          w,
          colours[Math.floor(noise() * colours.length)],
        );
      }
    }
    if (spokes) {
      sweep(53, 19, ["#403638", "#554139", "#4c4540"], 28);
      sweep(56, 11, ["#79503b", "#685448", "#706459", "#86513a"], 31);
      sweep(61, 3, ["#997657", "#786958", "#879180"], 36);
      sweep(48, 6, ["#38282a", "#403738", "#673e2c"], 30);
      for (let i = 0; i < spokes; i++) {
        ink.rotate((2 * Math.PI) / spokes);
        const scale = 8 / spokes;
        ink.save();
        ink.scale(scale, 1);
        dab("M-15 -11L-8 -28L-6 -40L-14 -48L11 -50L6 -37L9 -23L15 -14Z", "#51382d");
        pull(-3, -12, 0, -50, 13, i % 3 ? "#745343" : "#54625b");
        pull(-1, -31, -11, -49, 6, "#84553c");
        pull(-7, -19, -4, -42, 4, "#ac8357");
        pull(3, -17, 1, -42, 4, "#62463c");
        pull(-9, -49, 5, -50, 4, "#8e714e");
        pull(-4, -54, 4, -55, 6, "#402e2c");
        pull(-3, -56, 2, -57, 3, "#d7aa71");
        ink.restore();
      }
    }
    ink.save();
    if (!spokes) ink.scale(2.5, 2.5);
    dab("M-23 -7L-13 -21L6 -24L20 -14L24 6L10 22L-7 23L-20 13Z", "#48302a");
    sweep(19, 8, ["#ab6d3c", "#876342", "#695144"], 16);
    sweep(14, 5, ["#583a2f", "#363032"], 13);
    pull(-12, -6, 12, -4, 12, "#987858");
    pull(-12, 4, 12, 6, 10, "#615447");
    pull(-8, -10, 7, -10, 4, "#d9b274");
    pull(-9, 3, 1, 6, 4, "#73867b");
    ink.restore();
  });
  const light = casting("skylight", (ink, dab, noise) => {
    const pull = rake(ink, noise);
    for (let i = 0; i < 18; i++) {
      ink.rotate(-0.087);
      pull(-13, -60, 9, -61, 3 + noise() * 4, "#ffda9928");
      pull(-9, 48, 8, 47, 3, "#ebb57540");
      pull(-8, 57, 12, 58, 11, "#201e303d");
    }
  });
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 64, radius / 64);
  ctx.rotate(angle);
  ctx.drawImage(tile, -64, -64, 128, 128);
  ctx.rotate(-angle);
  ctx.drawImage(light, -64, -64, 128, 128);
  ctx.restore();
}

function treadShoe(ctx, index) {
  const tile = casting("shoe" + (index % 7), (ink, dab, noise) => {
    const pull = rake(ink, noise);
    pull(-72, 6, 74, 1, 105, "#333337");
    pull(-64, -12, 68, -17, 72, index % 7 ? "#615549" : "#76634b");
    pull(-57, 1, 41, 3, 23, "#464945");
    pull(-72, -36, 69, -42, 23, index % 7 ? "#796951" : "#c99a65");
    pull(-44, -44, 13, -53, 10, "#ae9979");
    pull(26, -12, 53, 0, 32, "#362f32");
  });
  ctx.drawImage(tile, -4.5, -3.8, 9, 7.6);
}

function glassCage(ctx, level, raised) {
  const cage = casting(raised ? "spent cage" : "glass cage", (ink, dab, noise) => {
    ink.scale(1.7, 1.7);
    const pull = rake(ink, noise);
    dab("M-32 -13L31 -12L33 12L-32 14Z", "#352b29");
    for (const y of [-9, -2, 5, 12]) strut(ink, -33, y, 33, y - 1, 8, "oak");
    for (const x of [-31, -11, 10, 31]) strut(ink, x, -14, x + 1, 14, 4);
    for (const x of [-21, 0, 21]) {
      ink.save();
      ink.translate(x, 0);
      ink.rotate(noise() * 0.28 - 0.14);
      pull(-1, -9, 1, 11, 16, "#2d252b");
      dab("M-6 4L-5 -5L1 -10L5 -6L6 3L2 9L-4 8Z", raised ? "#60553a" : "#245664");
      pull(-4, 5, -2, -6, 5, raised ? "#a37b42" : "#51afac");
      pull(1, -7, 4, 2, 4, raised ? "#796b4b" : "#407f87");
      pull(-5, -3, 1, -8, 3, raised ? "#edba6d" : "#c0f2db");
      pull(-4, 1, -3, -5, 1.6, raised ? "#e7ae66" : "#f1ffe9");
      pull(3, 6, 5, 2, 2, raised ? "#856840" : "#79c9bf");
      ink.restore();
    }
    strut(ink, -34, 11, 34, 11, 4);
    pull(-32, 14, 30, 14, 2, "#302731");
  });
  ctx.drawImage(cage, 1749 - 64 / 1.7, level - 12 - 64 / 1.7, 128 / 1.7, 128 / 1.7);
}

// At Sun Steps the hull overhangs the east edge of the pit.
function facePit(ctx, region) {
  if (region === 4) {
    ctx.translate(1692, 0);
    ctx.scale(-1, 1);
  }
}

// Keep the worn tread and its end grain attached as each flight telescopes.
function gangwayBoard(ctx, left, right, top, height, index) {
  const wood = casting("gangwayBoards", (ink, dab, noise) => {
    ink.translate(0, -48);
    for (let plank = 0; plank < 5; plank++) {
      const pull = rake(ink, noise);
      const face = ["#84634c", "#795844", "#80604b", "#725347", "#82604c"][plank];
      pull(-67, 4, 68, 5, 13, "#3e3332");
      pull(-68, -1, 67, -2, 12, face);
      pull(-62, 1, 62, 2, 4, "#644338");
      // Polished grain through the middle, darker where rain collects at the straps.
      for (let i = 0; i < 22; i++) {
        const x = ((i * 31 + plank * 19) % 117) - 62;
        const y = noise() * 8 - 6;
        pull(
          x,
          y,
          Math.min(62, x + noise() * 44 + 8),
          y + noise() - 0.4,
          0.6 + noise() * 2,
          Math.abs(x) < 30 ? "#e5c79668" : "#43353585",
        );
      }
      for (const x of [-54, 54]) {
        pull(x - 2, -6, x + 1, 5, 7, "#423b39");
        pull(x - 3, -5, x - 2, 2, 2, "#879181");
        pull(x - 2, -3, x + 1, -3, 2, "#d4ad75");
      }
      const split = ((plank * 17) % 51) - 25;
      pull(-62, -6, split, -5, 2, "#c7a273");
      pull(split + 6, -5, 61, -6, 1.7, "#b9966a");
      pull(split, -5, split + 19, -2, 1.6, "#493433");
      ink.translate(0, 24);
    }
  });
  ctx.drawImage(
    wood,
    0,
    12 + (index % 5) * 48,
    256,
    44,
    left - 2,
    top - height * 0.66,
    right - left + 4,
    height * 1.59,
  );
}

// The flanges turn under a fixed light. The cable follows the pitch of
// the winding as it disappears around the far side of the drum.
function windingDrum(ctx, turn) {
  const coils = casting("hemp coils", (ink, dab, noise) => {
    const pull = rake(ink, noise);
    ink.scale(3, 3);
    dab("M-11 -10L10 -10Q17 0 11 10L-11 10Z", "#352831");
    for (let x = -11; x <= 10; x += 2.5) {
      for (let i = 0; i < 10; i++) {
        const a = ((i - 5) * Math.PI) / 10;
        const b = a + 0.36;
        const left = x + 3.4 * Math.cos(a) + 0.7 * a;
        const end = x + 3.4 * Math.cos(b) + 0.7 * b;
        const y = 10 * Math.sin(a);
        const base = 10 * Math.sin(b);
        pull(
          left,
          y,
          end,
          base,
          2.65,
          [
            "#957152",
            "#bd9162",
            "#dab887",
            "#c59e72",
            "#a67e56",
            "#927051",
            "#795842",
            "#533a33",
            "#463334",
            "#382836",
          ][i],
        );
        pull(left - 0.8, y, end - 0.65, base, 0.68, "#3a2730a6");
        if (i < 6)
          pull(
            left - 0.4,
            y + 0.5,
            left + 1.2,
            y - 0.3,
            0.52,
            noise() < 0.5 ? "#ffde9e" : "#775040",
          );
      }
    }
  });
  ctx.save();
  if (turn === null) ctx.rotate(-0.5);
  for (const cheek of [10, -10]) {
    ctx.save();
    ctx.translate(cheek, 0);
    ctx.scale(0.51, 1);
    bearing(ctx, 0, 0, 14, turn ?? 0);
    ctx.restore();
    if (cheek < 0) continue;
    ctx.drawImage(coils, -64 / 3, -64 / 3, 128 / 3, 128 / 3);
    if (turn === null) continue;
    const fray = casting("rope splice", (ink, _dab, noise) => {
      const pull = rake(ink, noise);
      pull(-50, 10, 46, 2, 55, "#41292c");
      pull(-53, -10, 37, -8, 34, "#cca276");
      pull(-39, 0, 55, -27, 14, "#efd59e");
    });
    for (let strand = 0; strand < 8; strand++) {
      const angle = turn + strand * 0.16;
      const front = Math.cos(angle);
      if (front <= 0) continue;
      const y = Math.sin(angle) * 9;
      const x = -9 + strand * 2.5 + 3.4 * front;
      ctx.drawImage(fray, x - 1.4, y - 2 * front, 2.8, 4 * front);
    }
  }
  if (turn === null) {
    winchLine(ctx, 11, -6, 8, 10, -3, 15);
  }
  ctx.restore();
}

function winchHousing(ctx, front) {
  const tile = casting(front ? "winch strap" : "winch bed", (ink, dab, noise) => {
    ink.scale(1.8, 1.8);
    const pull = rake(ink, noise);
    if (front) {
      dab("M-18 14L-12 0L-9 -2L-6 1L-3 14Z", "#3b3031");
      pull(-15, 14, -10, 0, 5, "#66716a");
      pull(-13, 13, -9, 2, 3, "#375556");
      pull(-16, 12, -12, 2, 1.5, "#c6aa7c");
      pull(-9, 6, -6, 14, 3, "#8e5032");
      pull(-3, 12, 10, 12, 5, "#74402c");
      pull(-2, 9, 8, 9, 2, "#d39c5a");
      bearing(ink, -10, 1, 3.2);
    } else {
      pull(-20, 17, 33, 16, 6, "#211724a6");
      strut(ink, -18, 14, 21, 14, 6, "oak");
      dab("M-15 12L-12 -4L-6 -6L9 -5L15 2L17 12Z", "#2f2b34");
      pull(-12, -1, 11, -1, 8, "#566767");
      pull(-10, -4, 10, -4, 3, "#9f9e83");
      pull(-8, -5, 0, -5, 1.3, "#e7c997");
      pull(8, -4, 13, 11, 4, "#435854");
      strut(ink, 3, 11, 28, -4, 5);
      pull(15, 3, 26, -4, 1.4, "#dcad69");
    }
  });
  ctx.drawImage(tile, -64 / 1.8, -64 / 1.8, 128 / 1.8, 128 / 1.8);
}

function winchLine(ctx, x, y, cx, cy, end, base) {
  const rope = casting("hemp", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    pull(-63, 0, 63, 0, 3.1, "#332831");
    pull(-61, -0.25, 61, -0.25, 1.9, "#906445");
    for (let i = -51; i < 52; i += 3) {
      pull(i, 0.7, i + 1.6, -1.3, 1.4, noise() < 0.4 ? "#a88359" : "#dfbc82");
    }
  });
  // Lay the same fibres along the changing slack curve without stretching the braid.
  const span = Math.hypot(end - x, base - y) / 12;
  let a = x,
    b = y;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12,
      u = 1 - t;
    const px = u * u * x + 2 * u * t * cx + t * t * end;
    const py = u * u * y + 2 * u * t * cy + t * t * base;
    ctx.save();
    ctx.translate(a, b);
    ctx.rotate(Math.atan2(py - b, px - a));
    ctx.drawImage(
      rope,
      32 + 2 * ((i - 1) % 4) * span,
      124,
      2 * span,
      8,
      0,
      -2,
      Math.hypot(px - a, py - b) + 0.35,
      4,
    );
    ctx.restore();
    a = px;
    b = py;
  }
}
