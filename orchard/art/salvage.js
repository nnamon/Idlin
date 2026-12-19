const salvageParts = new Map(
  Object.entries(fieldEngines).flatMap(([engine, machine]) =>
    machine.parts.map((name, stage) => [name, { engine, stage }]),
  ),
);

const partPaint = new Map();
function paintSalvage(ink, part) {
  if (!partPaint.has(part)) {
    const surface = new OffscreenCanvas(160, 160);
    const brush = surface.getContext("2d");
    brush.scale(4, 4);
    brush.translate(20, 20);
    castPart(brush, part);
    partPaint.set(part, surface);
  }
  ink.drawImage(partPaint.get(part), -20, -20, 40, 40);
}

// Turn the light across each shoulder with overlapping chords. The same
// worn faces ride the moving links and the loose parts in the workshop.
function fittingBoss(ink, x, y, w, h, metal) {
  const tile = casting("fitting " + metal, (ctx, _dab, noise) => {
    const pull = rake(ctx, noise);
    const colours = {
      brass: ["#443032", "#834934", "#be7845", "#d69d5d", "#ffe2a2"],
      iron: ["#2d2b34", "#50454a", "#797776", "#a5a698", "#e2d9b5"],
      green: ["#242732", "#324243", "#48675d", "#80a291", "#d2c892"],
      bore: ["#211d25", "#2b252d", "#342c31", "#3a3032", "#655043"],
    }[metal];
    for (let i = 0; i < 36; i++) {
      const level = 52 - i * 3;
      const span = Math.sqrt(55 * 55 - level * level);
      const light = i < 6 ? 0 : i < 15 ? 1 : i < 27 ? 2 : 3;
      pull(-span - 3, level, span + 4, level + noise() * 4 - 2, 10, colours[light]);
      pull(-span * 0.84, level - 1, -span * 0.16, level - 3, 5, colours[Math.min(4, light + 1)]);
      pull(span * 0.58, level + 2, span, level - 1, 6, colours[Math.max(0, light - 1)]);
    }
    pull(-39, -31, -15, -48, 7, colours[4]);
    pull(6, -49, 26, -43, 4, colours[4]);
    pull(-28, 35, 17, 32, 5, colours[0]);
  });
  ink.drawImage(tile, x - w * 1.12, y - h * 1.12, w * 2.24, h * 2.24);
}

function castPart(ink, { engine, stage }, running = null) {
  if (engine === "dredger" && !stage) return windingDrum(ink, running);
  const face = (x, y, w, h, metal = "brass") => fittingBoss(ink, x, y, w, h, metal);
  ink.save();
  if (engine === "reaper" && !stage) {
    ink.rotate(-0.16);
    strut(ink, -17, 12, 17, 12, 6, "oak");
    for (const side of [-1, 1]) {
      strut(ink, side * 12, 12, side * 8, -6, 6, "oak");
      face(side * 13, 11, 2, 1.4, "iron");
    }
    face(0, -2, 13, 13, "iron");
    face(0, -2, 10, 10, "bore");
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5;
      face(7.6 * Math.cos(angle), -2 + 7.6 * Math.sin(angle), 2, 2, "iron");
    }
    face(0, -2, 5, 5);
    face(0, -2, 3.3, 3.4, "bore");
  } else if (engine === "reaper") {
    const carried = running === null;
    const time = running ?? 0;
    const angle = (time < 12 ? time ** 3 / 144 - time ** 4 / 3456 : time - 6) * 0.47;
    const radius = carried ? 11 : 7 + 8 * smoothUnit(time / 12);
    const depth = Math.sin(angle);
    if (carried) ink.rotate(0.2);
    face(0, 14, 7, 2.5, "iron");
    for (const side of depth < 0 ? [1, -1] : [-1, 1]) {
      if (side === (depth < 0 ? -1 : 1)) strut(ink, 0, -14, 0, 14, 5);
      const x = side * radius * Math.cos(angle);
      const y = Math.sqrt(317 - radius * radius) - 13 + side * depth * radius * 0.24;
      strut(ink, 0, -13, x, y, 2.5);
      strut(ink, 0, 7, x * 0.91, y - 3, 2);
      face(x, y, 5.2, 5.7);
      strut(ink, x - 4.8, y, x + 4.8, y + 0.6, 1.1);
    }
    face(0, -14, 4, 2.5);
    face(0, 7, 4.5, 1.9);
  } else if (engine === "dredger") {
    face(0, 11, 13, 5, "iron");
    for (let i = 0; i < 7; i++)
      face(0, 9 - i * 3, 8 + Math.abs(3 - i), 4, i === 0 || i === 6 ? "iron" : "brass");
    const turn = running ?? Math.PI / 4;
    for (const a of [turn, turn + Math.PI / 2]) {
      const x = 17 * Math.cos(a),
        y = 6.5 * Math.sin(a);
      strut(ink, -x, -9 - y, x, -9 + y, 3.4, "oak");
    }
    face(0, -10, 10, 4.3, "green");
    for (const d of [-7, 7]) face(d * Math.cos(turn), -10 + d * 0.4 * Math.sin(turn), 1, 0.8);
    face(0, -11, 5, 2.6);
    face(0, -12, 2, 1.3, "bore");
  } else if (!stage) {
    ink.rotate(0.39);
    face(0, 2, 13, 15);
    face(0, -1, 13, 15, "green");
    ink.translate(0, -1);
    ink.scale(0.87, 1);
    seedPockets(ink);
    face(0, 0, 5, 5);
    face(0, 0, 2.4, 2.5, "bore");
  } else {
    ink.rotate(0.61);
    strut(ink, 0, -17, 0, 17, 5);
    for (const [y, w] of [
      [7, 11],
      [-6, 8],
    ]) {
      face(0, y, w, w * 0.46, "iron");
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const x = (w + 1) * Math.cos(a),
          b = y + (w + 1) * Math.sin(a) * 0.46;
        strut(ink, x, b - 5, x, b + 1, 3.5, "oak");
        face(x, b - 5, 1.8, 1);
      }
      face(0, y - 4, w, w * 0.46);
      face(0, y - 5, w * 0.48, 2.4, "green");
    }
    strut(ink, 0, -11, 0, -17, 5);
  }
  ink.restore();
}

function seedPockets(ink) {
  for (let i = 0; i < 8; i++) {
    fittingBoss(ink, 0, -9, 2.8, 4, "bore");
    if ([0, 3, 4].includes(i)) fittingBoss(ink, 0, -9, 1.8, 2.9, "brass");
    fittingBoss(ink, 0, -14, 0.9, 0.8, "brass");
    ink.rotate(Math.PI / 4);
  }
}
