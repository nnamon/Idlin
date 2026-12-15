function paintSpring(tools, checkShore) {
  const {
    brush,
    local,
    rand,
    pick,
    patch,
    path,
    stroke,
    wash,
    mist,
    spray,
    scatter,
    column,
    orchardTree,
    spire,
    ivy,
  } = tools;
  const { sin, cos, PI } = Math;
  const laurel = ["#162d2a", "#243e36", "#416049", "#758050", "#b3b977"];
  const shell = ["#8c7965", "#a48f75", "#b9a68a", "#d3c5aa", "#ddcfb2"];
  const flecks = ["#3c404053", "#fff9de45", "#75654d44"];
  const water =
    "M-77 -154C-66 -211 22 -238 104 -216Q194 -203 209 -136C209 -95 158 -57 90 -54Q51 -62 24 -49C-11 -43 -22 -78 -41 -91Q-78 -129 -77 -154Z";
  checkShore("Opal", water);
  mist(54, -199, 371, 235, "#1e3735fb");
  mist(32, -129, 277, 218, "#182b2cfc");
  for (const [root, foot, height] of [
    [-153, -240, 149],
    [-112, -235, 211],
    [-87, -235, 132],
    [126, -243, 178],
    [153, -232, 229],
    [216, -202, 125],
    [250, -164, 149],
  ])
    spire(root, foot, height, laurel);
  for (const [root, foot, size, lean] of [
    [-26, -278, 1.01, -0.4],
    [213, -231, 1.08, 0.24],
    [-94, -268, 0.82, -0.12],
    [111, -229, 0.67, 0.41],
  ])
    orchardTree(root, foot, size, lean, root === -94);
  function thicket(left, base, span, rise) {
    mist(left, base, span * 1.35, rise * 2.3, "#182a29ef");
    for (let bunch = 0; bunch < span * 0.72; bunch++) {
      const offset = rand(2) - 1;
      spray(
        left + offset * span,
        base + rand(rise) - rise * 0.46,
        5 + rand(15),
        3 + rand(rise) * Math.sqrt(1 - offset ** 2),
        laurel,
        83,
        3.2,
        -0.19,
      );
    }
  }
  thicket(41, -248, 201, 19);
  const court =
    "M-160 -167C-134 -273 48 -299 184 -245Q274 -211 254 -115Q246 -35 138 2L51 38 -40 13 -107 -54Z";
  path(court, wash(-265, 32, "#414d45", "#a09575", "#716659", "#cabc95"));
  brush.save();
  brush.clip(new Path2D(court));
  for (let row = 0; row < 27; row++) {
    const level = -257 + row * 11;
    stroke(-170, level, 269, level, "#302e2b89", 1.2);
    for (let across = -165 + rand(23); across < 260; across += 19 + rand(20)) {
      stroke(across, level, across - 8, level + 11, "#3a393395", 1);
      stroke(across + 1, level + 1, across + 18, level + 1, "#dfd6b397", 0.84);
      scatter(across, level + 5, 12, 5, flecks, 14, 2.9);
    }
  }
  mist(-51, -43, 141, 91, "#9a875df5");
  mist(144, -51, 125, 74, "#243130be");
  brush.restore();
  const terrace = "M-92 -152C-87 -278 230 -300 235 -131";
  for (const [offset, width, colour] of [
    [0, 24, "#3b3930"],
    [-7, 21, "#786853"],
    [-14, 23, "#514737"],
    [-18, 24, "#baaa89"],
    [-21, 21, "#d8cbb0"],
  ])
    local(0, offset, 1, () => path(terrace, colour, width));
  const coping = document.createElementNS("http://www.w3.org/2000/svg", "path");
  coping.setAttribute("d", terrace);
  for (let along = 0; along < coping.getTotalLength(); along += 14 + rand(11)) {
    const block = coping.getPointAtLength(along);
    const next = coping.getPointAtLength(along + 1);
    local(block.x, block.y - 21, 1, () => {
      brush.rotate(Math.atan2(next.y - block.y, next.x - block.x));
      stroke(0, -10, 1, 10, "#4c453aaa", 1.2);
      stroke(1, -10, 2, 10, "#fff3ce", 0.8);
      scatter(7, 0, 11, 10, flecks, 47, 2.4);
    });
  }
  for (const [left, base, height] of [
    [-91, -154, 39],
    [-79, -198, 100],
    [-56, -235, 68],
    [148, -235, 111],
    [197, -200, 88],
    [226, -167, 34],
  ]) {
    column(left, base, 19, height);
    ivy(left - 8, base - height + 7, height * 0.52, 11);
  }
  local(44, -221, 1, () => {
    path(
      "M-76 0V-73L-61 -76A61 61 0 0 1 61 -76L76 -73V0Z",
      wash(-140, 0, "#dfd2aa", "#aa987d", "#746352", "#394440"),
    );
    path("M-53 -5V-75A53 53 0 0 1 53 -75V-5Z", wash(-123, -3, "#2a3636", "#46504a", "#162d2c"));
    for (let ray = 0; ray < 17; ray++) {
      const angle = PI + (ray * PI) / 17;
      const tip = (offset, length) =>
        `${cos(angle + offset) * length} ${-75 + sin(angle + offset) * length}`;
      path(`M${tip(0, 53)}L${tip(0, 66)} ${tip(0.17, 66)} ${tip(0.17, 53)}Z`, pick(shell));
      path(
        `M0 -48Q${tip(0.09, 61)} ${tip(0, 47)}Q${tip(0, 26)} 0 -48`,
        ray < 7 ? "#92846b" : "#695e4d",
        3.4,
      );
      stroke(0, -48, cos(angle) * 43, -75 + sin(angle) * 43, "#e3cda168", 1.1);
    }
    path("M-66 -75A66 66 0 0 1 66 -75", "#4e463d", 3);
    path("M-68 -75A68 68 0 0 1 68 -75", "#eedeba", 2);
    for (const side of [-1, 1]) column(side * 63, -3, 19, 73);
    scatter(0, -93, 57, 41, flecks, 521, 2.6);
    path(
      "M-41 -38Q0 -46 41 -38L37 -31Q28 -19 7 -20L14 -3H-14L-7 -20Q-32 -20 -41 -38Z",
      wash(-40, -4, "#ecd6a8", "#aa9476", "#4d4841", "#8f8366"),
    );
    patch(0, -38, 41, 4, "#423b35");
    patch(0, -37, 38, 2, "#93aaa0");
    path("M-39 -36Q0 -30 39 -36", "#dfcfaa", 2);
    ivy(36, -123, 57, 21);
    ivy(-72, -75, 41, 24);
  });
  const reflected = new OffscreenCanvas(320, 166);
  const origin = brush.getTransform();
  reflected
    .getContext("2d")
    .drawImage(brush.canvas, origin.e - 95, origin.f - 383, 320, 166, 0, 0, 320, 166);
  const rim = document.createElementNS("http://www.w3.org/2000/svg", "path");
  rim.setAttribute("d", water);
  const length = rim.getTotalLength();
  path(water, "#343f39", 14);
  for (let along = 0; along < length; ) {
    const start = rim.getPointAtLength(along);
    along += 7 + rand(15);
    const end = rim.getPointAtLength(along);
    if (start.y < -182) continue;
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const span = Math.hypot(end.x - start.x, end.y - start.y);
    local(start.x, start.y, 1, () => {
      brush.rotate(angle);
      path(`M0 -6L${span - 2} -7 ${span} -2 ${span - 1} 4 2 5Z`, pick(shell));
      stroke(1, -5, span - 2, -6, "#f4e5c391", 1);
      scatter(span / 2, 0, span * 0.6, 6, flecks, 22, 1.8);
    });
  }
  path(water, wash(-225, -52, "#254446", "#387071", "#6f9e91", "#a1bbaa"));
  brush.save();
  brush.clip(new Path2D(water));
  mist(69, -105, 145, 55, "#c4e3c68a");
  for (let row = 0; row < 166; row++) {
    brush.globalAlpha = 0.64 * (1 - row / 185);
    brush.drawImage(
      reflected,
      0,
      165 - row,
      320,
      1,
      -95 + (rand(2) - 1) * (2 + row / 14),
      -218 + row,
      320,
      1,
    );
  }
  brush.globalAlpha = 1;
  path(water, "#21373387", 8);
  for (let glint = 0; glint < 2050; glint++)
    patch(
      rand(322) - 105,
      rand(190) - 230,
      rand(8),
      rand(1.1),
      pick(["#e5ead753", "#213f4257", "#cae7da4a", "#12313343"]),
    );
  for (const [left, base] of [
    [-52, -131],
    [164, -154],
    [129, -77],
    [-8, -85],
  ]) {
    for (let leaf = 0; leaf < 36; leaf++) {
      const across = left + rand(58) - 29,
        top = base + rand(21) - 10,
        span = 2 + rand(5);
      patch(across, top + 1, span, span * 0.37, "#142f30b3");
      patch(across, top, span, span * 0.37, pick(laurel.slice(2)));
      stroke(across - span * 0.6, top - 1, across, top - 1, "#d3da9d", 0.84);
      if (leaf % 11 === 0)
        for (let petal = 0; petal < 6; petal++)
          patch(across, top - 2, 1, 3, pick(["#fff5e1", "#d6b2b0"]), petal * 0.54);
    }
  }
  brush.restore();
  for (const [left, base] of [
    [14, -211],
    [30, -211],
    [70, -211],
    [82, -211],
  ])
    scatter(left, base, 12, 3, ["#ddf9efb5", "#a4cadac0"], 46, 2.2);
  for (const [left, base, wide, rise] of [
    [-85, -174, 14, 9],
    [-199, -188, 21, 12],
    [-167, -132, 19, 12],
    [114, 9, 50, 13],
    [36, 36, 35, 12],
    [-114, -71, 18, 10],
    [214, -194, 53, 19],
    [241, -118, 41, 22],
    [173, -35, 51, 17],
    [89, 34, 52, 13],
    [-51, 24, 64, 12],
    [-94, -5, 40, 21],
  ])
    thicket(left, base, wide, rise);
  orchardTree(218, -66, 0.94, 0.23, true);
  for (const [left, base] of [
    [-92, -147],
    [-41, -95],
    [26, -48],
    [108, -50],
    [156, -64],
    [-124, -90],
    [-73, -34],
    [137, -8],
  ]) {
    for (let shoot = 0; shoot < 19; shoot++) {
      const root = left + rand(29) - 14,
        bottom = base + rand(10) - 5;
      spray(root, bottom, 5, 3, laurel, 13, 1.8, -0.6);
      if (shoot % 3 === 0)
        scatter(root, bottom - 3, 4, 2, ["#c7a7aa", "#f8e2cd", "#a55567"], 13, 1.25);
    }
  }
  mist(13, 8, 128, 48, "#494636ce");
  scatter(22, -20, 82, 20, ["#514943", "#706258", "#ab9b7d", "#ddd0b0"], 348, 3.1, -0.13);
}
