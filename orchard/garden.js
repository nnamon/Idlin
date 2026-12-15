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
  const bronze = (left, right) =>
    wash(left, right, "#392c30", "#895035", "#ca935c", "#865339", "#482e2a", "#88623e");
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
    mark(`M${left} 0v-51`, "#231d21", 5);
    mark(`M${left - 1} 0v-51`, "#c69258", 1.6);
  }
  mark("M-14 -22H14L10 -6H-10Z", bronze(-14, 14));
  for (let index = -10; index <= 10; index += 3) mark(`M${index} -20v13`, "#522926", 0.8);
  for (const level of [-49, -21, -16, -7]) {
    dab(0, level, 14, 2.5, "#271f24");
    dab(0, level - 1, 14, 1.8, bronze(-14, 14));
    dab(-5, level - 0.15, 3.6, 0.48, "#eec48c");
  }
  mark("M0 -57V-22", "#171d27", 4);
  for (let level = -53; level < -23; level += 3) mark(`M-2 ${level}l4 -1`, "#baa277", 1);
  mark("M-12 -52Q-2 -53 0 -61Q4 -54 12 -52Z", bronze(-12, 12));
  dab(0, -61, 2.3, 3, "#ecd490");
  brush.restore();
  const pipe = "M232 281V291Q232 296 237 296Q245 296 245 303V337Q245 341 240 341H234";
  mark(pipe, "#241d20", 4.7);
  mark(pipe, "#8d5437", 3.5);
  mark(pipe, "#b1774b", 1.6);
  mark("M231 282V291Q231 297 237 297Q244 297 244 303V336", "#dfb77d", 0.65);
  mark(
    "M242 306H248V333H242Z",
    wash(242, 248, "#231a21", "#905132", "#d19556", "#633526", "#352426"),
  );
  mark("M243 308H247V331H243Z", wash(243, 247, "#193535", "#487474", "#162329"));
  for (const level of [302, 306, 308, 331, 333, 337]) {
    dab(245, level, 4.36, 1.32, "#342533");
    dab(245, level - 0.55, 4.36, 0.75, "#a86844");
    dab(243, level - 0.82, 1.14, 0.55, "#ebc89c");
  }
  dab(234, 341, 1.62, 4.23, "#442d21");
  dab(233.6, 340, 1, 3.2, "#c18d55");
  return layer;
}
function showSeedWheel(fraction) {
  const { path, rod, disc, wash } = ironwork(pen);
  const operator = town.crew.find((member) => member.garden && member.work?.tendingResin);
  const turn = operator ? (operator.work.resinAge + fraction) / 39 : 0;
  const phase = 2 * Math.PI * (turn - Math.sin(2 * Math.PI * turn) / (2 * Math.PI));
  const joint = "M232 290Q220 290 220 300V332Q220 341 232 341";
  path(joint, "#211b23", 5);
  path(joint, "#935236", 3.5);
  path(joint, "#d6a065", 1);
  path("M216 305H224V334H216Z", "#291e23");
  path("M217 306H223V333H217Z", wash(217, 0, 223, 0, "#14222b", "#547367", "#203639"));
  for (const base of [305, 308, 331, 334]) {
    disc(220, base, 5, 1.5, "#482c26");
    disc(220, base - 0.7, 4.6, 1, wash(215, 0, 225, 0, "#7c4932", "#ebc988", "#8c5236", "#49242a"));
  }
  rod(218.5, 310, 218.5, 328, 0.68, "#d3f1d5a0");
  pen.save();
  pen.translate(232, 242);
  disc(0, 1.6, 13.5, 13.5, "#211a21");
  disc(0, 0, 12.7, 12.7, wash(-10, -10, 8, 10, "#efd295", "#815839", "#36262a"));
  disc(0, 0, 11.4, 11.4, wash(-5, -11, 7, 11, "#97b6a0", "#507872", "#1d3336"));
  path("M-12 0A12 12 0 0 1 4 -11.32", "#fbe2af", 0.8);
  pen.rotate(phase);
  for (let pocket = 0; pocket < 8; pocket++) {
    const slot = "M0 -10Q-4.5 -7.5 0 -4Q4.5 -7.5 0 -10Z";
    path(slot, "#d2b770", 0.83);
    path(slot, "#201c23");
    if ([0, 3, 4].includes(pocket)) disc(0, -7, 1.27, 1.98, "#ecaf57");
    pen.rotate(Math.PI / 4);
  }
  pen.restore();
  disc(232, 242, 4.1, 4.1, "#35262b");
  disc(232, 242, 3.3, 3.3, wash(230, 239, 235, 245, "#ffda98", "#b0693c", "#593026"));
  disc(232, 242, 1.4, 1.4, "#402831");
}
function showResinMeter(fraction) {
  const { path, rod, disc, wash } = ironwork(pen);
  const worker =
    town.phase === "travel" &&
    town.crew.find((m) => m.distill && m.work?.resinAge >= 0 && m.work.resinAge < 53);
  const age = worker ? worker.work.resinAge + fraction : 0;
  const bronze = wash(224, 0, 240, 0, "#46272a", "#c58b52", "#ebc894", "#75402b", "#382733");
  path("M232 293V301M226 301H238M226 301V331M238 301V331", "#291e25", 4);
  path("M232 293V301M226 301H238M226 301V331M238 301V331", bronze, 2);
  for (const [i, x] of [226, 238].entries()) {
    const fill = smoothUnit((age - 7 - i * 12) / 15) * (1 - smoothUnit((age - 39 - i * 5) / 8));
    path(`M${x - 3} 308h6v18h-6Z`, "#202731");
    if (fill > 0) {
      pen.fillStyle = wash(x - 2, 0, x + 2, 0, "#80311c", "#ffb746", "#9f4529");
      pen.fillRect(x - 2, 325 - 16 * fill, 4, 16 * fill);
      disc(x, 325 - 16 * fill, 2, 0.75, "#ffe2a2");
    }
    rod(x - 1.4, 309, x - 1.4, 324, 0.62, "#d8f6f1bc");
    for (const y of [308, 325]) {
      disc(x, y, 4, 1.6, "#241922");
      disc(x, y - 0.65, 3.7, 1.1, bronze);
    }
  }
  disc(232, 301, 5.6, 5.6, "#40272a");
  disc(232, 301, 4.8, 4.8, bronze);
  disc(232, 301, 3.7, 3.7, "#233532");
  const angle = 2 * Math.PI * smoothUnit(age / 52);
  rod(232, 301, 232 + 3 * Math.sin(angle), 301 - 3 * Math.cos(angle), 1.2, "#ffd793");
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
    const { path, rod } = ironwork(pen);
    path("M219 277H245L247 281H217Z", "#372421");
    rod(218, 279, 246, 279, 1.1, "#c69258");
    for (const x of [226, 238]) {
      rod(x, 256, x, 260, 3.6, "#302326");
      rod(x - 0.6, 256, x - 0.6, 260, 1, "#e1b376");
      rod(x - 2, 256, x + 2, 256, 1.8, "#a66139");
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
    line(axle, hub - 18, axle, hub, "#382928", 3);
    line(axle - 0.6, hub - 18, axle - 0.6, hub, "#b78651", 0.9);
    line(axle, hub - 18, 232 - sign * 10, 235, "#5d402f", 2);
    pen.translate(axle, hub - lift);
    pen.scale(sign, 1);
    pen.rotate(turn * Math.PI * 2);
    ellipse(0, 0, 7.5, 7.5, "#30262a");
    pen.strokeStyle = "#d59c5d";
    pen.lineWidth = 1.5;
    pen.stroke();
    for (let spoke = 0; spoke < 6; spoke++) {
      line(0, 0, 7, 0, "#af7f4a", 1);
      pen.rotate(Math.PI / 3);
    }
    ellipse(0, 0, 2, 2, "#eabd80");
    ellipse(7 * scale, 0, 1.5, 1.5, "#fff2c0");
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
