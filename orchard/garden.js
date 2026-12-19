function pressBeat(work, fraction) {
  return (Math.floor(((work.resinAge + fraction) * 64) / 39) % 32) / 32;
}
function orangery() {
  const layer = document.createElement("canvas");
  layer.width = 840;
  layer.height = 648;
  const brush = layer.getContext("2d");
  brush.scale(3, 3);
  brush.translate(-95, -164);
  let seed = 704;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const mark = (shape, color, width = 0) => {
    const outline = new Path2D(shape);
    if (width) {
      brush.strokeStyle = color;
      brush.lineWidth = width;
      brush.stroke(outline);
    } else {
      brush.fillStyle = color;
      brush.fill(outline);
    }
  };
  const dab = (left, base, radius, height, color, angle = 0) => {
    brush.fillStyle = color;
    brush.beginPath();
    brush.ellipse(left, base, radius, height, angle, 0, Math.PI * 2);
    brush.fill();
  };
  const wash = (left, right, ...tones) => {
    const gradient = brush.createLinearGradient(left, 0, right, 0);
    tones.forEach((tone, index) => {
      gradient.addColorStop(index / (tones.length - 1), tone);
    });
    return gradient;
  };

  const arch = "M208 275V232Q210 210 234 196Q259 210 261 232V275Z";
  mark(arch, "#19262a", 6);
  mark(arch, "#a28358", 1.4);
  mark(arch, wash(208, 261, "#101d21", "#273e35", "#596540", "#192928"));
  brush.save();
  brush.clip(new Path2D(arch));
  for (let index = 0; index < 350; index++)
    dab(
      206 + random() * 58,
      199 + random() * 72,
      1 + random() * 4,
      1,
      ["#1a2c2c", "#808856", "#4e683e", "#a39452", "#365139"][index % 5],
      random() * 3,
    );
  for (const side of [-1, 1]) {
    brush.save();
    brush.translate(234, 0);
    brush.scale(side, 1);
    mark("M0 200Q23 215 23 232V277M0 211Q15 216 17 239V275", "#34272a", 3);
    mark("M0 200Q23 215 23 232V277M0 211Q15 216 17 239V275", "#d6ad69", 0.94);
    mark("M3 206Q21 229 15 268H21V225Z", "#c3ece839");
    brush.restore();
  }
  brush.restore();
  for (const [center, side] of [
    [146, -1],
    [323, 1],
  ]) {
    brush.save();
    brush.translate(center, 277);
    brush.scale(side, 1);
    const shade = brush.createRadialGradient(-12, -24, 5, -12, -24, 40);
    shade.addColorStop(0, "#102828f0");
    shade.addColorStop(1, "#10282800");
    brush.fillStyle = shade;
    brush.fillRect(-52, -64, 80, 80);
    dab(0, 0, 21, 3, "#131922ab");
    mark("M-12 -14H12L8 -2Q0 2 -8 -2Z", wash(-12, 12, "#2a2726", "#604331", "#9e623c", "#56342e"));
    for (const level of [-15, -12, -4]) {
      dab(0, level, level === -4 ? 9 : 13, 2, "#482d2c");
      dab(0, level - 0.9, level === -4 ? 9 : 13, 1.7, "#855338");
    }
    dab(0, -15, 11, 1.6, "#251f22");
    dab(-6, 5, 14, 2, "#171924aa");
    mark("M-17 -5H5L3 3Q-6 6 -15 3Z", wash(-17, 5, "#322529", "#72432e", "#b6804b", "#48332a"));
    for (let row = 0; row < 5; row++) {
      for (let reed = -4; reed <= 4; reed++) {
        const across = reed * (2.2 - row * 0.1) + (row % 2) - 6;
        dab(
          across,
          -3 + row * 1.45 - reed * reed * 0.07,
          1.1,
          0.5,
          (reed + row) % 2 ? "#efbe7938" : "#381d2550",
          -reed * 0.07,
        );
      }
    }
    dab(-6, -5, 11, 2, "#c09059");
    dab(-6, -5, 10, 1.2, "#341f24");
    for (const branch of [
      "M1 -14Q-8 -37 1 -47T-4 -78",
      "M-2 -26Q10 -31 13 -48L29 -55",
      "M-2 -35Q-21 -40 -21 -61L-35 -65",
      "M-1 -47Q14 -56 13 -78",
      "M-21 -50L-34 -43",
    ]) {
      mark(branch, "#221d20", 4);
      mark(branch, "#876141", 2);
      mark(branch, "#c79563", 0.55);
    }
    for (const [left, base, radius] of [
      [-11, -77, 18],
      [9, -73, 14],
      [-31, -60, 17],
      [1, -55, 16],
      [20, -52, 17],
      [-23, -53, 13],
      [12, -39, 11],
      [3, -46, 10],
    ]) {
      for (let index = 0; index < 105; index++) {
        const angle = random() * 6.283,
          extent = radius * Math.sqrt(random()),
          across = left + extent * Math.cos(angle),
          top = base + extent * Math.sin(angle) * 0.77;
        const tone = Math.max(0, Math.min(5, Math.floor(random() * 3 + (base - top) / 6 + 1)));
        dab(
          across,
          top,
          2 + random() * 4,
          0.7 + random() * 1.4,
          ["#0d2526", "#173730", "#204832", "#43613b", "#76834b", "#abb16b"][tone],
          angle + random() * 0.74,
        );
      }
      for (let index = 0; index < 6; index++) {
        const across = left + (random() - 0.5) * radius * 1.65,
          top = base + random() * radius * 0.74;
        if (index % 3) {
          dab(across, top, 2.41, 2.64, "#652e23");
          dab(across, top - 0.7, 2, 2.14, "#d66227");
          dab(across - side * 0.7, top - 1.4, 1.07, 1, "#ffb54c");
        } else
          for (let petal = 0; petal < 5; petal++)
            dab(
              across + Math.cos(petal * 1.26),
              top + Math.sin(petal * 1.26),
              1,
              0.69,
              "#f5e5cb",
              petal * 1.26,
            );
      }
    }
    for (let index = 0; index < 165; index++) {
      const across = random() * 54 - 27,
        level = -78 + random() * 43;
      dab(
        across,
        level,
        random() * 2 + 0.6,
        0.6,
        index % 3 ? "#d2c58c42" : "#0f222c9a",
        random() * 3,
      );
    }
    brush.restore();
  }
  brush.save();
  brush.translate(232, 284);
  dab(1, 1, 33, 5, "#141c2780");
  for (const side of [-1, 1]) {
    const left = side * 10;

    strut(brush, left, 0, left, -51, 5);
  }
  for (let x = -12; x <= 12; x += 3) strut(brush, x, -22, x * 0.78, -6, 4, "oak");
  for (const y of [-49, -21, -16, -7]) fittingBoss(brush, 0, y, 15, 2.8, "brass");
  strut(brush, 0, -57, 0, -22, 5);
  for (let y = -53; y < -23; y += 3) strut(brush, -2, y, 2, y - 1, 1.5);
  fittingBoss(brush, 0, -54, 12, 4, "brass");
  fittingBoss(brush, 0, -59, 4, 5, "iron");
  brush.restore();
  strut(brush, 232, 281, 232, 296, 5);
  pressGlass(brush, 245, 296);
  return layer;
}

