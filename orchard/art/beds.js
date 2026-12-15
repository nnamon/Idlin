const basinBeds = {
  Flax: [
    [-41, -31],
    [-13, -28],
    [19, -26],
    [-57, -13],
    [-26, -9],
    [13, -7],
  ],
  Reeds: [
    [94, -25],
    [74, -17],
    [99, -7],
    [53, -5],
    [81, 7],
    [23, 4],
  ],
  Hemp: [
    [24, -42],
    [53, -40],
    [83, -27],
    [31, -22],
    [45, -15],
    [16, 6],
  ],
  Madder: [
    [-54, -40],
    [-22, -36],
    [12, -33],
    [-46, -23],
    [-13, -18],
    [21, -13],
  ],
};
const bedSheets = new Map();

function paintBed(name) {
  const sheet = new OffscreenCanvas(6 * 112, 2 * 112);
  const ink = sheet.getContext("2d");
  ink.scale(2, 2);
  ink.lineCap = "round";
  function mark(left, top, width, height, angle, pigment) {
    ink.fillStyle = pigment;
    ink.beginPath();
    ink.ellipse(left, top, width, height, angle, 0, Math.PI * 2);
    ink.fill();
  }
  function stem(left, foot, tip, top, bend, tone, width) {
    ink.strokeStyle = tone;
    ink.lineWidth = width;
    ink.beginPath();
    ink.moveTo(left, foot);
    ink.quadraticCurveTo(left + bend, top * 0.68 + foot * 0.32, tip, top);
    ink.stroke();
  }
  const rush = name === "Reeds",
    dye = name === "Madder",
    fibre = name === "Hemp";
  const stems = rush ? 23 : dye ? 37 : fibre ? 22 : 40;
  const leaves = rush
    ? ["#354439", "#6c7336", "#b0a759", "#e3cb84"]
    : dye
      ? ["#363d28", "#5e642c", "#83903e", "#b8ba68"]
      : fibre
        ? ["#203a33", "#3b5a36", "#718340", "#b0b969"]
        : ["#28433d", "#496342", "#819850", "#c1c580"];
  for (const [column, [across]] of basinBeds[name].entries()) {
    let seed = 8712 + column * 31 + across;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const growth = 0.72 + random() * 0.25;
    const shoots = Array.from({ length: stems }, () => {
      const left = (random() - 0.5) * 28;
      const foot = (random() - 0.5) * 12 + left * 0.16;
      const height = (rush ? 34 : fibre ? 29 : dye ? 16 : 19) * growth * (0.39 + random() * 0.65);
      const lean = left * 0.18 + random() * 7 - 2.3;
      return { left, foot, height, lean };
    }).sort((first, second) => first.foot - second.foot);
    for (const cut of [false, true]) {
      ink.save();
      ink.translate(28 + column * 56, 44 + Number(cut) * 56);
      for (let band = 0; band < 4; band++)
        mark(4 - band, 1, 22 - band * 2, 6 - band * 0.85, 0.13, rush ? "#142b312e" : "#27251c23");
      for (const [index, { left, foot, height, lean }] of shoots.entries()) {
        const root = left + lean;
        const tip = foot - height;
        const light = index % 3 === 0 ? 3 : 2;
        const shade = foot < 0 ? 0 : 1;
        mark(left, foot, 3.7, 1.2, lean * 0.12, rush ? "#64766aab" : "#654f3680");
        mark(left - 1, foot + 1, 2.8, 0.75, -0.2, rush ? "#aec0a890" : "#a9a56991");
        if (cut) {
          if (dye) {
            mark(left, foot - 1, 2.9, 0.8, lean * 0.25, index % 4 ? "#442e24" : "#bb6541");
          } else {
            const stump = height * 0.18;
            stem(left, foot, left + lean * 0.2, foot - stump, 0, leaves[shade], 1.4);
            mark(left + lean * 0.2, foot - stump, 0.86, 0.53, 0.2, "#d5b878");
          }
          continue;
        }
        stem(left, foot, root, tip, -0.36 * lean, leaves[shade], rush ? 1.6 : 1.15);
        stem(left - 0.35, foot, root - 0.35, tip, -0.36 * lean, leaves[light], 0.54);
        if (rush) {
          stem(left, foot, left - lean * 1.7, tip + 6, -lean * 0.46, leaves[light - 1], 1.22);
          if (index % 3 === 0) {
            mark(root, tip + 2.2, 1.5, 4.8, lean * 0.07, "#512e23");
            mark(root - 0.45, tip + 1, 0.66, 3.6, lean * 0.07, "#b26334");
            mark(root - 0.6, tip - 2, 0.6, 1, 0.1, "#f0c385");
          }
        } else if (fibre) {
          for (const side of [-1, 1])
            for (let blade = 0; blade < 4; blade++) {
              const angle = side * (0.24 + blade * 0.41) + lean * 0.13;
              mark(
                root + Math.sin(angle) * 4,
                tip - Math.cos(angle) * 4,
                1,
                4.4,
                angle,
                leaves[blade === 1 ? light : shade],
              );
              mark(
                left + side * 3,
                tip + height * (0.34 + blade * 0.14),
                0.86,
                3.6,
                side * 1.18 + lean * 0.15,
                leaves[blade % 2 ? light - 1 : shade],
              );
            }
        } else if (dye) {
          for (let whorl = 0; whorl < 3; whorl++) {
            const angle = whorl * 1.04 + lean;
            mark(root, tip, 4.3, 1.13, angle, leaves[whorl === 1 ? light : shade]);
          }
          if (index % 3 === 0) {
            mark(root, tip, 1.8, 1.45, 0, "#672d29");
            mark(root - 0.4, tip - 0.7, 1.2, 0.85, 0, "#d98846");
          }
        } else {
          mark(left, tip + height * 0.48, 0.64, 3.3, -0.57, leaves[light]);
          if (index % 3 === 1) continue;
          for (let petal = 0; petal < 5; petal++) {
            const angle = petal * 1.257 + lean;
            mark(
              root + Math.cos(angle) * 1.15,
              tip + Math.sin(angle) * 0.85,
              1.24,
              0.78,
              angle,
              petal < 3 ? "#6885bd" : "#b9cbef",
            );
          }
          mark(root, tip, 0.66, 0.55, 0, "#ffe6b3");
        }
      }
      ink.restore();
    }
  }
  return sheet;
}

function drawBed(ink, site, left, base) {
  const layout = basinBeds[site.name];
  if (!layout) return;
  if (!bedSheets.has(site.name)) bedSheets.set(site.name, paintBed(site.name));
  const sheet = bedSheets.get(site.name);
  ink.save();
  ink.globalAlpha *= 0.92;
  for (let index = 0; index < layout.length; index++) {
    const [offset, level] = layout[index];
    const cut =
      site.name === "Madder" ? site.picked & (1 << index) : index * site.yieldSize >= site.stock;
    ink.drawImage(
      sheet,
      index * 112,
      cut ? 112 : 0,
      112,
      112,
      left + offset - 28,
      base + level - 44,
      56,
      56,
    );
  }
  ink.restore();
}
