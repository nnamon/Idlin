let abbey;
function paintAbbey() {
  let seed = 32917,
    brush;
  const random = (limit) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 4294967296) * limit;
  };
  const pick = (palette) => palette[Math.floor(random(palette.length))];
  function layer(width, height, origin, level, paint) {
    const board = new OffscreenCanvas(width * 2, height * 2);
    brush = board.getContext("2d");
    brush.scale(2, 2);
    brush.translate(origin, level);
    brush.lineCap = "round";
    brush.lineJoin = "round";
    paint();
    return board.transferToImageBitmap();
  }
  function shape(curve, color, width) {
    const path = new Path2D(curve);
    if (width) {
      brush.strokeStyle = color;
      brush.lineWidth = width;
      brush.stroke(path);
    } else {
      brush.fillStyle = color;
      brush.fill(path);
    }
  }
  function daub(left, top, width, height, tone, angle = 0) {
    brush.fillStyle = tone;
    brush.beginPath();
    brush.ellipse(left, top, width, height, angle, 0, Math.PI * 2);
    brush.fill();
  }
  function wash(left, top, right, bottom, ...colors) {
    const shade = brush.createLinearGradient(left, top, right, bottom);
    colors.forEach((tone, index) => {
      shade.addColorStop(index / (colors.length - 1), tone);
    });
    return shade;
  }
  const shadow = "#243536",
    ivory = "#edd3a3";
  function vine(left, top, span, fall) {
    for (let root = 0; root < span; root += 3) {
      const length = random(fall) * (0.7 + 0.3 * Math.cos(root * 0.22));
      for (let drop = -3; drop < length; drop += 1.35) {
        const center = left + root + Math.sin(drop * 0.23 + root) * 2,
          level = top + drop;
        daub(center, level, 3, 2, pick(["#182e2d", "#354937", "#223930"]), drop);
        daub(
          center - 1,
          level - 1,
          1 + random(2.1),
          1,
          pick(["#455d3f", "#657647", "#919251"]),
          drop,
        );
        if (random(1) < 0.1) {
          daub(center, level, 2, 1.7, "#a2594d");
          daub(center - 0.65, level - 1, 1.1, 0.9, "#f6cab0");
        }
      }
    }
  }
  function column(left, base, height, width) {
    brush.save();
    brush.translate(left, base);
    const stone = wash(-width, 0, width, 0, "#9c8760", "#f0d6a5", "#b39f7b", "#766451", "#3f4040");
    brush.fillStyle = stone;
    brush.fillRect(-width, -height, width * 2, height);
    for (let course = 7; course < height; course += 8 + random(5)) {
      shape(`M${-width} ${-course}h${width * 2}`, "#463c3655", 0.9);
      daub(-width * 0.66, -course + 1, width * 0.31, 0.6, ivory);
    }
    for (const level of [-height, -height + 4, -12, -8, -3]) {
      brush.fillStyle = shadow;
      brush.fillRect(-width - 3, level, width * 2 + 6, 4);
      brush.fillStyle = stone;
      brush.fillRect(-width - 3, level, width * 2 + 6, 2.7);
    }
    brush.restore();
  }
  const ruins = layer(553, 236, -921, -235, () => {
    for (const [left, base] of [
      [1028, 394],
      [1148, 358],
      [1284, 364],
    ]) {
      daub(left, base + 4, 38, 8, "#1e333897");
      for (let count = 0; count < 27; count++)
        daub(
          left + random(31) - 15,
          base + random(46),
          random(16),
          1.4,
          pick(["#1a3e465a", "#d2ae6a55", "#182b3455"]),
        );
      column(left, base, left === 1148 ? 43 : 22, 7);
      vine(left - 11, base - (left === 1148 ? 43 : 22), 22, 23);
    }
    shape(
      "M1368 380V330Q1370 301 1411 276Q1451 299 1451 338V381Z",
      wash(1380, 301, 1410, 381, "#12262e", "#183037", "#324846", "#646d50"),
    );
    for (let mark = 0; mark < 380; mark++)
      daub(
        1377 + random(68),
        343 + random(38),
        random(5),
        1,
        pick(["#85925866", "#11382999", "#111e2999"]),
        random(2) - 1,
      );
    shape(
      "M1383 378Q1412 352 1391 337Q1427 349 1415 378Z",
      wash(1400, 328, 1400, 378, "#263e39", "#887755", "#dec192"),
    );
    for (let mark = 0; mark < 165; mark++) {
      const side = mark % 2 ? 1 : -1,
        level = random(53),
        across = 1410 + side * (15 + random(13) + level * 0.18);
      daub(
        across,
        310 + level,
        random(6),
        1.8,
        pick(["#354531", "#293a28", "#667242", "#4e5b34", "#9a8548"]),
        random(2) - 1,
      );
    }
    for (let step = 0; step < 6; step++)
      shape(`M${1386 + step * 3} ${377 - step * 4}h${32 - step * 4}`, "#594b3d", 1.6);
    const arch = "M1369 378V338Q1369 301 1411 276Q1451 299 1451 338V378";
    for (const [size, tone] of [
      [19, "#303436"],
      [16, "#786551"],
      [12, "#c3ac81"],
      [8, "#756147"],
      [5, "#c9b58c"],
      [1.3, "#f3dcaa"],
    ])
      shape(arch, tone, size);
    for (const sign of [-1, 1]) {
      brush.save();
      brush.translate(1410, 0);
      brush.scale(sign, 1);
      shape("M8 287Q18 310 35 315M11 287Q15 298 24 299M19 309Q30 308 35 321", "#dbc18f", 2.6);
      for (const [left, level] of [
        [10, 285],
        [22, 294],
        [32, 304],
        [38, 316],
      ])
        shape(`M${left - 4} ${level + 5}l9 -6`, "#27232983", 1.35);
      column(41, 381, 52, 8);
      column(51, 383, 34, 4);
      shape("M34 329L42 302L49 329Z", "#70634e");
      shape("M35 329L42 303V329Z", ivory);
      vine(30, 328, 20, 29);
      vine(32, 371, 25, 21);
      brush.restore();
    }
    shape("M1410 252L1417 275L1410 291L1403 275Z", "#453732");
    shape("M1410 255V286L1405 275Z", "#e8ca83");
    vine(1374, 302, 18, 31);
    vine(1424, 291, 12, 16);
    for (const [left, base] of [
      [1085, 348],
      [1160, 357],
      [1252, 350],
      [1326, 367],
      [1013, 395],
    ]) {
      for (let pad = 0; pad < 33; pad++) {
        const center = left + random(51) - 26,
          level = base + random(14);
        daub(center, level + 2, 6, 2, "#172d31");
        daub(center, level, 6, 2, pick(["#55684a", "#89925b", "#47614f", "#294744"]));
        if (pad % 9 === 0)
          for (let petal = -2; petal <= 2; petal++)
            daub(center + petal, level - 2, 1, 3, petal % 2 ? "#cf8a82" : "#ffedda", petal * 0.57);
      }
    }
  });
  const road = layer(540, 218, -923, -325, () => {
    const edge = "M971 496C982 435 1011 431 1060 419Q1200 381 1362 410";
    shape(edge, "#142f36a8", 40);
    for (let span = 0; span < 5; span++) {
      const left = 1011 + span * 71,
        top = [423, 407, 399, 397, 400][span];
      brush.save();
      brush.translate(left, top);
      brush.rotate([-0.24, -0.16, -0.065, 0.028, 0.1][span]);
      shape(
        "M-5 -12H77V27H62Q56 7 33 7Q10 7 7 27H-5Z",
        wash(0, -5, 0, 27, "#81755a", "#4a463b", "#163c3f"),
      );
      for (const [tone, width] of [
        ["#2d3131", 8],
        ["#988365", 5],
        ["#c2b793", 1],
      ])
        shape("M7 26Q12 5 34 5Q55 5 62 26", tone, width);
      for (let block = 0; block < 8; block++) {
        const angle = ((block + 1) * Math.PI) / 9;
        shape(
          `M${34 + 27 * Math.cos(angle)} ${27 - 21 * Math.sin(angle)}l${5 * Math.cos(angle)} ${-5 * Math.sin(angle)}`,
          "#2a3836",
          1,
        );
      }
      for (let mark = 0; mark < 44; mark++)
        daub(
          random(74),
          27 + random(20),
          random(10),
          0.85,
          pick(["#24494488", "#c9d6b85e", "#1a404ccc", "#efd99e66"]),
        );
      brush.restore();
    }
    const stone =
      "M940 498C952 421 981 400 1046 384Q1192 345 1370 375L1412 382L1430 403L1396 409L1341 409Q1196 386 1062 419C1005 432 987 438 971 498Z";
    shape(stone, "#423f34", 4);
    shape(stone, wash(950, 475, 1362, 386, "#67694e", "#b6ac8d", "#d1c39c", "#9ca289", "#7f775d"));
    brush.save();
    brush.clip(new Path2D(stone));
    for (let mark = 0; mark < 4200; mark++)
      daub(
        940 + random(504),
        352 + random(155),
        random(4.6),
        random(1.35),
        pick(["#6b604051", "#e4d8ac78", "#fff4cf50", "#27483c4a"]),
        random(0.6) - 0.3,
      );
    for (let row = 0; row < 5; row++) {
      brush.save();
      brush.translate(-row * 6, -row * 7);
      shape(edge, "#544c3f8a", 1.55);
      brush.translate(0, 1);
      shape(edge, "#f6deaa85", 0.85);
      for (let left = 985 + random(18); left < 1465; left += 11 + random(15)) {
        const top = 397 + (left - 1224) ** 2 * 0.00078;
        shape(`M${left} ${top}l${random(5) - 3} -7`, "#51483e7e", 1.1);
      }
      brush.restore();
    }
    for (let step = 0; step < 9; step++)
      shape(`M945 ${490 - step * 7}l42 ${4 + step * 2}`, "#46494094", 1.7);
    for (let mark = 0; mark < 280; mark++)
      daub(
        935 + random(506),
        359 + random(144),
        random(21),
        random(2.5),
        pick(["#2044382b", "#e2c89948", "#213a3948"]),
        -0.23,
      );
    brush.restore();
    for (const [left, top, span] of [
      [992, 429, 32],
      [1060, 417, 21],
      [1146, 399, 18],
      [1224, 397, 22],
      [1290, 399, 29],
      [1340, 406, 27],
    ])
      vine(left, top, span, 19);
    for (const [left, top] of [
      [1005, 441],
      [1075, 428],
      [1146, 418],
      [1216, 419],
      [1288, 421],
      [1358, 427],
    ]) {
      column(left, top + 8, 21, 5);
      for (let mark = 0; mark < 66; mark++) {
        const depth = random(18);
        daub(
          left + random(19) - 10,
          top + depth + 4,
          random(8),
          random(1.4),
          pick(["#38534c", "#6e8e7b", "#c7cda2", "#677554", "#283f3c"]),
          0.03,
        );
      }
      vine(left - 9, top - 13, 19, 20);
    }
    for (const [left, top, width, depth] of [
      [957, 497, 23, 14],
      [1409, 399, 32, 15],
      [1386, 408, 32, 9],
      [1360, 414, 23, 12],
    ]) {
      for (let mark = 0; mark < 450; mark++) {
        const angle = random(6.28),
          span = Math.sqrt(random(1)),
          center = left + width * span * Math.cos(angle),
          base = top + depth * span * Math.sin(angle);
        const grass = Math.abs(center - left) > width * 0.45 && base > top - 3;
        daub(
          center,
          base,
          1 + random(4),
          random(1.8),
          pick(
            grass
              ? ["#384835", "#526038", "#73834a", "#898d50"]
              : ["#978b65", "#788059", "#b4a880", "#9b996a", "#c6b58d"],
          ),
          grass ? -1.1 : 0.18,
        );
      }
    }
    for (const [left, top] of [
      [979, 467],
      [1322, 419],
      [1356, 425],
      [1370, 422],
    ]) {
      for (let stalk = 0; stalk < 44; stalk++) {
        const center = left + random(32) - 16,
          tip = top - random(21);
        shape(
          `M${center} ${top}q2 -9 ${random(10) - 4} ${tip - top}`,
          pick(["#384d36", "#657748", "#939650", "#bbc476"]),
          1.55,
        );
      }
    }
    for (const [left, top] of [
      [1064, 383],
      [1108, 374],
      [1236, 363],
      [1324, 369],
    ]) {
      column(left, top, 14, 4);
      vine(left - 8, top - 13, 16, 8);
    }
    for (const [left, level] of [
      [1045, 424],
      [1115, 410],
      [1186, 401],
      [1258, 400],
      [1326, 404],
    ]) {
      for (let count = 0; count < 42; count++)
        daub(
          left - 29 + random(58),
          level + 14 + random(15),
          random(9),
          0.85,
          pick(["#264344ab", "#42645aaf", "#c7d4b797", "#85906b72"]),
        );
    }
  });
  const gantry = abbeyWay.slice(1, -1).map(([left, base], index) => {
    const [right, level] = abbeyWay[index + 2];
    const length = Math.hypot(right - left, level - base);
    const angle = Math.atan2(level - base, right - left);
    const width = Math.ceil(length + 22);
    const deck = layer(width, 62, 11, 30, () => {
      shape(`M-7 -18H${length + 8}V15H-7Z`, "#202b2b");
      for (let start = -5; start < length + 5; start += 6) {
        shape(`M${start} -16v30`, pick(["#7a6352", "#84654e", "#957859", "#998369"]), 5.6);
        for (let chip = 0; chip < 19; chip++)
          daub(
            start + random(5) - 2.5,
            random(28) - 14,
            random(0.8),
            random(4),
            pick(["#53322457", "#f8dfac5a", "#40372d68"]),
          );
      }
      for (let mark = 0; mark < length * 3; mark++)
        daub(
          random(length),
          random(17) - 9,
          random(7),
          random(1.7),
          pick(["#292e324f", "#e3bb825c", "#cbb68a56"]),
        );
      for (const offset of [-13, 11]) {
        shape(`M-6 ${offset}H${length + 6}`, "#3a322c", 3);
        shape(`M-6 ${offset - 1}H${length + 6}`, "#e2b778", 1);
      }
      for (const offset of [15, 27]) {
        shape(`M-4 ${offset}H${length + 4}`, "#25292b", 5);
        shape(`M-4 ${offset - 1}H${length + 4}`, "#a65e39", 2);
      }
      const panels = Math.round(length / 21);
      for (let panel = 0; panel < panels; panel++) {
        const start = (panel * length) / panels;
        const brace = `M${start} 26l${length / panels / 2} -11 ${length / panels / 2} 11`;
        shape(brace, "#251f23", 4.5);
        shape(brace, "#794531", 2.3);
        daub(start, 26, 1.6, 1.6, "#dfb172");
      }
      for (const start of [0, length]) {
        shape(`M${start} 14v14`, "#3a3030", 6);
        shape(`M${start - 1} 15v12`, "#c17949", 1.5);
        if (start === 0 || index === abbeyWay.length - 3) {
          shape(`M${start} -16v-10`, "#303133", 4);
          daub(start, -26, 3, 1.6, "#d5a56a");
        }
      }
      shape(`M0 -25Q${length / 2} -20 ${length} -25`, "#362621", 1.25);
    });
    return { deck, left, base, width, angle };
  });
  return { ruins, road, gantry };
}
function showAbbey(gate, clock, terrain) {
  if (terrain !== 2) pen.drawImage(abbey.ruins, 921, 235, 553, 236);
  if (!gate.raised) return;
  const age = clock - 1 - gate.raised,
    fall = clock - 1 - gate.sinking;
  const rise = smoothUnit(age / 42) * (gate.sinking ? 1 - smoothUnit(fall / 42) : 1);
  if (rise <= 0) return;
  if (terrain === 2) {
    for (const [index, span] of abbey.gantry.entries()) {
      const lift = smoothUnit(rise * 2.5 - 1.5 * (1 - index / (abbey.gantry.length - 1)));
      if (!lift) continue;
      pen.save();
      pen.translate(span.left, span.base);
      pen.rotate(span.angle);
      const drop = 60 * (1 - lift);
      pen.globalAlpha *= Math.min(1, lift * 3);
      const shadow = Math.min(1, lift * 2);
      ellipse(span.width / 2 - 11, 33, span.width * 0.58, 8, `rgba(15,33,37,${0.26 * shadow})`);
      pen.drawImage(
        span.deck,
        0,
        0,
        span.width * 2,
        (62 - drop) * 2,
        -11,
        -30 + drop,
        span.width,
        62 - drop,
      );
      if (lift < 1) {
        pen.globalAlpha *= Math.sin(Math.PI * lift);
        for (let wake = 0; wake < 33; wake++) {
          const phase = wake * 7.1 + clock * 0.34;
          const along = (span.width - 17) * ((wake * 0.618) % 1) - 3;
          ellipse(
            along + Math.cos(phase) * 3,
            31 + Math.sin(phase) * 5,
            2 + (wake % 7),
            0.8,
            wake % 3 ? "#cfe3d8bf" : "#567e84",
          );
        }
      }
      pen.restore();
    }
  } else {
    pen.save();
    if (rise < 1) {
      const front = 1440 - 548 * rise;
      pen.beginPath();
      pen.moveTo(1465, 540);
      pen.lineTo(1465, 315);
      for (let level = 315; level <= 540; level += 3)
        pen.lineTo(
          front +
            Math.sin(level * 0.32 + clock * 0.25) * 9 +
            5 * Math.cos(level * 0.69) +
            0.12 * (level - 400),
          level,
        );
      pen.closePath();
      pen.clip();
    }
    pen.drawImage(abbey.road, 923, 325, 540, 218);
    pen.restore();
  }
  if (terrain !== 2 && rise < 1)
    for (let mark = 0; mark < 110; mark++) {
      const center = 1440 - 548 * rise + Math.sin(mark * 7) * 23,
        base = 378 + (center - 1215) ** 2 * 0.0007 + Math.max(0, 1010 - center) * 0.68;
      ellipse(
        center,
        base + Math.cos(mark * 13 + clock * 0.25) * 21,
        1 + (mark % 7),
        0.9,
        mark % 3 ? "#d9ede2bf" : "#719894b8",
      );
    }
  const light = smoothUnit(age / 9) * (gate.sinking ? 1 - smoothUnit(fall / 12) : 1);
  pen.save();
  pen.globalAlpha = light;
  const halo = pen.createRadialGradient(1410, 274, 1, 1410, 274, 28);
  halo.addColorStop(0, "#fff3b8");
  halo.addColorStop(0.4, "#ffb55687");
  halo.addColorStop(1, "#ff964100");
  ellipse(1410, 274, 28, 28, halo);
  ellipse(1410, 274, 3.4, 7, "#fffae2");
  pen.restore();
}
