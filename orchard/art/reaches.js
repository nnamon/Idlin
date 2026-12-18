function paintReach(region, tools) {
  const { brush, rand, pick, stroke, path, patch, local, wash, mist, scatter, spray, tree } = tools;
  const { sin, cos, PI } = Math;
  const works = region === 2,
    mere = region === 3;
  const stone = ["#4c4745", "#996d54", "#b99871", "#efd7a6"];
  const rust = ["#232d34", "#5c4135", "#af6037", "#f3b977"];
  const depth = mere ? 158 : 228;
  const sky = mere
    ? ["#14192e", "#384560", "#8c9eac"]
    : works
      ? ["#495e6a", "#b4c1c3", "#efcfac"]
      : ["#447d9b", "#a1c9ce", "#f8e7cb"];
  brush.save();
  brush.fillStyle = wash(0, depth, ...sky);
  brush.fillRect(0, 0, 1920, depth);
  mist(1096, 97, 320, 125, mere ? "#c9eeff5e" : "#fff2d8ce");
  for (let band = 0; band < 3; band++) {
    const ridge = new Path2D();
    ridge.moveTo(0, depth);
    for (let across = 0; across <= 1930; across += 5) {
      const top =
        depth -
        53 +
        band * 16 +
        17 * sin(across * 0.016 + band) +
        8 * cos(across * 0.035) -
        Math.abs(1010 - across) * 0.053 +
        rand(5);
      ridge.lineTo(across, top);
    }
    ridge.lineTo(1930, depth);
    brush.fillStyle = mere ? "#21263d75" : works ? "#41526064" : "#53698450";
    brush.fill(ridge);
  }
  function field(left, base, width, height, colors) {
    mist(left, base, width * 1.4, height * 1.8, colors[0] + "c9");
    for (let tuft = 0; tuft < width * 2; tuft++) {
      const offset = rand(width * 2) - width,
        level = base + rand(height) * (1 - (offset / width) ** 2) + offset * 0.08;
      const high = rand(14) + 7;
      for (let stem = 0; stem < 9; stem++) {
        const foot = left + offset + rand(8),
          tip = foot + rand(12),
          top = level - rand(high);
        stroke(foot, level, tip, top, pick(colors), 1.2);
        if (stem === 0) patch(tip, top, 3, 1, colors[3], -1.2);
      }
    }
  }
  function furnace(left, base, size) {
    local(left, base, size, () => {
      path(
        "M-60 0 Q-21 -88 -41 -151 Q0 -159 41 -151 Q21 -88 60 0Z",
        wash(-151, 0, "#8e8580", "#665d5b", "#3b4245"),
      );
      path("M-60 0Q-21 -88 -41 -151L-21 -152Q-9 -77 -24 0Z", "#d7b18c9c");
      for (let seam = -143; seam < 0; seam += 10) {
        const span = 31 + 0.002 * (seam + 102) ** 2;
        path(`M${-span} ${seam}q${span} 7 ${span * 2} 0`, "#30283256", 1);
      }
      patch(0, -151, 42, 6, "#c5a78d");
      patch(0, -152, 40, 4, "#39343b");
      for (let mark = 0; mark < 260; mark++) {
        const left = rand(58) - 29,
          top = -rand(135);
        stroke(left, top, left + rand(2), top + rand(11), "#301d1f38", rand(2));
      }
    });
  }
  function pump(left, base, size) {
    local(left, base, size, () => {
      mist(0, 3, 150, 29, "#172432be");
      for (const side of [-1, 1]) {
        for (const wide of [11, 6, 1]) {
          path(
            `M${side * 66} 0L${side * 39} -143L${side * 28} -163L${side * 18} -144L${side * 22} 0`,
            wide === 11 ? rust[0] : wide === 6 ? rust[2] : rust[3],
            wide,
          );
        }
        for (let level = 0; level < 5; level++)
          path(
            `M${side * 21} ${-level * 28}l${side * (40 - level * 5)} -24l${side * (-40 + level * 5)} -3`,
            rust[1],
            4,
          );
      }
      path("M-51 -142L-53 -161L35 -170L58 -161L57 -146L30 -139Z", rust[0]);
      for (const offset of [-7, 0])
        path(
          `M-94 4Q-43 ${-59 + offset} -32 ${-161 + offset}M24 ${-165 + offset}Q51 ${-49 + offset} 107 -1`,
          "#272931",
          1.6,
        );
      for (const across of [-29, 23]) {
        patch(across, -164, 22, 22, rust[0]);
        patch(across, -164, 18, 18, rust[2]);
        patch(across, -164, 16, 16, "#334247");
        for (let spoke = 0; spoke < 9; spoke++)
          stroke(
            across,
            -164,
            across + cos(spoke * 0.698) * 18,
            -164 + sin(spoke * 0.698) * 18,
            rust[2],
            2,
          );
      }
      path("M-62 -112h122v27h-122Z", rust[1]);
      for (let pane = 0; pane < 11; pane++)
        path(`M${-58 + pane * 10.6} -109h8v15h-8Z`, pick(["#1a2c32", "#314a52", "#ae8261"]));
      stroke(-66, -114, 65, -114, "#c38a63", 3);
    });
  }
  function arcade(left, base, size, bays) {
    local(left, base, size, () => {
      for (let index = 0; index < bays; index++)
        local(index * 74, 0, 1, () => {
          if (size > 1 && (index === 4 || index === 5)) {
            const height = index === 4 ? 69 : 37;
            path(`M-14 0v-${height}l6 7 5 -11 10 8V0Z`, wash(-height, 0, stone[2], stone[0]));
            scatter(18, -3, 39, 12, stone, 65, 10);
            return;
          }
          path("M-9 0V-133H72V0H57V-60C57 -119 10 -119 10 -60V0Z", "#504345");
          const face = "M-14 0V-137H70V0H53V-63C53 -117 2 -117 2 -63V0Z";
          path(face, wash(-131, 0, stone[3], stone[2], stone[1], stone[0]));
          brush.save();
          brush.clip(new Path2D(face));
          for (let row = -133; row < 0; row += 7) {
            for (let start = -16 - rand(8); start < 70; ) {
              const width = 9 + rand(14);
              stroke(
                start,
                row,
                start + width - 1,
                row,
                pick(["#6a504338", "#efe5bc2b", "#70412b21", "#88634140"]),
                6.5,
              );
              start += width;
            }
          }
          for (let mark = 0; mark < 650; mark++)
            patch(
              rand(84) - 14,
              -rand(137),
              rand(2.5),
              rand(1.8),
              pick(["#362b3044", "#f4dfaf55"]),
            );
          brush.restore();
          for (let block = 0; block < 11; block++)
            stroke(-13, -block * 12, 1, -block * 12, "#463a3969", 1);
          for (let wedge = 0; wedge < 15; wedge++) {
            const block = new Path2D();
            for (const [radius, step] of [
              [0, 0],
              [1, 0],
              [1, 0.96],
              [0, 0.96],
            ]) {
              const angle = ((wedge + step) * PI) / 15;
              block.lineTo(
                27.5 + cos(angle) * (25.5 + radius * 8),
                -63 - sin(angle) * (40.5 + radius * (wedge === 7 ? 14 : 9)),
              );
            }
            brush.fillStyle =
              wedge === 7 ? "#f1d9a7" : pick(["#b88c6b", "#d7b889", "#dec49e", "#c5a781"]);
            brush.fill(block);
            brush.strokeStyle = "#62443788";
            brush.lineWidth = 0.6;
            brush.stroke(block);
          }
          for (const level of [-136, -118, -64]) {
            const end = level === -64 ? 3 : 70;
            stroke(-15, level + 3, end, level + 3, "#67483799", 3);
            stroke(-15, level, end, level, stone[3], 2.6);
          }
          for (let x = -14; x < 65; x += 6) {
            stroke(x, -132, x, -121, "#76533f67", 1);
            stroke(x + 1, -131, x + 1, -122, "#ffe8c4a0", 0.8);
          }
          if (size > 1 && index === 3) {
            path(
              "M70 -67L81 -87L85 -90L83 -99L92 -104L88 -108L97 -115L93 -118L96 -127L87 -129L87 -133L76 -133L75 -137H68Z",
              "#624e43",
            );
            path(
              "M66 -65L77 -87L81 -90L79 -99L88 -104L84 -108L93 -115L89 -118L92 -127L83 -129L83 -133H66Z",
              wash(-130, -70, "#ddbb8d", "#987053"),
            );
            for (const [y, end] of [
              [-128, 83],
              [-118, 89],
              [-110, 85],
              [-101, 81],
              [-92, 78],
            ])
              stroke(67, y, end, y, "#6749368c", 1);
            path("M74 -131L69 -119L72 -116L62 -107L64 -102L59 -96", "#503d32b5", 1.4);
          }
          if (size > 1 && index === 1) {
            path("M-19 -138V-158L-11 -157L-10 -165L-3 -162L4 -163L4 -151L10 -150V-138Z", "#785949");
            path("M-20 -138V-159H-12V-166L-5 -164L0 -165V-149H6V-138Z", "#cbab80");
            for (const y of [-155, -148, -142]) stroke(-19, y, -1, y, "#805f48", 0.9);
            tools.ivy(-14, -156, 69, 22);
          }
          if (size > 1) {
            const moss = ["#46432f", "#67603d", "#86804e", "#b7a560"];
            for (let x = -13; x < 59; x += 2 + rand(4)) {
              const reach = rand(1) ** 3;
              stroke(x, -136, x - 0.4, -135 + reach * 27, "#55413144", rand(4));
              if (reach > 0.18) scatter(x, -137, 6, reach * 4, moss, 14, 2.2);
            }
            if (index === 2 || index === 3) {
              const start = index === 2 ? -6 : 53;
              for (let trail = 0; trail < 10; trail++) {
                let x = start + rand(17);
                const end = -135 + rand(38);
                for (let y = -136; y < end; y += 1.6) {
                  x += rand(1.6) - 0.8;
                  patch(
                    x,
                    y,
                    rand(2.3),
                    1.3,
                    pick(["#313631", "#494832", "#625738", "#887238"]),
                    rand(2),
                  );
                }
              }
            }
          }
          if (rand() < 0.42 && (size < 1 || index === 0)) {
            const at = rand(47) - 3;
            spray(
              at,
              -137,
              13 + rand(19),
              5 + rand(9),
              ["#374035", "#596344", "#888652", "#bac386"],
              186,
              4,
              -0.16,
            );
            tools.ivy(at, -137, 16 + rand(56), 24);
          }
        });
    });
  }
  function castPipe(route, gauge, bounds) {
    for (const [width, color, lift] of [
      [1.2, "#1c2227", 0],
      [1, "#573a30", 0],
      [0.64, "#945237", -0.14],
      [0.28, "#486361", -0.27],
      [0.08, "#dfb57c", -0.38],
    ]) {
      local(0, gauge * lift, 1, () => path(route, color, width * gauge));
    }
    const tube = new Path2D(route);
    brush.save();
    brush.lineWidth = gauge * 0.97;
    const transform = brush.getTransform();
    for (let mark = 0; mark < bounds[2] * 14; mark++) {
      const across = bounds[0] + rand(bounds[2]),
        level = bounds[1] + rand(bounds[3]);
      const point = new DOMPoint(across, level).matrixTransform(transform);
      if (brush.isPointInStroke(tube, point.x, point.y))
        patch(
          across,
          level,
          rand(3),
          rand(1.9),
          pick(["#201d228f", "#cd875a90", "#a5b2976b", "#273932ad"]),
          rand(2),
        );
    }
    brush.restore();
  }
  function outfall() {
    const scale = ["#3f3532", "#765040", "#b06c3b", "#d19c66", "#e7c996"];
    mist(1480, 463, 105, 53, "#271e24b0");
    const pool =
      "M1439 456Q1447 444 1469 451L1473 458Q1497 461 1503 476L1522 474Q1554 473 1561 488L1558 497L1572 508Q1611 514 1595 530L1573 542L1541 531Q1556 515 1528 513L1508 501L1510 496L1476 483L1471 471Q1442 474 1439 456Z";
    mist(1533, 502, 109, 54, "#67371f9c");
    path(pool, "#704532", 8);
    path(pool, wash(455, 542, "#667c77", "#96724d", "#788880", "#425255"));
    const edge = new Path2D(pool);
    const transform = brush.getTransform();
    brush.lineWidth = 13;
    for (let mark = 0; mark < 2000; mark++) {
      const left = 1432 + rand(182),
        base = 443 + rand(107);
      const point = new DOMPoint(left, base).matrixTransform(transform);
      if (brush.isPointInStroke(edge, point.x, point.y))
        patch(left, base, rand(5), rand(2), pick(scale), -0.17);
      else if (brush.isPointInPath(edge, point.x, point.y))
        patch(left, base, rand(6), rand(1), pick(["#c5cfbc91", "#483e3279", "#a6b7a87a"]), -0.06);
    }
    path("M1547 533L1596 524L1608 533L1558 543Z", "#24282a");
    for (let bar = 0; bar < 10; bar++)
      stroke(1549 + bar * 5, 533 - bar, 1559 + bar * 5, 542 - bar, "#926849", 2.5);
    stroke(1558, 543, 1608, 533, "#bea076", 2);
    for (const [left, top] of [
      [1460, 471],
      [1589, 512],
      [1561, 548],
      [1490, 464],
    ])
      spray(left, top, 17, 6, ["#32382a", "#54603c", "#888249"], 79, 4, -0.15);
    castPipe("M1486 410Q1456 403 1456 431V444", 16, [1447, 398, 45, 53]);
    patch(1456, 444, 10, 4, "#b27852");
    patch(1456, 445, 8, 3, "#201f22");
    path("M1452 445Q1456 449 1451 457L1464 459Q1459 453 1460 445Z", "#b0c4beab");
    scatter(1458, 459, 12, 3, ["#d8ded1", "#7e958b", "#c1c3ac"], 45, 2);
    spray(1485, 407, 20, 10, ["#2c3934", "#685735", "#90814b"], 240, 5, -0.2);
  }
  function wheel(radius, broken) {
    for (const [width, ink] of [
      [12, "#1c2023"],
      [8, "#86452f"],
      [3, "#c38551"],
    ]) {
      brush.beginPath();
      brush.arc(0, 0, radius, broken ? 0.31 : 0, broken ? PI * 1.8 : PI * 2);
      brush.strokeStyle = ink;
      brush.lineWidth = (width * radius) / 64;
      brush.stroke();
    }
    for (let spoke = 0; spoke < 12; spoke++) {
      if (broken && (spoke === 0 || spoke === 11)) continue;
      const angle = (spoke * PI) / 6;
      const end = radius * cos(angle),
        level = radius * sin(angle);
      stroke(0, 0, end, level, "#2d2424", radius * 0.11);
      stroke(0, -1, end, level - 1, "#b56d41", radius * 0.053);
      patch(end, level, 1.6, 1.5, "#e5c897");
    }
    for (const [part, ink] of [
      [0.25, "#221e21"],
      [0.2, "#ac6439"],
      [0.135, "#45322a"],
      [0.08, "#dd9d64"],
    ])
      patch(0, 0, radius * part, radius * part, ink);
  }
  function recoveryYard() {
    const weeds = ["#172e2e", "#364836", "#667044", "#a09454", "#d1b66e"];
    function patina(shape, left, top, width, height) {
      brush.save();
      brush.clip(new Path2D(shape));
      for (let mark = 0; mark < (width * height) / 10; mark++) {
        const across = left + rand(width),
          level = top + rand(height);
        patch(
          across,
          level,
          rand(4),
          0.3 + rand(1.4),
          pick(["#16222c63", "#f6c59142", "#6035285a", "#b45d364d"]),
          mark % 5 ? -0.17 : 1.6,
        );
      }
      brush.restore();
    }
    function rib(shape, width) {
      path(shape, "#1b2025", width + 3);
      path(shape, "#70402f", width);
      local(-1, -1.5, 1, () => path(shape, "#ca8b58", width * 0.26));
    }
    function tank(left, base, radius, height) {
      local(left, base, 1, () => {
        const metal = brush.createLinearGradient(-radius, 0, radius, 0);
        ["#242730", "#385252", "#749086", "#51675c", "#30474a", "#27292c"].forEach((ink, index) => {
          metal.addColorStop(index / 5, ink);
        });
        const belly = `M${-radius} 0v-${height}c0 -${radius * 0.64} ${radius * 2} -${radius * 0.64} ${radius * 2} 0V0q-${radius} ${radius * 0.47} -${radius * 2} 0Z`;
        path(belly, metal);
        patina(belly, -radius, -height - radius * 0.5, radius * 2, height + radius);
        for (const level of [-height, -height * 0.6, -height * 0.24, 0]) {
          rib(`M${-radius} ${level}q${radius} ${radius * 0.46} ${radius * 2} 0`, 3.5);
          for (let mark = -0.9; mark < 1; mark += 0.22)
            patch(radius * mark, level + radius * 0.23 * (1 - mark * mark) - 1, 1.1, 1, "#d6ac74");
        }
        for (const seam of [-0.68, 0.34]) {
          const across = radius * seam;
          stroke(across, -height + 9, across, 4, "#18222a82", 2);
          for (let level = -height + 12; level < 2; level += 7)
            patch(across - 1, level, 1, 0.7, "#ccb987");
        }
        patch(0, -height - radius * 0.46, radius * 0.31, 4, "#2b2729");
        patch(-1, -height - radius * 0.46 - 2, radius * 0.29, 2.6, "#b3815a");
      });
    }
    for (const [left, base, width] of [
      [163, 749, 171],
      [847, 853, 128],
    ]) {
      mist(left, base, width * 1.3, 85, "#17222aee");
      scatter(
        left,
        base,
        width,
        50,
        ["#a7997a71", "#54473d8d", "#343235af", "#c5b18f69"],
        1650,
        7,
        -0.18,
      );
      patch(left - 15, base - 6, width * 0.7, 21, "#12182080", -0.08);
    }
    castPipe("M24 721V795Q24 843 96 856L192 870", 16, [0, 705, 207, 180]);
    tools.masonry(14, 728, 185, -16, 27);
    tank(44, 686, 51, 108);
    castPipe("M42 554V541Q42 525 60 525H95Q117 525 117 546V632", 11, [32, 515, 96, 128]);
    const shed = "M82 728V640L151 584L205 636V736L146 748Z";
    path(shed, wash(592, 741, "#c19064", "#92624c", "#4d342d", "#26272a"));
    brush.save();
    brush.clip(new Path2D(shed));
    for (let row = 0; row < 28; row++) {
      const level = 587 + row * 6;
      for (let across = 74 - rand(13); across < 208; ) {
        const span = 10 + rand(9);
        stroke(
          across,
          level,
          across + span - 1,
          level,
          pick(["#572f2d72", "#b478539c", "#e0a46568", "#4f3c3683"]),
          5,
        );
        across += span;
      }
    }
    brush.restore();
    patina(shed, 82, 583, 126, 166);
    const roof = "M44 640L105 579L156 577L105 653Z";
    path(roof, "#334144");
    for (let line = 0; line < 11; line++)
      stroke(45 + line * 5.7, 641 + line, 105 + line * 5, 579, "#8e8a72", 1.6);
    patina(roof, 44, 576, 114, 78);
    rib("M40 642L105 654L156 576L214 642", 6);
    path("M49 647L105 657V747L49 729Z", "#282a2a");
    for (const across of [57, 73, 89]) {
      const level = 663 + (across - 57) * 0.21;
      path(
        `M${across} ${level}l9 2v38l-9 -2Z`,
        wash(level, level + 39, "#785237", "#f1b573", "#654138"),
      );
      for (const shift of [9, 21, 32])
        stroke(across, level + shift, across + 10, level + shift + 2, "#241e21", 2);
    }
    path("M115 746V691A41 41 0 0 1 197 691V737Z", wash(648, 743, "#0d1920", "#382a28", "#171e23"));
    rib("M112 744V689A44 44 0 0 1 200 689V737", 5);
    for (let pane = 0; pane < 9; pane++) {
      const across = 132 + pane * 6,
        height = 20 + Math.min(pane, 8 - pane) * 4;
      stroke(across, 642, across, 642 - height, "#35282a", 5.8);
      stroke(
        across,
        640,
        across,
        644 - height,
        pick(["#c1894f", "#ffd591", "#795947", "#eeb06a"]),
        3.8,
      );
    }
    mist(156, 628, 43, 40, "#f48b395c");
    rib("M127 632H185M123 644H190", 3);
    tank(156, 744, 26, 39);
    castPipe("M23 694V733Q23 761 52 759L131 746", 10, [10, 685, 131, 86]);
    for (const [left, base] of [
      [24, 714],
      [59, 749],
      [103, 744],
      [208, 737],
      [87, 652],
    ]) {
      scatter(left, base, 26, 12, weeds, 106, 5);
      scatter(left - 6, base - 6, 15, 7, ["#c7b374", "#d7cb9d", "#b16a40"], 18, 2.3);
    }
    for (const [left, base, height] of [
      [894, 805, 86],
      [932, 808, 60],
      [966, 813, 32],
    ]) {
      patch(left, base, 16, 5, "#22262bd6");
      rib(`M${left - 9} ${base}l9 -${height} 8 ${height}`, 4);
      stroke(left - 10, base - 8, left + 9, base - 8, "#463331", 5);
    }
    rib("M978 792L872 695H845L819 746M960 801L855 707L835 747", 5);
    for (let rung = 0; rung < 10; rung++)
      stroke(962 - 10 * rung, 799 - 9 * rung, 977 - 10 * rung, 791 - 9 * rung, "#392d2b", 3);
    path("M891 699L923 727L952 713L906 676Z", "#1e292d");
    rib("M891 699L906 676L952 713", 3);
    for (let piece = 0; piece < 76; piece++) {
      const along = rand(31),
        across = rand(16);
      const left = 903 + along + across * 0.53,
        level = 698 + along * 0.79 - across * 0.83;
      local(left, level, 0.52 + rand(0.65), () => {
        path("M-5 0L-3 -6L3 -5L6 0L3 4L-3 3Z", pick(["#423b38", "#4f3731", "#655447", "#343436"]));
        path("M-5 0L-3 -6L3 -5L-2 -3Z", pick(["#cc8853", "#95826b", "#a96744"]));
      });
    }
    path("M891 699L923 727L917 744L880 713Z", wash(699, 743, "#bf8051", "#633c30", "#25272d"));
    path("M923 727L952 713L942 732L917 744Z", "#543a34");
    rib("M880 713L916 745L942 732M891 699L923 727L952 713", 3);
    for (const [left, base] of [
      [855, 701],
      [894, 726],
      [914, 743],
    ])
      local(left, base, 1, () => wheel(left === 855 ? 12 : 6, false));
    tools.masonry(769, 840, 940, -26, 31);
    const chute = "M772 764L900 741L936 763L925 811L805 832Z";
    path(chute, wash(749, 833, "#78523e", "#62372c", "#20232b"));
    path("M772 764L900 741L936 763L806 785Z", "#171c21");
    for (let rock = 0; rock < 420; rock++) {
      const offset = rand(105),
        level = 760 - offset * 0.16 + rand(19) - Math.sin(offset * 0.03) * rand(17);
      patch(
        799 + offset,
        level,
        rand(8),
        rand(5),
        pick(["#313538", "#4a3830", "#846050", "#504240", "#ab7144"]),
        -0.22,
      );
    }
    patina(chute, 770, 742, 169, 90);
    for (const beam of [
      "M775 766L806 785L935 763",
      "M806 785V859M920 767V843",
      "M804 821L921 802",
      "M813 817L855 777L884 805L919 770",
    ])
      rib(beam, 5);
    path("M827 821L887 811V841L827 850Z", "#1c1c21");
    rib("M827 846V819M887 836V809", 3);
    local(786, 779, 1, () => wheel(16, false));
    for (let rivet = 0; rivet < 9; rivet++) {
      patch(813 + rivet * 14, 789 - rivet * 2.4, 1.7, 1.7, "#362626");
      patch(812 + rivet * 14, 788 - rivet * 2.4, 0.9, 0.75, "#d9a574");
    }
    for (let rock = 0; rock < 296; rock++) {
      const down = rand(36),
        across = 853 + (rand(2) - 1) * (21 + down * 1.36),
        level = 843 + down - (across - 853) * 0.15;
      local(across, level, 0.28 + rand(1.15), () => {
        brush.rotate(rand(1.9) - 1);
        const edge = 1 + rand(5);
        path(`M-7 -2L-3 -6L${edge} -4L7 1L2 4L-6 3Z`, "#282429");
        path(
          `M-7 -2L-3 -6L${edge} -4L3 1L-6 2Z`,
          pick(["#884734", "#493e3d", "#905637", "#554740", "#765644"]),
        );
        path(`M-7 -2L-3 -6L${edge} -4L-3 -3Z`, pick(["#bf8e65", "#b97549", "#8f7863"]));
      });
    }
    for (const [left, base] of [
      [740, 823],
      [927, 849],
      [937, 812],
      [904, 885],
    ])
      scatter(left, base, 23, 13, weeds, 130, 5);
  }
  function windingHall() {
    const creeper = ["#182e2d", "#274038", "#485338", "#74733b", "#a0934b"];
    mist(1673, 968, 355, 82, "#111c27fa");
    local(1662, 965, 1, () => {
      const gable = "M-122 0V-119L-51 -178L-17 -149L-9 -151L6 -132L12 -137L26 -115V-3Z";
      const shed = "M26 -3V-115L63 -123L67 -116L91 -116L100 -126L184 -140V-24Z";
      for (const wall of [gable, shed]) {
        path(wall, wash(-172, 0, "#b2704b", "#693f35", "#302b2a"));
        brush.save();
        brush.clip(new Path2D(wall));
        for (let row = 0; row < 38; row++) {
          for (let start = -131 + (row % 2) * 6; start < 185; ) {
            const width = 8 + rand(7),
              level = -row * 5 - Math.max(0, start - 26) * 0.14;
            stroke(
              start,
              level,
              start + width - 1,
              level - (start > 26 ? width * 0.14 : 0),
              pick(["#c2895777", "#512e2599", "#391e2488", "#c0704e60", "#d0a27550"]),
              3.8,
            );
            start += width;
          }
        }
        if (wall === shed) path(wall, "#13273277");
        brush.restore();
      }
      path(
        "M-130 -116L-52 -185L105 -204L187 -140L100 -124L77 -142L54 -146L62 -122L25 -116L-51 -178Z",
        "#24353a",
      );
      for (let seam = 0; seam < 150; seam += 6) {
        const start = seam - 48,
          level = -183 - seam * 0.13;
        stroke(
          start,
          level,
          start + 76,
          level + 63,
          pick(["#6e7469", "#384448", "#4d6666", "#985e42"]),
          1.8,
        );
      }
      path("M-136 -115L-52 -185L18 -126M-52 -185L106 -205", "#302326", 8);
      path("M-136 -118L-52 -188L18 -129M-52 -188L106 -208", "#bc9867", 2);
      for (const across of [48, 88, 128, 168]) {
        local(across, -36 - (across - 48) * 0.14, 1, () => {
          path("M-14 0V-62Q0 -85 14 -62V0Z", "#171e23");
          path("M-15 1V-63Q0 -88 15 -63V1", "#ad7453", 3);
          for (const pane of [-9, 0, 9])
            for (let row = 0; row < 5; row++) {
              const base = -row * 12 - 7;
              if (rand() > 0.31)
                stroke(
                  pane,
                  base,
                  pane,
                  base - 9,
                  pick(["#657574", "#44585b", "#344047", "#7a6248"]),
                  7,
                );
            }
          stroke(-18, 2, 18, 0, "#957659", 4);
        });
      }
      path("M-110 -4V-77C-110 -156 9 -156 9 -77V-4Z", "#192128");
      path("M-111 -8V-77C-111 -157 10 -157 10 -77V-8", "#d19661", 5);
      for (let stone = 0; stone < 23; stone++) {
        const arc = (PI * stone) / 22;
        stroke(
          -51 + cos(arc) * 62,
          -77 - sin(arc) * 61,
          -51 + cos(arc) * 69,
          -77 - sin(arc) * 68,
          pick(["#8c6048", "#c59a6e", "#9b7658"]),
          6,
        );
      }
      local(-51, -62, 1, () => wheel(57, true));
      castPipe(
        "M-52 -62H-148Q-166 -62 -166 -44V-29Q-166 -13 -189 -13L-241 -4",
        18,
        [-246, -74, 202, 86],
      );
      for (const across of [-91, -101, -138]) stroke(across, -73, across, -51, "#322b2a", 5);
      for (const [across, top, span] of [
        [-118, -113, 36],
        [129, -148, 54],
        [49, -124, 23],
        [-6, -12, 51],
        [-176, -8, 42],
      ]) {
        spray(across, top, span, 12, creeper, 370, 7, -0.19);
        for (let vine = 0; vine < 10; vine++) {
          const root = across + rand(span * 1.4) - span * 0.7;
          const drop = rand(51);
          for (let step = 0; step < drop; step += 3)
            patch(root + sin(step * 0.29) * 2, top + step, rand(4) + 1, 2, pick(creeper), rand(2));
        }
      }
    });
    scatter(1548, 973, 180, 17, ["#41332b", "#76533e", "#3d4540", "#ad8761"], 430, 11);
  }
  function sunGardens() {
    const { spire, ivy, column, orchardTree } = tools;
    function terrace(start, base, end, level, height) {
      tools.masonry(start, base, end, level - base, height);
    }
    const laurel = ["#162c31", "#253d38", "#3d523e", "#737845", "#979655"];
    const blooms = ["#582c2b", "#8d3233", "#af402c", "#d16a43", "#ffe7bd"];
    function bed(left, base, span, depth, tilt) {
      mist(left, base, span * 1.3, depth * 1.9, "#1d3228ab");
      spray(left, base, span, depth, laurel, span * 9, 7, tilt);
      for (let bud = 0; bud < span * 0.34; bud++) {
        const across = rand(span * 1.8) - span * 0.9;
        const top = base + across * tilt - rand(depth);
        scatter(left + across, top, 6, 4, blooms, 7, 2.6);
      }
    }
    function stair({ x, y, run, rise, count, width, edge }) {
      for (let step = count; step >= 0; step--) {
        const across = x + run * step,
          level = y - rise * step;
        const span = width + rand(2) - step * 0.18;
        for (const [drop, ink, depth] of [
          [2, "#524638", 4],
          [0, "#988267", 4],
          [-1.7, "#e2ce9c", 1.5],
        ])
          stroke(
            across - span,
            level - span * edge + drop,
            across + span,
            level + span * edge + drop,
            ink,
            depth,
          );
        for (let chip = 0; chip < 13; chip++) {
          const delta = rand(span * 2) - span;
          patch(
            across + delta,
            level + delta * edge + rand(4) - 2,
            rand(4),
            1,
            pick(["#40392c6a", "#f7e4ac69"]),
            0.11,
          );
        }
      }
    }
    for (const [left, base, height] of [
      [1219, 322, 95],
      [1275, 333, 122],
      [1304, 338, 87],
      [1479, 329, 130],
      [1508, 316, 99],
      [1899, 376, 152],
      [1876, 368, 93],
    ]) {
      mist(left + 16, base, 52, 12, "#172827ac");
      spire(left, base, height, laurel);
      spray(left, base, 22, 8, laurel, 110, 5, -0.08);
    }
    terrace(1189, 341, 1340, 368, 27);
    terrace(1340, 368, 1504, 351, 25);
    bed(1284, 333, 89, 15, 0.14);
    bed(1474, 329, 49, 12, -0.1);
    terrace(1546, 460, 1670, 440, 27);
    terrace(1670, 440, 1918, 437, 29);
    bed(1642, 422, 70, 9, -0.14);
    bed(1870, 414, 69, 14, -0.05);
    terrace(1478, 506, 1568, 512, 17);
    terrace(1568, 512, 1619, 495, 15);
    for (const flight of sunFlights) stair(flight);
    bed(1518, 486, 33, 10, 0.09);
    bed(1459, 695, 52, 13, 0.29);
    for (const [left, base, height] of [
      [1876, 652, 123],
      [1841, 657, 91],
      [1902, 682, 175],
    ])
      spire(left, base, height, laurel);
    orchardTree(1920, 696, 0.81, -0.15);
    terrace(35, 573, 255, 560, 28);
    terrace(255, 560, 470, 549, 25);
    for (const [left, base, height] of [
      [26, 538, 112],
      [64, 544, 91],
      [299, 543, 88],
      [328, 541, 57],
    ])
      spire(left, base, height, laurel);
    bed(382, 529, 82, 10, -0.03);
    orchardTree(271, 584, 0.67, -0.27);
    orchardTree(91, 583, 0.91, 0.17);
    terrace(180, 849, 392, 807, 36);
    terrace(392, 807, 546, 811, 33);
    terrace(546, 811, 667, 836, 32);
    orchardTree(372, 789, 0.8, -0.11);
    orchardTree(500, 788, 0.56, 0.25);
    bed(309, 797, 67, 13, -0.18);
    bed(578, 792, 60, 11, 0.21);
    for (const [left, base, height] of [
      [213, 991, 177],
      [257, 973, 110],
      [470, 1049, 163],
      [495, 1063, 124],
    ])
      spire(left, base, height, laurel);
    for (const [left, base, rise] of [
      [1316, 888, 54],
      [1418, 893, 130],
      [1468, 943, 84],
      [1196, 970, 36],
      [1267, 1024, 136],
      [1375, 1028, 146],
    ]) {
      const diameter = base > 970 ? 42 : 34;
      for (let ripple = 0; ripple < rise * 3; ripple++) {
        const down = rand(rise * 0.69);
        patch(
          left + rand(diameter) - diameter * 0.5 + sin(down * 0.46) * 4,
          base + down,
          rand(9),
          1.4,
          pick(["#111e2b66", "#a8845649", "#dfc19c40"]),
          0.04,
        );
      }
      mist(left, base, 68, 13, "#152725c7");
      column(left, base, diameter, rise);
      scatter(left, base + 4, diameter, 5, ["#293b3e", "#55726b", "#b4c0a6"], 57, 4);
      if (rise > 110) ivy(left, base - rise - 2, 54, 34);
    }
    path("M1230 875L1405 866V886L1230 894Z", "#584939");
    path("M1230 875L1249 866L1419 860L1405 866Z", "#d2b886");
    for (let inset = 0; inset < 170; inset += 5)
      stroke(1234 + inset, 876 - inset * 0.05, 1234 + inset, 885 - inset * 0.05, pick(stone), 3);
    stroke(1232, 891, 1406, 882, "#b1a17a", 3);
    ivy(1261, 872, 71, 55);
    bed(1353, 863, 55, 8, -0.04);
    function landing(left, base, span) {
      local(left, base, 1, () => {
        const outline = `M${-span} 2L-26 -17L9 -23L${span - 8} -17L${span} 2L22 18L-19 21Z`;
        brush.save();
        brush.clip(new Path2D(outline));
        path(outline, "#846f56");
        for (let row = -24; row < 23; row += 9) {
          for (let start = -span - rand(24); start < span; ) {
            const length = 15 + rand(17);
            const level = row - start * 0.065;
            path(
              `M${start} ${level}l${length - 0.6} ${-length * 0.065}l4 8.3l${-length + 0.6} ${length * 0.065}Z`,
              pick(["#baa07b", "#ceb38b", "#d9bf97", "#c1ab88"]),
            );
            stroke(
              start + 4,
              level + 7.5,
              start + length,
              level + 7.5 - length * 0.065,
              "#f1d9af91",
              1,
            );
            start += length;
          }
        }
        scatter(0, 0, span, 27, ["#60493043", "#fff5d94d"], 430, 2.2);
        brush.restore();
        mist(-10, 0, span, 21, "#e2cca5bc");
        for (const [across, level] of [
          [-27, -14],
          [span - 8, -12],
          [span - 3, 4],
          [15, 18],
          [-19, 20],
        ]) {
          scatter(across, level, 14, 6, ["#8e825e", "#aa916d", "#dac290", "#a19971"], 55, 3.5);
          spray(across + 5, level, 7, 4, laurel, 15, 2, -0.2);
        }
      });
    }
    landing(1585, 370, 40);
    landing(1732, 491, 54);
    bed(1730, 408, 39, 6, 0.08);
    ivy(1696, 410, 27, 25);
    ivy(1884, 415, 25, 14);
    local(1842, 441, 1, () => {
      mist(8, 5, 75, 15, "#293026bd");
      path("M-34 -9V-39L-26 -44Q-8 -87 16 -52L28 -42V-10Z", "#635949");
      path(
        "M-33 -12V-41L-25 -46Q-6 -88 19 -48L19 -12Z",
        wash(-68, -12, "#e3ce9e", "#ad976e", "#6a614e"),
      );
      path("M-24 -18L-23 -42Q-6 -74 11 -42V-18Z", wash(-52, -18, "#342d2a", "#565440", "#34433a"));
      path("M-28 -20V-43Q-6 -81 15 -43L15 -21", "#edd4a1", 2.1);
      for (const across of [-31, 16]) {
        path(`M${across} -14v-30h6v30Z`, "#8e7658");
        stroke(across, -43, across, -17, "#dbc599", 2);
        stroke(across - 2, -44, across + 8, -44, "#c9ae80", 4);
      }
      for (let voussoir = 1; voussoir < 10; voussoir++) {
        const along = voussoir / 10;
        const left = -28 + 43 * along;
        const level = -43 - 76 * along * (1 - along);
        stroke(left, level, left + (along - 0.5) * 8, level - 5, "#765640", 1.1);
        stroke(left + 1, level, left + (along - 0.5) * 8 + 1, level - 4, "#fff0c27d", 0.8);
      }
      path("M-11 -66L-3 -67L-4 -57L-9 -57Z", "#d1b584");
      for (const across of [-30, 19]) {
        for (const level of [-40, -31, -25])
          stroke(across - 1, level, across + 5, level, "#43342f93", 1);
        scatter(across, -30, 3, 12, ["#49393488", "#fff3d168"], 50, 1.3);
      }
      scatter(-5, -37, 14, 16, ["#221e2049", "#c1b98c38"], 185, 1.5);
      ivy(15, -47, 21, 10);
      path(
        "M-16 -42Q-12 -48 -5 -44L4 -45L-4 -42Q-2 -38 -10 -32Q-14 -28 -9 -27Q2 -36 12 -19L7 -16H-9Q-25 -22 -13 -34Q-6 -42 -16 -40Z",
        wash(-46, -15, "#c6b680", "#749881", "#354f47", "#1c2b30"),
      );
      path("M-26 -36L-16 -43L-10 -42L-15 -40Z", "#e2c088");
      path("M-16 -42Q-12 -48 -7 -43M-13 -33Q-20 -25 -12 -21M-9 -26Q0 -35 9 -21", "#bbbd90", 1.35);
      path("M-8 -25Q-3 -20 8 -21M-6 -27Q-1 -23 5 -23M-2 -28L2 -25", "#8a9b78", 1.2);
      patch(-12, -43, 1.3, 1.1, "#292422");
      path(
        "M-49 -13L-30 -20H21L37 -13V-3L22 4H-33L-49 -4Z",
        wash(-14, 4, "#a29072", "#544d40", "#383c35"),
      );
      path("M-49 -14L-31 -21H21L38 -14L21 -6H-34Z", "#d4bf98");
      path("M-42 -14L-29 -19H19L30 -14L19 -9H-31Z", wash(-19, -9, "#1b353c", "#427370", "#8ca292"));
      path("M-49 -12L-34 -4H21L37 -12", "#c3af87", 1.4);
      for (const across of [-31, -16, 5, 18]) stroke(across, -9, across + 1, 2, "#4a4038aa", 1.1);
      for (let mark = 0; mark < 68; mark++)
        patch(
          rand(49) - 30,
          rand(7) - 18,
          rand(4),
          0.5,
          pick(["#243a388c", "#cbe6c888", "#fff7d477"]),
        );
      scatter(-24, -6, 16, 2, ["#928464", "#e0c892", "#817554"], 47, 1.6);
      scatter(15, -6, 9, 2, ["#93876b", "#6d704f", "#dac38a"], 36, 1.3);
      ivy(-38, -10, 15, 6);
      ivy(21, -10, 14, 8);
      for (let mark = 0; mark < 80; mark++)
        patch(rand(52) - 32, rand(6) - 5, rand(2), 0.7, pick(["#443b3366", "#dfbf8155"]));
      spray(29, 1, 16, 7, laurel, 100, 4, 0.06);
      spray(-48, 0, 12, 6, laurel, 98, 4, -0.18);
      scatter(-38, 1, 14, 4, blooms, 17, 1.8);
    });
  }
  // Benches cut into the rock catch the light along their upper edge.
  function quarry(left, base, width, height, courses) {
    local(left, base, 1, () => {
      const earth = ["#241f24", "#45312c", "#693e30", "#704b37", "#553932"];
      const ore = ["#bd6d41", "#ac714d", "#736258", "#d3975f", "#8d4931"];
      mist(0, 0, width * 1.36, height * 1.48, "#211e25c9");
      for (let row = 0; row < courses; row++) {
        const radius = width * (1 - row * 0.19);
        const depth = height * (1 - row * 0.17);
        const floor = row * 6;
        mist(0, floor, radius, depth, "#201d21dc");
        for (let i = 0; i < radius * 5; i++) {
          const theta = (i * 2 * PI) / (radius * 5);
          const cut = 1 + 0.05 * sin(5 * theta + row) + 0.03 * cos(11 * theta);
          const x = radius * cos(theta) * cut;
          const y = floor + depth * sin(theta) * cut;
          const face = 12 + rand(19) + 9 * cos(7 * theta);
          const shade = sin(theta) < 0 ? pick(earth) : pick(["#302b29", "#43322e", "#342d2e"]);
          patch(x, y + face * 0.4, face, 3 + rand(6), shade, 1.36 + rand(0.46));
          patch(x, y - 2, 3 + rand(10), 1 + rand(4), pick(ore), -0.14 + rand(0.24));
          if (rand() < 0.14) patch(x - 3, y - 5, rand(8), 1, "#ffcf9287", -0.18);
        }
      }
      for (let i = 0; i < width * 8; i++) {
        const x = rand(2) - 1;
        const y = depthAt(x);
        patch(width * x, y + rand(16), 2 + rand(9), 1 + rand(4), pick(earth), -0.18);
        if (rand() < 0.1) patch(width * x, y + rand(15), rand(6), 1, pick(ore), -0.21);
      }
      function depthAt(x) {
        return height * Math.sqrt(1 - x * x) * (0.94 + 0.06 * sin(15 * x));
      }
      mist(0, 20, width * 0.87, height * 0.92, "#827469bb");
      mist(-width * 0.22, -height * 0.18, width * 0.58, height * 0.78, "#cec2b87a");
    });
  }
  function haulYard() {
    const shale = ["#393836", "#636053", "#856954", "#b09a78", "#61584c"];
    const brake = ["#263630", "#545a33", "#8a793e", "#b9a65d"];
    function beam(curve, width) {
      path(curve, "#19272a", width + 2);
      path(curve, "#713f30", width);
      brush.save();
      brush.translate(-1, -1);
      path(curve, "#c48150", width * 0.27);
      brush.restore();
    }
    function pier(left, base, height, width) {
      local(left, base, 1, () => {
        mist(3, 1, width, 11, "#172124c4");
        path(
          `M0 0h${width}v${-height}h${-width}Z`,
          wash(-height, 0, "#a46644", "#53362d", "#243233"),
        );
        for (let row = 0; row < height; row += 5) {
          for (let start = 0; start < width; ) {
            const len = Math.min(width - start, 7 + rand(10));
            stroke(
              start,
              -row - 2,
              start + len - 1,
              -row - 2,
              pick(["#c8865988", "#a6503480", "#181e2488", "#5e392ea1"]),
              3.6,
            );
            start += len;
          }
        }
        path(`M${width} 0l12 -6v${-height}l-12 6Z`, "#322b2a");
        path(`M-3 ${-height}l13 -6h${width + 6}l-12 6Z`, "#c0aa83");
        stroke(-3, -height, width + 3, -height, "#544738", 4);
        stroke(-3, -height - 2, width + 3, -height - 2, "#dac09a", 1.5);
        for (let mark = 0; mark < width; mark++)
          patch(rand(width), -rand(height), rand(2), rand(4), "#15232433");
        spray(3, -2, 15, 6, brake, 60, 4);
      });
    }
    const track = slagTrails[0].points.slice(5).map(([x, y]) => [x + calderBerth, y]);
    const center = document.createElementNS("http://www.w3.org/2000/svg", "path");
    center.setAttribute(
      "d",
      `M${track[0]}L${track[1]}Q${track[2]} ${track[3]}Q1490 323 ${track[4]}L${track[5]}C1740 351 1820 362 1950 305`,
    );
    const length = center.getTotalLength();
    const samples = [];
    for (let at = 0; at < length; at += 3) {
      const point = center.getPointAtLength(at);
      samples.push([point.x, point.y]);
    }
    const rail = route(samples);
    for (let along = 0; along < rail.length; along += 3) {
      const [left, base] = position(rail, along);
      scatter(left, base, 24, 13, shale, 24, 4);
    }
    for (let along = 5; along < rail.length; along += 11 + rand(3)) {
      const [left, base] = position(rail, along),
        [next, tip] = position(rail, along + 3);
      if (rand() < 0.13) continue;
      local(left, base, 1, () => {
        brush.rotate(Math.atan2(tip - base, next - left) + rand(0.15) - 0.075);
        stroke(1, -15, 1, 15, "#302928", 6);
        stroke(0, -15, 0, 14, pick(["#705141", "#986e50", "#654832"]), 4);
        stroke(-1, -12, -1, 10, "#bd926a", 0.9);
      });
    }
    for (const side of [-1, 1]) {
      const edge = samples.map(([left, level], index) => {
        const [last, base] = samples[Math.max(index - 1, 0)],
          [next, tip] = samples[Math.min(index + 1, samples.length - 1)];
        const angle = Math.atan2(tip - base, next - last);
        return [left - side * 10 * sin(angle), level + side * 10 * cos(angle)];
      });
      beam(`M${edge.join("L")}`, 2.8);
    }
    for (let along = 0; along < rail.length; along += 2) {
      const [left, level] = position(rail, along);
      const burial = 0.5 + 0.33 * sin(along * 0.044) + 0.12 * cos(along * 0.089);
      scatter(left, level, 20, 12, ["#96826953", "#574b3c45", "#ae8c6955"], burial * 23, 4);
      if (burial > 0.73) spray(left, level + 9, 13, 6, brake, 11, 3, -0.28);
    }
    for (const [left, level] of [
      [1696, 534],
      [1591, 677],
      [1435, 642],
      [1517, 640],
    ]) {
      mist(left, level, 60, 29, "#ae956caa");
      scatter(left, level, 46, 21, ["#a585626b", "#be976e87", "#624a3966", "#cfbe8f75"], 250, 4);
    }
    for (const [left, base] of [
      [1420, 548],
      [1476, 404],
      [1554, 363],
      [1815, 405],
      [1860, 375],
      [1899, 423],
      [1438, 628],
      [1529, 661],
    ]) {
      spray(left, base, 33, 9, brake, 145, 4, -0.19);
      scatter(left + 8, base, 20, 4, shale, 29, 3);
    }
    function lift(left, base, span, height) {
      local(left, base, 1, () => {
        mist(0, 1, span, 12, "#372324aa");
        for (const side of [-1, 1]) {
          const across = (side * span) / 2;
          pier(across - 11, 0, 27, 20);
          beam(`M${across - 6} -30L${across - 3} ${-height}H${across + 4}L${across + 7} -30`, 5);
          for (let level = -36; level > -height + 16; level -= 15) {
            stroke(across - 5, level, across + 5, level - 15, "#3f2d26", 2.8);
            stroke(across + 5, level, across - 5, level - 15, "#a56742", 1.7);
          }
          stroke(across - side * 9, -height, across - side * 9, -30, "#393130", 1.5);
          local(across, -height, 1, () => wheel(10, false));
        }
        beam(`M${-span / 2} ${-height + 16}h${span}M${-span / 2} ${-height + 3}h${span}`, 5);
        for (let step = 0; step < 6; step++) {
          const start = -span / 2 + (step * span) / 6;
          beam(`M${start} ${-height + 16}l${span / 12} -13 ${span / 12} 13`, 2);
        }
        for (const across of [-9, 0, 9])
          stroke(across, -height - 1, across, -height - 16, "#243031", 2);
        path(`M-13 ${-height - 16}l13 -6 13 6Z`, "#384244");
        stroke(-8, -height - 2, 8, -height - 2, "#392923", 3);
      });
    }
    lift(1480, 346, 77, 85);
    lift(1749, 676, 92, 91);
    tools.masonry(1435, 705, 1549, 24, 28);
    tools.masonry(712, 1045, 866, 5, 41);
    for (const [left, base] of [
      [747, 1044],
      [842, 1048],
      [1452, 693],
      [1483, 719],
    ]) {
      patch(left + 4, base, 14, 4, "#241f2199");
      stroke(left, base, left, base - 14, "#323032", 10);
      patch(left, base - 15, 8, 3, "#ae7448");
      patch(left + 1, base - 16, 6, 2, "#5e3b32");
    }
  }
  if (works) {
    quarry(67, 413, 332, 147, 4);
    quarry(1387, 1121, 411, 180, 4);
    quarry(1902, 575, 129, 90, 3);
    pump(287, 422, 1.24);
    furnace(143, 501, 1.15);
    mist(180, 470, 220, 94, "#84746b66");
    field(351, 515, 91, 54, ["#47342b", "#825538", "#a86738", "#c68e50"]);
    for (const [left, base, size] of [
      [165, 206, 1.15],
      [290, 202, 0.93],
      [1422, 195, 0.92],
      [1539, 214, 1.28],
      [1664, 209, 0.76],
      [1900, 221, 1.3],
    ])
      furnace(left, base, size);
    for (let index = 0; index < 45; index++) {
      const left = pick([100, 1400, 1760]) + rand(300),
        high = 90 + rand(70);
      path(`M${left} 221v-${high}l32 16v${high - 16}Z`, pick(["#40515a", "#405456", "#584f4a"]));
      if (index % 4 === 0) stroke(left, 210, left - 2, 80 - rand(75), "#514642", 8);
    }
    mist(1389, 171, 634, 92, "#c5c6bece");
    for (const shift of [0, 6])
      path(
        `M1305 ${104 + shift}Q1503 ${245 + shift} 1790 ${144 + shift}L1960 ${190 + shift}`,
        "#29313a",
        1.45,
      );
    pump(1333, 265, 0.98);
    pump(1812, 269, 0.76);
    for (const fraction of [0.26, 0.59, 0.77]) {
      const remaining = 1 - fraction;
      const left = 1305 * remaining ** 2 + 3006 * remaining * fraction + 1790 * fraction ** 2;
      const base = 104 * remaining ** 2 + 490 * remaining * fraction + 144 * fraction ** 2;
      local(left, base, 1 - fraction * 0.34, () => {
        stroke(-5, 0, 5, 0, "#28353a", 5);
        path("M0 0V10L-13 20M0 10L13 20", "#263134", 2);
        path("M-14 19H15L10 34H-9Z", wash(19, 34, "#9a6d50", "#573731", "#29353a"));
        path("M-15 19H15M-10 22L-7 33M5 22L4 33", "#293237", 2);
        stroke(-12, 20, 1, 20, "#d19966", 1);
      });
    }
    field(1631, 261, 352, 49, ["#3f4638", "#7a663b", "#ac803f", "#e9c37d"]);
    field(519, 826, 136, 54, ["#4b4e35", "#907038", "#b98c4e", "#efd796"]);
    windingHall();
    for (let offset = 0; offset < 3; offset++) {
      const level = 876 + offset * 29;
      castPipe(
        `M-10 ${level + 42}L295 ${level}Q${395 - offset * 33} ${level - 14} ${395 - offset * 33} ${level + 67}V1104`,
        22,
        [0, 851, 411, 245],
      );
      for (const start of [179, 248, 286])
        stroke(
          start,
          level + (295 - start) * 0.14 - 13,
          start + 4,
          level + (295 - start) * 0.14 + 14,
          "#28282a",
          6,
        );
    }
    field(1609, 961, 302, 88, ["#263731", "#675737", "#896439", "#cda257"]);
    for (const left of [226, 316]) {
      const top = left === 226 ? 845 : 863;
      stroke(left, top, left, 897, rust[0], 12);
      stroke(left - 3, top, left - 3, 887, rust[2], 3);
      local(left, top, 1, () => wheel(19, false));
    }
    field(315, 975, 151, 46, ["#20332e", "#485335", "#77663a", "#b4874d"]);
    recoveryYard();
  } else if (mere) {
    mist(1120, 83, 159, 120, "#d8f8ff81");
    path("M1118 53A32 32 0 1 0 1143 102A31 31 0 0 1 1118 53", "#f3f9ee");
    for (const [left, top, wide] of [
      [1261, 109, 18],
      [1320, 81, 34],
      [1357, 97, 17],
      [1442, 64, 30],
      [1476, 91, 20],
      [1554, 123, 24],
      [1615, 87, 28],
      [1672, 72, 42],
      [1722, 96, 10],
      [1854, 49, 46],
    ]) {
      local(left, top, 1, () => {
        path(
          `M0 105V0l${wide * 0.7} -8L${wide} -3V105Z`,
          wash(-8, 106, "#202639", "#667990", "#afbbce"),
        );
        path(`M0 0L${wide * 0.7} -8V90H0Z`, "#92a4ba33");
        for (let pane = 5; pane < wide - 3; pane += 7)
          stroke(pane, 7, pane, 34 + rand(18), "#131c31ad", 3);
      });
    }
    for (let band = 0; band < 3; band++) {
      for (let left = -10; left < 1950; left += 4) {
        const base = 177 + band * 20 + 14 * sin(left * 0.013),
          rise = rand(32) + Math.abs(left - 1070) * 0.055;
        path(
          `M${left - 10} ${base}l10 ${-rise} 9 ${rise}Z`,
          ["#273249", "#34445a", "#4f6176"][band],
        );
      }
      mist(1070, 176 + band * 20, 1660, 52, "#a8c2d7d4");
    }
    for (const left of [93, 614, 1120, 1660]) mist(left, 226, 490, 75, "#b8d2e5e8");
    for (let fleck = 0; fleck < 740; fleck++) {
      const level = 803 + rand(278),
        left = 1135 + (rand() - rand()) * (level - 687) * 0.64;
      patch(left, level, rand(20) + 1, rand(1.4), pick(["#c6efff44", "#e5ffff78", "#8acde948"]));
    }
    const masonry = ["#46445a", "#636879", "#86909b", "#b1b3b0"];
    function drownedBell(left, base) {
      local(left, base, 1, () => {
        path(
          "M-64 0V-93L-52 -104V-140L-26 -148L-18 -140L-12 -144L-6 -125L31 -132L48 -118V0Z",
          wash(-145, 0, "#9baab6", "#536277", "#232839"),
        );
        path("M9 -128L36 -133L48 -117V0H9Z", "#252c3c");
        for (let row = 0; row < 16; row++) {
          const level = -row * 8;
          for (let across = -54; across < 44; ) {
            const width = Math.min(12 + rand(18), 47 - across);
            patch(
              across + width / 2,
              level - 3,
              width * 0.47,
              rand(2.4) + 1,
              pick(masonry) + "55",
              -0.07,
            );
            across += width;
          }
        }
        for (const across of [-36, -8, 26])
          local(across, -34, across === 26 ? 0.82 : 1, () => {
            const opening = "M-10 2V-45Q-10 -60 0 -68Q10 -60 10 -45V2Z";
            path(opening, "#a1abb6", 5);
            path(opening, "#131e2c");
            path("M-9 -1V-45Q-10 -57 0 -67", "#393b47", 3);
            path("M-10 -36Q-9 -49 0 -44Q10 -50 10 -36M0 -44V0", "#697685", 2);
            patch(0, -53, 3, 5, "#92b3bd");
          });
        for (const across of [-61, 4, 44]) {
          path(
            `M${across - 8} 0l5 -78 3 -8 1 -45 6 3 1 55 3 8 2 65Z`,
            wash(-126, 0, "#8a98a9", "#485260", "#303445"),
          );
          stroke(across, -126, across - 5, -7, "#b7cdd08c", 2);
        }
        for (const level of [-32, -113]) {
          path(`M-67 ${level}h75l43 -7`, "#222839", 7);
          path(`M-67 ${level - 3}h75l43 -7`, "#c9d7de", 3);
        }
        path("M-54 -141L-29 -178Q-7 -163 -7 -134L-15 -133Q-15 -157 -30 -164L-46 -139Z", "#536276");
        path("M-54 -141L-29 -178Q-7 -163 -7 -134", "#cfdee4", 2);
        path("M-40 -136L-30 -153L-21 -137L-18 -133H-44Z", "#393e47");
        stroke(-30, -165, -30, -150, "#292631", 3);
        for (let tuft = 0; tuft < 185; tuft++) {
          const across = rand(100) - 55,
            level = -127 + Math.min(0, across + 8) * 0.37 + rand(11);
          patch(across, level, rand(6), rand(4), pick(masonry));
          if (tuft % 3 === 0) stroke(across, level, across - 1, level + rand(23), "#b2dfe49a", 1.4);
        }
        mist(0, -5, 105, 29, "#111d30e6");
      });
      const ratio = brush.getTransform().a;
      brush.save();
      brush.globalAlpha = 0.48;
      for (let depth = 0; depth < 141; depth += 2) {
        const drift = (rand() - 0.5) * (6 + depth * 0.17);
        brush.drawImage(
          brush.canvas,
          (left - 74) * ratio,
          (base - depth * 1.2 - 3) * ratio,
          136 * ratio,
          3 * ratio,
          left - 74 + drift,
          base + depth,
          136,
          2,
        );
      }
      brush.restore();
      for (let mark = 0; mark < 90; mark++)
        patch(
          left - 8 + rand(166) - 83,
          base + rand(10),
          rand(21),
          rand(1.3),
          pick(["#a6cfda91", "#0d2234be", "#829db5aa"]),
        );
    }
    drownedBell(1453, 995);
    for (const [left, base, spread, rise] of [
      [1319, 331, 62, 29],
      [1543, 279, 107, 35],
      [1633, 596, 110, 62],
      [1817, 647, 92, 76],
      [1835, 870, 89, 64],
      [660, 1014, 71, 74],
      [563, 1080, 155, 76],
      [1766, 1092, 220, 124],
    ]) {
      mist(left, base, spread * 1.3, 18, "#182837ad");
      for (let stem = 0; stem < spread * 2; stem++) {
        const across = left + (rand() - rand()) * spread,
          foot = base + rand(17) - 8;
        const height = rise * (0.19 + rand() * 0.81) * (1 - Math.abs(across - left) / spread);
        const bend = height * (rand() - 0.7) * 0.71;
        const tone = pick(["#222c37", "#45545c", "#816654", "#a0937b"]);
        path(`M${across} ${foot}q${bend * 0.18} ${-height * 0.75} ${bend} ${-height}`, tone, 1.3);
        if (stem % 6 === 0)
          stroke(
            across + bend,
            foot - height,
            across + bend * 1.13,
            foot - height - 8,
            "#69483c",
            3.3,
          );
        patch(across, foot, rand(7), rand(2), pick(["#172a3c7c", "#9caeb9bc", "#d3e5efaa"]));
      }
    }
    const frost = brush.getImageData(0, 0, brush.canvas.width, brush.canvas.height);
    for (let offset = 0; offset < frost.data.length; offset += 4) {
      const pixels = frost.data,
        light = pixels[offset + 2] / 255;
      pixels[offset] = pixels[offset] * (0.44 + 0.24 * light) + 6;
      pixels[offset + 1] = pixels[offset + 1] * (0.49 + 0.3 * light);
      pixels[offset + 2] = pixels[offset + 2] * (0.59 + 0.23 * light) + 9;
    }
    brush.putImageData(frost, 0, 0);
    function vestry() {
      const frost = ["#a8c4d5", "#dce5e6", "#7393b0", "#8092ac"];
      function rim(left, base, span, tilt) {
        stroke(left, base, left + span, base + tilt, "#252334", 6);
        stroke(left, base - 3, left + span, base + tilt - 3, "#c2d4df", 3);
        for (let fleck = 0; fleck < span; fleck += 1 + rand(3)) {
          const level = base + (tilt * fleck) / span;
          scatter(left + fleck, level - 4, 4, 2, frost, 7, 3, tilt / span);
          if (rand() < 0.13)
            path(`M${left + fleck} ${level - 1}l2 ${6 + rand(16)} 1 -${5 + rand(6)}`, "#b7ddf1a6");
        }
      }
      function stonework(outline, left, top, width, height) {
        brush.save();
        brush.clip(new Path2D(outline));
        path(outline, wash(top, top + height, "#788799", "#50556a", "#343449", "#232337"));
        for (let level = top; level < top + height; level += 9) {
          for (let across = left - rand(21); across < left + width; ) {
            const span = 10 + rand(22);
            stroke(
              across,
              level,
              across + span - 2,
              level,
              pick(["#a8a8b52c", "#251d3357", "#8793a22c", "#3525395a"]),
              8,
            );
            stroke(
              across + 2,
              level - 3,
              across + span * 0.76,
              level - 3,
              pick(["#a9becc38", "#a3a4bc32", "#121b3061"]),
              0.9,
            );
            across += span;
          }
        }
        for (let mark = 0; mark < height * width * 0.1; mark++)
          patch(
            left + rand(width),
            top + rand(height),
            rand(4),
            rand(1.6),
            pick(["#0f182945", "#b6ab9e37", "#758e953b"]),
            rand(2),
          );
        brush.restore();
      }
      function vault(shape) {
        for (const [width, tone] of [
          [14, "#242537"],
          [11, "#60687a"],
          [7, "#41485f"],
          [3, "#929fb0"],
        ])
          path(shape, tone, width);
        local(-1, -2, 1, () => path(shape, "#c5dce788", 1.2));
        const trace = document.createElementNS("http://www.w3.org/2000/svg", "path");
        trace.setAttribute("d", shape);
        const length = trace.getTotalLength();
        for (let at = 0; at < length; at += 0.65) {
          const point = trace.getPointAtLength(at),
            next = trace.getPointAtLength(at + 1);
          const tilt = Math.atan2(next.y - point.y, next.x - point.x);
          const offset = rand(11) - 5;
          patch(
            point.x - sin(tilt) * offset,
            point.y + cos(tilt) * offset,
            rand(3),
            rand(1.3),
            pick(["#0b11234a", "#d1e5f246", "#b5a69344"]),
            tilt,
          );
          if (at % 12 < 0.65)
            stroke(
              point.x - sin(tilt) * 6,
              point.y + cos(tilt) * 6,
              point.x + sin(tilt) * 6,
              point.y - cos(tilt) * 6,
              "#1c233884",
              1.2,
            );
        }
      }
      function pier(left, base, height) {
        local(left, base, 1, () => {
          path(
            `M-15 0L-13 -35L-8 -43V-${height}h17V-43L14 -35L19 0Z`,
            wash(-height, 0, "#949db0", "#4b526a", "#33324b"),
          );
          path(`M0 0V-${height}h9V-43L14 -35L19 0Z`, "#20233989");
          stroke(-7, -height, -10, -10, "#b3cddd82", 2);
          for (let level = -height + 10; level < -6; level += 9 + rand(7)) {
            stroke(-9, level, 1, level + 1, "#25293590", 1.6);
            stroke(1, level + 1, 9, level - 1, "#11152999", 1);
            scatter(-2, level, 9, 6, ["#151a344d", "#9facb63a", "#c4a48b36"], 32, 2.3);
          }
          rim(-13, -height, 26, -1);
          rim(-15, -36, 30, -2);
          scatter(0, 1, 26, 6, frost, 69, 5, -0.1);
        });
      }
      mist(171, 662, 157, 60, "#102032f2");
      stonework(
        "M67 664V572L87 555L114 557L121 538L173 524L206 544L230 540V651L160 668Z",
        66,
        521,
        168,
        150,
      );
      path(
        "M121 655V613Q120 572 157 548Q196 575 194 614V655Z",
        wash(553, 658, "#0b1121", "#12182a", "#315067"),
      );
      vault("M119 653V609Q120 572 157 547Q196 573 196 609V655");
      for (const offset of [-22, -11, 0, 11, 22]) {
        const top = 569 + Math.abs(offset) * 1.3;
        stroke(157 + offset, top, 157 + offset, 642 - Math.abs(offset) * 0.63, "#101421", 4);
        stroke(156 + offset, top, 156 + offset, 626, "#7e7063", 1);
      }
      path("M125 606H190M129 592L157 615L187 592", "#221e29", 4);
      path("M125 605H190M129 591L157 614L187 591", "#887662", 1);
      rim(70, 561, 43, 0);
      rim(123, 541, 49, -13);
      pier(107, 651, 94);
      pier(210, 646, 93);
      const pool = "M99 651Q123 639 152 642L190 644L213 653L202 675L161 686L88 678L74 666Z";
      path(pool, "#9cb6cb", 3);
      path(pool, wash(640, 684, "#101627", "#1a3147", "#39596b"));
      for (let mark = 0; mark < 116; mark++)
        patch(
          151 + rand(110) - 55,
          648 + rand(27),
          rand(14),
          rand(1),
          pick(["#0c1c307a", "#56829991", "#c9e9f773"]),
        );
      for (const [left, base] of [
        [85, 666],
        [168, 686],
        [202, 681],
        [106, 680],
      ])
        scatter(left, base, 22, 5, frost, 57, 4, -0.15);
      for (let edge = 0; edge < 50; edge++)
        scatter(101 + edge, 652 - Math.sin(edge * 0.03) * 10, 6, 2, frost, 5, 3);
      path("M199 643L225 647L232 675L204 669Z", "#272437");
      for (let plank = 0; plank < 4; plank++) {
        const left = 202 + plank * 7,
          level = 644 + plank * 1.7;
        stroke(left, level, left + 5, level + 25, pick(["#6d5650", "#51454b", "#74584d"]), 6);
        stroke(left - 2, level, left + 3, level + 23, "#bcb4ac", 1);
        for (let knot = 0; knot < 21; knot++) {
          const length = rand(22);
          patch(
            left + length * 0.2 + rand(5) - 2.5,
            level + length,
            rand(3),
            0.6,
            pick(["#2619229a", "#ad918477"]),
            1.45,
          );
        }
        patch(left, level + 3, 1, 1, "#221b27");
      }
      for (const across of [139, 219]) {
        stroke(across, 650, across, 583, "#201b26", 8);
        stroke(across - 2, 641, across - 2, 583, "#8e6751", 2);
      }
      path("M139 613L165 586M219 612L190 586", "#38272b", 6);
      rim(130, 585, 97, 2);
      mist(410, 912, 212, 70, "#0d172bf2");
      stonework(
        "M267 883L271 821L315 812L321 788L354 796V748L382 734L395 752L406 733L415 709L436 720L447 736L459 729L471 756L488 769L488 891L389 910Z",
        265,
        708,
        225,
        204,
      );
      const lancet = "M365 855V798C365 771 390 748 411 731C436 751 460 770 460 798V855Z";
      path(lancet, wash(731, 857, "#bbc7d4", "#566881", "#233449", "#171a2e"));
      brush.save();
      brush.clip(new Path2D(lancet));
      for (let twig = 0; twig < 18; twig++) {
        const root = 365 + rand(98);
        path(
          `M${root} 856q-5 -${rand(42)} ${rand(55) - 23} -${42 + rand(53)}`,
          "#151b2bb8",
          rand(3) + 0.7,
        );
      }
      brush.restore();
      vault("M363 857V798C363 771 390 747 411 730C436 751 460 770 460 798V857");
      for (const across of [381, 412, 443])
        local(across, 849, 1, () => {
          path("M-15 0V-38Q-15 -54 0 -65Q15 -54 15 -38V0", "#272c3d", 7);
          path("M-15 0V-38Q-15 -54 0 -65Q15 -54 15 -38V0", "#7f8da0", 3);
        });
      const glass = "M388 779Q391 759 412 744Q433 761 435 779L423 777L412 786L402 776Z";
      path(glass, "#273448");
      brush.save();
      brush.clip(new Path2D(glass));
      for (let row = 0; row < 8; row++)
        for (let pane = 0; pane < 9; pane++) {
          if ((row < 3 && pane > 4) || (row === 4 && pane === 2)) continue;
          const left = 386 + pane * 6 + (row % 2) * 3,
            level = 746 + row * 5;
          path(
            `M${left} ${level}l2.7 -4.4 2.7 4.4 -2.7 4.4Z`,
            pick(["#93595c", "#557590", "#a47762", "#869b9b", "#365475", "#b9a27a"]),
          );
        }
      brush.restore();
      const tracery =
        "M396 798Q399 777 412 770Q426 778 428 797M412 770Q400 758 412 744Q425 758 412 770M387 781Q391 765 412 770Q432 763 436 781";
      path(tracery, "#242b40", 5);
      local(-1, -1, 1, () => path(tracery, "#8596aa", 2));
      for (const [left, level] of [
        [349, 796],
        [405, 732],
        [468, 777],
        [291, 845],
        [357, 865],
      ]) {
        for (let trail = 0; trail < 6; trail++) {
          const root = left + rand(18),
            length = rand(52);
          path(`M${root} ${level}q-11 13 -4 ${length}`, "#171c2aca", 1.3);
          for (let leaf = 0; leaf < length; leaf += 3)
            patch(
              root - 5 + rand(7),
              level + leaf,
              rand(4),
              1.7,
              pick(["#181e29", "#394656", "#687275"]),
              rand(3),
            );
        }
        scatter(left, level, 17, 6, frost, 40, 4);
      }
      rim(266, 824, 58, -11);
      rim(346, 858, 132, 0);
      pier(343, 897, 108);
      pier(479, 890, 127);
      pier(285, 882, 57);
      for (const [left, base] of [
        [306, 887],
        [356, 908],
        [419, 914],
        [459, 906],
        [488, 915],
      ])
        scatter(left, base, 38, 7, frost, 90, 6, -0.1);
      for (const [left, level] of [
        [382, 826],
        [412, 808],
        [443, 833],
      ]) {
        for (const side of [-1, 1])
          stroke(left, level - 30, left + side * 8, level, "#a28664", 0.9);
        path(
          `M${left - 9} ${level}h18q-9 14 -18 0Z`,
          wash(level, level + 7, "#e2ad69", "#6f4934", "#302132"),
        );
        mist(left, level - 2, 36, 40, "#ff974a78");
        mist(left, 855, 21, 9, "#eaa05d5c");
      }
      stonework("M382 886L471 875L505 886V897L407 909L382 899Z", 380, 873, 128, 38);
      path("M382 886L471 875L505 886L407 898Z", "#757683");
      rim(406, 900, 100, -12);
      mist(442, 880, 76, 29, "#e5964e4a");
      for (const [left, base, size] of [
        [416, 890, 0.79],
        [454, 884, 1.22],
        [488, 886, 0.58],
      ]) {
        local(left, base, size, () => {
          patch(3, 0, 15, 3, "#191924ae");
          const vessel = "M-7 -33H7L6 -28C22 -20 12 -8 6 0H-6C-12 -8 -22 -20 -6 -28Z";
          const clay = brush.createLinearGradient(-13, 0, 13, 0);
          clay.addColorStop(0, "#774a38");
          clay.addColorStop(0.24, "#d19a6d");
          clay.addColorStop(0.54, "#855340");
          clay.addColorStop(1, "#231c2d");
          path(vessel, clay);
          brush.save();
          brush.clip(new Path2D(vessel));
          scatter(0, -17, 18, 24, ["#31192266", "#db9f735c", "#e8c18c44"], 330, 2.2);
          brush.restore();
          path("M-6 -29Q-20 -33 -11 -15M6 -29Q19 -33 11 -15", "#aa7957", 2);
          path("M-8 -22Q-12 -18 -8 -10M-7 -33H6M-13 -20Q-4 -17 13 -20", "#e5b57c", 1.6);
          patch(1, -33, 6, 1.8, "#251d2a");
        });
      }
      path("M461 857Q474 854 473 868V885L523 880V888", "#211b26", 5);
      path("M461 856Q474 853 473 867V884L523 879V887", "#bb8960", 2);
      scatter(374, 905, 43, 8, frost, 90, 5);
    }
    vestry();
    function branch(left, top, angle, length, width) {
      const end = left + sin(angle) * length,
        tip = top - cos(angle) * length;
      const bend = length * (rand() - 0.5) * 0.45;
      path(
        `M${left - width / 2} ${top}Q${left + bend} ${(top + tip) / 2} ${end} ${tip}Q${left + bend + width} ${(top + tip) / 2} ${left + width / 2} ${top}`,
        "#1b1a2a",
      );
      path(
        `M${left} ${top}Q${left + bend} ${(top + tip) / 2} ${end} ${tip}`,
        "#1c1f2d",
        width * 0.52,
      );
      path(
        `M${left - width * 0.18} ${top}Q${left + bend - width * 0.15} ${(top + tip) / 2} ${end} ${tip}`,
        "#b7d0db78",
        width * 0.09,
      );
      if (width < 1.3) return;
      branch(end, tip, angle + rand(0.54) - 0.25, length * 0.75, width * 0.71);
      branch(
        end,
        tip,
        angle + (rand() < 0.5 ? -1 : 1) * (0.42 + rand(0.82)),
        length * 0.64,
        width * 0.56,
      );
    }
    for (const [left, top, size] of [
      [1620, 293, 42],
      [1834, 322, 75],
      [1910, 706, 51],
      [1643, 994, 57],
      [97, 974, 81],
    ]) {
      mist(left, top, 106, 24, "#262133dd");
      branch(left, top, -0.2, size, 23);
      for (let root = 0; root < 18; root++)
        path(
          `M${left} ${top - 26}q${rand(43) - 22} 27 ${rand(113) - 55} ${26 + rand(12)}`,
          "#1d202b",
          2,
        );
    }
  } else {
    tools.isolated(() => arcade(1005, 239, 0.66, 11));
    mist(1274, 171, 634, 108, "#e1e9decc");
    tools.isolated(() => arcade(1315, 278, 1.26, 7));
    for (let index = 0; index < 21; index++) tree(1274 + rand(678), 270 + rand(45), 27 + rand(36));
    local(1752, 950, 1.15, () => {
      mist(23, 0, 83, 16, "#382826bb");
      for (let tier = 0; tier < 4; tier++) {
        const wide = 54 - tier * 6;
        path(`M${-wide} ${-tier * 9}h${wide * 2}v-10h${-wide * 2}Z`, stone[1]);
        stroke(-wide, -tier * 9 - 9, wide, -tier * 9 - 9, stone[3], 3);
      }
      path(
        "M-29 -38L-20 -179L1 -206L21 -177L31 -38Z",
        wash(-202, -36, stone[3], stone[2], stone[1]),
      );
      path("M1 -206L21 -177L31 -38L7 -38Z", stone[0]);
      for (let row = 0; row < 10; row++) path(`M-15 ${-61 - row * 11}l6 4 6 -4`, "#694d3d", 2);
      for (let index = 0; index < 600; index++)
        patch(rand(39) - 20, -rand(132) - 42, rand(2), rand(3), "#432c202b");
    });
    for (const [left, top] of [
      [1716, 975],
      [1868, 968],
      [55, 1003],
      [151, 947],
    ]) {
      scatter(left, top, 106, 32, stone, 320, 17);
      field(left, top, 78, 36, ["#373f35", "#796f38", "#bc6539", "#eb4e28"]);
    }
    sunGardens();
  }
  if (!mere) {
    for (const left of [0, 479, 977, 1452, 1880]) mist(left, 226, 482, 44, "#b8c5b9be");
    mist(1090, 222, 660, 61, "#d2dfd8d6");
    if (!works) {
      for (const left of [42, 171, 339, 1689, 1850, 1912]) mist(left, 227, 185, 71, "#879896c9");
    }
    for (let index = 0; index < 75; index++) {
      const left = rand(1890);
      if ((works && left < 406) || (left > 860 && left < 1260)) continue;
      const base = 258 + 30 * sin(left * 0.02) + rand(27);
      spray(
        left,
        base,
        40,
        19,
        ["#34453e", "#59705a", "#888759"],
        220,
        6,
        works ? -0.4 : rand(0.44) - 0.22,
      );
    }
    if (works) {
      haulYard();
      local(90, 0, 1, outfall);
    }
    for (const [left, base, size] of [
      [-10, 787, 170],
      [95, 1053, 204],
      [works ? 472 : 384, 1110, 165],
      [1909, 904, 151],
      [1838, 1084, 201],
      [works ? 247 : 540, 927, 81],
    ])
      tree(left, base, size);
  }
  for (let index = 0; index < 13500; index++)
    patch(rand(1920), rand(284), rand(5), rand(1.2), pick(["#1d2d371a", "#fff5db17"]), -0.32);
  brush.restore();
}
