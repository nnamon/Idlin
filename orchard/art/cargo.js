const harvestPaint = new Map();
const oreCart = {
  Iron: ["#313237", "#766152", "#ce8955"],
  Amber: ["#71301d", "#cf6524", "#ffce68"],
  Silver: ["#343b4c", "#83979d", "#fff5d9"],
  Salt: ["#786f6c", "#ccba9f", "#fff8e8"],
  Copper: ["#383633", "#358779", "#ed9762"],
  "River glass": ["#134342", "#30a49a", "#b1f1da"],
  Tin: ["#313a45", "#617b76", "#b8c8b6"],
  Quartz: ["#715960", "#d5a299", "#fff2eb"],
  Opal: ["#244154", "#72998f", "#e8d8ff"],
  Lead: ["#272539", "#494559", "#838ca5"],
};

function harvestLoad(name) {
  if (harvestPaint.has(name)) return harvestPaint.get(name);
  const art = new OffscreenCanvas(144, 144);
  const ink = art.getContext("2d");
  ink.scale(6, 6);
  ink.translate(12, 24);
  const { path, rod, disc, wash } = ironwork(ink);
  const umber = "#382327";
  if (name === "Flour") {
    const sack = "M-2 -17Q-8 -14 -6 -6Q-3 -3 6 -6Q7 -13 2 -17L4 -20L-3 -19Z";
    path(sack, umber, 0.85);
    path(sack, wash(-7, -12, 7, -10, "#79634d", "#d1c3a2", "#fff5d8", "#bdac88", "#624836"));
    path("M-6 -10Q0 -8 6 -11M-3 -17H2", "#954e35", 1.2);
    path("M-1 -16L-3 -11M1 -16L3 -13", "#977851", 0.55);
    scumble(ink, sack, -7, -20, 14, 16, 0.8);
  } else if (name === "Pears" || name === "Cider apples") {
    const pear = name === "Pears";
    for (const [left, top] of [
      [-3, -11],
      [2, -12],
      [5, -9],
      [-5, -8],
      [0, -8],
    ]) {
      ink.save();
      ink.translate(left, top);
      ink.rotate(left * 0.1);
      const fruit = pear
        ? "M-1 -2Q0 -4 1 -2C1 -1 4 2 0 2.4Q-4 2 -1 -2Z"
        : "M0 -1.7C4 -3 3 3 0 2Q-2.5 2.5 -2.6 0T0 -1.7Z";
      path(fruit, umber, 0.65);
      path(
        fruit,
        pear
          ? wash(-2, -2, 1, 3, "#f4dc7b", "#a5a245", "#87422b")
          : wash(-2, -2, 2, 1, "#ffb050", "#c53626", "#661e28"),
      );
      rod(0, -1.9, -0.6, -3.4, 0.5, umber);
      path("M0 -2.7Q1 -4 3 -3.7Q2 -2 0 -2.7", left < 0 ? "#768d3d" : "#48602f");
      disc(-0.8, -0.6, 0.52, 0.34, "#fff2bfba");
      ink.restore();
    }
  } else if (name === "Bog oak" || name === "Slate") {
    const timber = name === "Bog oak";
    for (const [offset, level] of [
      [0, -13],
      [-2, -10],
      [1, -7],
    ]) {
      const edge = offset - 8;
      rod(edge, level, offset + 7, level - 2, 4.4, umber);
      rod(edge, level - 0.5, offset + 7, level - 2.5, 3, timber ? "#563833" : "#495163");
      rod(edge + 0.5, level - 1.6, offset + 7, level - 3.4, 0.7, timber ? "#aa7650" : "#aeb9cb");
      if (timber) {
        disc(edge, level, 1.5, 2, "#be9059");
        disc(edge, level, 0.8, 1.3, "#664334");
      }
    }
    for (const left of [-4, 4]) rod(left, -15, left + 1, -7, 1.25, "#ceb282");
  } else if (name === "Wool") {
    for (const [left, top] of [
      [-4, -10],
      [0, -13],
      [4, -11],
      [-1, -9],
      [4, -8],
    ]) {
      for (let curl = 0; curl < 13; curl++) {
        const across = left + 2 * Math.cos(curl * 2.4),
          level = top + 2 * Math.sin(curl * 2.4);
        disc(
          across,
          level,
          1.55,
          1.55,
          wash(across, level - 1, across, level + 1.5, "#ffefd5", "#ccba9b", "#87766a"),
        );
      }
    }
  } else if (name === "Resin" || name === "Pitch") {
    const resin = name === "Resin";
    for (const [left, top] of [
      [3, -11],
      [-3, -10],
    ]) {
      rod(left, top, left, top - 5, 3.8, "#56372c");
      rod(left - 2, top - 3, left + 2, top - 3, 1.9, "#e4b875");
      disc(
        left,
        top,
        3.9,
        4.2,
        wash(
          left - 3,
          top - 2,
          left + 2,
          top + 1,
          ...(resin ? ["#fad387", "#c67329", "#73341b"] : ["#88968c", "#2b343e", "#221e29"]),
        ),
      );
      rod(left - 2, top - 1, left - 2, top + 0.3, 0.8, "#ffeac9");
    }
  } else if (oreCart[name]) {
    const [deep, face, light] = oreCart[name];
    for (const [left, level, lean] of [
      [-4, -9, -0.4],
      [0, -11, 0.1],
      [4, -9, 0.52],
      [-2, -7, -0.24],
      [3, -6, 0.3],
    ]) {
      ink.save();
      ink.translate(left, level);
      ink.rotate(lean);
      if (name === "Quartz") {
        const tip = left === 0 ? -9 : -5.5;
        path(`M-2.4 2V${tip + 2}L0 ${tip}L2.1 ${tip + 2}V2Z`, deep);
        path(`M-2.4 2V${tip + 2}L0 ${tip}L0.6 2Z`, face);
        path(`M-2.4 ${tip + 2}L0 ${tip}L2.1 ${tip + 2}L0 ${tip + 3}Z`, light);
        rod(-2, tip + 2, -1.8, 0, 0.55, light);
      } else if (name === "Salt") {
        path("M-3 1V-4L-1 -5H3V0L1 1Z", deep);
        path("M-3 1V-4H1V1Z", face);
        path("M-3 -4L-1 -5H3L1 -4Z", light);
        rod(-2.6, -4, -2.6, -1, 0.55, light);
      } else if (name === "River glass" || name === "Opal" || name === "Amber") {
        const height = name === "River glass" ? 4.4 : 3.1;
        disc(0, -1.5, 3, height, deep);
        disc(0, -2, 2.6, height - 0.5, wash(-2, -5, 1, 0, light, face, deep));
        path("M-2 -1Q-0.5 0 1.8 -2", light, 0.48);
        disc(-1.1, -3.3, 0.68, 0.46, "#fffae0");
      } else {
        path("M-3 2L-3 -2L-1 -4L2 -3L3 0L2 2Z", deep);
        path("M-3 -2L-1 -4L1 -2L0 1L-2.5 2Z", face);
        path("M-2.7 -2L-1 -4L2 -3L0 -2Z", light);
        rod(-2, -1.8, -1.7, 0, 0.6, light);
      }
      ink.restore();
    }
  } else {
    const stalks = {
      Barley: ["#ab6e2e", "#fbd87c"],
      Flax: ["#677d43", "#91b1f5"],
      Reeds: ["#73783c", "#a85e31"],
      Hemp: ["#465d35", "#abb855"],
      Madder: ["#88372c", "#eb7651"],
    }[name];
    if (!stalks) throw Error(`Missing harvest art: ${name}`);
    for (let stem = 0; stem < 15; stem++) {
      const offset = stem - 7,
        tip = offset * 1.16 + 1,
        top = -15 - 3 * Math.cos(stem * 2.5) - stem * 0.18;
      rod(offset * 0.56, -6, tip, top, 1.1, stalks[0]);
      if (name === "Flax") disc(tip, top, 1.45, 1.25, stalks[1]);
      else rod(tip, top, tip - offset * 0.15, top + 3, 1.35, stalks[1]);
      rod(tip - 0.5, top, tip, top + 0.4, 0.6, "#ffe3a3");
    }
    rod(-5, -11, 6, -10, 1.7, umber);
    rod(-5, -11.5, 6, -10.5, 0.7, "#e9bf75");
  }
  ink.globalCompositeOperation = "source-atop";
  scumble(ink, "M-12 -24H12V0H-12Z", -12, -24, 24, 24, 1.4);
  harvestPaint.set(name, art);
  return art;
}
