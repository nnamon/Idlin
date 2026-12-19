function paintBanks(winter = false, reach = 0) {
  const canvas = document.createElement("canvas");
  const scale = reach === "basin" ? 3 : 1.5;
  canvas.width = 1920 * scale;
  canvas.height = 1080 * scale;
  let brush = canvas.getContext("2d");
  brush.scale(scale, scale);
  brush.lineJoin = brush.lineCap = "round";
  let seed = 8432;
  const rand = (range = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed * range) / 4294967296;
  };
  const pick = (tones) => tones[Math.floor(rand(tones.length))],
    { cos, sin, PI } = Math;
  function path(points, tone, width = 0) {
    const outline = new Path2D(points);
    if (width) {
      brush.lineWidth = width;
      brush.strokeStyle = tone;
      brush.stroke(outline);
    } else {
      brush.fillStyle = tone;
      brush.fill(outline);
    }
  }
  function stroke(left, top, right, bottom, tone, width) {
    path(`M${left} ${top}L${right} ${bottom}`, tone, width);
  }
  function patch(left, top, wide, high, tone, angle = 0) {
    brush.fillStyle = tone;
    brush.beginPath();
    brush.ellipse(left, top, wide, high, angle, 0, 2 * PI);
    brush.fill();
  }
  function wash(start, end, ...inks) {
    const blend = brush.createLinearGradient(0, start, 0, end);
    inks.forEach((ink, index) => {
      blend.addColorStop(index / (inks.length - 1), ink);
    });
    return blend;
  }
  function mist(left, top, wide, high, ink) {
    brush.save();
    brush.translate(left, top);
    brush.scale(wide, high);
    const shade = brush.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, ink);
    shade.addColorStop(1, ink.slice(0, 7) + "00");
    patch(0, 0, 1, 1, shade);
    brush.restore();
  }
  function scatter(left, top, wide, high, tones, count, size, angle = 0) {
    for (let mark = 0; mark < count; mark++) {
      const radial = Math.sqrt(rand()),
        bearing = rand(PI * 2),
        across = left + wide * radial * cos(bearing),
        level = top + high * radial * sin(bearing),
        length = size * (0.2 + rand());
      patch(
        across,
        level,
        length,
        length * (0.14 + rand(0.4)),
        pick(tones),
        angle + rand(1.8) - 0.9,
      );
    }
  }
  const leaves = ["#172d2a", "#253e36", "#395340", "#5c6841", "#74844e"];
  const stones = ["#95836b", "#ab9776", "#9d8d75", "#c1b18d", "#93826f"];
  function column(left, base, width, height) {
    const start = base - height;
    for (let level = start; level < base; ) {
      const rise = Math.min(base - level, 8 + rand(7)),
        edge = left - width * 0.5 + rand(2);
      brush.fillStyle = pick(stones);
      brush.fillRect(edge, level, width, rise + 0.4);
      brush.fillStyle = "#334543a0";
      brush.fillRect(edge, level, width * 0.32, rise + 0.4);
      brush.fillStyle = "#413c35b5";
      brush.fillRect(edge + width * 0.53, level, width * 0.09, rise + 0.4);
      stroke(edge, level, edge + width, level + 0.6, "#413d34ad", 1);
      stroke(edge + width * 0.87, level + 1, edge + width * 0.95, level + rise, "#efe2bb99", 1.8);
      scatter(
        left,
        level + rise / 2,
        width * 0.48,
        rise * 0.45,
        ["#454c453f", "#f0e5c13b", "#4644383a"],
        14,
        2.6,
      );
      level += rise;
    }
    for (const level of [base - 16, base - 9, base - 3, start + 6, start]) {
      const span = width * (level === base - 3 ? 0.77 : 0.64);
      stroke(left - span, level, left + span, level, "#403f38", 6);
      stroke(left - span, level - 2, left + span, level - 2, "#a19376", 3.8);
      stroke(left, level - 3, left + span, level - 3, "#d8c9a7", 1.3);
    }
    for (let spray = 0; spray < 14; spray++)
      scatter(left + rand(width) - width * 0.5, base - rand(22), 9, 6, leaves, 19, 3);
  }
  function arch(left, base, span, height) {
    const crown = left + span / 2;
    for (const sign of [-1, 1]) {
      const outline = `M${crown + sign * span * 0.5} ${base}Q${crown + sign * span * 0.46} ${base - height * 0.64} ${crown} ${base - height}`;
      for (const [width, ink] of [
        [41, "#393e3a"],
        [35, "#847760"],
        [28, "#baa57f"],
        [23, "#75654e"],
        [17, "#49473a"],
        [11, "#908165"],
        [7, "#b4a27b"],
        [2, "#dcc69b"],
      ])
        path(outline, ink, width);
      for (let index = 0; index < 14; index++) {
        const ratio = index / 14,
          along = crown + sign * span * (0.5 * (1 - ratio) ** 2 + 0.92 * (1 - ratio) * ratio),
          level = base - height * (1.28 * (1 - ratio) * ratio + ratio * ratio);
        stroke(
          along - sign * 16,
          level + ratio * 16,
          along + sign * 16,
          level - ratio * 16,
          "#36382d94",
          1.2,
        );
      }
    }
  }
  function ivy(left, top, length, spread) {
    for (let branch = 0; branch < 16; branch++) {
      const origin = left + rand(spread) - spread / 2,
        reach = length * (0.23 + rand(0.82)),
        bend = rand(26) - 13;
      path(`M${origin} ${top}q${bend} ${reach * 0.4} ${bend * 0.7} ${reach}`, "#393d23", 1.5);
      for (let tip = 0; tip < reach; tip += 1 + rand(3)) {
        const ratio = tip / reach,
          along = origin + bend * ratio * (2 - 1.3 * ratio) + rand(8) - 4;
        patch(
          along,
          top + tip,
          (1.4 + rand(5)) * (1 - 0.6 * ratio),
          1 + rand(2),
          pick(leaves),
          rand(2.4),
        );
      }
    }
  }
  function willow(left, base, sign) {
    brush.save();
    brush.translate(left, base);
    brush.scale(sign, 1);
    for (const [tip, up, thick] of [
      [265, -404, 39],
      [160, -466, 26],
      [-80, -477, 33],
      [sign > 0 ? 231 : 394, sign > 0 ? -352 : -495, 17],
      [92, -250, 13],
    ]) {
      for (let mark = 0; mark < 80; mark++) {
        const offset = rand(thick * 2) - thick;
        path(
          `M${offset * 1.7} ${17 + rand(28)}C${offset - 89} -138 ${offset + 43 + rand(43)} ${up + 4} ${tip} ${up}`,
          mark === 0 ? "#192321" : pick(["#27302a", "#453c31", "#594734", "#302f27", "#74604a"]),
          mark === 0 ? thick * 2 : rand(4) + 0.6,
        );
      }
      for (let cluster = 0; cluster < 17; cluster++) {
        const origin = tip + rand(128) - 64,
          level = up + rand(60) - 30;
        scatter(origin, level, 56, 27, leaves, 200, 9);
        for (let tendril = 0; tendril < 12; tendril++) {
          const along = origin + rand(80) - 40,
            length = rand(sign > 0 ? 116 : 84) + 12;
          path(`M${along} ${level}q-10 32 4 ${length}`, "#45492d83", 0.75);
          const color = pick(["#283f31", "#324836", "#718047", "#8d9652", "#52603b"]);
          for (let leaf = 0; leaf < length; leaf += rand(6) + 1.5)
            patch(
              along - 7 * sin((leaf / length) * PI) + rand(7),
              level + leaf,
              1 + rand(0.8),
              2 + rand(5),
              color,
              rand(1.2) - 0.7,
            );
        }
      }
    }
    for (let root = 0; root < 35; root++) {
      const along = rand(144) - 65,
        thick = rand(8) + 1;
      path(
        `M${along * 0.29} -67Q${along * 0.4} 16 ${along} ${42 + rand(28)}`,
        pick(["#212b25", "#302d25", "#3d392b", "#4e4432"]),
        thick,
      );
      scatter(along, 26 + rand(39), 29, 16, leaves, 130, 6);
    }
    brush.restore();
  }
  function lilies(left, level, size) {
    for (let pad = 0; pad < 37; pad++) {
      const spread = rand(size * 2.5) - size * 1.25,
        across = left + spread,
        base = level + rand(size * 0.5) - size * 0.25 + sin(across * 0.04) * 13,
        wide = ((rand(10) + 3) * base) / 550;
      patch(across, base + 1.8, wide, wide * 0.38, "#091f26ab");
      const tone = pick(["#354e39", "#717a43", "#637c54", "#496454", "#986137"]);
      patch(across, base, wide, wide * 0.33, tone, rand(0.22) - 0.11);
      path(
        `M${across} ${base}l${wide * 0.89} ${wide * 0.05}l${-wide * 0.25} ${wide * 0.2}Z`,
        "#1a3738",
      );
      stroke(across - wide * 0.7, base - 0.8, across - 1, base, "#cbd08888", 0.72);
      if (rand() < 0.1) {
        for (let petal = 0; petal < 9; petal++)
          patch(
            across + rand(7) - 3,
            base - 4,
            1.6,
            5,
            pick(["#f7edd5", "#cacac0", "#fff9ea"]),
            rand(2.6) - 1.3,
          );
        patch(across, base - 4, 2, 1.5, "#e0a43e");
      }
    }
  }

  function local(left, base, ratio, draw) {
    brush.save();
    brush.translate(left, base);
    brush.scale(ratio, ratio);
    draw();
    brush.restore();
  }
  const underwood = ["#142c30", "#223935", "#324137", "#2a433a", "#42543d"];
  const silver = ["#58705a", "#798969", "#98a17c", "#bec299", "#899a81"];
  const blossom = ["#9a5d66", "#c37d80", "#e7aba2", "#f5d5bb", "#fff0dc"];
  function spray(left, level, width, depth, palette, quantity, span, angle) {
    for (let index = 0; index < quantity; index++) {
      const phase = rand(PI * 2),
        weight = Math.sqrt(rand()),
        across = cos(phase) * weight;
      const rise = sin(phase) * weight;
      const shade = Math.min(
        palette.length - 1,
        Math.max(0, Math.floor((0.42 - rise * 0.45 - across * 0.12 + rand(0.25)) * palette.length)),
      );
      const length = span * (0.33 + rand(0.88));
      patch(
        left + across * width,
        level + rise * depth + across * width * angle,
        length,
        length * (0.18 + rand(0.26)),
        palette[shade],
        angle + rand(1.64) - 0.82,
      );
    }
  }
  function orchardTree(left, base, size, lean, flower = false) {
    local(left, base, size, () => {
      mist(35, 3, 120, 25, "#112632c9");
      for (let mark = 0; mark < 85; mark++) {
        const along = rand(133);
        patch(along - 20, along * 0.13 + rand(23) - 12, rand(21), rand(4), "#172e3434", 0.12);
      }
      const tips = [];
      function limb(across, level, angle, length, radius, depth) {
        const end = across + cos(angle) * length,
          top = level + sin(angle) * length;
        const bend = rand(length * 0.6) - length * 0.3,
          mid = (across + end) / 2 + bend,
          high = (level + top) / 2 + rand(12) - 6;
        const curve = `M${across} ${level}Q${mid} ${high} ${end} ${top}`;
        path(curve, "#252a26", radius * 2);
        if (radius > 1.2) {
          brush.save();
          brush.translate(-radius * 0.32, -radius * 0.14);
          path(curve, "#5c5140", radius * 1.12);
          brush.translate(-radius * 0.38, 0);
          path(curve, "#b39a71", radius * 0.24);
          brush.restore();
          for (let mark = 0; mark < length; mark++) {
            const part = rand(),
              back = 1 - part;
            patch(
              across * back * back +
                2 * mid * back * part +
                end * part * part +
                rand(radius * 1.45) -
                radius * 0.75,
              level * back * back + 2 * high * back * part + top * part * part,
              rand(radius * 0.62),
              0.67,
              pick(["#2c262aa8", "#aca47980", "#333729"]),
              angle,
            );
          }
        }
        if (!depth) {
          tips.push([end, top, angle]);
          return;
        }
        for (const side of [-1, 1])
          limb(
            end,
            top,
            angle * 0.72 - PI * 0.14 + side * (0.33 + rand(0.78)),
            length * (0.58 + rand(0.32)),
            radius * (0.48 + rand(0.22)),
            depth - 1,
          );
      }
      for (const sign of [-1, 1])
        path(`M0 -23Q${sign * 4} -3 ${sign * 24} 2L0 4Z`, sign === 1 ? "#2b302a" : "#615341");
      limb(0, 0, -PI / 2 + lean, 36, 8, 4);
      limb(lean * 15, -17, -PI / 2 - lean * 1.7 - 0.45, 32, 4, 3);
      for (const [end, top, angle] of tips) {
        const wide = 14 + rand(20);
        spray(end, top, wide, wide * 0.55, underwood, 113, 6, 0.1 * cos(angle));
      }
      for (const [end, top, angle] of tips) {
        for (let knot = 0; knot < 5; knot++) {
          const across = end + rand(44) - 22,
            level = top - rand(18) + rand(8),
            wide = 5 + rand(12);
          spray(
            across,
            level,
            wide,
            wide * 0.63,
            flower ? ["#344938", "#516044", "#84915a", "#9c9d60"] : silver,
            35,
            3.9,
            0.26 * cos(angle),
          );
          if (flower && rand() < 0.69)
            spray(across - 3, level - 4, wide * 0.76, wide * 0.38, blossom, 43, 2.82, -0.27);
          if (!flower && rand() < 0.36)
            for (let fruit = 0; fruit < 5; fruit++)
              patch(across + rand(11), level + rand(7), 1, 1.6, "#292435", 0.33);
        }
      }
      spray(1, 2, 31, 7, underwood, 98, 4.4, 0);
      spray(-6, 0, 25, 5, silver, 71, 3.2, 0);
    });
  }
  function spire(left, base, height, colors) {
    const tilt = rand(8) - 4;
    for (let step = 0; step < height; step += 2) {
      const part = step / height,
        wide = height * (0.025 + 0.086 * sin(PI * part ** 0.73)) * (0.72 + rand(0.32));
      const across = left + tilt * part + 2 * sin(step * 0.14);
      patch(across, base - step, wide, 4, colors[0]);
      spray(across - wide * 0.25, base - step, wide * 0.88, 4, colors, 13, 3.5, 0.4);
    }
  }
  function valleyLight() {
    mist(1075, 145, 690, 186, "#e6eee4c8");
    for (let band = 0; band < 3; band++) {
      const palette = [
        ["#698582", "#8fa49b", "#a5b09e"],
        ["#3c5c58", "#637f6a", "#899677"],
        ["#243f3b", "#405947", "#667947"],
      ][band];
      for (let across = 1185 + band * 29; across < 2000; across += 8) {
        const base = 181 + band * 33 + sin(across * 0.016) * 13,
          high = 34 + band * 14 + sin(across * 0.031) * 15 + rand(27);
        const rise = Math.min(1, (across - 1180) / 180) * high;
        spray(across, base - rise * 0.46, 29, rise * 0.59, palette, 154, 6, -0.26);
        if (rand() < 0.13) spire(across, base, rise * 1.63, palette);
      }
    }
    for (let index = 0; index < 26; index++)
      spire(112 + rand(770), 260, 102 + rand(95), ["#354f49", "#536f59", "#80906e"]);
    for (let across = -24; across < 410; across += 16)
      spray(
        across,
        202 + rand(52),
        50,
        48,
        ["#233e3d", "#324d40", "#4c6350", "#808865"],
        520,
        6,
        0.22,
      );
    mist(1109, 185, 424, 102, "#cedfdef4");
    for (let index = 0; index < 390; index++)
      patch(963 + rand(204), 193 + rand(64), rand(37), rand(1.5), "#f3f5e939");
    for (const [left, level, wide, depth, tone] of [
      [230, 694, 580, 244, "#122c35cd"],
      [480, 930, 404, 201, "#ddc57c77"],
      [916, 642, 333, 183, "#f5e4b177"],
      [1502, 339, 480, 160, "#193332b0"],
      [1695, 462, 261, 167, "#f2dd9e8f"],
      [1808, 755, 365, 285, "#142c36b9"],
    ])
      mist(left, level, wide, depth, tone);
  }
  function masonry(start, base, end, rise, height) {
    const tilt = rise / (end - start);
    local(start, base, 1, () => {
      const span = end - start;
      path(`M0 0l${span} ${rise} 27 13 ${-span} ${-rise}Z`, "#20313273");
      brush.save();
      if (reach === 4) brush.clip(new Path2D(`M0 0l${span} ${rise}v-${height}l${-span} ${-rise}Z`));
      for (let row = 0; row < height; row += 7) {
        for (let offset = 0; offset < span; ) {
          const wide = Math.min(span - offset, 7 + rand(19));
          const level = offset * tilt - row;
          path(
            `M${offset} ${level}l${wide} ${tilt * wide}v-8l${-wide} ${-tilt * wide}Z`,
            pick(["#6e6654", "#74634f", "#4c5044", "#665244", "#907a60"]),
          );
          stroke(offset, level - 6, offset + wide, level + tilt * wide - 6, "#cdb99679", 1);
          for (let grain = 0; grain < 14; grain++)
            patch(
              offset + rand(wide),
              level - rand(7),
              rand(3),
              rand(1),
              pick(["#2b302979", "#ede3c43f"]),
              tilt,
            );
          offset += wide;
        }
      }
      brush.restore();
      for (let offset = 0; offset < span; offset += 7) {
        const level = offset * tilt - height;
        patch(offset, level, 9, 3, "#b4a485", tilt);
        spray(offset, level + height, 12, 5, underwood, 22, 3.7, tilt);
        if (rand() < 0.6)
          spray(offset, level, 13, 7, ["#33442c", "#607044", "#91a14f"], 40, 4, tilt);
      }
    });
  }
  function orchardBanks() {
    for (const [left, level, size, lean] of [
      [1283, 292, 1.12, -0.42],
      [1367, 311, 0.89, 0.12],
      [1638, 274, 0.93, -0.2],
      [1824, 299, 1.64, 0.36],
      [1934, 385, 1.23, -0.18],
    ])
      orchardTree(left, level, size, lean, true);
    for (const across of [1318, 1347, 1536, 1576, 1598, 1811, 1836])
      spire(across, 298, 117 + rand(115), ["#132e31", "#224039", "#445836"]);
    masonry(1325, 329, 1466, -9, 20);
    masonry(1466, 320, 1582, 8, 20);
    for (let across = 1394; across < 1585; across += 87) {
      path(`M${across - 13} 316l39 -1 56 22 -41 5Z`, "#1c323379");
      spray(across, 318, 32, 9, underwood, 110, 6, 0);
    }
    for (const [left, level, size, lean] of [
      [30, 631, 1.6, 0.11],
      [147, 613, 1.13, -0.4],
      [245, 620, 0.91, 0.43],
      [351, 590, 0.74, -0.12],
    ])
      orchardTree(left, level, size, lean);
    masonry(-20, 647, 272, 7, 23);
    masonry(272, 654, 419, -32, 23);
    for (const [left, base, size, lean] of [
      [20, 742, 1.23, -0.31],
      [292, 678, 0.87, 0.35],
      [365, 631, 0.71, -0.34],
    ])
      orchardTree(left, base, size, lean);
    for (let clump = 0; clump < 74; clump++) {
      const across = 245 + rand(373),
        level = 828 + rand(144) - 0.23 * (across - 245);
      for (let strand = 0; strand < 46; strand++) {
        const root = across + rand(77) - 39,
          foot = level + rand(22) - 11;
        stroke(
          root,
          foot,
          root + rand(9),
          foot - 4 - rand(14),
          pick(["#69704995", "#e4ca81a8", "#ac9d548c", "#f8e7a0a9"]),
          1.1,
        );
      }
    }
  }
  function abbeyGarden() {
    orchardTree(1407, 365, 1.07, -0.53, true);
    orchardTree(1932, 602, 1.08, 0.48, true);
    for (let index = 0; index < 780; index++) {
      const across = 1660 + rand(190),
        base = 348 + rand(45);
      patch(
        across,
        base,
        rand(22),
        rand(4),
        pick(["#63794855", "#aaa96755", "#acaf7766", "#56694755"]),
        -0.27,
      );
    }
    for (const [left, level] of [
      [1392, 317],
      [1482, 319],
      [1570, 320],
      [1403, 369],
      [1798, 311],
      [1920, 590],
    ]) {
      for (let tuft = 0; tuft < 16; tuft++) {
        const across = left + rand(80) - 40,
          base = level + rand(15) - 5;
        spray(across, base, 16, 11, underwood, 53, 5, -0.17);
        spray(across - 3, base - 6, 12, 6, silver, 38, 3.5, -0.28);
        if (rand() < 0.35) spray(across, base - 4, 10, 8, blossom, 17, 2, -0.2);
      }
    }
  }
  function pressYard() {
    mist(145, 765, 181, 64, "#172533e9");
    for (let mark = 0; mark < 890; mark++) {
      const along = rand(2 * PI),
        reach = Math.sqrt(rand());
      patch(
        167 + 118 * cos(along) * reach,
        756 + 44 * sin(along) * reach,
        rand(12),
        rand(3),
        pick(["#90827495", "#dfc48f84", "#484541a3", "#605848"]),
        -0.14,
      );
    }
    local(139, 749, 1, () => {
      path(
        "M-94 5V-80L-33 -135L58 -121L72 -78V-7L-18 13Z",
        wash(-100, 5, "#b09a77", "#dbc9a2", "#97856a", "#49453e"),
      );
      for (let mark = 0; mark < 3400; mark++) {
        const across = rand(152) - 91,
          level = rand(78) - 80;
        patch(
          across,
          level,
          rand(5),
          rand(1.6),
          pick(["#f2debc4b", "#69533949", "#7a615448", "#57483541"]),
          -0.11,
        );
      }
      path("M-91 4V-79L-38 -121L-24 -76V10Z", "#715942");
      for (const across of [-80, -58]) {
        path(`M${across} -18v-32q6 -16 13 0v32Z`, "#182627");
        for (const shift of [2, 6, 10])
          stroke(across + shift, -19, across + shift, -49, "#cc9765", 1.5);
        stroke(across - 1, -16, across + 15, -16, "#dfba85", 3);
      }
      path("M-23 10V-30C-23 -76 59 -83 59 -39V-6Z", wash(-63, 10, "#181f21", "#362824", "#534034"));
      for (let step = 0; step <= 16; step++) {
        const angle = (PI * step) / 16;
        local(18 + 45 * cos(angle), -32 - 37 * sin(angle) - cos(angle) * 4, 1, () => {
          brush.rotate(PI * 0.5 - angle);
          brush.fillStyle = pick(stones);
          brush.fillRect(-4, -5, 7.5, 10);
          stroke(-3, -4, 2, -4, "#ead8a9", 1);
        });
      }
      for (const across of [-28, 64]) column(across, across > 0 ? -6 : 11, 12, 44);
      path("M-108 -68L-38 -136L53 -124L88 -89L-27 -71L-40 -118Z", "#382e2a");
      for (let row = 0; row < 10; row++)
        for (let tile = 0; tile < 16; tile++) {
          const across = -39 + row * 1.2 + tile * (5.7 + row * 0.16),
            level = -134 + row * 6 + tile * (0.66 - row * 0.19);
          const wide = 6 + row * 0.18;
          path(
            `M${across} ${level}l${wide} ${0.66 - row * 0.19} 2 8q-4 3 ${-wide} 0Z`,
            pick(["#753b2b", "#a84e34", "#98422e", "#ba6542", "#7e3628"]),
          );
          stroke(across, level + 2, across + 2, level + 8, "#e29561", 1.25);
        }
      stroke(-107, -72, -40, -136, "#612f28", 9);
      stroke(-107, -74, -40, -138, "#d17d51", 3);
      stroke(-28, -70, 88, -88, "#52332b", 6);
      stroke(-28, -73, 87, -91, "#dc9966", 1.8);
      for (const across of [-99, -83, -61, 64, 80])
        for (let vine = 0; vine < 8; vine++) {
          const root = across + rand(22) - 10,
            high = -77 - (100 - Math.abs(across)) * 0.59;
          const length = rand(60);
          for (let drop = 0; drop < length; drop += 4) {
            const edge = root + 4 * sin(drop * 0.16);
            spray(edge, high + drop, 9, 6, underwood, 20, 3.7, 0.28);
            if (drop > length * 0.66 && vine % 2)
              spray(edge, high + drop + 5, 4, 10, ["#604d6d", "#997fa3", "#d5b8c8"], 32, 2.1, -0.4);
          }
        }
      for (const across of [-8, 43]) {
        strut(brush, across, 1, across, -55, 11, "oak");
        for (const y of [-7, -44]) strut(brush, across - 6, y, across + 6, y - 1, 5);
      }
      strut(brush, -15, -47, 49, -47, 12, "oak");
      for (let row = 0; row < 5; row++) {
        const y = -row * 3;
        strut(brush, -6, y, 40, y, 5, "oak");
        strut(brush, -4, y - 2, 36, y - 2, 1.6);
        patch(17, y - 2, 19, 1, pick(["#8a5d39", "#946036", "#ae8457"]));
      }
      for (const across of [-79, -55, -35]) {
        const base = 8 + rand(12);
        patch(across, base, 16, 4, "#1a2023ab");
        for (let row = 0; row < 6; row++)
          stroke(
            across - 10 - row,
            base - row * 3,
            across + 10 + row,
            base - row * 3,
            row % 2 ? "#56362b" : "#c48952",
            3,
          );
        spray(across, base - 18, 13, 5, ["#28292a", "#464933", "#83804b"], 51, 2.4, 0.1);
      }
      spray(-82, 19, 47, 10, underwood, 227, 4, 0);
      spray(-67, 14, 44, 6, silver, 103, 3.7, 0);
    });
  }
  function nearGarden() {
    masonry(7, 888, 273, -43, 29);
    masonry(273, 845, 484, -70, 29);
    for (const [left, base, size, lean] of [
      [35, 962, 1.58, 0.32],
      [208, 942, 1, -0.32],
      [349, 919, 1.21, -0.19],
      [481, 879, 0.97, 0.33],
      [578, 844, 0.65, 0.24],
      [1912, 836, 1.52, -0.25],
      [1773, 892, 1.06, 0.39],
      [1620, 940, 1.04, 0.21],
    ])
      orchardTree(left, base, size, lean);
    for (const [left, base, size, lean] of [
      [60, 1153, 2.3, -0.09],
      [223, 1143, 1.49, -0.35],
      [680, 1146, 1.31, 0.45],
      [1810, 1135, 2.25, 0.23],
      [1575, 1155, 1.43, -0.29],
    ])
      orchardTree(left, base, size, lean, true);
    for (let index = 0; index < 220; index++) {
      const across = rand(1980),
        base = 1052 + rand(92) - sin(across * 0.014) * 25;
      spray(across, base, 62, 43, underwood, 135, 9, 0.1);
      spray(across - 12, base - 34, 47, 17, silver, 86, 5, 0.22);
      if (index % 6 === 0) spray(across - 25, base - 32, 23, 13, blossom, 72, 4.8, 0.1);
    }
  }

  local(0, -96, 1.6, () => {
    brush.fillStyle = wash(0, 206, "#89b0bc", "#d6dfd6", "#fcf0d3");
    brush.fillRect(0, 0, 1200, 660);
    for (let band = 0; band < 4; band++) {
      const tone = ["#aec1be", "#91acaa", "#668b89", "#3d6567"][band];
      for (let along = -5; along < 1210; along += 1.3) {
        const level =
          58 +
          36 * band +
          Math.sin(along * 0.011 + band) * 18 +
          sin(along * 0.031 + band) * 6 +
          rand(4) -
          Math.abs(along - 659) * 0.06;
        stroke(along, level, along, 222, tone, 2.6);
        if (band > 0 && rand() < 0.16) {
          const size = rand(6 + band * 4);
          scatter(along, level - size * 0.5, size * 0.46, size, [tone], 26, 2.8);
        }
      }
      mist(711, 135, 416, 112, "#ffefcc67");
    }
    for (let count = 0; count < 41; count++) {
      const left = rand(1200),
        base = 173 + rand(25),
        height = 18 + rand(54);
      stroke(left, base, left + 3, base - height, "#3a5554", 1.1);
      scatter(
        left,
        base - height * 0.84,
        3 + height * 0.07,
        height * 0.54,
        ["#375853", "#577260", "#7e8858", "#717e60"],
        121,
        3.6,
      );
    }
    mist(650, 159, 394, 86, "#fff1d89e");
  });
  const water = winter
    ? wash(176, 1080, "#ccdce2", "#77a3b1", "#406b82", "#223f56")
    : reach === 2
      ? wash(176, 1080, "#b0bbb9", "#658386", "#465f63", "#263e48", "#162c35")
      : wash(176, 1080, "#a6c4bc", "#78a6a4", "#497b81", "#264955", "#233f49");
  brush.fillStyle = water;
  brush.fillRect(0, 191, 1920, 900);
  for (let index = 0; index < 45000; index++) {
    const base = 190 + rand(900),
      left = rand(1920),
      glint = Math.abs(left - 1140 + sin(base * 0.027) * 57) < 110 + rand(48);
    brush.globalAlpha =
      1 -
      Math.min(1, Math.max(0, (base - 490) / 245)) *
        (0.54 + 0.14 * sin(base * 0.046 + left * 0.014) + 0.09 * cos(left * 0.05));
    patch(
      left,
      base,
      ((0.8 + rand(28)) * base) / (reach === "basin" ? 1800 : 940),
      (0.28 + rand(1.35)) * (reach === "basin" ? 0.46 : 1),
      pick(
        glint
          ? ["#fff2ca60", "#fff8dc6b", "#fceccd4d", "#16475340"]
          : ["#18353c4a", "#dce7cd40", "#b2d8d822"],
      ),
      rand(0.052) - 0.026,
    );
  }
  brush.globalAlpha = 1;
  function tree(left, base, size, flower = false, conifer = winter) {
    if (conifer) {
      mist(left + size * 0.21, base, size * 0.7, size * 0.14, "#28395b99");
      local(left, base, size / 100, () => {
        stroke(0, 0, -2, -110, "#372d32", 4);
        for (let branch = 0; branch < 17; branch++) {
          const top = -26 - branch * 5,
            wide = 1.51 * (19 - branch);
          for (const sign of [-1, 1]) {
            const tip = sign * wide * (0.74 + rand(0.64)),
              drop = 5 + rand(9);
            path(
              `M-1 ${top - 13}q${tip * 0.34} 14 ${tip} ${drop + 13}l${-tip * 0.46} -2 2 4 -11 -3L0 ${top + 9}Z`,
              pick(["#172e39", "#243e43", "#243e48", "#39565a"]),
            );
            scatter(
              tip * 0.55,
              top + drop * 0.6,
              wide * 0.49,
              4,
              ["#213039", "#436164", "#263a44"],
              19,
              4,
              sign * 0.34,
            );
            if (rand() > 0.23)
              scatter(
                tip * 0.55,
                top + drop * 0.37 - 2,
                wide * 0.46,
                2.6,
                sign === 1 ? ["#adbfce", "#ced9de", "#93adba"] : ["#e7eced", "#fbf6ec", "#c7d8df"],
                16,
                3.7,
                sign * 0.34,
              );
          }
        }
      });
      return;
    }
    mist(left + size * 0.38, base, size * 1.4, size * 0.39, "#0a1c21ac");
    local(left, base, size / 100, () => {
      for (const width of [12, 8, 3])
        path(
          `M${width * 0.34} 0Q-10 -41 3 -77M-1 -30l-27 -36M-1 -23l26 -34`,
          width === 12 ? "#211f20" : width === 8 ? "#52432f" : "#948157",
          width,
        );
      for (let knot = 0; knot < 15; knot++) {
        const along = rand(83) - 41,
          level = -55 - rand(42) + Math.abs(along) * 0.28,
          wide = 15 + rand(21);
        patch(along, level, wide, wide * 0.85, leaves[1]);
        scatter(along, level, wide, wide * 0.9, leaves.slice(0, 3), 105, 7);
        scatter(along + 3, level - wide * 0.43, wide, wide * 0.65, leaves.slice(2), 121, 5.2);
        scatter(
          along + 8,
          level - wide * 0.72,
          wide * 0.76,
          wide * 0.36,
          flower ? ["#fbdacd", "#f8e5cf", "#c2857c", "#c69f88"] : ["#adb872", "#a3a854", "#738047"],
          77,
          3.9,
        );
        if (flower)
          scatter(along, level - 7, wide, wide * 0.71, ["#cc5837", "#86372a", "#ff8855"], 11, 2.7);
      }
    });
  }
  function meadow(outline, tones) {
    if (reach === 2) tones = ["#62544a", "#ae8159", "#544847", "#998068"];
    if (reach === 4) tones = ["#aaa177", "#ddd1a3", "#63755e", "#bf8967"];
    if (winter) tones = ["#a3b4c9", "#ced8df", "#edeee8", "#a1b6ca", "#efebe3"];
    brush.save();
    brush.translate(0, 10);
    path(outline, "#1f3336", 19);
    path(outline, "#635549", 12);
    brush.restore();
    path(outline, "#baa986", 12);
    path(outline, tones[0]);
    brush.save();
    brush.clip(new Path2D(outline));
    const field = reach === "basin" ? basinBounds : { left: 0, top: 0, width: 1920, height: 1080 };
    const area = (field.width * field.height) / (1920 * 1080);
    for (let index = 0; index < 800 * area; index++)
      mist(
        field.left + rand(field.width),
        field.top + rand(field.height),
        52 + rand(224),
        28 + rand(96),
        pick(tones) + "99",
      );
    for (let mark = 0; mark < 76000 * area; mark++) {
      const across = field.left + rand(field.width),
        base = field.top + rand(field.height);
      patch(
        across,
        base,
        1 + rand(7),
        0.5 + rand(2.5),
        pick(
          winter
            ? ["#e9eef735", "#6996bc1e", "#f6f5eb45", "#46779513"]
            : ["#f5da9124", "#394a3627", "#36483b25", "#122e3016", "#f1e4a31e"],
        ),
        rand(1.2) - 0.89,
      );
    }
    if (winter) {
      for (let drift = 0; drift < 1800; drift++)
        patch(
          rand(1920),
          rand(1080),
          rand(61),
          rand(4),
          pick(["#fdfdfa58", "#7586ae2b", "#fff6e571"]),
          -0.17 + rand(0.24),
        );
    } else
      for (let index = 0; index < 480 * area; index++)
        scatter(
          field.left + rand(field.width),
          field.top + rand(field.height),
          rand(80),
          rand(24),
          pick([
            ["#c24d34", "#e16d39", "#9e412b"],
            ["#fff7d3", "#d2bd78", "#ecdda9"],
          ]),
          43,
          1.9,
        );
    brush.restore();
    const edge = document.createElementNS("http://www.w3.org/2000/svg", "path");
    edge.setAttribute("d", outline);
    for (let along = 0; along < edge.getTotalLength(); along += 3) {
      const point = edge.getPointAtLength(along),
        left = point.x,
        base = point.y;
      if (winter) {
        patch(left, base + 20, rand(37), 2, "#d7edf4a1");
        scatter(left, base + 10, 16, 10, ["#24364b", "#4a5c71", "#8096a3"], 12, 9);
        scatter(left, base, 17, 9, ["#b2c8da", "#cddbec", "#f4f4ef"], 16, 11);
        if (rand() < 0.21)
          for (let stalk = 0; stalk < 9; stalk++)
            stroke(left + rand(8), base, left + rand(15) - 6, base - rand(22), "#846b53", 1.2);
        continue;
      }
      if (
        reach === 2
          ? base < 227 || left < 520 || left > 1620
          : reach === 4
            ? base < 230 || base > 1100 || left < 460 || left > 1780
            : reach === "basin"
              ? left < 650 || left > 1970
              : left < 835 || left > 1570
      )
        continue;
      scatter(left, base + 14, 16, 9, ["#183437", "#374739", "#524d37", "#988460"], 14, 6);
      patch(left, base + 22, rand(22), 1, "#c1cbae8a");
      scatter(left, base, 13, 12, ["#516133", "#73804c", "#93984c", "#434c2e"], 22, 6);
      for (let reed = 0; reed < 5; reed++)
        stroke(
          left + rand(10),
          base + 10,
          left + rand(12) - 6,
          base - rand(reach === "basin" ? 12 : 32),
          pick(["#434e2f", "#afab67", "#687337"]),
          1.5,
        );
    }
  }
  if (reach === "basin") {
    brush.setTransform(1, 0, 0, 1, -basinBounds.left, -basinBounds.top);
    function study(draw, localSeed) {
      const previous = seed;
      if (localSeed !== undefined) seed = localSeed;
      const land = brush,
        art = document.createElement("canvas");
      art.width = 312;
      art.height = 256;
      brush = art.getContext("2d");
      brush.translate(120, 198);
      brush.lineCap = brush.lineJoin = "round";
      draw();
      brush = land;
      if (localSeed !== undefined) seed = previous;
      return art;
    }
    paintBasin({
      study,
      detail(key, draw) {
        const previous = seed;
        seed = key;
        draw();
        seed = previous;
      },
      brush,
      rand,
      pick,
      patch,
      path,
      stroke,
      wash,
      mist,
      scatter,
      tree,
      meadow,
      lane,
      local,
      arch,
      column,
      spire,
      willow,
      spray,
      orchardTree,
      pressYard,
      masonry,
      lilies,
      ivy,
    });
    return canvas;
  }
  const ridge = winter && !reach;
  meadow(
    ridge || reach === 2
      ? "M-60 162Q481 190 896 204Q1565 147 1980 193V1140H-60Z"
      : reach === 3
        ? "M-60 206Q378 156 939 231L905 339Q1013 436 963 471L1040 558L1036 652Q963 687 978 772C958 819 854 791 838 841Q831 880 714 909C612 932 698 1021 485 1008L214 1130H-60Z"
        : reach === 4
          ? "M-60 180Q460 147 930 202Q1480 171 1980 162V1140H-60Z"
          : "M-60 204Q330 150 886 232Q980 270 911 326Q817 369 978 453Q924 502 1051 554L1030 650Q936 727 1029 778Q1174 831 1060 897Q802 946 921 1160H-60Z",
    ["#758348", "#acac67", "#445f42", "#989652"],
  );
  if (!ridge && reach !== 2 && reach !== 4)
    meadow(
      reach === 3
        ? "M1960 174Q1698 186 1630 235C1586 277 1462 215 1426 282Q1411 304 1333 315Q1269 324 1317 373L1484 356Q1545 363 1465 433L1330 551L1310 662Q1392 668 1444 731C1485 784 1629 797 1748 778Q1805 770 1815 816Q1825 888 1960 895Z"
        : winter
          ? "M1960 150Q1170 120 1263 280Q1380 370 1254 465L1327 551L1310 666Q1470 692 1350 808L1212 1130H1960Z"
          : "M1950 186Q1168 156 1133 253Q1125 294 1337 320Q1458 355 1310 432Q1227 497 1327 551L1310 666Q1341 718 1486 753Q1617 817 1438 896L1315 1130H1960Z",
      ["#6e814c", "#acaa65", "#4c6b46", "#b4ae69"],
    );
  if (winter) {
    brush.fillStyle = wash(0, 230, "#657b94", "#f6d5c2", "#c0d1e0");
    brush.fillRect(0, 0, 1920, 206);
    mist(1073, 66, 305, 95, "#fff1d6c9");
    const ranges = [
      [
        [0, 71],
        [219, 108],
        [428, 29],
        [593, 83],
        [740, 53],
        [865, 105],
        [994, 51],
        [1030, 63],
        [1074, 44],
        [1110, 56],
        [1166, 18],
        [1182, 31],
        [1190, 26],
        [1240, 70],
        [1273, 56],
        [1394, 105],
        [1550, 32],
        [1920, 86],
      ],
      [
        [0, 80],
        [324, 147],
        [502, 71],
        [697, 124],
        [842, 79],
        [920, 106],
        [960, 89],
        [1034, 127],
        [1102, 109],
        [1145, 116],
        [1263, 71],
        [1376, 132],
        [1601, 92],
        [1920, 139],
      ],
      [
        [0, 148],
        [351, 92],
        [658, 164],
        [809, 113],
        [875, 126],
        [945, 112],
        [1067, 173],
        [1177, 144],
        [1215, 119],
        [1256, 129],
        [1349, 85],
        [1624, 149],
        [1920, 92],
      ],
    ];
    for (const [band, range] of ranges.entries()) {
      let segment = 1;
      const crest = [],
        grain = [];
      for (let left = 0; left <= 1920; left++) {
        if (left > range[segment][0]) segment++;
        const [start, high] = range[segment - 1],
          [end, low] = range[segment];
        const phase = left + band * 298;
        const fracture =
          3.1 * sin(phase * 0.156) + 1.8 * sin(phase * 0.37) + 0.9 * cos(phase * 0.83);
        crest.push(high + ((low - high) * (left - start)) / (end - start) + fracture + rand(2));
        grain.push(rand());
      }
      path(
        `M0 206L${crest.map((level, left) => `${left} ${level}`).join("L")}L1920 206Z`,
        wash(30, 203, ["#8b859b", "#667994", "#415f76"][band], "#b7c9d8"),
      );
      for (const [left, top] of crest.entries()) {
        const slope = (crest[Math.min(1920, left + 12)] - crest[Math.max(0, left - 12)]) / 24;
        if (band === 2) {
          const height = grain[left] * 8;
          stroke(left, top + 3, left, top - height, "#425e76a6", 1.4);
          patch(left, top, 1.7, height * 0.72, "#4b687e9c");
          continue;
        }
        const sun = slope < -0.07;
        const span = (0.32 + grain[left] * 0.68) * (sun ? 47 : 26);
        const drift = -0.58 + sin(left * 0.066) * 0.22 + slope * 0.45;
        for (let step = 0; step < span; step += 3) {
          const across = left + step * drift + 2 * sin(step * 0.23 + left * 0.075);
          const snow = step < span * 0.22 || sin(left * 0.34 + step * 0.25) + grain[left] > 0.94;
          patch(
            across,
            top + step,
            2.6,
            1.2,
            sun ? (snow ? "#fff0ddba" : "#e2dce16b") : snow ? "#c7d4e67d" : "#43587846",
            -0.62,
          );
        }
      }
      mist(1140, 107 + band * 38, 663, 36, "#efe5e5a8");
    }
    mist(919, 220, 1640, 106, "#cee0f2ff");
  }
  if (winter) {
    for (let index = 0; index < 83; index++) tree(rand(900), 200 + rand(100), 25 + rand(97));
    for (let index = 0; index < 88; index++) tree(1230 + rand(750), 210 + rand(86), 43 + rand(107));
    mist(1050, 182, 1880, 200, "#d8e1efce");
  } else valleyLight();
  function lane(route, width) {
    if (winter) {
      const ice = route.startsWith("M1320 60");
      const trace = document.createElementNS("http://www.w3.org/2000/svg", "path");
      trace.setAttribute("d", route);
      for (let step = 0; step < trace.getTotalLength(); step += 3) {
        const point = trace.getPointAtLength(step);
        scatter(
          point.x,
          point.y,
          width * 0.81,
          width * 0.53,
          ice ? ["#6999b4a6", "#89b6c5c7", "#c2e4efb0"] : ["#8698b467", "#7d8ea25e", "#d3c6b69d"],
          26,
          9,
        );
        patch(
          point.x,
          point.y + rand(12) - 6,
          rand(7),
          1.4,
          ice ? "#e5fcffb6" : "#56657983",
          -0.37,
        );
      }
      return;
    }
    for (const [size, tone] of [
      [1.34, "#53573742"],
      [1.17, "#b9ad797a"],
      [1, "#bda87d"],
      [0.88, "#cdb78e"],
      [0.56, "#bea77d"],
    ])
      path(route, tone, width * size);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.setAttribute("d", route);
    const length = svg.getTotalLength();
    for (let index = 0; index < length * 2; index++) {
      const point = svg.getPointAtLength(rand(length));
      patch(
        point.x + rand(width * 1.32) - width * 0.66,
        point.y + rand(width) - width * 0.5,
        rand(7),
        rand(2.1),
        pick(["#543d3139", "#fbe7be7a", "#ae946b99", "#74734466"]),
        rand(0.54) - 0.27,
      );
    }
  }
  if (ridge) {
    brush.save();
    brush.translate(0, ridgeRise);
  }
  if (reach === 4) {
    lane("M1211 886Q1040 959 770 935T310 929Q226 892 225 750", 37);
    lane("M558 925L321 895", 31);
  } else if (reach === 2) {
    lane("M1121 455Q1321 480 1316 532L1435 602", 47);
    lane("M1316 532Q920 553 664 649Q329 718 205 748", 40);
    lane("M664 649Q845 694 782 849", 32);
  } else if (reach !== 3) {
    lane("M671 462Q887 463 871 542Q886 605 1027 609", 47);
    if (!winter) {
      lane("M876 543Q522 596 332 728Q217 795 145 743", 39);
      lane("M488 645Q713 658 805 856", 32);
    }
  }
  if (winter) {
    function crag(left, foot, wide, height) {
      local(left, foot, 1, () => {
        mist(0, 0, wide * 1.35, 32, "#304065aa");
        const phase = rand(17),
          profile = [];
        for (let across = -wide; across <= wide; across += 3) {
          const weight = 1 - (across / wide) ** 2;
          const rise =
            height *
              weight *
              (0.74 +
                0.13 * sin(across * 0.035 + phase) +
                0.055 * cos(across * 0.103) +
                0.033 * sin(across * 0.271 + phase)) +
            rand(6);
          profile.push([across, -rise]);
        }
        const ridge = `M${profile.join("L")}Q0 10 ${-wide} 0`;
        path(ridge, wash(-height, 0, "#76829a", "#42526b", "#738ba4"));
        brush.save();
        brush.clip(new Path2D(ridge));
        for (let strokeIndex = 0; strokeIndex < wide * 3; strokeIndex++) {
          const across = rand(wide * 2) - wide,
            base = rand(height + 30) - height,
            run = rand(113);
          stroke(
            across,
            base,
            across + run * 0.32,
            base - run,
            pick(["#10253666", "#13274383", "#748b9d51", "#f3e3ce30"]),
            rand(14),
          );
        }
        for (let shelf = 0; shelf < height / 2; shelf++) {
          const start = rand(wide * 2) - wide,
            base = rand(height) - height,
            span = rand(19) + 4;
          patch(start, base + 3, span, 3, "#17263f80", -0.13);
          patch(start, base, span, 2, "#a8bfd1", -0.13);
          scatter(start, base - 2, span, 3, ["#bbcdda", "#d3dbdf", "#f6f1e7"], 17, 2, -0.17);
          for (let shard = 0; shard < 7; shard++) {
            const across = rand(span) - span * 0.5;
            stroke(
              start + across,
              base - across * 0.13,
              start + across - 1,
              base - across * 0.13 + rand(22),
              "#b2e5edab",
              rand(2),
            );
          }
        }
        brush.restore();
        for (const [across, level] of profile) {
          scatter(across, level + 4, 10, 9, ["#859bb4", "#6989a0", "#a8b8c9"], 25, 6);
          scatter(across, level - 1, 8, 5, ["#e1e4e5", "#cadce4", "#f9f1e4"], 16, 4);
          scatter(
            across,
            2 + sin(across * 0.052) * 5,
            15,
            9,
            ["#687f96", "#8da2ba", "#c3d3e1", "#d7e3ee"],
            29,
            7,
          );
        }
        mist(0, 1, wide * 1.38, 47, "#e7effbca");
      });
    }
    if (reach !== 3)
      for (const rock of [
        [88, 160, 248, 124],
        [350, 117, 221, 156],
        [595, 184, 211, 194],
        [827, 162, 180, 125],
        [1083, 202, 210, 185],
        [1338, 284, 145, 223],
        [1514, 255, 167, 177],
        [1693, 250, 172, 256],
        [1882, 292, 203, 190],
        [1654, 405, 83, 57],
        [1880, 655, 149, 130],
        [1553, 639, 107, 67],
        [1803, 986, 204, 174],
      ])
        crag(...rock);
    if (reach !== 3) {
      crag(48, 666, 256, 189);
      crag(255, 618, 149, 131);
      mist(1570, 199, 800, 188, "#c2d4e1a9");
      const sheet =
        reach === 3
          ? "M1321 570C1356 506 1312 444 1360 388L1407 312Q1482 289 1579 306L1601 348L1536 373Q1443 366 1436 413Q1416 461 1443 518L1401 571L1365 608Z"
          : "M1319 564Q1338 474 1329 405L1378 319L1398 270L1462 273L1471 298L1589 307L1606 354L1542 382L1482 382L1462 443L1431 498L1387 535L1348 595Z";
      path(sheet, wash(270, 593, "#22546b", "#72aabc", "#3d728d", "#91c1d2"));
      brush.save();
      brush.clip(new Path2D(sheet));
      for (let mark = 0; mark < 2100; mark++)
        patch(
          1320 + rand(300),
          270 + rand(332),
          rand(36),
          rand(1.7),
          pick(["#1a3b5444", "#d0fafa37", "#f3f8ed55", "#356f9161"]),
          rand(0.13) - 0.13,
        );
      for (let crack = 0; crack < 42; crack++) {
        let across = 1320 + rand(260),
          level = 290 + rand(290);
        for (let step = 0; step < 7; step++) {
          const next = across + rand(43) - 29,
            base = level + rand(22) - 6;
          stroke(across, level, next, base, "#11364d82", 2.4);
          stroke(across, level - 1, next, base - 1, "#dcfffebe", 0.93);
          across = next;
          level = base;
        }
      }
      brush.restore();
      const shore = document.createElementNS("http://www.w3.org/2000/svg", "path");
      shore.setAttribute("d", sheet);
      const length = shore.getTotalLength();
      for (let along = 0; along < length; along += 2) {
        const point = shore.getPointAtLength(along);
        scatter(point.x, point.y, 14, 7, ["#79a7b8", "#a4c4d5", "#e3eee7", "#c3d7de"], 17, 6);
        patch(point.x, point.y, rand(18), rand(2), "#f4f8fa99", -0.14);
      }
      if (reach !== 3)
        for (let shard = 0; shard < 126; shard++) {
          const across = 1372 + rand(95),
            top = 170 + Math.abs(across - 1422) * 0.29 + rand(15),
            bottom = 296 - rand(54),
            wide = rand(8) + 1;
          path(
            `M${across} ${top}l${wide} -2L${across - 7} ${bottom}L${across - 13} ${bottom - 19}Z`,
            wash(top, bottom, "#dce8ef", "#69a3b9", "#216581", "#95d9dc"),
          );
          stroke(across, top, across - 9, bottom - 9, "#d8ffffbd", 1);
          scatter(across - 7, 290, 16, 8, ["#a6cbd5", "#e7f3f5", "#7da7c1"], 8, 5);
        }
    }
    if (reach === 3) {
      // The ice extends under the western skerries.
      const lake =
        "M-30 410Q130 263 348 300C537 255 697 308 794 370L916 478Q1157 467 1397 519L1890 531L1960 957Q1714 890 1580 1014L1370 1040Q1150 962 990 948L982 962Q810 1067 542 1021L247 984Q42 954 -30 759Z";
      const sheetEdge = document.createElementNS("http://www.w3.org/2000/svg", "path");
      sheetEdge.setAttribute("d", lake);
      brush.save();
      brush.clip(new Path2D(lake));
      brush.fillStyle = wash(273, 867, "#d5e6eb", "#9fbdca", "#759cb3", "#b6ced7", "#8298b0");
      brush.fillRect(0, 250, 1920, 830);
      for (let i = 0; i < 8400; i++) {
        const x = rand(1920),
          y = 290 + rand(773);
        patch(
          x,
          y,
          7 + rand(32),
          1 + rand(3),
          pick(["#335a7733", "#deeff550", "#e7ede93d", "#42839f26"]),
          -0.12 + rand(0.17),
        );
      }
      for (let seam = 0; seam < 62; seam++) {
        let x = rand(1930),
          y = 270 + rand(790);
        const slope = rand(1.5) - 0.75;
        for (let j = 0; j < 12; j++) {
          const next = x + rand(35),
            level = y + (next - x) * slope + rand(12) - 6;
          stroke(x, y, next, level, "#23476055", 1.6);
          stroke(x, y + 1.6, next, level + 1.6, "#d5ecfa9c", 1);
          if (j % 4 === 0) scatter(x, y, 13, 4, ["#d1edf5ac", "#6f8eae8c"], 18, 3);
          x = next;
          y = level;
        }
      }
      for (const trail of lakeTrails) {
        const [x, y] = trail.points.at(-1);
        mist(x + mereBerth - 42, y, 186, 104, "#f1f6f0bb");
        for (let mark = 10; mark < trail.length; mark += 5) {
          const [u, v] = position(trail, mark);
          patch(
            u + mereBerth + rand(12) - 6,
            v + rand(13) - 7,
            3 + rand(4),
            1.1,
            "#e6ffff63",
            -0.15,
          );
        }
      }
      brush.restore();
      const length = sheetEdge.getTotalLength();
      for (let step = 0; step < length; step += 4) {
        const point = sheetEdge.getPointAtLength(step);
        const x = point.x + 5 * sin(step * 0.041) + 3 * sin(step * 0.12),
          y = point.y + 6 * sin(step * 0.034) + 3 * sin(step * 0.19);
        if (y < 750 || x > 1130) {
          scatter(x, y, 52, 22, ["#94a7bd72", "#cbd3da88", "#95aabb93", "#7e939f80"], 85, 13);
          continue;
        }
        scatter(x, y + 5, 15, 6, ["#557d98", "#708fa6", "#709db1"], 13, 6);
        scatter(x, y - 2, 13, 6, ["#dde5e7", "#acccda", "#e0eeee"], 15, 5);
      }
      for (const [left, base, rise] of [
        [65, 409, 178],
        [134, 413, 140],
        [102, 458, 181],
        [175, 439, 117],
        [725, 286, 115],
        [795, 329, 135],
        [848, 363, 108],
        [906, 383, 95],
        [84, 876, 165],
        [160, 933, 155],
        [216, 952, 118],
        [1163, 1040, 145],
      ])
        tree(left, base, rise, true);

      // Leave the diagonal ferry runs open east of both shelves.
      const lakeSeed = seed;
      function skerry(x, y, width, rise) {
        mist(x, y + 8, width * 1.6, 25, "#244563ae");
        crag(x, y, width, rise);
        for (let edge = -width; edge < width; edge += 5) {
          const foot = y + 13 + 5 * sin(edge / 18) + rand(6);
          patch(x + edge, foot, 5 + rand(13), 2, "#395e79ab", -0.14);
          scatter(x + edge, foot + 3, 9, 3, ["#90b4c9", "#d5e6ea", "#7896b3"], 9, 3);
        }
      }
      skerry(451, 495, 124, 54);
      tree(389, 472, 65, true);
      tree(439, 476, 95, true);
      tree(488, 487, 53, true);
      skerry(525, 492, 72, 31);
      skerry(606, 493, 24, 14);
      skerry(671, 760, 93, 50);
      skerry(563, 764, 112, 68);
      skerry(413, 776, 51, 22);
      seed = lakeSeed;
    } else {
      for (const trail of ridgeTrails.slice(0, 2)) lane("M" + trail.points.join("L"), 26);
      for (let i = 0; i < 90; i++) tree(rand(1190), 80 + rand(106), 45 + rand(76));
      for (const [x, y, r] of [
        [1125, 273, 70],
        [1410, 875, 95],
        [930, 880, 65],
        [1830, 532, 85],
      ]) {
        crag(x, y, r, 48);
        for (let i = 0; i < 8; i++) tree(x - r + rand(2 * r), y + rand(16), 34 + rand(49));
      }
    }
  } else if (reach === 2) {
    for (const [index, trail] of slagTrails.entries()) {
      const points = trail.points.map(([x, y]) => [x + calderBerth, y]);
      let curve = `M${points[0]}`;
      for (let step = 1; step < points.length - 1; step++) {
        const [left, level] = points[step],
          [next, base] = points[step + 1];
        curve += `Q${left} ${level} ${(left + next) / 2} ${(level + base) / 2}`;
      }
      lane(`${curve}L${points.at(-1)}`, index === 0 ? 38 : 27);
    }
  } else if (reach === 4) {
    for (const [index, trail] of hillTrails.entries())
      lane(
        `M${trail.points.map(([x, y]) => [x + stepsBerth[0], y + stepsBerth[1]]).join("L")}`,
        index === 0 ? 43 : 33,
      );
  } else {
    lane("M1320 610Q1506 600 1520 482Q1548 358 1770 365", 36);
    lane("M1419 590Q1558 702 1753 668", 25);
  }
  if (winter && reach !== 3)
    for (const [left, base] of [
      [1280, 309],
      [1728, 294],
      [1830, 342],
    ])
      tree(left, base, 68 + rand(66), true);
  else if (!reach) orchardBanks();
  if (winter && reach !== 3) {
    for (let index = 0; index < 19; index++) tree(1690 + rand(232), 270 + rand(48), 64 + rand(126));
    for (let index = 0; index < 9; index++) tree(1288 + rand(64), 266 + rand(39), 63 + rand(59));
    for (let index = 0; index < 17; index++) tree(1510 + rand(424), 935 + rand(82), 88 + rand(96));
    for (let index = 0; index < 18; index++) tree(1750 + rand(168), 600 + rand(126), 51 + rand(58));
  } else if (!reach)
    local(1394, 314, 0.61, () => {
      arch(0, 0, 145, 203);
      arch(145, 0, 144, 171);
      for (const across of [0, 145, 289]) {
        column(across, 0, 37, 82);
        ivy(across, -78, 77, 49);
      }
      ivy(77, -197, 111, 57);
      ivy(222, -168, 86, 42);
    });
  if (!winter && !reach) abbeyGarden();
  if (!winter && reach !== 2 && reach !== 4) {
    const brook =
      "M1721 662Q1729 707 1687 712Q1630 717 1611 740Q1578 762 1480 755L1498 858Q1531 811 1588 800Q1615 793 1628 775Q1651 752 1724 748Q1807 733 1781 657Z";
    path(brook, water);
    brush.save();
    brush.clip(new Path2D(brook));
    for (let mark = 0; mark < 2300; mark++) {
      const across = 1477 + rand(321),
        level = 674 + rand(172);
      patch(
        across,
        level,
        rand(14),
        0.23 + rand(0.68),
        pick(["#bbc8a88a", "#2e535074", "#f7ebc856", "#0a252b81"]),
      );
    }
    brush.restore();
    for (const rim of [
      "M1721 662Q1729 707 1687 712Q1630 717 1611 740Q1578 762 1480 755",
      "M1498 858Q1531 811 1588 800Q1615 793 1628 775Q1651 752 1724 748Q1807 733 1781 657",
    ]) {
      const trace = document.createElementNS("http://www.w3.org/2000/svg", "path");
      trace.setAttribute("d", rim);
      const length = trace.getTotalLength();
      for (let along = 0; along < length; along += 0.55) {
        const point = trace.getPointAtLength(along),
          left = point.x + rand(6) - 3,
          base = point.y + rand(9) - 4;
        patch(left, base + 3, rand(9), rand(3), "#12272288");
        stroke(
          left,
          base,
          left + rand(8) - 4,
          base - 3 - rand(15),
          pick(["#555e30", "#86834a", "#454c29", "#b4a055"]),
          0.7 + rand(2),
        );
      }
    }
    path("M1704 674L1705 625Q1710 591 1749 570Q1792 599 1793 629V675Z", "#172f32");
    if (reach !== 2 && reach !== 4)
      local(1704, 675, 0.6, () => {
        arch(0, -65, 150, 111);
        for (const across of [0, 150]) {
          column(across, 0, 36, 80);
          ivy(across, -91, 94, 41);
        }
        ivy(71, -174, 59, 53);
      });
    for (const y of [611, 636, 664]) strut(brush, 1716, y, 1782, y - 1, 6, "oak");
    for (let i = 0; i < 8; i++) {
      const x = 1719 + i * 8.5;
      strut(brush, x, 603, x + (i % 3) - 1, 676, i % 7 ? 3 : 6);
    }
    strut(brush, 1715, 602, 1783, 602, 8, "oak");
    for (const x of [1728, 1770]) bearing(brush, x, 603, 6);
  }
  if (winter && reach !== 3)
    for (const [left, base] of [
      [1848, 772],
      [1695, 876],
      [1780, 824],
      [886, 911],
    ])
      tree(left, base, 62 + rand(58));
  const bridge = document.createElement("canvas");
  bridge.width = 540;
  bridge.height = 616;
  function paintCrossing() {
    const ledge = winter ? "#d4dee2" : "#c6b38a",
      iron = "#1b2930",
      bronze = "#99633b";
    const shadow = ["#26313b", "#26383b", "#3e4140", "#474444"];
    const face = winter
      ? ["#687381", "#777f87", "#596373", "#706c6a", "#535e69"]
      : ["#796b5a", "#847866", "#6a6158", "#6b6556", "#92816b"];
    const paving = winter
      ? ["#b9c0c4", "#9faeb7", "#989fa7", "#b2b2aa"]
      : ["#aa9d7e", "#a99677", "#958b74", "#b2a584"];
    const dark = winter ? ["#354358", "#465565", "#394f59"] : ["#142f2d", "#25382e", "#344331"];
    const light = winter
      ? ["#96acbb", "#dde6ea", "#c6d7df", "#fbfcf3"]
      : ["#55704c", "#83934e", "#a8a454", "#536342"];
    function leaves(left, level, width, height) {
      scatter(left, level, width, height, dark, 65, 4);
      scatter(left - 1, level - 3, width, height, light, 52, 3.4);
      if (!winter && rand() < 0.4) {
        scatter(
          left - 2,
          level - 5,
          width * 0.7,
          height * 0.7,
          ["#872c31", "#97342b", "#ba5233"],
          12,
          2.5,
        );
        scatter(left - 3, level - 6, width * 0.7, height * 0.6, ["#ffb17a", "#f7d6ad"], 6, 1.5);
      }
    }
    function blocks(left, top, wide, rows, depth, palette) {
      for (let row = 0; row < rows; row++) {
        const level = top + depth * row;
        for (let start = left; start < left + wide; ) {
          const length = Math.min(left + wide - start, depth * (1.1 + rand(2.1)));
          const rise = level + rand(0.9);
          path(`M${start} ${rise}h${length}v${depth}h-${length}Z`, pick(palette));
          stroke(start, rise, start + length - 1, rise, "#f1e0bc67", 0.85);
          stroke(start, rise + 1, start + 0.5, level + depth, "#1a243178", 1);
          for (let mark = 0; mark < length * 0.9; mark++)
            patch(
              start + rand(length),
              rise + rand(depth),
              rand(3.5),
              rand(0.9),
              pick(["#f2e1c035", "#3d302739", "#292a432c"]),
              rand(0.5) - 0.25,
            );
          start += length;
        }
      }
    }
    function opening(left, base, radius, height, lit = false) {
      local(left, base, 1, () => {
        const arch = `M-${radius} 0v-${height}a${radius} ${radius} 0 0 1 ${radius * 2} 0V0Z`;
        path(arch, "#413732", 7);
        path(arch, ledge, 4.2);
        path(arch, iron, 1.8);
        path(
          arch,
          lit
            ? wash(-height - radius, 0, "#9b492d", "#ec9e47", "#ffedab")
            : wash(-height, 0, "#131e27", "#1f3437"),
        );
        for (let wedge = 0; wedge <= 10; wedge++) {
          const angle = (wedge * PI) / 10;
          stroke(
            cos(angle) * radius,
            -height - sin(angle) * radius,
            cos(angle) * (radius + 4),
            -height - sin(angle) * (radius + 4),
            "#4c4642",
            1,
          );
        }
        if (lit) {
          stroke(0, -height - radius, 0, 0, iron, 2.3);
          stroke(-radius, -height + 3, radius, -height + 3, iron, 2);
          mist(-2, -7, radius * 2.2, 24, "#ffad4645");
        }
      });
    }
    mist(1170, 656, 222, 103, "#0b242aca");
    for (const [left, sign] of [
      [1041, -1],
      [1311, 1],
    ]) {
      const end = left + sign * 87,
        west = Math.min(left, end);
      mist(left + sign * 27, 560, 121, 71, "#15242ba8");
      for (let glint = 0; glint < 680; glint++) {
        const level = 568 + rand(160),
          across = left + sign * (rand(66) - 22) + sin(level * 0.11) * 7;
        patch(
          across,
          level,
          rand(19),
          rand(1.65),
          pick(["#201f2d6b", "#24363ba0", "#d5bb7b43", "#4e5e4f75"]),
        );
      }
      blocks(west, 644, 87, 5, 7, shadow);
      blocks(west, 642, 87, 3, 8, face);
      opening(west + 46, 676, 14, 9);
      blocks(west, 562, 87, 9, 9.4, paving);
      for (const level of [562, 642]) {
        stroke(west, level + 4, west + 87, level + 4, "#243034", 4);
        stroke(west, level, west + 87, level, ledge, 5);
        for (let cap = 0; cap < 5; cap++)
          stroke(west + cap * 18, level - 2, west + cap * 18, level + 2, "#645a49", 1.1);
      }
      mist(left + sign * 26, 566, 77, 31, "#1b233394");
      for (let stone = 0; stone < 36; stone++) {
        const across = end + rand(24) - 12,
          level = 563 + rand(80);
        patch(across, level, rand(10), rand(4), pick(paving), -0.15);
      }
      for (let tuft = 0; tuft < 11; tuft++) {
        leaves(west + rand(87), 646 + rand(6), 7, 3);
        leaves(west + rand(87), 676 + rand(5), 8, 3);
      }
    }
    local(1356, 568, 1, () => {
      path("M-38 0V-89L-17 -99H32L39 -5L24 0Z", iron);
      blocks(-35, -90, 57, 10, 9, face);
      blocks(22, -90, 14, 10, 9, shadow);
      for (const height of [-84, -49, -11, -4]) {
        stroke(-39, height + 2, 36, height + 2, "#2b3030", 6);
        stroke(-39, height, 28, height, ledge, 3.5);
      }
      for (const across of [-23, -6, 11]) opening(across, -55, 5.6, 15, true);
      opening(-4, -1, 13, 21);
      for (let bar = -14; bar <= 7; bar += 3) stroke(bar, -21, bar, -2, "#7e6945", 0.95);
      for (const across of [-36, 19]) {
        blocks(across, -47, 6, 6, 8, face);
        stroke(across, -47, across, 0, ledge, 1.4);
      }
      path(
        "M-47 -91Q-14 -114 -2 -157Q14 -114 44 -94L25 -84Z",
        wash(-150, -82, "#1d3039", "#387174", "#255457", "#1c3337"),
      );
      for (let seam = 0; seam <= 10; seam++) {
        const across = -47 + seam * 9,
          level = -91 + (seam < 8 ? seam * 0.86 : 6 - (seam - 8) * 4);
        path(
          `M-2 -154Q${across * 0.34} -114 ${across} ${level}`,
          seam < 6 ? "#9ab19a" : "#162f37",
          1.6,
        );
        for (let mark = 0; mark < 40; mark++) {
          const part = rand();
          patch(
            -2 + (across + 2) * part ** 1.7,
            -151 + part * (level + 151),
            rand(2),
            rand(1.2),
            pick(["#75ada478", "#0929335c", "#b3955f62"]),
          );
        }
      }
      path("M-47 -91L25 -84L44 -94", iron, 5);
      path("M-47 -92L25 -85L44 -95", winter ? "#f3f8fb" : "#c59755", 2.5);
      stroke(-2, -149, -2, -174, iron, 2);
      patch(-2, -155, 4, 4, bronze);
      patch(-3, -157, 2, 2, "#f2d69a");
      path("M-2 -174Q11 -180 27 -170L16 -170L20 -165Q8 -172 -2 -167Z", "#803933");
      path("M-2 -174Q9 -179 22 -172", "#d38756", 1.2);
      for (let vine = 0; vine < 19; vine++) leaves(24 + rand(13), -rand(83), 6, 6);
      for (let tuft = 0; tuft < 8; tuft++) leaves(-29 + rand(56), -46, 6, 2.4);
    });
    local(996, 567, 1, () => {
      blocks(-26, -49, 66, 6, 8, face);
      blocks(-27, -73, 15, 3, 8, face);
      blocks(9, -63, 29, 2, 8, shadow);
      opening(-1, 0, 11, 24);
      for (let stone = 0; stone < 8; stone++) {
        const across = stone * 8 - 23,
          level = stone < 2 ? -74 : stone < 5 ? -49 : -64;
        patch(across, level, 6, 3, ledge);
        leaves(across, level, 10, 6);
      }
      for (let tendril = 0; tendril < 10; tendril++) {
        const across = -27 + rand(20);
        for (let length = 0; length < rand(54); length += 5)
          leaves(across + sin(length * 0.2) * 3, length - 68, 4, 4);
      }
    });
    for (const left of [1029, 1323]) {
      const side = left < 1176 ? -1 : 1;

      // The outer buttress leans away from the descending bridge.
      strut(brush, left + side * 34, 561, left, 506, 13, "oak");
      strut(brush, left + side * 31, 562, left + side * 9, 541, 6);
      for (const x of [-8, 8]) {
        strut(brush, left + x, 562, left + x * 0.65, 497, 12, "oak");
        strut(brush, left + x + 3, 559, left + x * 0.65 + 3, 513, 4);
      }
      const head = casting("lock tower", (ink, _dab, noise) => {
        const pull = rake(ink, noise);
        // Stone footing, iron collars and a pitched copper lantern hood.
        for (const [y, w] of [
          [46, 22],
          [37, 15],
          [9, 14],
          [-17, 16],
        ]) {
          pull(-w, y, w, y - 1, 10, "#332e31");
          pull(-w - 1, y - 3, w, y - 4, 5, "#726153");
          pull(-w, y - 5, 4, y - 6, 2, "#dbb67b");
          pull(5, y - 4, w, y - 6, 3, "#788479");
        }
        pull(-1, -19, 0, -40, 16, "#403332");
        pull(-5, -23, -5, -40, 3, "#af865a");
        pull(0, -29, 0, -39, 8, "#ac5431");
        for (let i = 0; i < 14; i++) {
          const x = i * 1.7 - 11;
          pull(
            x * 0.27,
            -49 + noise() * 3,
            x,
            -40 + noise() * 3,
            4,
            (i < 7 ? ["#67827b", "#9a9679", "#8a6949"] : ["#3d5051", "#553f36", "#405b59"])[i % 3],
          );
        }
        pull(-13, -40, 12, -41, 3, "#573e32");
        pull(-12, -41, 3, -42, 2, "#deb571");
        pull(0, -47, 0, -54, 4, "#966735");
      });
      brush.drawImage(head, left - 64, 451, 128, 128);
      for (let tuft = 0; tuft < 7; tuft++)
        leaves(left + side * (rand(26) + 12), 563 + rand(4), 8, 3);
    }
    for (const [head, sign] of [
      [968, 1],
      [1364, -1],
    ]) {
      const landing = head + sign * 64;
      mist(landing, 753, 65, 29, "#15202bdf");
      for (let mark = 0; mark < 200; mark++)
        patch(
          landing + rand(47) - 24,
          755 + rand(37),
          rand(14),
          rand(1.1),
          pick(["#21243888", "#262d2fa8", "#ddbaa351"]),
        );
      for (const edge of [-16, 16]) {
        stroke(head + edge, 648, landing + edge, 757, iron, 8);
        stroke(head + edge - 2, 649, landing + edge - 2, 754, bronze, 2);
      }
      for (let step = 0; step <= 16; step++) {
        const left = head + sign * step * 4,
          top = 645 + step * 6.5;
        path(
          `M${left - 18} ${top}h36v7h-36Z`,
          wash(top, top + 7, "#967858", "#614938", "#2d2930", "#1c2830"),
        );
        path(`M${left - 18} ${top}l${sign * 2} 3h36l${-sign * 2} -3Z`, pick(paving));
        stroke(left - 18, top + 2, left + 17, top + 2, "#e1d0a880", 0.9);
        for (let grain = 0; grain < 22; grain++)
          patch(
            left + rand(35) - 17,
            top + rand(6),
            rand(3),
            0.6,
            pick(["#2a243157", "#d8c6a64f"]),
          );
      }
      const outside = -sign * 18;
      for (let step = 0; step <= 16; step += 4) {
        const left = head + step * 4 * sign + outside,
          top = 645 + step * 6.5;
        stroke(left, top + 10, left, top - 20, "#302b2b", 6.5);
        stroke(left - 2, top + 7, left - 2, top - 20, "#a2794c", 1.6);
        patch(left, top - 20, 4, 2.7, bronze);
        patch(left - 1, top - 21, 3, 1.3, ledge);
        if (step === 0) continue;
        stroke(left - sign * 16, top - 43, left, top - 17, "#241f28", 3.3);
        stroke(left - sign * 16 - 1, top - 44, left - 1, top - 18, "#c59966", 1);
        if (step < 16) leaves(left - sign * 3, top + 6, 8, 4);
      }
      for (let reed = 0; reed < 52; reed++) {
        const root = landing - sign * (32 + rand(39)),
          ground = 755 + rand(24),
          tip = root + rand(18) - 11,
          height = 10 + rand(44);
        path(
          `M${root} ${ground}q-1 -9 ${tip - root} -${height}`,
          pick(winter ? ["#967b59", "#b5925c", "#dfccac"] : ["#25372a", "#465032", "#9b9645"]),
          1 + rand(0.8),
        );
        if (reed % 5 === 0) patch(tip, ground - height, 1.4, 5, "#72432e", 0.18);
      }
      for (let clump = 0; clump < 11; clump++)
        leaves(landing - sign * (32 + rand(39)), 762 + rand(16), 8, 3);
    }
    const bankBrush = brush;
    brush = bridge.getContext("2d");
    brush.scale(2, 2);
    brush.lineCap = brush.lineJoin = "round";
    brush.translate(0, 19);
    path("M0 77H270V107Q135 90 0 107Z", "#172630");
    for (let section = 0; section < 9; section++) {
      const start = 30 * section,
        height = 101 + Math.abs(section - 4) * 1.25;
      path(
        `M${start} ${height}v-20h30v20Q${start + 15} ${height - 32} ${start} ${height}`,
        wash(82, 105, "#a5764b", "#48413a", "#23403f"),
      );
      path(`M${start} ${height}q15 -32 30 0`, "#b48d58", 1.4);
      patch(start + 15, 86, 1.4, 1.4, "#edbb78");
    }
    path("M0 0H270V82H0Z", wash(0, 82, "#433a34", "#958065", "#756756", "#352f2a"));
    for (let row = 0; row < 10; row++) {
      const level = row * 8.2;
      for (let start = -rand(90); start < 270; start += 92) {
        const tone = pick(["#85745e", "#70614d", "#8d7c62", "#756a57", "#958267", "#6f6253"]);
        brush.fillStyle = tone;
        brush.fillRect(start, level, 91, 8);
        stroke(start, level, start + 91, level, "#201e2178", 1.1);
        stroke(start, level + 1, start + 91, level + 1, "#ecd9b270", 0.8);
        for (let grain = 0; grain < 95; grain++)
          patch(
            start + rand(91),
            level + rand(8),
            rand(8),
            rand(0.65),
            pick(["#352e2936", "#ddceb442", "#caa27952", "#29262941"]),
            rand(0.08) - 0.04,
          );
        for (const offset of [4, 87]) patch(start + offset, level + 4, 0.95, 0.7, "#323134");
      }
    }
    mist(139, 38, 145, 32, "#e4c38b64");
    for (const level of [0, 81]) {
      stroke(0, level, 270, level, iron, 5);
      stroke(0, level - 1, 270, level - 1, "#baa170", 1.7);
      for (let across = 0; across <= 270; across += 27) {
        patch(across, level, 2.2, 2.3, bronze);
        patch(across - 0.4, level - 0.6, 1.2, 1, "#e8c690");
      }
    }
    for (let across = 0; across <= 270; across += 45) {
      stroke(across, 0, across, -14, iron, 3.4);
      patch(across, -15, 2.6, 2.5, bronze);
      patch(across, -16, 1.8, 0.9, "#edcb84");
      if (across < 270) {
        path(`M${across} -12q22 11 45 0`, iron, 1.8);
        path(`M${across} -13q22 11 45 0`, "#cea577", 0.7);
      }
    }
    brush.translate(135, 169);
    path("M-89 -27Q-53 -16 70 -24L88 -30L63 10H-66Z", "#282329");
    path(
      "M-82 -23Q2 -14 81 -24L63 6H-60Z",
      wash(-21, 9, "#442e29", "#967454", "#b99268", "#362c2d"),
    );
    for (let step = -6; step <= 6; step++) {
      const left = step * 10;
      stroke(left, -14, left - 6, 7, "#503c34", 1.3);
      for (let grain = 0; grain < 27; grain++)
        patch(
          left + rand(11) - 5,
          rand(17) - 13,
          0.5,
          rand(2.2),
          pick(["#291c255a", "#e3bb834b"]),
          0.2,
        );
    }
    for (const bench of [-49, 45]) {
      path(`M${bench} -16l-7 21h10l6 -21Z`, wash(-17, 5, "#c79b65", "#a57c4d", "#493627"));
      stroke(bench, -16, bench - 7, 5, "#281d20", 1.6);
    }
    path("M-88 -27Q-6 -12 87 -29", "#ccab70", 2);
    for (let coil = 0; coil < 6; coil++) {
      const across = -61 + rand(6),
        level = -9 + rand(3);
      patch(across, level, 9, 4, "#aa8756");
      patch(across, level, 7.6, 3.2, "#554031");
    }
    brush.translate(0, 90);
    const sideboard = "M-89 -28Q-61 0 -13 -2Q61 1 88 -32Q81 10 56 20Q6 28 -54 21Q-82 17 -89 -28Z";
    path(
      sideboard,
      wash(-24, 24, "#302829", "#684137", "#622c29", "#893c2c", "#522726", "#183039"),
    );
    brush.save();
    brush.clip(new Path2D(sideboard));
    for (let chip = 0; chip < 890; chip++) {
      const left = rand(180) - 90;
      patch(
        left,
        rand(52) - 28,
        rand(5),
        rand(0.94),
        pick(["#180e1761", "#ecad6f42", "#d1844f62", "#29362e40"]),
        -left / 155,
      );
    }
    for (let row = 0; row < 4; row++) {
      const top = -27 + row * 10;
      path(
        `M-89 ${top}Q-67 ${top + 39 - row * 5} 0 ${top + 36 - row * 4}Q69 ${top + 39 - row * 5} 88 ${top - 2}`,
        "#331e23",
        1.6,
      );
    }
    brush.restore();
    path("M-89 -28Q-61 0 -13 -2Q61 1 88 -32", iron, 5);
    path("M-89 -29Q-61 -1 -13 -3Q61 0 88 -33", "#dfb976", 1.7);
    path("M-84 -14Q-65 12 -9 10Q64 10 84 -18", "#bb8456", 1.35);
    for (const side of [-1, 1]) {
      const left = side * 82;
      stroke(left, -18, left, -45, iron, 3.4);
      path(`M${left - 6} -46l6 -7 6 7 -2 11h-8Z`, "#30262a");
      patch(left, -41, 3, 4.6, "#ffdf99");
      stroke(left, -44, left, -39, "#fff7c0", 1.5);
      mist(left, -42, 19, 18, "#ffac4377");
      for (let nail = 0; nail < 10; nail++)
        patch(side * (nail * 7 + 5), 5 - (nail / 10) ** 3 * 10, 1, 1, "#e6b570");
    }
    for (let bloom = 0; bloom < 5; bloom++) {
      const angle = (bloom * PI * 2) / 5;
      patch(4 * cos(angle), 8 + 4 * sin(angle), 3.3, 1.3, "#dfae64", angle);
    }
    patch(0, 8, 2.5, 2.5, "#f4d791");
    brush = bankBrush;
  }
  if (!winter && !reach) paintCrossing();

  seed = winter ? 1902651573 : 531056645;
  const landBrush = brush,
    ship = document.createElement("canvas");
  ship.width = 2080;
  ship.height = 1120;
  brush = ship.getContext("2d");
  brush.scale(2, 2);
  brush.lineJoin = brush.lineCap = "round";
  const screen = document.createElement("canvas");
  screen.width = 1800;
  screen.height = 1120;
  if (!winter && !reach) paintCitadel();
  function paintCitadel() {
    const iron = "#1c252d",
      gold = "#d0a368",
      umber = "#372528";
    function slab(left, top, width, height, tone) {
      brush.fillStyle = tone;
      brush.fillRect(left, top, width, height);
    }
    function metal(left, right, ...colors) {
      const fill = brush.createLinearGradient(left, 0, right, 0);
      colors.forEach((tone, index) => {
        fill.addColorStop(index / (colors.length - 1), tone);
      });
      return fill;
    }
    // Keep the grain independent of the garden and the towns behind it.
    let grain = 3729;
    function wear() {
      grain = (Math.imul(grain, 1664525) + 1013904223) >>> 0;
      return grain / 4294967296;
    }
    const contour = document.createElementNS("http://www.w3.org/2000/svg", "path");
    function pipe(points, size = 5, wood = false) {
      const pull = rake(brush, wear);
      contour.setAttribute("d", points);
      const length = contour.getTotalLength(),
        at = (t) => contour.getPointAtLength(t);
      const face = wood
        ? ["#6f4b37", "#80563d", "#916442"]
        : ["#68514a", "#794933", "#53615a", "#755644"];
      for (let layer = 0; layer < 3; layer++) {
        for (let t = 0; t < length; ) {
          const next = t + Math.min(11, size * 2 + 2) * (0.64 + wear() * 0.55);
          const a = at(t - 2),
            b = at(next + 2);
          const offset = [0.16, -0.09, -0.34][layer] * size;
          if (layer < 2 || wear() > 0.27)
            pull(
              a.x + offset,
              a.y + offset,
              b.x + offset,
              b.y + offset,
              size * [1.14, 0.75, 0.18][layer],
              layer === 0
                ? "#352e31"
                : layer === 1
                  ? face[Math.floor(wear() * face.length)]
                  : wear() > 0.5
                    ? "#be9367"
                    : "#a78a6a",
            );
          t = next;
        }
      }
      if (size < 4) return;
      for (let t = 9; t < length - 2; t += 22 + wear() * 25) {
        const a = at(t),
          b = at(t + 1);
        local(a.x, a.y, 1, () => {
          brush.rotate(Math.atan2(b.y - a.y, b.x - a.x));
          pull(0, -size * 0.7, 0, size * 0.71, 3.5, "#3c3333");
          pull(-1, -size * 0.66, -1, size * 0.25, 1.7, "#a28a66");
        });
      }
    }
    function ivyBank(left, base, width, rise, roses = false) {
      const leaf = ["#142d2a", "#264438", "#446044", "#647540", "#909046"];
      for (let index = 0; index < width * 0.74; index++) {
        const across = left + rand(width),
          level = base + sin(across * 0.13) * rise * 0.17 - rand(rise * 0.36),
          size = 3 + rand(rise * 0.38);
        patch(across, level, size, size * 0.77, leaf[0]);
        scatter(across, level, size, size, leaf.slice(0, 3), 33, 3.1);
        scatter(across - 1, level - size * 0.56, size, size * 0.48, leaf.slice(2), 23, 2.6);
        if (roses && rand() < 0.31)
          scatter(across, level - 2, 4, 4, ["#8c2931", "#c04f48", "#f49479", "#ffceaa"], 9, 2.5);
        if (rand() < 0.13) {
          const length = rand(rise * 1.4);
          for (let along = 0; along < length; along += 2)
            scatter(across + 2 * sin(along * 0.32), level + along, 3, 2, leaf.slice(0, 4), 6, 2.1);
        }
      }
    }
    function lancet(left, base, width, height, light) {
      local(left, base, 1, () => {
        const shape = `M${-width / 2} 0V${-height * 0.69}Q${-width / 2} ${-height * 0.9} 0 ${-height}Q${width / 2} ${-height * 0.9} ${width / 2} ${-height * 0.69}V0Z`;
        path(shape, "#cfb593", 3);
        path(
          shape,
          light
            ? wash(-height, 0, "#492e2e", "#ce7f44", "#ffe4a1")
            : wash(-height, 0, "#172331", "#405063", "#27323c"),
        );
        stroke(0, 0, 0, -height, "#433638", 1);
        stroke(-width * 0.48, -height * 0.5, width * 0.48, -height * 0.5, "#433638", 1);
        stroke(-width * 0.7, 1, width * 0.7, 1, "#e2cb9e", 1.5);
      });
    }
    function spire(left, top, size, royal) {
      local(left, top, size, () => {
        const stone = metal(-30, 30, "#a3815d", "#edcf9d", "#be9976", "#796352", "#4b4645");
        slab(-29, 1, 58, 184, stone);
        for (let row = 0; row < 3; row++) {
          for (let slot = -2; slot <= 2; slot++)
            lancet(slot * 11, 40 + row * 47, 7, 26, rand() < 0.21);
          slab(-32, 43 + row * 47, 64, 6, "#544339");
          slab(-32, 43 + row * 47, 64, 2, "#e3c9a7");
        }
        for (const sign of [-1, 1]) {
          slab(sign * 26 - 3, 0, 6, 161, stone);
          stroke(sign * 26 - 3, 4, sign * 26 - 3, 148, "#efd3a6", 1.5);
        }
        slab(-35, -5, 70, 10, umber);
        slab(-36, -6, 72, 3, gold);
        const roof = royal
          ? "M-39 -6Q-33 -15 -31 -35Q-31 -65 -8 -73L0 -98 8 -73Q31 -65 31 -35Q33 -15 39 -6Z"
          : "M-37 -6Q-21 -18 -15 -44L0 -104 15 -44Q21 -18 37 -6Z";
        path(roof, metal(-34, 34, "#22373b", "#40817b", "#245957", "#183e42", "#112934"));
        brush.save();
        brush.clip(new Path2D(roof));
        for (let row = -95; row < -7; row += 4) stroke(-39, row, 37, row, "#0a152535", 1);
        for (let rib = -3; rib <= 3; rib++)
          path(`M${rib * 12} -6Q${rib * (royal ? 10 : 2)} -55 0 -89`, "#cba76899", 1.3);
        brush.restore();
        stroke(0, -91, 0, -123, iron, 2);
        patch(0, -104, 3, 4, gold);
        if (royal) {
          for (const across of [-21, 21]) {
            path(`M${across - 5} 5h10v55l-5 -7 -5 7Z`, "#942a2e");
            stroke(across - 4, 6, across - 4, 54, "#f0a461", 0.8);
            patch(across, 17, 2, 3, "#ffce75");
          }
          path(
            "M1 -123C24 -134 41 -108 69 -120Q55 -112 46 -111L59 -103C34 -94 18 -117 1 -108Z",
            "#922f30",
          );
          path("M1 -122Q16 -128 31 -117L45 -114Q19 -116 1 -119Z", "#ef7752");
          path("M11 -120l3 4 4 1 -4 1 -3 4 -2 -4 -4 -1 4 -1Z", "#ffeabb");
        }
      });
    }
    function tenement(left, base, width, height, tiles) {
      local(left, base, width / 34, () => {
        const peak = (-height * 34) / width;
        slab(0, peak, 34, -peak, pick(["#ba8766", "#c7ab87", "#b69678", "#d7b89a", "#965e49"]));
        path(`M34 0l19 -10V${peak - 10}l-19 10Z`, "#4d4140");
        path(`M-2 ${peak}l14 -19h32l-10 19Z`, tiles);
        path(`M34 ${peak}l10 -19 11 9Z`, "#272d36");
        for (let row = 1; row < 6; row++)
          stroke(row * 2.3 - 2, peak - row * 3, 34 + row * 1.6, peak - row * 3, "#151e3159", 0.8);
        stroke(-2, peak, 34, peak, "#342c32", 3);
        stroke(12, peak - 19, 44, peak - 19, "#e5c493", 1.3);
        slab(27, peak - 25, 5, 14, "#754132");
        slab(26, peak - 26, 7, 2, "#e4bb91");
        for (let level = peak + 5; level < -5; level += 15) {
          for (let slot = 4; slot < 32; slot += 10) {
            slab(slot, level, 4.5, 8, rand() < 0.14 ? "#ffc675" : "#2c3035");
            slab(slot, level + 8, 6, 1.2, "#ebcba0");
            stroke(slot - 1, level, slot - 1, level + 8, tiles, 1.7);
          }
          for (let slot = 38; slot < 53; slot += 7)
            slab(slot, level - (slot - 34) * 0.5, 3, 8, "#29262a");
          stroke(0, level + 11, 34, level + 11, "#5c3836", 1.5);
        }
      });
    }
    function portico(left, base, count, size) {
      local(left, base, size, () => {
        for (let bay = 0; bay < count; bay++)
          local(bay * 22, 0, 1, () => {
            slab(0, -45, 23, 46, "#ab896c");
            path("M2 0V-22Q2 -32 11 -38Q20 -32 20 -22V0Z", "#29323b");
            path("M1 0V-22Q1 -32 11 -39Q21 -32 21 -22V0", "#e9d2a9", 1.8);
            slab(-1, -25, 5, 3, "#f7d4a0");
            slab(2, -8, 18, 8, "#635145");
          });
        slab(-3, -48, count * 22 + 6, 5, "#5c4339");
        slab(-3, -49, count * 22 + 6, 2, "#e3c392");
      });
    }
    function pearTerrace() {
      const saved = seed;
      seed = 754619;
      local(317, 174, 1, () => {
        path("M-105 7L-68 -19H58L95 6V55H-105Z", wash(-16, 60, "#72503e", "#39373a", "#172530"));
        portico(-97, 42, 11, 0.77);
        for (const [level, width, tone] of [
          [1, 7, "#30272c"],
          [-3, 3, "#efd3a5"],
          [-6, 4, "#774c3b"],
          [-8, 1, "#f5cf8d"],
        ])
          stroke(-100, level, 92, level, tone, width);
        for (let index = -94; index < 90; index += 12) {
          stroke(index, -8, index, -20, "#3a3431", 2);
          patch(index, -21, 1.6, 2, "#f9cf84");
        }
        stroke(-96, -19, 87, -19, "#60402c", 2);
        const bark = metal(
          -32,
          26,
          "#251e29",
          "#79513b",
          "#a7754d",
          "#563a31",
          "#271f29",
          "#453131",
        );
        path(
          "M-46 -7Q-22 -13 -16 -31C-15 -47 -33 -57 -45 -70L-23 -63Q-12 -58 -9 -48Q-6 -72 -24 -103L-10 -100Q3 -83 4 -71L35 -105L36 -90Q3 -58 6 -37Q6 -22 27 -11L45 -6Z",
          bark,
        );
        for (const [curve, width] of [
          ["M-20 -44C-48 -85 -89 -45 -132 -94", 9],
          ["M-54 -63Q-81 -76 -79 -111", 5],
          ["M-8 -66C-11 -105 -51 -99 -51 -131", 8],
          ["M-13 -85Q-1 -105 -8 -130", 4],
          ["M-2 -45Q16 -72 45 -71T91 -93", 8],
          ["M24 -87Q48 -115 66 -113", 4],
          ["M-70 -61Q-93 -53 -125 -69", 3],
        ]) {
          path(curve, "#342632", width);
          brush.save();
          brush.translate(-1, -width * 0.28);
          path(curve, "#ac7651", width * 0.22);
          brush.restore();
        }
        path(
          "M-39 -8Q-8 -14 -15 -43M-15 -21Q3 -44 -24 -63M-6 -45Q-12 -64 -37 -75M0 -31Q-5 -52 11 -68",
          "#d8a36a",
          1.55,
        );
        path(
          "M-43 -68Q-86 -76 -102 -54M-16 -91Q-59 -107 -71 -133M-105 -72L-112 -109M17 -79Q40 -75 59 -104M-35 -101L-46 -138M-22 -96Q-22 -130 18 -135",
          "#4c342e",
          3.2,
        );
        path(
          "M-41 -9Q-23 -15 -22 -24M-14 -42Q-32 -74 -75 -68M-3 -26Q3 -38 2 -52M-12 -87Q-30 -104 -45 -107M8 -60Q15 -67 43 -70",
          "#e7bd86",
          1.1,
        );
        for (const [across, level, radius] of [
          [-105, -65, 21],
          [-124, -86, 14],
          [-85, -88, 17],
          [-74, -113, 16],
          [-43, -108, 22],
          [14, -94, 15],
          [52, -70, 17],
          [-49, -67, 14],
          [-8, -125, 20],
          [42, -109, 19],
          [-111, -105, 12],
          [-71, -131, 18],
          [-39, -135, 24],
          [16, -134, 14],
          [76, -96, 15],
        ]) {
          for (let tuft = 0; tuft < 17; tuft++) {
            const angle = rand(PI * 2),
              span = Math.sqrt(rand()) * radius;
            const left = across + cos(angle) * span * 1.19,
              top = level + sin(angle) * span * 0.57,
              size = 3 + rand(9);
            const light = top < level + 4 && rand() < 0.84;
            patch(
              left,
              top,
              size * 0.92,
              size * 0.56,
              pick(["#213a38", "#36463a", "#293633", "#493638"]),
              -0.22,
            );
            scatter(
              left,
              top,
              size,
              size * 0.68,
              ["#1f3733", "#3c4a37", "#56603e", "#835147"],
              36,
              3.9,
              -0.42,
            );
            scatter(
              left - 2,
              top - 4,
              size,
              size * 0.53,
              light
                ? ["#ab635b", "#c97c73", "#d79782", "#ebae96", "#ffdcb8"]
                : ["#663b40", "#753e45", "#90504c", "#ac6359"],
              42,
              3.8,
              -0.23,
            );
            if (light)
              scatter(
                left - 4,
                top - 7,
                size * 0.8,
                size * 0.37,
                ["#f6baa3", "#ffddc0", "#ffefdc"],
                15,
                2.7,
                -0.38,
              );
            if (tuft % 4 === 1) {
              const length = 5 + rand(20);
              for (let drop = 0; drop < length; drop += 1.7) {
                const trail = left + sin(drop * 0.18) * 1.9 - drop * 0.16;
                scatter(
                  trail,
                  top + drop,
                  3 * (1 - drop / length),
                  1.7,
                  ["#712f3e", "#aa5862", "#df8080", "#ffcca7"],
                  4,
                  1.9,
                  1.3,
                );
              }
            }
          }
        }
        for (const [across, level, length] of [
          [-102, -64, 23],
          [-64, -60, 17],
          [29, -70, 28],
          [70, -79, 34],
        ]) {
          stroke(across, level, across, level + length, "#433329", 1);
          local(across, level + length, 1, () => {
            path("M-5 1L0 -5L5 1L3 10H-3Z", "#4e392a");
            path("M-3 1H3L2 8H-2Z", "#ffe4a3");
            mist(0, 5, 13, 16, "#ffac427d");
          });
        }
        ivyBank(-97, -5, 79, 12);
        ivyBank(17, -6, 75, 15, true);
      });
      seed = saved;
    }
    function tideHouse() {
      const saved = seed;
      seed = 73490;
      local(749, 126, 1, () => {
        const stone = metal(-39, 46, "#945c46", "#e5b785", "#bb8056", "#815543", "#564040");
        path("M-39 90V-34L-22 -46H36L49 -29V90Z", stone);
        path("M31 -36L49 -29V78L31 86Z", "#44383a");
        for (let course = -25; course < 80; course += 5)
          stroke(-39, course, 32, course, "#351e2438", 0.8);
        for (const side of [-36, 30]) {
          slab(side - 3, -37, 8, 117, metal(side - 3, side + 5, "#ecca93", "#b87c55", "#503534"));
          for (const level of [-28, 29, 63]) slab(side - 5, level, 12, 3, "#deb67e");
        }
        for (const across of [-19, -8, 3, 14]) lancet(across, 69, 7, 29, across === -19);
        for (const level of [-37, 33]) {
          slab(-44, level, 90, 6, umber);
          slab(-45, level - 1, 91, 2, "#e8c48c");
          slab(-41, level + 3, 84, 1, "#b17d47");
        }
        path("M-45 -38L-34 -48H37L49 -38Z", metal(-40, 46, "#3a6565", "#488080", "#173740"));
        for (const side of [-28, -20, 17, 26]) {
          slab(side, -68, 4, 21, "#382d29");
          stroke(side, -68, side, -48, "#dfae71", 1.2);
        }
        slab(-18, -66, 36, 18, "#192734");
        path(
          "M-37 -65Q-14 -70 -6 -83L0 -96L6 -83Q14 -70 37 -65Z",
          metal(-34, 34, "#203e43", "#599589", "#1d4e53", "#132533"),
        );
        for (const offset of [-29, -17, -7, 7, 17, 29])
          path(`M${offset} -65Q${offset * 0.25} -75 0 -90`, "#c49b61", 0.95);
        stroke(-38, -65, 38, -65, "#f3cb83", 1.7);
        stroke(0, -88, 0, -105, "#5a4233", 1.6);
        patch(0, -96, 2.6, 3, gold);
        for (const [radius, tone] of [
          [33, "#412831"],
          [31, "#d6ab6e"],
          [29, "#203341"],
          [27, "#b08156"],
          [26, "#16323a"],
        ])
          patch(0, 0, radius, radius, tone);
        for (let index = 0; index < 48; index++) {
          const angle = (index * PI) / 24,
            inner = index % 4 ? 23 : 20;
          stroke(
            inner * sin(angle),
            inner * cos(angle),
            25 * sin(angle),
            25 * cos(angle),
            index % 4 ? "#ab8b61" : "#fff0c4",
            index % 4 ? 0.85 : 2,
          );
        }
        for (const level of [6, 10, 14])
          path(`M-15 ${level}q4 -4 8 0t8 0t8 0t7 0`, "#71a7a4", 1.45);
        path("M-13 -5Q-10 -19 4 -17Q-7 -12 0 -4Z", "#f2d192");
        ivyBank(12, 37, 39, 8);
        ivyBank(-41, 38, 21, 8, true);
      });
      seed = saved;
    }
    function highWard() {
      const roofs = ["#92503b", "#713b39", "#4e5254", "#3c6162", "#98583c"];
      path("M114 322L252 182H715L954 272V380L745 477H157Z", "#253039");
      for (const [left, top, size] of [
        [346, 155, 0.59],
        [381, 157, 0.42],
        [600, 141, 0.69],
        [642, 147, 0.41],
        [720, 181, 0.58],
        [818, 211, 0.4],
      ])
        spire(left, top, size, false);
      const wardSeed = seed;
      for (const [left, base, width, height] of [
        [301, 172, 19, 40],
        [321, 175, 27, 49],
        [351, 159, 29, 38],
        [593, 175, 22, 49],
        [622, 155, 31, 42],
        [644, 167, 20, 67],
        [675, 172, 26, 59],
        [702, 179, 24, 38],
        [740, 194, 18, 54],
        [766, 198, 23, 63],
        [784, 211, 31, 60],
      ])
        tenement(left, base, width, height, pick(roofs));
      for (const [left, base, width] of [
        [298, 158, 82],
        [561, 153, 158],
        [694, 180, 122],
      ]) {
        portico(left, base, Math.floor(width / 14), 0.64);
        ivyBank(left, base - 31, width, 10);
      }
      seed = wardSeed;
      for (let row = 0; row < 3; row++) {
        const base = 172 + row * 35;
        for (let along = 198 - row * 31; along < 825 + row * 35; ) {
          const width = 16 + rand(18);
          tenement(
            along,
            base + Math.abs(along - 472) * 0.14 + rand(14),
            width,
            25 + rand(41),
            pick(roofs),
          );
          along += width;
        }
        for (let along = 239; along < 866; along += 39)
          if (rand() < 0.6) ivyBank(along, base + Math.abs(along - 472) * 0.14, 37, 14);
      }
      brush.save();
      brush.globalCompositeOperation = "source-atop";
      slab(100, 0, 870, 297, wash(50, 280, "#a6c0c353", "#7f9aa341", "#314d5c22"));
      brush.restore();
      pearTerrace();
      tideHouse();
      for (const [left, top, size] of [
        [402, 155, 0.68],
        [548, 161, 0.76],
        [449, 134, 0.71],
        [511, 152, 0.98],
      ])
        spire(left, top, size, left === 511);
      const crownSeed = seed;
      local(510, 145, 1, () => {
        path("M-39 -3H38L48 4V31H-37Z", metal(-39, 47, "#d8ae7b", "#ae8260", "#655049", "#423a3e"));
        for (let panel = -3; panel <= 3; panel++) {
          const along = panel * 11,
            base = 27 - Math.abs(panel) * 1.5;
          lancet(along, base, 7, 23 - Math.abs(panel), panel === -2 || panel === 1);
          stroke(along - 5, base - 23, along - 5, base + 1, "#ebcb936b", 1.5);
        }
        path("M-41 -6Q0 0 42 -6L37 0Q0 6 -40 0Z", "#352832");
        path("M-41 -6Q0 0 42 -6", "#ffe097", 1.8);
        for (let rib = -3; rib <= 3; rib++) {
          const across = rib * 10.6;
          path(`M${across - 4} -7l4 -12 4 12`, gold, 1.1);
          patch(across, -19, 1.35, 1.8, "#fde4a7");
        }
      });
      for (const [left, level, size] of [
        [376, 177, 0.68],
        [574, 177, 0.81],
      ])
        local(left, level, size, () => {
          path(
            "M-17 30V-53L0 -67L17 -53V30Z",
            metal(-17, 17, "#c99767", "#edc38c", "#795849", "#383138"),
          );
          path(
            "M-21 -50L-10 -71L0 -102L11 -71L21 -50Z",
            metal(-19, 19, "#274f53", "#5f9783", "#20454c", "#132c35"),
          );
          stroke(-21, -50, 21, -50, gold, 2);
          stroke(0, -114, 0, -91, gold, 1.7);
          patch(0, -111, 2.5, 3, "#f8d596");
          path("M-12 -14V-32Q-12 -40 0 -45Q12 -39 12 -32V-14Z", "#22202a");
          path(
            "M-10 -22Q-6 -22 -5 -33Q0 -38 5 -33Q6 -22 10 -22Z",
            metal(-10, 10, "#7b4426", "#f6cc76", "#8d522e", "#483434"),
          );
          patch(0, -20, 2, 3, gold);
          slab(-19, -14, 38, 4, umber);
          slab(-19, -15, 38, 2, gold);
          ivyBank(-19, -8, 38, 9, true);
        });
      seed = crownSeed;
      portico(383, 191, 12, 0.82);
      portico(369, 225, 10, 1.1);
      for (const start of [390, 553]) {
        path(`M${start} 146h16v47l-8 10 -8 -10Z`, "#822c34");
        path(`M${start + 8} 151l2 8 4 3 -4 2 -2 7 -2 -7 -4 -2 4 -3Z`, "#edc987");
      }
      ivyBank(341, 186, 49, 17, true);
      ivyBank(567, 177, 71, 18, true);
      for (const [left, level] of [
        [211, 163],
        [249, 180],
        [660, 192],
        [684, 187],
        [791, 217],
        [815, 226],
      ]) {
        const tall = 44 + rand(33);
        for (let offset = 0; offset < tall; offset += 3) {
          const width = 2 + sin((offset / tall) * PI) ** 0.66 * 7;
          patch(left, level - offset, width, 6, "#1b3632");
          scatter(
            left - 2,
            level - offset,
            width * 0.85,
            5,
            ["#1e3c32", "#3d5940", "#75804c"],
            17,
            3,
            -1.3,
          );
        }
      }
      path(
        "M701 323L892 239L973 269V365L765 463Z",
        wash(249, 460, "#43373a", "#1e2833", "#111b24"),
      );
      path("M723 492L756 434L970 336L958 401L729 505Z", "#101b23");
      for (let index = 0; index < 3; index++)
        local(797 + index * 69, 448 - index * 32, 0.91, () => {
          patch(0, 0, 37, 36, "#25252a");
        });
      for (let slot = 0; slot < 7; slot++)
        local(765 + slot * 29, 420 - slot * 13.6, 1, () => {
          path("M0 0V-90L29 -104V-14Z", "#513e36");
          path("M4 -7V-68Q4 -83 15 -88Q25 -89 25 -74V-17Z", "#14212b");
          for (let rib = 0; rib < 8; rib++)
            stroke(6, -19 - rib * 7, 22, -27 - rib * 7, "#5c4439", 2);
          stroke(0, -90, 0, 0, "#bf9366", 2);
          patch(1, -5, 2.2, 2.2, gold);
        });
      for (const [level, width, tone] of [
        [322, 15, "#181f29"],
        [316, 3, "#d0a26f"],
        [420, 9, "#191f29"],
        [417, 2, "#aa7652"],
        [444, 3, "#795b49"],
      ])
        stroke(759, level, 972, level - 100, tone, width);
      path("M687 303L866 221L973 225L757 327Z", "#926b4c");
      for (let index = 0; index < 15; index++)
        stroke(
          704 + index * 13,
          296 - index * 6,
          760 + index * 13,
          321 - index * 6,
          "#3a3035",
          1.3,
        );
      for (let index = 0; index < 4; index++) {
        const left = 732 + index * 39,
          base = 286 - index * 18;
        tenement(left, base, 32, 36 + rand(28), roofs[index]);
        ivyBank(left + 4, base, 32, 13);
      }
      const pull = rake(brush, wear);
      for (let n = 0; n < 18; n++) {
        const x = 759 + n * 12,
          y = 316 - n * 5.6;
        pull(x, y + 1, x - 0.4, y - 19, n % 3 ? 2 : 3.6, "#373638");
        pull(x - 1, y - 8, x - 1, y - 18, 1, "#ae885a");
      }
      pipe("M758 299L966 202", 3.4, true);
      for (const [left, base] of [
        [801, 304],
        [910, 251],
      ]) {
        local(left, base, 0.86, () => {
          // Heel, kingpost and oak jib. The outer block rides the lower face.
          pipe("M-23 0L-3 -103", 10, true);
          pipe("M22 -15L-2 -102", 8, true);
          pipe("M-19 -29L9 -64", 6, true);
          pipe("M-7 -15L-2 -125", 8, true);
          pipe("M-31 -75Q-16 -94 -2 -123Q40 -118 92 -129", 2);
          pipe("M-28 -72L90 -124", 11, true);
          pipe("M-6 -54L40 -101", 6, true);
          pipe("M-24 -78L89 -129", 4, true);
          for (const [x, y, r] of [
            [-3, -89, 9],
            [-3, -121, 4],
            [90, -125, 6],
          ]) {
            bearing(brush, x, y, r);
          }
          for (let n = 0; n < 5; n++)
            pull(-30, -74 + n * 4, -10, -75 + n * 4, 5, n % 2 ? "#594941" : "#786251");
          pull(-27, -77, -26, -53, 4, "#37363a");
          pull(-15, -78, -14, -55, 4, "#393339");
          if (left === 801) {
            pull(89, -124, 89, -50, 1.8, "#41383a");
            pull(94, -124, 94, -50, 1.5, "#4b3930");
            bearing(brush, 91, -51, 6);
            pipe("M91 -48Q84 -35 96 -42", 3);
          }
        });
      }
      for (const [left, base, rise] of [
        [797, 303, 24],
        [824, 294, 17],
        [884, 260, 32],
        [933, 242, 24],
      ])
        ivyBank(left, base, 34, rise, true);
      for (const start of [789, 878, 941]) {
        const base = 416 - (start - 759) * 0.47;
        pipe(`M${start} ${base - 79}v62q0 17 12 12l28 -13`, 4);
        for (let level = 0; level < 4; level++)
          stroke(
            start - 4,
            base - 68 + level * 15,
            start + 4,
            base - 71 + level * 15,
            "#372930",
            2,
          );
      }
      brush.save();
      brush.globalCompositeOperation = "source-atop";
      mist(847, 155, 210, 91, "#adc1c048");
      mist(327, 135, 152, 95, "#f4debf28");
      mist(918, 344, 212, 155, "#132e427a");
      brush.restore();
    }
    function freightQuay() {
      path("M774 398L986 296L1012 310L793 417Z", wash(300, 414, "#c89b69", "#8b694e", "#685047"));
      for (let plank = 0; plank < 35; plank++) {
        const left = 777 + plank * 6.11,
          base = 398 - plank * 2.93;
        stroke(left, base, left + 21, base + 15, "#342a2e", 1.6);
        stroke(left + 2, base, left + 23, base + 15, "#d9b180", 0.7);
      }
      path("M791 414L1012 308V320L791 426Z", iron);
      path("M791 414L1012 308", "#d4a873", 2);
      for (let left = 817; left < 987; left += 30) {
        const base = 412 - (left - 791) * 0.48;
        path(`M${left} ${base + 5}v22l24 -33Z`, "#24232a");
        patch(left + 2, base + 8, 1.7, 1.7, gold);
      }
      path("M792 404L836 284L864 296L818 402Z", "#422f2b");
      for (let index = 0; index < 16; index++) {
        const left = 795 + index * 2.8,
          base = 395 - index * 6.7;
        stroke(left, base, left + 25, base + 2, "#9c7854", 5);
        stroke(left, base - 2, left + 25, base, "#dcbc87", 1.4);
        if (index % 3 === 0) stroke(left, base, left, base - 13, iron, 2);
      }
      path("M795 382L838 279", iron, 3);
      path("M794 381L837 278", gold, 1.2);
      path("M829 286L954 226L978 237L852 299Z", "#876047");
      for (let index = 0; index < 21; index++) {
        const left = 830 + 6 * index,
          base = 286 - index * 2.88;
        stroke(left, base, left + 20, base + 11, "#473639", 1.6);
      }
      path("M850 299L978 237V248L850 310Z", iron);
      path("M850 299L978 237", gold, 2);
      for (const [left, base] of [
        [946, 241],
        [988, 315],
      ]) {
        slab(left - 17, base - 6, 34, 8, "#2d2627");
        slab(left - 16, base - 5, 32, 2, "#c59458");
        for (let rib = 0; rib < 4; rib++) slab(left - 14 + rib * 8, base - 4, 3, 5, "#97693d");
      }
      ivyBank(861, 299, 27, 13, true);
      ivyBank(904, 276, 21, 12);
    }
    mist(444, 495, 435, 41, "#101622d9");
    const landscapeSeed = seed;
    highWard();
    seed = landscapeSeed;
    for (let left = 270; left < 662; left += 35) {
      const top = (left > 408 && left < 559 ? 212 : 185) + rand(26);
      slab(left, top, 38, 96, metal(left, left + 38, "#c6a175", "#8c735f", "#61504c"));
      path(`M${left - 4} ${top}l22 -26 24 26Z`, pick(["#295452", "#4d4442", "#6b3b32"]));
      for (let slot = 0; slot < 3; slot++)
        lancet(left + 7 + slot * 11, top + 24, 6, 17, rand() < 0.24);
    }
    ivyBank(277, 231, 336, 17, true);
    for (const [left, top, width] of [
      [708, 180, 15],
      [673, 155, 19],
      [645, 184, 13],
    ]) {
      slab(
        left - width / 2,
        top,
        width,
        168,
        metal(left - width / 2, left + width / 2, "#452a28", "#a15536", "#5d332c", "#312428"),
      );
      for (let row = 0; row < 26; row++)
        slab(left - width / 2, top + row * 6, width, 1, "#261a244d");
      for (const level of [top, top + 7, top + 40, top + 81]) {
        slab(left - width / 2 - 3, level, width + 6, 5, iron);
        slab(left - width / 2 - 3, level, width + 6, 1, gold);
      }
      patch(left, top, width / 2 + 3, 2.8, "#d3a76d");
      patch(left, top, width / 2 + 1, 2, "#191f25");
      for (let row = 2; row < 11; row++)
        for (let joint = 0; joint < 3; joint++) {
          const across = left - width * 0.44 + joint * width * 0.32 + (row % 2) * 2;
          stroke(across, top + row * 6, across, top + row * 6 + 5, "#23192085", 0.95);
        }
    }
    function engineHall() {
      const held = seed;
      local(658, 296, 1, () => {
        const vault = "M-91 0C-91 -96 91 -96 91 0";
        const side = "M0 -72L43 -93C98 -93 134 -59 134 -21V66L91 88V0Z";
        path(side, wash(-96, 63, "#729090", "#3a6364", "#202f3c", "#35272c", "#211e27"));
        for (let course = 0; course < 13; course++) {
          const angle = (course * PI) / 26,
            across = 91 * sin(angle),
            level = -72 * cos(angle);
          stroke(across, level, across + 43, level - 21, "#142731", 2);
          stroke(across, level - 0.8, across + 42, level - 21.8, "#83a296", 0.65);
        }
        for (let rib = 0; rib <= 4; rib++) {
          const across = rib * 10.75,
            level = -rib * 5.25;
          const curve = `M${across} ${level - 72}c53 0 91 30 91 72v85`;
          path(curve, "#151f28", 3.7);
          path(curve, rib % 2 ? "#707c71" : "#b58b57", 1.3);
        }
        path("M91 1L134 -20V64L91 88Z", "#38282b");
        for (let slot = 0; slot < 3; slot++) {
          const across = 96 + slot * 13,
            base = 59 - slot * 6;
          path(
            `M${across} ${base}v-43q1 -12 9 -15v54Z`,
            wash(base - 60, base, "#161824", "#442c29", "#c47741"),
          );
          stroke(across - 2, base + 9, across - 2, base - 56, "#855c43", 2.4);
        }
        path(vault + "V89H-91Z", wash(-72, 85, "#192833", "#18202a", "#100f18", "#50312a"));
        for (const across of [-56, -24, 8, 40, 72]) {
          const fire = across === 8 || across === 40;
          path(
            `M${across - 13} 61V21a13 13 0 0 1 26 0V61Z`,
            fire
              ? wash(12, 61, "#281e24", "#ad512e", "#ffb559", "#592323")
              : wash(12, 61, "#192732", "#335055", "#291e23"),
          );
          for (let slat = 0; slat < 6; slat++)
            stroke(across - 11, 27 + slat * 5, across + 11, 27 + slat * 5, "#1b1722a6", 1.5);
          for (const off of [-5, 5]) stroke(across + off, 14, across + off, 61, "#352029", 1.3);
          if (fire) mist(across, 44, 37, 39, "#ff843f6e");
        }
        for (const across of [-82, -48, 52, 83]) {
          strut(brush, across, -5, across, 82, 10);
          for (const top of [3, 9, 57, 64]) strut(brush, across - 6, top, across + 6, top - 0.5, 4);
          pipe(`M${across} 27q0 -22 19 -22`, 4);
        }
        for (const [left, level, radius, teeth] of [
          [-18, 58, 16, 7],
          [18, 53, 13, 6],
          [40, 61, 8, 5],
        ]) {
          patch(left + 1, level + 2, radius + 1, radius, "#201b22b8");
          bearing(brush, left, level, radius, level / 9, teeth);
        }
        pipe("M-58 54V20Q-58 12 -49 12H-19Q-10 12 -10 22V48", 4);
        pipe("M18 51V21Q18 12 28 12H86V71", 5);
        path(vault + "Z", wash(-72, 0, "#b3c9bd", "#60838a", "#34545b", "#1b2c36"));
        brush.save();
        brush.clip(new Path2D(vault + "Z"));
        for (let pane = 0; pane < 22; pane++) {
          const angle = (PI * pane) / 22,
            next = angle + PI / 22;
          path(
            `M0 1L${99 * cos(angle)} ${-80 * sin(angle)}L${99 * cos(next)} ${-80 * sin(next)}Z`,
            pick(["#bfdfce35", "#0d23375e", "#c2ebed23", "#08182742"]),
          );
        }
        for (let mark = 0; mark < 550; mark++)
          patch(
            rand(170) - 85,
            -rand(72),
            rand(6),
            rand(1.3),
            pick(["#b6dbd83d", "#29445152", "#fff6bb27"]),
            -0.83,
          );
        for (let shaft = 0; shaft < 6; shaft++) {
          const across = shaft * 9 - 50;
          path(`M${across} -74l-44 69h${3 + rand(8)}l47 -69Z`, "#feffe52b");
        }
        brush.restore();
        for (let spoke = 1; spoke < 22; spoke++) {
          const angle = (PI * spoke) / 22;
          stroke(0, 0, 89 * cos(angle), -71 * sin(angle), iron, spoke % 2 ? 1.5 : 3);
          if (!(spoke % 2)) stroke(-1, 0, 89 * cos(angle) - 1, -71 * sin(angle), "#c9ab74", 0.9);
        }
        for (const size of [0.33, 0.58, 0.84, 1])
          local(0, 0, size, () => {
            path(vault, "#131c24", size === 1 ? 11 : 5);
            path(vault, size === 1 ? "#c4884d" : "#af9164", size === 1 ? 5 : 1.6);
            if (size === 1) path("M-91 -2C-91 -98 91 -98 91 -2", "#ffe6a1", 1.5);
          });
        patch(0, 0, 16, 16, iron);
        patch(0, 0, 13, 13, gold);
        patch(0, 0, 10, 10, "#694235");
        patch(0, 0, 7, 7, "#ffdb86");
        slab(-95, -3, 191, 10, iron);
        slab(-95, -3, 191, 2, "#deb36e");
        slab(-95, 4, 191, 1, "#946046");
        for (const across of [-90, -55, -21, 21, 55, 90]) {
          slab(across - 4, -6, 8, 14, "#653f2c");
          slab(across - 4, -6, 2, 14, gold);
          patch(across, 1, 1.6, 1.6, "#f0c784");
        }
        for (const across of [-87, 86]) {
          strut(brush, across, 4, across, 87, 15);
          for (const top of [8, 13, 63, 71]) strut(brush, across - 9, top, across + 9, top - 1, 5);
        }
        mist(9, 39, 49, 30, "#ff893b47");
        brush.save();
        brush.clip(new Path2D(vault + "Z"));
        mist(-48, -35, 37, 38, "#e9f6de6b");
        mist(41, -9, 43, 24, "#fb903c60");
        for (let mark = 0; mark < 520; mark++)
          patch(
            -77 + rand(153),
            -rand(65),
            rand(3),
            rand(0.62),
            pick(["#f8ecce3d", "#1e1e2970", "#dadabe32"]),
            -0.47,
          );
        brush.restore();
        ivyBank(-88, -11, 27, 11, true);
        ivyBank(60, -7, 37, 10);
        for (const [across, top] of [
          [-75, -42],
          [-78, -48],
          [-60, -56],
          [-49, -61],
          [76, -34],
          [81, -26],
        ]) {
          scatter(across, top, 9, 5, ["#263731", "#44604a", "#688259", "#a1a768"], 55, 2.8, -0.42);
        }
      });
      seed = held;
    }
    engineHall();
    for (const [left, base, size] of [
      [142, 287, 1.05],
      [208, 241, 1.25],
      [301, 237, 0.98],
      [353, 258, 0.71],
      [100, 320, 0.7],
    ]) {
      local(left, base, size, () => {
        path("M0 12Q9 -33 -13 -72M4 -12L32 -59M-3 -35L-34 -52", "#362728", 8);
        for (let knot = 0; knot < 26; knot++) {
          const across = rand(104) - 52,
            level = -80 + Math.abs(across) * 0.61 + rand(34);
          ivyBank(across - 10, level, 24, 24, knot % 5 === 0);
        }
      });
    }
    local(235, 275, 1, () => {
      const dome = "M-107 0V-36C-104 -140 104 -140 107 -36V0Z";
      path(dome, metal(-105, 105, "#233638", "#345e59", "#588687", "#314e4b", "#1a3338"));
      brush.save();
      brush.clip(new Path2D(dome));
      for (let index = 0; index < 32; index++) ivyBank(rand(205) - 106, -rand(66), 15, 18);
      for (let index = 0; index < 42; index++) {
        const left = rand(250) - 146;
        stroke(left, -100, left + 55, -37, "#fffde422", rand(9));
      }
      for (let arch = -6; arch <= 6; arch++) {
        const shape = `M${arch * 17.8} 0V-36Q${arch * 17} -106 0 -115`;
        path(shape, iron, 3);
        path(shape, "#ae9057", 1);
      }
      for (const level of [-32, -56, -77, -92]) {
        stroke(-108, level, 108, level, iron, 3);
        stroke(-108, level - 1, 108, level - 1, gold, 1);
      }
      brush.restore();
      path(dome, iron, 4);
      path(dome, gold, 1.1);
      brush.save();
      brush.clip(new Path2D(dome));
      for (let pane = -6; pane < 6; pane++) {
        const left = pane * 17.8;
        path(`M${left + 2} -34L${left + 2} -54H${left + 15}L${left + 2} -36Z`, "#bdddda2b");
        stroke(left + 2, -27, left + 2, -1, "#eddcab5c", 1.3);
      }
      path("M-114 -46Q-70 -102 10 -111Q-72 -108 -114 -46Z", "#fffbde9a");
      mist(-39, -73, 84, 40, "#f9f8ca45");
      mist(72, -18, 104, 87, "#08212f9a");
      brush.restore();
      slab(-17, -117, 34, 9, iron);
      slab(-19, -117, 38, 2, gold);
      stroke(0, -132, 0, -115, gold, 2);
      patch(0, -133, 3, 5, gold);
    });
    function jewellersCourt() {
      const held = seed;
      path("M326 279L375 217H568V300H326Z", "#463433");
      portico(362, 226, 8, 1.18);
      for (const left of [375, 401, 531, 555]) {
        lancet(left, 222, 13, 33, left === 401 || left === 531);
        mist(left, 222, 21, 28, "#ef9b515b");
      }
      const plaza = "M318 302L339 258 362 226H566V302Z";
      path(plaza, wash(226, 302, "#413435", "#a48060", "#d1b282", "#947155"));
      brush.save();
      brush.clip(new Path2D(plaza));
      for (let row = 0; row < 10; row++)
        for (let col = 0; col < 15; col++) {
          const left = 330 + col * 20 - row * 5,
            top = 226 + row * 8;
          path(
            `M${left} ${top}h19l-4 7h-19Z`,
            pick(["#281f2d38", "#ffedbb2d", "#48303733", "#ecbc8a44"]),
          );
          stroke(left, top, left + 18, top, "#f5d7a04f", 0.7);
        }
      for (const [wide, tone] of [
        [73, "#634535"],
        [70, "#d4ae74"],
        [64, "#4c6c65"],
        [56, "#ae8659"],
        [54, "#dec393"],
      ])
        patch(439, 270, wide, wide * 0.36, tone);
      for (let ray = 0; ray < 24; ray++) {
        const angle = (ray * PI) / 12;
        path(
          `M439 270L${439 + 53 * cos(angle)} ${270 + 19 * sin(angle)}L${439 + 22 * cos(angle + 0.13)} ${270 + 8 * sin(angle + 0.13)}Z`,
          ray % 2 ? "#794339" : "#395653",
        );
      }
      for (let mark = 0; mark < 160; mark++)
        patch(321 + rand(245), 242 + rand(59), rand(6), 0.6, "#ffdfa443");
      path("M309 218L407 226L357 304H287Z M571 240L509 304H573Z", "#12253855");
      brush.restore();
      for (let step = 0; step < 5; step++) {
        slab(414 - step * 3, 219 + step * 4, 68 + step * 6, 4, "#644837");
        slab(414 - step * 3, 219 + step * 4, 68 + step * 6, 1.3, "#e8c88d");
      }
      for (const [left, level] of [
        [369, 232],
        [529, 230],
      ]) {
        patch(left, level, 29, 6, "#261e2780");
        path(
          `M${left - 18} ${level - 14}h36l-6 14h-24Z`,
          metal(left - 18, left + 18, "#422926", "#bf7650", "#8b4634", "#3f2729"),
        );
        stroke(left - 19, level - 14, left + 19, level - 14, "#f1b277", 2.3);
        ivyBank(left - 17, level - 14, 33, 14, true);
      }
      local(450, 224, 1, () => {
        path(
          "M-8 0Q5 -19 -9 -32L-29 -47L-7 -39Q-18 -51 -9 -73L-3 -49L8 -35Q13 -54 32 -59L18 -44L11 -25L29 -34Q5 -12 8 0Z",
          "#39292a",
        );
        path("M-6 -1Q3 -14 -4 -29L-19 -43M-2 -34L-8 -53M3 -10Q4 -40 23 -53", "#986745", 3);
        for (let bunch = 0; bunch < 53; bunch++) {
          const across = rand(102) - 51,
            level = -76 + Math.abs(across) * 0.42 + rand(30),
            wide = 5 + rand(10);
          patch(across, level, wide, wide * 0.7, "#203632");
          scatter(
            across,
            level,
            wide,
            wide * 0.77,
            ["#213733", "#3b5331", "#76804c", "#978747"],
            51,
            3,
          );
          scatter(
            across - 2,
            level - wide * 0.52,
            wide,
            wide * 0.44,
            ["#833e40", "#bc5352", "#ed9b82", "#faddad"],
            29,
            2.7,
          );
        }
        mist(-21, -65, 52, 39, "#ffe5c438");
      });
      for (let petal = 0; petal < 115; petal++)
        patch(
          446 + rand(104) - 52,
          227 + rand(36),
          1.3,
          0.55,
          pick(["#e8806e", "#ffe4c6", "#c66451"]),
          rand(2),
        );
      seed = held;
    }
    function floor(left, right, base, depth) {
      slab(
        left,
        base - depth,
        right - left,
        depth,
        wash(base - depth, base, "#40322d", "#917055", "#b9956e"),
      );
      for (let along = left; along < right - 8; along += 9 + rand(11)) {
        stroke(along, base, along + 6, base - depth, "#30233373", 1);
        for (let fleck = 0; fleck < 8; fleck++) {
          const height = rand(depth);
          stroke(
            along + 5,
            base - height,
            along + 6,
            base - Math.min(depth, height + rand(10)),
            "#e9c59645",
            0.9,
          );
        }
      }
      slab(left, base, right - left, 12, iron);
      slab(left, base, right - left, 2, gold);
      slab(left, base + 6, right - left, 2, "#865336");
      for (let along = left + 6; along < right; along += 14)
        patch(along, base + 5, 1, 1, "#f2cd8c");
    }
    path(
      "M61 338L144 291H568L697 354H791L756 445Q740 459 602 459H173Q82 438 61 338Z",
      wash(320, 458, "#322b27", "#171e28", "#222d32", "#101723"),
    );
    // Light from the high windows catches the left shoulder of each copper plate.
    function pressureVessel() {
      const held = grain;
      const pull = rake(brush, wear);
      const tones = [
        ["#55423a", "#754835", "#53615a"],
        ["#ad714a", "#965939", "#907258"],
        ["#cb8c57", "#e3ac70", "#ba7442"],
        ["#a45f35", "#985936", "#b57544"],
        ["#78442f", "#734235", "#795440"],
        ["#513535", "#583731", "#3e3433"],
      ];
      // Overlap short courses around the belly. Narrow the top two into the neck.
      const courses = [
        [-5, 19],
        [-10, 20],
        [-15, 21],
        [-20, 21],
        [-25, 21],
        [-30, 20],
        [-35, 17],
        [-39, 13],
        [-42, 8],
        [-47, 6],
      ];
      for (const [y, width] of courses) pull(-width - 2, y, width + 3, y - 1, 10, "#422e30");
      for (const [y, width] of courses) {
        for (let i = 0; i < 6; i++) {
          const palette = tones[i];
          const x = width * (i / 3 - 1),
            height = y - Math.abs(i - 2.4) * 0.72;
          pull(
            x - 1,
            height,
            x + width * 0.45,
            height + wear() * 3 - 1.5,
            8,
            palette[Math.floor(wear() * 3)],
          );
        }
      }
      pull(-15, -34, -7, -41, 2.8, "#ffcd87");
      pull(-10, -28, -9, -15, 3, "#efae6494");
      pull(14, -33, 17, -12, 5, "#3d57516b");
      pull(-9, -44, 9, -45, 4, "#3e3530");
      pull(-8, -46, 4, -46, 1.7, "#dfad74");
      for (const y of [-30, -10]) {
        for (let i = -3; i < 3; i++) {
          const x = i * 7,
            h = y + 3 - i * i * 0.38,
            k = y + 3 - (i + 1) * (i + 1) * 0.38;
          pull(x - 2, h, x + 9, k, 5.4, "#312a2b");
          pull(x - 2, h - 1, x + 9, k - 1, 2.8, i < 0 ? "#86705a" : "#50615b");
          pull(x - 1, h - 2, x + 6, k - 2, 1.1, i < 1 ? "#e1bb83" : "#9a7f61");
          pull(x + 2, h, x + 4, h, 1.6, "#d4a569");
        }
      }
      grain = held;
    }
    function foundry() {
      const held = seed;
      slab(107, 312, 475, 78, wash(312, 392, "#101923", "#2c2627", "#714336"));
      for (let bay = 0; bay < 11; bay++) {
        const left = 222 + bay * 32;
        lancet(left, 354, 18, 35, bay === 1 || bay === 7);
        slab(left - 16, 314, 3, 50, "#151a23");
        slab(left - 16, 314, 1, 50, "#966544");
      }
      const paving = "M106 416L153 359L565 351L680 415Z";
      path(paving, wash(350, 416, "#302B2B", "#79584a", "#ad8566", "#6b5041"));
      brush.save();
      brush.clip(new Path2D(paving));
      for (let row = 0; row < 10; row++)
        for (let slot = 0; slot < 28; slot++) {
          const left = 87 + slot * 23 + (row % 2) * 11,
            base = 352 + row * 7;
          path(
            `M${left} ${base}h22l-4 6.5h-22Z`,
            pick(["#e4c49331", "#e9bb9617", "#221c2d4f", "#392b3333"]),
          );
          stroke(left, base, left + 19, base, "#180f1f52", 0.7);
        }
      for (const across of [257, 283, 475, 498]) {
        stroke(across, 416, across + 52, 352, "#312426", 3);
        stroke(across, 415, across + 51, 352, "#bd9669", 0.9);
      }
      path("M129 361H347L265 418H91Z M557 361L502 415H674Z", "#17233258");
      brush.restore();
      for (const [left, base, ratio] of [
        [246, 358, 0.73],
        [205, 365, 0.89],
        [153, 381, 1.09],
      ])
        local(left, base, ratio, () => {
          patch(0, 0, 26, 6, "#170f1bbe");
          pressureVessel();
          pipe("M-3 -47v-8q0 -6 7 -6h23", 4);
          pipe("M11 -16h16v11", 3);
        });
      for (let shelf = 0; shelf < 3; shelf++) {
        const base = 359 - shelf * 12;
        slab(286, base, 77, 3, "#251b22");
        slab(286, base, 77, 1, "#cf8b52");
        for (let slot = 0; slot < 10; slot++)
          local(291 + slot * 7, base, 0.8, () => {
            const glass = pick(["#3e786d", "#387482", "#976432", "#b1884a"]);
            path("M-3 0V-7L-1 -9V-12H1V-9L3 -7V0Z", glass);
            stroke(-1, -7, -1, -3, "#ffffce9e", 1);
          });
      }
      local(451, 354, 1, () => {
        path(
          "M-54 4V-21L-29 -45H26L49 -24V4Z",
          metal(-54, 49, "#432b2b", "#995033", "#7d4434", "#442d2e", "#261f27"),
        );
        for (let row = 0; row < 7; row++) {
          const width = 49 - Math.max(0, row - 3) * 6;
          stroke(-width, 2 - row * 6, width, 2 - row * 6, "#3118238a", 1.2);
          for (let seam = -width + (row % 2) * 6; seam < width; seam += 14)
            stroke(seam, 2 - row * 6, seam, 6 - row * 6, "#301f295c", 1);
        }
        const mouth = "M-32 0V-9C-32 -38 29 -38 29 -9V0Z";
        path(mouth, umber, 10);
        path(mouth, "#c8864b", 5);
        path(mouth, wash(-31, 0, "#160f1a", "#51252a", "#c55023", "#ffb348"));
        for (let mark = 0; mark < 76; mark++)
          patch(rand(53) - 28, -rand(7), rand(4), rand(2), pick(["#fe9e39", "#ffe47d", "#ab3f29"]));
        stroke(-44, 4, 40, 4, "#29191e", 7);
        stroke(-43, 2, 39, 2, "#de8040", 2);
        mist(0, -4, 71, 40, "#ff63154a");
      });
      for (let stack = 0; stack < 3; stack++)
        for (let row = 0; row < 5 - stack; row++) {
          const left = 516 + stack * 22,
            base = 360 + stack * 6 - row * 6;
          path(`M${left} ${base}h21l8 -5v-5h-21l-8 5Z`, "#23212a");
          path(`M${left} ${base - 5}h21l8 -5h-21Z`, "#74757a");
          stroke(left, base - 5, left + 20, base - 5, "#bd9d7e", 1);
        }
      for (const left of [277, 374, 504]) {
        pipe(`M${left} 360V319h11`, 3);
        stroke(left - 5, 360, left + 5, 360, iron, 4);
        patch(left + 11, 324, 4, 7, iron);
        patch(left + 11, 324, 2.2, 4.6, "#ffdd95");
        mist(left + 11, 324, 22, 24, "#ff962669");
      }
      for (let mark = 0; mark < 170; mark++)
        patch(452 + rand(82) - 41, 360 + rand(36), rand(6), 0.7, "#ff9b454e", -0.14);
      seed = held;
    }
    floor(105, 572, 302, 31);
    floor(106, 797, 416, 33);
    foundry();
    jewellersCourt();
    for (const [left, width] of [
      [91, 65],
      [205, 53],
      [287, 62],
      [413, 48],
      [523, 31],
      [79, 42],
    ])
      ivyBank(left, 304, width, 17, true);
    function deckStair({ x, y, run, rise, count }, span) {
      // Oak noses laid across the two copper stringers. Wear follows the two lanes.
      for (let i = count; i >= 0; i--) {
        const middle = x - i * run,
          base = y - i * rise;
        const left = middle - span,
          right = middle + span;
        const front = base + 0.8;
        slab(
          left,
          front,
          right - left,
          rise + 1,
          wash(front, front + rise, "#362829", "#73513a", "#493427"),
        );
        path(
          `M${left} ${front}l4 -4h${span * 2 - 1}l-3 4Z`,
          metal(left, right, "#66503b", "#b89067", "#81573b", "#bd9366", "#644635"),
        );
        stroke(left + 0.3, base, right, base, "#d5b27e", 1);
        stroke(left + 2, base + 1.6, right - 1, base + 1.6, "#251e21", 0.85);
        stroke(left + 2, base - 1.5, middle - 1, base - 1.5, "#76523799", 0.68);
        stroke(middle + 1, base - 1.4, right - 2, base - 1.4, "#ede3bf80", 0.75);
        patch(left + 2, base + 3, 0.85, 0.7, iron);
        patch(left + 1.8, base + 2.6, 0.46, 0.28, gold);
      }
    }
    deckStair(deckFlights[0], 12);
    pipe("M565 302L699 417", 6);
    pipe("M566 267L702 382", 3);
    for (let step = 0; step <= 8; step++)
      stroke(569 + step * 16, 271 + step * 13.6, 569 + step * 16, 299 + step * 13.6, "#392827", 2);
    deckStair(deckFlights[1], 10);
    pipe("M782 418L837 472", 6);
    pipe("M777 383V326q0 -17 -17 -17h-12", 4);
    slab(648, 340, 34, 16, wash(340, 356, "#553427", "#e1ae68", "#954524", "#482027"));
    for (const left of [650, 654, 676, 680]) slab(left, 339, 2, 18, "#2d2026");
    patch(738, 348, 32, 32, "#251e25");
    for (const [left, base, width] of [
      [115, 302, 445],
      [113, 416, 650],
    ]) {
      for (let index = 0; index < width; index += 37) {
        path(`M${left + index} ${base - 1}l17 -28h17l-17 28Z`, "#14202d33");
      }
    }
    mist(489, 270, 83, 52, "#ffc67757");
    mist(452, 370, 77, 35, "#fc802f44");
    for (const center of [223, 442, 661]) {
      brush.beginPath();
      brush.roundRect(center - 103, 431, 206, 73, 36);
      brush.fillStyle = "#101924";
      brush.fill();
      brush.lineWidth = 6;
      brush.strokeStyle = "#4c4742";
      brush.stroke();
    }
    for (let along = 123; along < 779; along += 36) {
      path(`M${along} 427l10 14 20 -14Z`, "#47352c");
      patch(along + 10, 432, 2, 2, gold);
    }
    ivyBank(74, 380, 43, 33, true);
    ivyBank(111, 417, 71, 16, true);
    ivyBank(318, 418, 56, 14);
    ivyBank(541, 417, 46, 11);
    function exchange() {
      const held = seed;
      const apron = "M272 410L340 392Q431 381 523 392L592 410C580 480 285 480 272 410Z";
      path(apron, "#1a1c24", 5);
      path(apron, wash(390, 466, "#524443", "#ae9171", "#c6ac88", "#7e6255"));
      brush.save();
      brush.clip(new Path2D(apron));
      for (let row = 0; row < 11; row++)
        for (let slot = 0; slot < 20; slot++) {
          const left = 244 + slot * 21 + (row % 2) * 10 - row * 3,
            base = 387 + row * 8;
          path(
            `M${left} ${base}h20l-3 7.5h-20Z`,
            pick(["#502e2535", "#fffaeb2b", "#d6af8130", "#533e3433"]),
          );
          stroke(left, base, left + 19, base, "#fff4cd59", 0.72);
        }
      for (const [wide, tone] of [
        [133, "#5f493e"],
        [130, "#ead4a1"],
        [127, "#365552"],
        [119, "#caad81"],
        [116, "#88654d"],
        [114, "#c9af8e"],
      ])
        patch(433, 430, wide, wide * 0.264, tone);
      for (let index = 0; index < 42; index++) {
        const arc = (index * PI) / 21;
        patch(
          433 + 123 * cos(arc),
          430 + 32.4 * sin(arc),
          3.3,
          1.1,
          index % 2 ? "#a59d75" : "#f7d398",
        );
      }
      for (const side of [-1, 1])
        local(433, 431, 1, () => {
          brush.scale(side, 1);
          path("M0 13Q61 20 89 -2Q92 -8 106 -7Q90 -4 88 1Q62 21 0 16Z", "#627166");
          for (let bud = 0; bud < 7; bud++) {
            const along = 19 + bud * 10,
              level = 14 - 13 * (bud / 6) ** 2;
            path(
              `M${along} ${level}q-2 -6 10 -8q2 5 -10 8 M${along + 5} ${level}q5 4 16 1q-7 -3 -16 -1`,
              "#46615a",
            );
          }
          for (let petal = -2; petal <= 2; petal++)
            patch(92 + petal * 4, -8 + Math.abs(petal), 2, 4, "#a55646", petal * 0.36);
        });
      path("M241 386H397L315 466H228Z M558 375L493 469H640Z", "#1b2a3b51");
      for (let mark = 0; mark < 2300; mark++)
        patch(
          265 + rand(336),
          383 + rand(86),
          rand(3),
          rand(0.72),
          pick(["#432d2924", "#fdf4d339", "#1933442c"]),
          rand(0.63),
        );
      brush.restore();
      for (let step = 0; step < 4; step++) {
        const left = 359 - step * 6,
          base = 389 + step * 4,
          width = 149 + step * 12;
        path(`M${left} ${base}h${width}l6 3h-${width + 12}Z`, "#be9d79");
        stroke(left - 6, base + 3, left + width + 6, base + 3, "#58423b", 2.3);
        stroke(left - 5, base + 2, left + width + 5, base + 2, "#f0d59c", 1);
      }
      mist(410, 428, 95, 31, "#fff2bc47");
      seed = held;
    }
    freightQuay();
    exchange();
    brush.save();
    brush.globalCompositeOperation = "source-atop";
    slab(40, 85, 980, 427, wash(85, 512, "#38596d00", "#203a4c0a", "#11223c20", "#0b172c61"));
    slab(28, 118, 920, 376, metal(60, 962, "#1220394d", "#0c265000", "#24435300", "#071d3847"));
    mist(300, 279, 185, 68, "#071b3049");
    mist(745, 339, 195, 126, "#0d213864");
    mist(538, 162, 124, 104, "#19344a49");
    mist(448, 273, 109, 58, "#ffdfa847");
    mist(450, 357, 93, 51, "#ff7c284b");
    mist(185, 357, 94, 59, "#e776372f");
    for (const [left, base] of [
      [153, 372],
      [205, 361],
      [289, 335],
      [385, 326],
      [515, 326],
    ])
      mist(left, base, 31, 21, "#ffa54332");
    for (let across = 325; across < 483; across += 1.2) {
      const light = Math.max(0, sin(((across - 325) * PI) / 158));
      stroke(across, 302, across + 90, 210, `rgba(255,239,189,${light * 0.081})`, 1.8);
    }
    for (let fleck = 0; fleck < 110000; fleck++)
      patch(
        50 + rand(966),
        30 + rand(462),
        rand(2.7),
        rand(0.86),
        pick(["#ffe3a327", "#09162b30", "#f8d19518", "#11172726"]),
        rand(2.8),
      );
    brush.restore();
    brush = screen.getContext("2d");
    brush.scale(2, 2);
    brush.lineCap = brush.lineJoin = "round";
    function carriage() {
      const held = seed;
      for (const center of [223, 442, 661])
        local(center, 417, 1, () => {
          if (center !== 442) {
            const orchard = center === 223;
            const body = orchard
              ? "M-117 0H110V19Q37 30 -28 43L-78 49Q-109 45 -117 0Z"
              : "M-108 0H119L96 60L64 44L56 28L-108 18Z";

            path(body, orchard ? "#35473f" : "#493739");
            brush.save();
            brush.clip(new Path2D(body));
            if (orchard) {
              for (let slat = -110; slat < 108; slat += 7) {
                stroke(slat, 0, slat + 6, 51, "#121f2a", 2);
                stroke(slat + 1, 13, slat + 7, 52, "#b4bc8664", 1);
              }
              for (const level of [22, 34, 45]) {
                const rim = `M-122 ${level - 6}Q-83 ${level + 12} 113 ${level - 26}`;
                pipe(rim, 4);
              }
            } else {
              for (let inlet = -97; inlet < 82; inlet += 19) {
                path(`M${inlet} 0l7 30h10l-6 -30Z`, "#25222a");
                stroke(inlet, 2, inlet + 7, 31, "#bc8354", 1.3);
              }
              pipe("M-86 9L47 16Q64 17 71 29L107 53", 6);
              pipe("M-86 0L56 7Q72 7 78 21L114 48", 4);
            }
            brush.restore();
            if (orchard) {
              for (const [across, length] of [
                [-88, 55],
                [-76, 42],
                [-61, 63],
                [-32, 39],
                [7, 29],
                [16, 23],
                [73, 24],
              ]) {
                for (let strand = 0; strand < 8; strand++) {
                  const size = length * (0.3 + rand(0.78)),
                    start = across + rand(21) - 10;
                  for (let along = 0; along < size; along += 1.9) {
                    const side = start + 3 * sin(along * 0.2 + strand) + along * 0.1;
                    patch(
                      side,
                      along,
                      1.4 + rand(2),
                      1.2,
                      pick(["#182c2c", "#435539", "#71804a", "#6a7435"]),
                      sin(along),
                    );
                    if (strand % 3 === 0 && along > size * 0.58)
                      patch(side + 2, along, 1.2, 1.75, pick(["#916579", "#d5948b", "#f3c2aa"]));
                  }
                }
              }
            } else {
              path("M82 2L91 28L97 39L107 23L121 0Z", "#60483a");
              for (let top = 6; top < 33; top += 7) patch(96, top, 1.6, 1.6, gold);
            }
            return;
          }
          const curve = "M-112 0H112V57L99 63Q83 26 53 38Q0 48 -53 38Q-83 26 -99 63L-112 57Z";
          path(curve, "#111823", 6);
          path(curve, wash(0, 62, "#402c2c", "#753c35", "#3d262a", "#15242c"));
          brush.save();
          brush.clip(new Path2D(curve));
          for (let rib = -110; rib < 110; rib += 11) {
            stroke(rib, 0, rib, 65, "#1c1a264a", 1.7);
            for (let mark = 0; mark < 24; mark++)
              patch(
                rib + rand(11),
                rand(47),
                rand(3.5),
                0.4,
                pick(["#210e1959", "#de976b31"]),
                -0.24,
              );
          }
          path("M-112 12Q0 24 112 12V-3H-112Z", "#11152882");
          brush.restore();
          for (const side of [-1, 1]) {
            brush.save();
            brush.scale(side, 1);
            const trim = "M0 37Q33 36 58 31Q86 25 103 56L108 58";
            pipe(trim, 5);
            path("M13 28Q23 13 42 22Q58 28 74 16Q62 29 36 26Q22 23 13 28Z", "#be804e");
            path("M20 26Q26 16 34 18L42 20M47 22Q57 17 63 18", "#e3b46c", 1);
            for (let bolt = 0; bolt < 6; bolt++) patch(13 + bolt * 15, 12, 1.25, 1.25, gold);
            path("M91 7L105 52L111 54V7Z", "#704d3b");
            stroke(90, 6, 104, 50, "#d7a266", 1.25);
            brush.restore();
          }
          path("M-16 6L-13 30Q-12 37 0 45Q12 37 13 30L16 6Z", "#151e29", 4);
          path(
            "M-16 6L-13 30Q-12 37 0 45Q12 37 13 30L16 6Z",
            metal(-16, 16, "#153231", "#36645a", "#1c3436"),
          );
          path("M-12 10L-10 29Q-7 36 0 41Q8 35 10 29L12 10Z", gold, 1.35);
          path(
            "M0 13Q-6 19 0 26Q6 19 0 13 M0 28Q-6 17 -9 22Q-8 27 -4 24L0 30L4 24Q8 27 9 22Q6 17 0 28 M-4 28H4L0 36Z",
            gold,
          );
          stroke(-4, 28, 4, 28, "#ffe2a7", 1.3);
        });
      pipe("M103 418H777", 12, true);
      pipe("M112 424H769", 4);
      for (const [left, width, rise] of [
        [106, 78, 32],
        [247, 45, 16],
        [300, 61, 25],
        [474, 63, 14],
        [532, 67, 32],
        [720, 48, 16],
      ])
        ivyBank(left, 419, width, rise, true);
      seed = held;
    }
    carriage();
    function rail(start, base, bays) {
      const width = 24;
      for (let bay = 0; bay < bays; bay++)
        local(start + width * bay, base, 1, () => {
          const pull = rake(brush, wear);
          pull(0, 1, 0, -18, bay % 2 ? 2.7 : 4, "#303539");
          pipe("M1 1Q5 -20 22 -5L23 1", 2.3);
          pull(12, 0, 12, -13, 2, "#41413c");
          pipe("M-1 -15H25", 3, true);
          if (bay % 2 === 0) pull(-2, -18, 3, -19, 3, "#b59667");
        });
    }
    rail(104, 303, 5);
    rail(313, 303, 5);
    rail(460, 303, 4);
    rail(110, 417, 4);
    rail(277, 417, 4);
    rail(445, 417, 5);
    rail(700, 417, 3);
    for (const [left, base, size] of [
      [135, 302, 19],
      [296, 304, 13],
      [424, 301, 10],
      [171, 416, 15],
      [532, 416, 13],
    ])
      ivyBank(left, base, 34, size, true);
    for (const [left, base] of [
      [107, 300],
      [554, 301],
      [114, 412],
      [773, 417],
    ])
      local(left, base, 1, () => {
        stroke(0, 0, 0, -35, iron, 3.7);
        stroke(-1, -1, -1, -34, gold, 1);
        path("M-6 -36L-8 -48 0 -55 8 -48 6 -36Z", iron);
        path("M-4 -38L-5 -47H5L4 -38Z", "#ffd580");
        stroke(0, -38, 0, -47, "#703526", 1);
        mist(0, -43, 26, 29, "#ffaf4269");
      });
    pipe("M570 285L705 400", 2.6);
    for (let index = 0; index < 9; index++)
      stroke(570 + index * 16.5, 285 + index * 14, 570 + index * 16.5, 302 + index * 14, iron, 1.7);
    brush.save();
    brush.globalCompositeOperation = "destination-out";
    path("M272 410L279 380H586L592 410C580 481 285 481 272 410Z", "#000");
    brush.restore();
    const lip = "M272 410C285 480 580 480 592 410";
    path(lip + "L586 431C547 501 315 501 278 431Z", "#28403c");
    const plank = rake(brush, wear);
    for (const drop of [16, 0]) {
      brush.save();
      brush.translate(0, drop);
      pipe(lip, drop ? 4 : 7, true);
      brush.restore();
    }
    for (let index = 0; index <= 22; index++) {
      const part = index / 22,
        back = 1 - part;
      const left =
          272 * back ** 3 + 855 * back * back * part + 1740 * part * part * back + 592 * part ** 3,
        base = 410 + 210 * part * back;
      plank(left, base + 1, left + 0.5, base + 17, 4, "#362e2c");
      plank(left - 1, base + 4, left - 0.7, base + 12, 1.6, "#a4865f");
      patch(left, base + 6, 1.3, 1.3, "#eac389");
      if (index > 7 && index < 15) continue;
      plank(left, base + 1, left - 0.5, base - 15, 3, "#383438");
      patch(left, base - 14, 1.65, 1.65, gold);
    }
    for (const side of [-1, 1]) {
      brush.save();
      brush.translate(432, 0);
      brush.scale(side, 1);
      pipe("M160 396Q153 425 83 442L83 456", 3.8, true);
      ivyBank(95, 448, 42, 18, true);
      ivyBank(130, 435, 26, 14);
      brush.restore();
    }
    local(432, 461, 0.82, () => {
      path("M-16 0H16L13 21Q10 29 0 33Q-10 29 -13 21Z", iron, 5);
      path("M-16 0H16L13 21Q10 29 0 33Q-10 29 -13 21Z", "#245050");
      path("M-14 2H14L11 20Q8 27 0 31Q-8 27 -11 20Z", gold, 1.5);
      path(
        "M0 5Q-6 11 0 18Q6 11 0 5 M0 20Q-6 9 -9 14Q-8 19 -4 16L0 22L4 16Q8 19 9 14Q6 9 0 20 M-4 20H4L0 28Z",
        gold,
      );
    });
  }
  brush = landBrush;
  const moss = winter
    ? ["#dce6e7", "#b9cbd9", "#617a8a"]
    : ["#465333", "#637442", "#88934a", "#bba65e"];
  function bank(left, base, width, height) {
    mist(left, base, width * 1.6, height * 2, "#1f2232da");
    for (let clump = 0; clump < 62; clump++) {
      const angle = rand(2 * PI),
        across = left + cos(angle) * width,
        level = base + sin(angle) * height;
      scatter(across, level, 14, 6, ["#253732", "#443d2e", "#24393d"], 24, 6);
      scatter(across, level - 5, 13, 6, moss, 21, 4, -0.7);
      if (!winter && rand() < 0.3)
        scatter(across, level - 7, 7, 7, ["#eddbb5", "#dda674", "#bb6055"], 7, 2);
    }
  }
  if (winter) {
    const frost = ["#abc0d0", "#eef0e9", "#e5e6e5", "#cfdfed"];
    function drift(left, base, radius) {
      mist(left + 19, base + 5, radius * 1.7, radius * 0.34, "#293b61bf");
      scatter(
        left,
        base,
        radius,
        radius * 0.16,
        ["#5d758d", "#768399", "#b3bdca"],
        102,
        radius * 0.14,
        -0.1,
      );
      scatter(
        left - 6,
        base - radius * 0.08,
        radius,
        radius * 0.11,
        frost,
        154,
        radius * 0.13,
        -0.2,
      );
    }
    brush.save();
    if (reach === 3) brush.translate(mereBerth + 164, 269);
    for (const [left, base, radius] of [
      [373, 757, 296],
      [500, 789, 149],
      [48, 698, 98],
      ...(reach === 3 ? [] : [[823, 945, 124]]),
    ]) {
      mist(left + 50, base + 15, radius * 1.22, 80, "#263855c4");
      for (let row = 0; row < 4; row++)
        for (let index = 0; index < radius / 23; index++) {
          const across = left + rand(radius * 2) - radius,
            level = base + row * 22 + rand(12);
          if (reach !== 3 && across > 28 && across < 362) continue;
          if (across > 65 && across < 270 && level < 735) continue;
          tree(across, level, 49 + rand(73) + row * 7);
          drift(across, level, 10 + rand(19));
        }
    }
    function sledRoad(curve) {
      const trace = document.createElementNS("http://www.w3.org/2000/svg", "path");
      trace.setAttribute("d", curve);
      const length = trace.getTotalLength();
      path(curve, "#6b7a8a40", 38);
      for (let at = 0; at < length; at += 1.6) {
        const point = trace.getPointAtLength(at),
          next = trace.getPointAtLength(at + 1);
        const tilt = Math.atan2(next.y - point.y, next.x - point.x);
        local(point.x, point.y, 1, () => {
          brush.rotate(tilt);
          scatter(0, 0, 6, 26, ["#a7afba66", "#e0d9cc80", "#67768650", "#dddcd870"], 14, 6);
          for (const side of [-1, 1]) {
            patch(0, side * 11 + rand(2), rand(6), 1.4, "#43516a78");
            patch(0, side * 13 + rand(2), rand(6), 0.8, "#f0efea96");
            if (rand() < 0.13) scatter(0, side * 24, 12, 3, frost, 15, 4);
          }
        });
      }
    }
    if (reach !== 3) {
      sledRoad("M802 585Q435 515 338 606C268 676 327 764 190 777");
      sledRoad("M866 536C495 530 531 683 213 666");
      sledRoad("M866 528C740 622 846 808 503 809");
    }
    brush.restore();
    function lamp(left, base) {
      mist(left, base, 56, 52, "#ed7e23a0");
      mist(left, base, 18, 22, "#ffd187da");
      patch(left, base, 4, 7, "#613729");
      patch(left, base, 3, 5, "#fff3b6");
    }
    function winterVillage() {
      local(171, 664, 1, () => {
        mist(8, 2, 174, 47, "#172336ef");
        path("M-83 0L-62 -101L60 -119L85 -1Z", wash(-114, 0, "#6d7787", "#344252", "#1d2733"));
        path("M-40 0V-50A40 40 0 0 1 40 -50V0Z", wash(-90, 0, "#080d18", "#1a1721", "#995330"));
        for (let row = 0; row < 3; row++)
          for (let joint = 0; joint < 13; joint++) {
            const angle = ((joint + 0.5) * PI) / 13;
            local(-(46 + row * 10) * cos(angle), -49 - (46 + row * 10) * sin(angle), 1, () => {
              brush.rotate(angle - PI / 2);
              const half = 5 + row * 1.2;
              brush.fillStyle = pick(["#4c5058", "#686974", "#736863", "#465568"]);
              brush.fillRect(-half, -5, half * 2, 9);
              stroke(-half, -4, half, -4, "#b4b7bc", 1.2);
            });
          }
        for (const side of [-1, 1]) {
          for (let row = 0; row < 7; row++) {
            const base = -row * 7;
            stroke(44 * side, base, 71 * side, base, pick(["#776f65", "#46424a", "#515464"]), 6);
            stroke(44 * side, base - 2, 71 * side, base - 2, "#9a9591", 1);
          }
          lamp(side * 35, -43);
          drift(side * 80, 1, 27);
        }
        drift(0, -111, 73);
        for (let tie = 0; tie < 13; tie++) {
          const x = -19 + tie * 6,
            y = -14 + tie * 1.6;
          strut(brush, x + 1, y - 2, x - 9, y + 12, tie % 3 ? 5 : 6, "oak");
        }
        for (const rail of [-14, -6]) strut(brush, -24, rail, 57, rail + 21.5, 4);
      });
      for (let cluster = 0; cluster < 14; cluster++)
        drift(240 + rand(375), 954 + rand(48), 20 + rand(47));
      local(425, 809, 1, () => {
        mist(35, 6, 176, 55, "#15273ce3");
        path("M-79 2V-68L-20 -135L42 -70V5Z", wash(-110, 4, "#77483a", "#412527", "#211b23"));
        for (let across = -72; across <= 34; across += 7)
          stroke(across, -63, across, 2, pick(["#a06547", "#704138", "#271d23"]), 2);
        path("M-20 -135L50 -148L117 -85L42 -68Z", wash(-150, -68, "#fff9eb", "#a6bed3", "#c4ccdb"));
        path("M42 -68L117 -85V-13L42 5Z", "#2a2227");
        for (let level = -66; level < 4; level += 7)
          stroke(43, level, 114, level - 17, "#4f3835", 2);
        for (const side of [-1, 1]) {
          stroke(-20, -135, -20 + side * 69, -64, "#251d27", 11);
          stroke(-20, -139, -20 + side * 69, -68, "#f3f3ed", 7);
          for (let step = 0; step < 73; step++)
            patch(-20 + side * step, -141 + step, rand(6), rand(4), "#e9e8e3");
        }
        for (let step = 0; step < 79; step++)
          patch(42 + step, -73 - step * 0.2, 4, rand(6), "#e2e7e9");
        for (let level = 0; level < 12; level++)
          stroke(
            51,
            -161 + level * 5,
            69,
            -161 + level * 5,
            pick(["#613936", "#774537", "#4e3032"]),
            4.7,
          );
        for (let row = 0; row < 7; row++)
          for (let col = 0; col < 10; col++) {
            const across = -17 + row * 8 + col * 6,
              level = -133 + row * 8 - col * 1.3;
            patch(
              across,
              level,
              rand(8),
              rand(3),
              pick(["#73889c66", "#ecf4f8a8", "#ffffff90"]),
              -0.25,
            );
          }
        for (let mark = 0; mark < 170; mark++) {
          const across = 46 + rand(64),
            level = -59 + rand(54) - 0.21 * (across - 46);
          patch(
            across,
            level,
            rand(7),
            rand(0.8),
            pick(["#835a47aa", "#b8947299", "#150e1caa"]),
            -0.24,
          );
        }
        stroke(48, -164, 73, -164, "#28212b", 7);
        stroke(48, -168, 73, -168, "#e5ebee", 3);
        for (const across of [-56, -25, 6]) {
          mist(across, -42, 34, 45, "#ef863eb5");
          for (let pane = 0; pane < 3; pane++)
            stroke(
              across - 7 + pane * 7,
              -55,
              across - 7 + pane * 7,
              -30,
              pick(["#efad5d", "#ffd882", "#ffdfab"]),
              5,
            );
          stroke(across - 11, -42, across + 11, -42, "#553233", 2);
        }
        for (let level = 0; level < 5; level++)
          for (let log = 0; log < 9 - level; log++) {
            const across = -96 + log * 10 + level * 5,
              base = -level * 8;
            patch(across, base, 6, 6, "#271f22");
            patch(across, base, 3 + rand(2), 3 + rand(2), pick(["#945d3d", "#ac734d", "#d5a46f"]));
            patch(across, base, rand(2), 1, "#573022");
          }
        for (const across of [48, 75]) {
          patch(across, -12, 14, 23, wash(-35, 12, "#542b20", "#d97a3e", "#72351b", "#341f22"));
          for (const level of [-23, -3])
            stroke(across - 12, level, across + 12, level, "#341c1c", 3);
        }
        lamp(38, -54);
        drift(-81, 11, 48);
        drift(-17, 14, 26);
      });
    }
    if (reach !== 3) winterVillage();
  } else if (reach !== 2) {
    brush.save();
    if (reach === 4) brush.translate(-461, 30);
    bank(852, 863, 112, 55);
    local(840, 847, 1, () => {
      for (let row = 0; row < 4; row++)
        for (let rock = 0; rock < 10; rock++) {
          const across = rock * 18 - 77 + rand(12),
            base = row * 18 - 28 + rand(9);
          const rise = rand(23) + 14 + (row === 0 ? Math.max(0, 40 - Math.abs(across) * 0.57) : 0);
          local(across, base, 1, () => {
            path(
              `M-17 2L-11 -${rise}l17 -6 9 7L21 1Z`,
              wash(-rise, 2, "#675552", "#3c3439", "#201f27"),
            );
            path(`M-11 -${rise}l17 -6 9 7 -19 4Z`, pick(["#bc9976", "#a48671", "#908577"]));
            for (let vein = 0; vein < 26; vein++) {
              const depth = rand(rise);
              patch(
                rand(23) - 11,
                2 - depth,
                rand(6) + 1,
                0.4 + rand(1.1),
                pick(["#1b1e278e", "#cda48b57", "#b66238ab", "#d7ae6b8c"]),
                -0.35,
              );
            }
            scatter(-1, -rise - 2, 12, 4, moss, 16, 3);
          });
        }
    });
    local(0, 0, 1, () => {
      brush.save();
      facePit(brush, reach);
      // The short buttress carries the winding drum above the pit wall.
      strut(brush, 786, 871, 856, 735, 18, "oak");
      strut(brush, 855, 734, 888, 863, 19, "oak");
      strut(brush, 794, 864, 876, 801, 9, "oak");
      strut(brush, 813, 813, 877, 807, 11, "oak");
      strut(brush, 821, 810, 844, 854, 8);
      strut(brush, 772, 786, 923, 742, 16, "oak");
      strut(brush, 775, 784, 852, 732, 4);
      strut(brush, 798, 781, 852, 734, 3);
      strut(brush, 852, 734, 918, 742, 5);
      for (const [x, y] of [
        [784, 784],
        [818, 810],
        [875, 808],
        [849, 766],
        [889, 754],
      ]) {
        strut(brush, x - 3, y - 9, x + 3, y + 9, 7);
      }
      bearing(brush, 856, 740, 12, 0, 6);
      brush.restore();
      for (let stone = 0; stone < 460; stone++) {
        const level = 862 + stone * 0.09,
          across = 851 + (rand(2) - 1) * (38 + (level - 862) * 1.4),
          size = 2 + rand(7);
        patch(across, level, size, size * 0.73, "#2b252b");
        patch(
          across - 1,
          level - 2,
          size * 0.88,
          size * 0.42,
          pick(["#734334", "#58423b", "#8d5041", "#825338"]),
          -0.26,
        );
        patch(
          across - 3,
          level - 4,
          size * 0.62,
          1,
          pick(["#ab765c", "#cc955c", "#74696b"]),
          -0.23,
        );
      }
    });
    brush.restore();
    pressYard();
  }
  if (!winter) {
    if (reach !== 2 && reach !== 4)
      for (const [left, base] of [
        [1130, 876],
        [1174, 470],
        [1340, 848],
        [1157, 960],
        [1120, 510],
        [1256, 725],
      ])
        local(left, base - 374, 0.72, () => lilies(0, 520, 77));
    local(-81, 931, 0.48, () => willow(0, 0, 1));
    local(1976, 987, 0.48, () => willow(0, 0, -1));
  } else for (let index = 0; index < 21; index++) tree(rand(110), 770 + rand(282), 86 + rand(141));
  if (winter && reach !== 3)
    for (let index = 0; index < 110; index++)
      tree(rand(1990), 1100 + rand(145), 55 + rand(90), index % 9 === 0);
  else if (!reach) nearGarden();

  if (reach)
    paintReach(reach, {
      brush,
      isolated(detail) {
        const previous = seed;
        detail();
        seed = previous;
      },
      masonry,
      spire,
      column,
      ivy,
      orchardTree,
      rand,
      pick,
      stroke,
      path,
      patch,
      local,
      wash,
      mist,
      scatter,
      spray,
      tree,
      lane,
    });
  mist(120, 1011, 920, 263, "#08212bae");
  mist(1920, 979, 734, 278, "#071c27bb");
  if (winter) {
    if (ridge) {
      paintShelf(brush, 1);
      brush.restore();
    }
    return canvas;
  }
  if (reach) return canvas;
  const pass = document.createElement("canvas");
  pass.width = 2600;
  pass.height = 1080;
  brush = pass.getContext("2d");
  brush.lineJoin = brush.lineCap = "round";
  brush.fillStyle = wash(0, 838, "#65819b", "#bacbd1", "#f7dfcc", "#f6ebe0", "#7e9aa5");
  brush.fillRect(0, 0, 2600, 1080);
  mist(1960, 249, 873, 322, "#fff3dce3");
  for (let cloud = 0; cloud < 110; cloud++) {
    const left = rand(2700),
      level = rand(236) + 35 * cos(left * 0.006),
      length = rand(181) + 48;
    mist(left, level, length * 1.5, 40, "#5169842f");
    for (let wisp = 0; wisp < 13; wisp++) {
      const along = rand(length),
        base = level + sin(along * 0.03) * 9 + rand(14);
      scatter(
        left + along,
        base,
        33 + rand(71),
        2 + rand(13),
        ["#ffe7d628", "#fff5e626", "#c7c0c529"],
        46,
        10,
        -0.04,
      );
    }
  }
  for (let band = 0; band < 4; band++) {
    const tone = ["#a4aebd", "#798c9e", "#4c717c", "#2c4d54"][band];
    const tundra = ["#efe2d4", "#b4babc", "#889ca0", "#547977"][band];
    const valley = (left) =>
      272 +
      band * 121 +
      103 * sin(left * 0.0043 + band * 2.4) +
      42 * sin(left * 0.011 + band) +
      18 * cos(left * 0.021) +
      9 * sin(left * 0.063 + band) +
      3 * sin(left * 0.17);
    if (band < 2) {
      const ridge = new Path2D();
      ridge.moveTo(-8, 1080);
      for (let left = -8; left < 2610; left += 1.6) ridge.lineTo(left, valley(left) + rand(3));
      ridge.lineTo(2610, 1080);
      ridge.closePath();
      brush.save();
      brush.clip(ridge);
      brush.fillStyle = wash(98, 565, band ? "#596c82" : "#78899e", tone, "#a2afb5");
      brush.fillRect(0, 0, 2600, 1080);
      for (let crest = -80; crest < 2710; crest += 14 + rand(36)) {
        const high = valley(crest) - 6,
          side = valley(crest + 28) > high + 5 ? 1 : -1;
        const reach = 48 + rand(98),
          fall = 84 + rand(167),
          lit = side < 0;
        const light = lit
          ? ["#ece1d5a3", "#f3d8c580", "#c4c3c78c"]
          : ["#65779196", "#56688379", "#708698a4"];
        const fork = rand(53) + 17;
        for (let step = 0; step < fall; step += 2.7) {
          const part = step / fall,
            wide = 3 + fork * part + 7 * sin(part * 11 + crest);
          const start =
            crest + side * (reach * part + 13 * sin(part * 7) + 6 * sin(part * 18 + crest));
          const along = high + step;
          for (let flake = 0; flake < 7; flake++) {
            const shift = rand(Math.abs(wide));
            patch(
              start + side * shift,
              along + rand(11),
              3 + rand(11),
              1 + rand(3),
              pick(light),
              side * (0.52 + rand(0.49)),
            );
          }
          if (lit && step < fall * 0.44 && rand() < 0.83)
            scatter(start, along, 7, 5, ["#f4ebdeac", "#fff5e894", "#ebd2bb85"], 9, 4, -0.8);
          if (rand() < 0.46)
            scatter(start - side * 9, along + 7, 16, 6, ["#45587748", "#6c829a68"], 12, 6, 0.54);
        }
      }
      brush.fillStyle = wash(101, 440, "#dce0dd11", "#c6d0db48", "#c0cad39b");
      brush.fillRect(0, 0, 2600, 1080);
      brush.restore();
    } else {
      for (let left = -5; left < 2610; left += 1.6) {
        const base = valley(left) + rand(4);
        stroke(left, base, left, 1080, tone, 2.5);
        const rise = 3 + rand(band === 2 ? 11 : 23);
        stroke(left, base + 2, left, base - rise, tone, 1.5);
        scatter(
          left,
          base - rise * 0.36,
          1 + rise * 0.14,
          rise * 0.48,
          [tone, tone, tundra],
          14,
          2.1,
        );
      }
    }
    for (let mark = 0; mark < 1900; mark++) {
      const left = rand(2600),
        level = valley(left) + rand(227);
      scatter(
        left,
        level,
        6 + rand(31),
        3 + rand(11),
        [tone + "4c", tundra + "3a", "#d0cdb120"],
        12,
        4.6,
      );
    }
    for (let shelf = 0; shelf < 12; shelf++)
      mist(rand(2600), 310 + band * 113 + rand(146), 330 + rand(635), 41 + rand(91), "#f7ede170");
  }
  brush.fillStyle = wash(615, 1080, "#42646b00", "#365963", "#74949a", "#2b494e");
  brush.fillRect(0, 615, 2600, 465);
  for (let mark = 0; mark < 4500; mark++)
    patch(
      rand(2600),
      730 + rand(350),
      rand(23),
      rand(1.1),
      pick(["#bedfe033", "#f2e0c638", "#243d471f"]),
    );
  for (let index = 0; index < 118; index++) tree(rand(2600), 969 + rand(333), 62 + rand(156));
  mist(1290, 955, 1850, 339, "#749699a8");
  const ground = Array.from({ length: 5 }, (_, region) => {
    const strip = document.createElement("canvas");
    strip.width = 2880;
    strip.height = 810;
    brush = strip.getContext("2d");
    brush.scale(0.75, 0.75);
    paintCountry(region, { brush, rand, pick, patch, mist, spray, tree, orchardTree });
    return strip;
  });
  return [canvas, ship, pass, screen, bridge, ...ground];
}