function pressGlass(ink, x, top) {
  strut(ink, 232, top, x, top, 4);
  strut(ink, x, top, x, 341, 5);
  strut(ink, x, 341, 232, 341, 4);
  for (const y of [top, 341, 306, 309, 331, 334]) fittingBoss(ink, x, y, 4.7, 1.6, "brass");
  fittingBoss(ink, x, 320, 3, 12, "green");
  strut(ink, x - 1, 310, x - 1, 330, 0.85);
}
function showSeedWheel(fraction) {
  const operator = town.crew.find((member) => member.garden && member.work?.tendingResin);
  const turn = operator ? (operator.work.resinAge + fraction) / 39 : 0;
  const phase = 2 * Math.PI * (turn - Math.sin(2 * Math.PI * turn) / (2 * Math.PI));

  pressGlass(pen, 220, 290);
  fittingBoss(pen, 232, 243, 13.5, 13.5, "brass");
  fittingBoss(pen, 232, 242, 12, 12, "green");
  pen.save();
  pen.translate(232, 242);
  pen.rotate(phase);
  pen.scale(0.75, 0.75);
  seedPockets(pen);
  pen.restore();
  fittingBoss(pen, 232, 242, 4, 4, "brass");
  fittingBoss(pen, 232, 242, 1.7, 1.7, "bore");
}
function showResinMeter(fraction) {
  const worker =
    town.phase === "travel" &&
    town.crew.find((m) => m.distill && m.work?.resinAge >= 0 && m.work.resinAge < 53);
  const age = worker ? worker.work.resinAge + fraction : 0;

  strut(pen, 232, 293, 232, 301, 4);
  strut(pen, 226, 301, 238, 301, 4);
  for (const [i, x] of [226, 238].entries()) {
    const fill = smoothUnit((age - 7 - i * 12) / 15) * (1 - smoothUnit((age - 39 - i * 5) / 8));

    strut(pen, x, 301, x, 331, 4);
    fittingBoss(pen, x, 317, 3.5, 11, "green");
    if (fill > 0) {
      pen.fillStyle = "#c16b31";
      pen.fillRect(x - 2, 325 - 16 * fill, 4, 16 * fill);
      pen.fillStyle = "#ffd681";
      pen.fillRect(x - 1, 325 - 16 * fill, 1, 16 * fill);
      fittingBoss(pen, x, 325 - 16 * fill, 2, 1, "brass");
    }
    for (const y of [308, 325]) fittingBoss(pen, x, y, 4, 1.6, "brass");
  }
  fittingBoss(pen, 232, 301, 5.6, 5.6, "brass");
  fittingBoss(pen, 232, 301, 4, 4, "bore");
  const angle = 2 * Math.PI * smoothUnit(age / 52);
  strut(pen, 232, 301, 232 + 3 * Math.sin(angle), 301 - 3 * Math.cos(angle), 1.4);
  fittingBoss(pen, 232 + 3 * Math.sin(angle), 301 - 3 * Math.cos(angle), 1.3, 1.3, "brass");
}
let gardenLayer;
function showGarden(camera, fraction) {
  gardenLayer ??= orangery();
  const [left, base] = camera.project(0, 0);
  pen.save();
  pen.translate(left, base);
  pen.scale(camera.zoom, camera.zoom);
  pen.drawImage(gardenLayer, 95, 164, 280, 216);
  if (town.seedWheel === "installed") showSeedWheel(fraction);
  if (town.meter === "installed") showResinMeter(fraction);
  if (
    town.stores?.Pears != null ||
    town.crew.some((m) => m.bottling || m.cordial || m.work?.bottled)
  ) {
    strut(pen, 219, 279, 245, 279, 5, "oak");
    for (const x of [226, 238]) {
      strut(pen, x, 256, x, 261, 4);
      fittingBoss(pen, x, 256, 3, 1.5, "brass");
    }
  }
  for (const [home, center, sign] of [
    [154, 146, 1],
    [225, 323, -1],
  ]) {
    const grower = town.crew.find((member) => berth(member)[0] === home && berth(member)[1] < 300);
    const work = grower?.work,
      turn = work?.tendingResin ? pressBeat(work, fraction) : 0;
    if (grower?.garden && !grower.distill && work?.resinAge >= 39 && work.resinAge < 53) {
      const part = (work.resinAge - 39 + fraction) / 14;
      const top = 309 + 21 * smoothUnit((part - 0.43) / 0.57),
        bottom = 309 + 21 * smoothUnit(part / 0.57);
      for (const center of work.secondDraw ? [245, 220] : [245]) {
        pen.fillStyle = "#e99736";
        pen.fillRect(center - 2, top, 4, bottom - top);
        pen.fillStyle = "#ffde73";
        pen.fillRect(center - 1, top, 1.35, bottom - top);
        ellipse(center, bottom, 2, 1, "#ffefab");
      }
    }
    if (!grower?.picked)
      for (let index = 0; index < 7; index++) {
        const across = center + sign * ((index % 3) * 4 + 2 + (index === 6 ? 4 : 0)),
          top = 271 - Math.floor(index / 3) * 3;
        ellipse(across, top, 2.8, 3, "#8d371b");
        ellipse(across - 0.35, top - 0.92, 2.16, 2.27, "#ef8529");
        ellipse(across - 0.8, top - 1.7, 0.91, 0.78, "#ffda76");
      }
    if (work?.bottled || (grower?.bottling && work?.resinAge >= 61)) {
      const age = work.resinAge - 61 + fraction;
      const x = 232 - sign * 6;
      pen.save();
      pen.translate(x, 272);
      ellipse(0, 7, 6, 1.6, "#261c19");
      if (age < 14) line(0, -12, 0, -5, "#e8b14a", 1.4);
      pen.scale(0.42, 0.42);
      paintCordial(pen, smoothUnit(age / 14), smoothUnit((age - 14) / 5));
      pen.restore();
    }
    const scale =
      (0.7 + 286 * 0.00034) * 0.7 * 1.08 * (grower ? atlas.scale[costumes.get(grower.name)] : 0.96);
    pen.save();
    // The counterweight draws the wheel up the guide when the press releases.
    const axle = (sign === 1 ? 205 : 259) + sign * 16 * scale;
    const hub = 286 - 50 * scale;
    const age = (work?.resinAge ?? -20) + fraction;
    const lift = 18 * (1 - smoothUnit((age + 9) / 9) + smoothUnit((age - 39) / 8));
    strut(pen, axle, hub - 18, axle, hub, 3.5);
    strut(pen, axle, hub - 18, 232 - sign * 10, 235, 2.5);
    pen.translate(axle, hub - lift);
    pen.scale(sign, 1);
    pen.rotate(turn * Math.PI * 2);
    bearing(pen, 0, 0, 8.5, 0, 6);
    fittingBoss(pen, 7 * scale, 0, 1.5, 1.5, "brass");
    pen.restore();
  }
  for (let index = 0; index < (town.balm?.length || 0); index++) {
    const across = 244 - index * 8;
    ellipse(across, 284, 3.7, 5, "#542523");
    ellipse(across, 283, 3, 4, "#de6a21");
    line(across, 277, across, 280, "#f8d897", 3);
    ellipse(across - 1, 282, 1, 1.6, "#fff5bc");
  }
  pen.restore();
}
