const guardRewards = new Map(
  Object.entries(bankGuards).flatMap(([kind, guard]) =>
    guard.loot.map((name, index) => [name, { kind, rank: index + 1 }]),
  ),
);

function paintReward(ink, jewel, fine) {
  const { kind, rank } = jewel;
  paintBareReward(ink, jewel, fine);
  if (!jewel.amber && !jewel.opal) return;
  const { path, disc, wash } = ironwork(ink);
  ink.save();
  if (kind === "keeper" && rank === 1) ink.translate(-6, 7);
  else ink.translate(0, kind === "veil" ? -7 : kind === "keeper" ? 3 : -5);
  if (jewel.opal) {
    if (kind === "keeper" && rank === 2) ink.scale(1.17, 1.17);
    if (kind === "veil") {
      ink.translate(0, -1);
      ink.scale(0.78, 1);
    }
    if (kind === "keeper" && rank === 1) {
      ink.rotate(0.67);
      ink.scale(0.76, 1.14);
    }
    const mount =
      kind === "drake"
        ? "M-6 -2L-3 -5L3 -5L6 -2L0 8Z"
        : kind === "veil"
          ? "M0 -8Q11 5 0 6Q-11 5 0 -8Z"
          : "M-6 -.5Q-5 -5 -1 -6Q4 -6 6 -1Q6 3 1 6Q-5 5 -6 -.5Z";
    path(mount, "#25232b", 2);
    path(mount, wash(-3, -5, 2, 6, "#e4ddc9", "#67757c", "#393442", "#c7b69c"));
    const stone =
      kind === "drake"
        ? "M-4 -2L-2 -3.7H2L4 -2L0 5.2Z"
        : kind === "veil"
          ? "M0 -5.4C-4.5 0 -5 4 0 4.6C5 4 4.5 0 0 -5.4Z"
          : "M-4 0Q-4 -4 0 -4.7Q4 -4 4.2 .2Q4 4 0 4.7Q-3 4 -4 0Z";
    path(stone, wash(-3, -4, 2, 4, "#cadad4", "#569398", "#33465b", "#63828c"));
    ink.save();
    ink.clip(new Path2D(stone));
    path("M-3 1Q-2 -2 3 -2L-.5 .2L1 2Z", "#94dbc7");
    path("M-3 1L-.5 .2L-1 2L-2 2.4Z", "#b7b1df");
    path("M-1 3L1 1L3 .5L2 2.5Z", "#d6ac95");
    path("M-3 -.9Q-2 -3.5 .4 -3.4", "#edead4", 1);
    if (fine) scumble(ink, stone, -4, -5, 9, 10, 0.88);
    ink.restore();
    if (kind === "keeper") path("M-5.7 -.2L-3.9 .6M2 -5.2L1.2 -4M1.4 5.2L.7 4", "#e2cfaa", 1);
    if (kind === "drake") path("M-4 -3L-2 -4H2M-2 3L0 6L2 3", "#e8d19d", 0.85);
    if (kind === "veil") path("M-4 3Q0 7 4 3M-1 -6L0 -5L1 -6", "#d8dbcd", 1);
    ink.restore();
    return;
  }
  const rim = "M-5 -2Q-3 -6 0 -5Q6 -4 5 1Q4 5 0 6Q-6 4 -5 -2Z";
  path(rim, "#2e2230", 2);
  path(rim, wash(-4, -4, 3, 6, "#e2d8b6", "#797168", "#463439", "#baa482"));
  disc(0, 0, 3.7, 4.6, wash(-2, -4, 1, 4, "#673125", "#994625", "#df862d", "#f1c36c"));
  if (fine) {
    scumble(ink, rim, -5, -5, 10, 11, 0.65);
    path("M-2 2l1 -2 1 1 2 -3M1 4l1 -2", "#72341f9c", 0.7);
  }
  path("M-3 -1Q-3 -3 0 -3M-4 2L-3 1M3 2L5 3", "#efdcb9", 1);
  ink.restore();
}
function paintBareReward(ink, { kind, rank }, fine) {
  const { path, rod, disc, wash } = ironwork(ink);
  const elder = rank === 2;
  const dark = "#372834",
    bone = "#dbc79e",
    bronze = "#af764b",
    metal = wash(-10, -13, 9, 11, "#edd39d", "#ad7849", "#685043", "#ce9c5d");
  function backed(shape, paint) {
    path(shape, dark, fine ? 1.8 : 2.9);
    path(shape, paint);
    if (fine) scumble(ink, shape, -17, -17, 34, 34, 0.76);
  }
  function leaf(left, level, angle) {
    ink.save();
    ink.translate(left, level);
    ink.rotate(angle);
    const blade = "M0 1Q-6 -4 1 -12Q5 -4 0 1Z";
    backed(blade, metal);
    if (fine) {
      path("M0 0Q-4 -4 1 -11Q-1 -7 0 0", "#bec19999");
      path("M0 -3l2 -2M0 -6l1.5 -2M0 -5l-2 -2", "#664433a0", 0.7);
    }
    path("M0 0Q-1 -5 1 -10", bone, 1);
    ink.restore();
  }
  if (kind === "keeper") {
    if (!elder) {
      rod(-11, 14, 8, -10, 4, dark);
      rod(-11, 14, 8, -10, 2, bronze);
      for (const stem of [
        [-7, 9, -0.36],
        [-6, 9, 1.5],
        [-2, 3, -0.23],
        [-1, 3, 1.38],
        [4, -4, 0.52],
      ])
        leaf(...stem);
      disc(-8, 10, 3.6, 3.6, dark);
      disc(-8, 10, 2.7, 2.7, "#83aaa0");
      disc(-9, 9, 1.1, 1, bone);
      return;
    }
    for (const side of [-1, 1]) {
      leaf(side * 7, 5, side * 1.21);
      leaf(side * 9, 0, side * 0.83);
      leaf(side * 5, -6, side * 0.52);
    }
    disc(0, 1, 11, 14, dark);
    disc(0, 0, 10, 13, metal);
    disc(0, 0, 8.5, 11.4, wash(-5, -10, 5, 9, "#4e887c", "#20474b", "#132735"));
    if (fine) scumble(ink, "M-8 0C-8 -15 8 -15 8 0C8 15 -8 15 -8 0", -9, -12, 18, 24);
    disc(1, -7, 2.3, 2.3, bone);
    path("M-8 -2Q1 -8 -2 -1Q-6 6 0 6L6 4Q-3 13 -5 4Q-6 1 -4 -2Z", bone);
    path("M-3 5Q0 3 6 -4Q6 5 -3 5", "#d9a95e");
    disc(0, 14, 2.1, 2.5, bone);
  } else if (kind === "drake") {
    if (elder)
      for (const side of [-1, 1]) {
        backed(
          `M${side * 6} 9Q${side * 15} 8 ${side * 17} -11L${side * 9} -6L${side * 10} -16L0 -10Z`,
          metal,
        );
        path(`M${side * 14} -6L${side * 8} 6`, bone, 1.2);
      }
    const scale = "M-11 -6Q-8 -15 0 -13Q10 -12 11 -6Q9 5 0 16Q-10 6 -11 -6Z";
    backed(
      scale,
      elder
        ? wash(-7, -9, 3, 13, "#a8c8ae", "#448782", "#215257", "#232331")
        : wash(-9, -10, 4, 11, "#f5b06a", "#b85836", "#743633", "#38212a"),
    );
    path("M-10 -6Q-4 -14 4 -12M-9 -2Q-6 6 0 14Q3 11 5 7", bone, 1.35);
    path("M-1 -10Q-4 -3 0 12L2 -5Z", elder ? "#aad2bd" : "#e88c51");
    if (fine)
      for (let row = 0; row < 4; row++) {
        const span = 8 - row,
          top = row * 3 - 7;
        path(`M${-span} ${top}q3 4 ${span} 5q5 -2 ${span} -6`, "#250e225c", 1.3);
        path(`M${-span} ${top - 1}q3 4 ${span} 5q5 -2 ${span} -6`, "#f7d79880", 0.7);
      }
    disc(0, -10, 2, 1.7, dark);
    rod(-2, -14, 1, -11, 1.9, bronze);
  } else {
    if (elder) {
      backed(
        "M-1 11Q-16 10 -14 -7L-18 -12L-12 -10L-10 -16Q-10 -2 -3 1L8 -7L10 -17L13 -9L17 -12Q14 9 1 12Z",
        wash(-9, -13, 9, 7, "#d2ddd2", "#67909b", "#344362"),
      );
      path("M-13 -8Q-10 7 1 8Q11 4 12 -7", bone, 1.6);
    }
    const pearl = "M0 -12C-3 -6 -10 0 -8 7C-6 16 7 15 9 6Q10 1 0 -12Z";
    backed(pearl, wash(-5, -4, 6, 12, "#f6f2da", "#a5c7c8", "#617f9b", "#403b58", "#b49583"));
    path("M-5 8Q-1 14 6 8", "#c4dfd7b8", 1.1);
    path("M-6 3Q-5 -4 -1 -5Q-4 -2 -4 3Z", "#fff9ddc4");
    disc(-3, 1, 1.25, 1.5, "#fff9dd");
    path("M-4 -6L0 -13L4 -6L0 -8Z", metal);
    disc(0, -13, 2.5, 3, metal);
    disc(0, -13, 1, 1.4, dark);
  }
}

function laurelClasp(ink) {
  const { path, disc, rod, wash } = ironwork(ink);
  const bronze = wash(-8, -8, 6, 10, "#f2d292", "#896139", "#cdad66", "#6b4227");
  for (const side of [-1, 1]) {
    ink.save();
    ink.scale(side, 1);
    const stem = "M-3 9Q11 4 5 -8";
    path(stem, "#241d20", 3.8);
    path(stem, bronze, 1.8);
    for (const [x, y, a] of [
      [1, 7, 0.1],
      [5, 4, 0.9],
      [6, 1, -0.55],
      [7, -2, 0.6],
      [6, -5, -0.35],
    ]) {
      ink.save();
      ink.translate(x, y);
      ink.rotate(a);
      path("M0 1Q-4 -1 0 -6Q3 -3 0 1Z", "#39262a", 1.3);
      path("M0 1Q-4 -1 0 -6Q3 -3 0 1Z", bronze);
      rod(-0.8, -1, 0, -4, 0.65, "#ebd49b");
      ink.restore();
    }
    ink.restore();
  }
  disc(0, 8, 2, 2, "#d3b378");
}
// Reed sleeve around a flattened green glass flask. Fill from the heel.
function paintCordial(ink, fill = 1, cork = 1) {
  const { path, disc, rod, wash } = ironwork(ink);
  const bottle =
    "M-4 -14L-4 -8C-4 -5 -13 -6 -13 4Q-13 13 -7 16Q0 18 8 16Q13 12 13 4C13 -5 4 -5 4 -8L4 -14Z";
  path(bottle, "#191f20", 2.6);
  path(bottle, wash(-12, -3, 11, 4, "#346456", "#9bb99c", "#51756b", "#193836", "#416352"));
  ink.save();
  ink.clip(new Path2D(bottle));
  const surface = 17 - fill * 21;
  ink.fillStyle = wash(-10, 3, 11, 5, "#70412b", "#d79836", "#8c471f", "#45281e");
  ink.fillRect(-14, surface, 28, 22);
  disc(0, surface, 13, 1.4, "#dda657");
  const basket = "M-14 4Q0 9 14 4L12 18H-11Z";
  path(basket, wash(-12, 6, 10, 12, "#836038", "#bc9355", "#6a482c", "#39291f"));
  for (const x of [-12, -9, -5, 0, 5, 9, 12]) rod(x, 5, x * 0.68, 17, 1.5, "#51341e");
  for (const y of [5, 8, 11, 14]) {
    path("M-13 " + y + "q12 5 26 0", "#422d20", 2);
    path("M-13 " + (y - 0.6) + "q12 5 26 0", "#c09251", 1.2);
    path("M-10 " + (y + 0.2) + "l5 1", "#ecd095", 0.85);
  }
  if (ink.canvas.width === 80) scumble(ink, basket, -14, 4, 28, 15);
  ink.restore();
  path("M-2 -11L-2 -7Q-2 -5 -7 -3L-9 0", "#cee0bf", 1.5);
  path("M10 0Q12 2 11 5", "#738f76", 1);
  disc(-9, 2, 1, 1.6, "#fff5cf");
  if (cork > 0) {
    ink.save();
    ink.translate(0, -(1 - cork) * 9);
    path("M-3 -17H3L2 -13H-2Z", "#432a22", 2);
    path("M-3 -17H3L2 -13H-2Z", "#905336");
    disc(0, -17, 3.3, 1.2, "#e0aa71");
    ink.restore();
  }
  rod(-4, -13, 4, -13, 3, "#214237");
  rod(-4, -14, 1, -14, 1.1, "#d6e4c8");
  path("M-4 -9Q1 -7 5 -9Q12 -10 14 -5Q8 -4 5 -9L9 -1", "#612829", 2);
  path("M-3 -10L3 -9M6 -9L11 -8", "#c16a46", 1);
}
function itemStudy(name, jewel) {
  const rewardName = name.replace(/^#\d+ /, "");
  if (rewardName === "Glass blade") name = "Glass inlay";
  if (rewardName === "Runner’s kit") name = "Ice cleats";
  if (guardRewards.has(rewardName)) name = rewardName;
  if (name === "sash" || /^#[0-9]+ Silver sash$/.test(name)) name = "Silver sash";
  if (name === "laurel" || /^#[0-9]+ Laurel cloak$/.test(name)) name = "Laurel cloak";
  if (name.startsWith("#")) {
    const reward = name
      .toLowerCase()
      .match(
        /\b(short blade|long blade|great blade|short bow|long bow|war bow|carbine|long musket|musket|thorn switch|briar staff|elder staff|padded coat|tawny mantle|silver mantle|field reel|charm)\b/,
      );
    if (reward) name = reward[1].replace(" ", "_");
  }
  const blade = ["short_blade", "long_blade", "great_blade"].indexOf(name);
  const bow = ["short_bow", "long_bow", "war_bow"].indexOf(name);
  const gun = ["carbine", "musket", "long_musket"].indexOf(name);
  const staff = ["thorn_switch", "briar_staff", "elder_staff"].indexOf(name);
  if (gun >= 0) name = "Musket";
  if (staff >= 0) name = "Briar";
  if (blade >= 0) name = "Sword";
  if (bow >= 0) name = "Bow";
  const icon = document.createElement("canvas");
  icon.width = icon.height = 80;
  icon.setAttribute("aria-hidden", "true");
  const ink = icon.getContext("2d");
  ink.translate(40, 40);
  ink.scale(2, 2);
  const { path, rod, disc, wash } = ironwork(ink);
  const gold = wash(-10, -12, 12, 10, "#95572a", "#ffecb0", "#b66a39", "#fae0a1", "#74452e");
  const steel = wash(-8, -14, 6, 12, "#e9ece3", "#829998", "#463446", "#9cb6b6");
  const glass = wash(-9, -9, 8, 15, "#fffced", "#84d5cd", "#288484", "#29334c");
  const dark = "#141723";
  if (name === "field_reel") {
    ink.rotate(-0.45);
    disc(0, -9, 14, 6, dark);
    disc(0, -9, 13, 5, steel);
    path(
      "M-10 -9Q0 -5 10 -9L10 9Q0 14 -10 9Z",
      wash(-10, 0, 10, 0, "#65402a", "#d6af6b", "#fff1bb", "#976238", "#502d23"),
    );
    for (let y = -7; y <= 8; y += 3) path("M-10 " + y + "q9 5 20 0", "#674524", 1);
    path("M10 3Q18 5 14 14Q12 18 9 15", gold, 1.6);
    disc(0, 9, 14, 6, dark);
    disc(0, 9, 13, 5, steel);
    disc(0, 10, 6, 4, gold);
    disc(0, 10, 3, 2, dark);
    ink.rotate(0.45);
  } else if (name === "charm") {
    path("M-15 -17 Q-12 -3 0 1 Q12 -3 15 -17", dark, 2.5);
    path("M-15 -17 Q-12 -3 0 1 Q12 -3 15 -17", gold, 1.2);
    disc(0, 0, 3, 4, gold);
    disc(0, 7, 10, 11, dark);
    disc(0, 7, 9, 10, gold);
    disc(0, 7, 6, 8, glass);
    path("M-4 6 Q-2 1 2 2", "#f9ffeccc", 1.5);
    path("M0 -2L2 1L0 4L-2 1Z", gold);
  } else if (name === "padded_coat") {
    const coat =
      "M-5 -16L-13 -12L-18 5L-13 7L-9 -1L-12 15Q0 19 12 15L9 -1L13 7L18 5L13 -12L5 -16Q0 -11 -5 -16Z";
    path(coat, dark, 2.4);
    path(coat, wash(-12, -8, 12, -2, "#47787a", "#244049", "#518183", "#1a2e39"));
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) rod(0, i * 5 - 6, side * 8, i * 5 - 10, 1, "#152830a8");
      rod(side * 6, -15, 0, -7, 2, gold);
    }
    scumble(ink, coat, -18, -16, 36, 34, 1.1);
    rod(0, -7, 0, 16, 1.2, gold);
    rod(-10, 3, 10, 3, 3.5, "#612f1f");
    disc(0, 3, 2.6, 2, gold);
  } else if (name === "Pear cordial") paintCordial(ink);
  else if (salvageParts.has(name)) paintSalvage(ink, salvageParts.get(name));
  else if (guardRewards.has(name)) paintReward(ink, jewel ?? guardRewards.get(name), true);
  else if (name === "Laurel cloak") {
    const wrap =
      "M-15 14Q-12 2 -11 -8L-4 -15Q0 -11 6 -14L12 -7Q10 1 16 12L10 15Q3 6 1 -3Q-1 6 -6 15Z";
    path(wrap, dark, 2);
    path(wrap, wash(-11, -8, 9, 3, "#7f844a", "#334933", "#192d29", "#607545", "#243e30"));
    path("M-14 12L-7 13Q-2 6 0 -3M11 13L15 11", "#d5b77d", 1);
    path("M-9 -9Q-4 -4 9 -10M-9 -5Q0 -2 10 -7", "#8a925b", 1.3);
    scumble(ink, wrap, -16, -16, 32, 32, 1.1);
    ink.translate(-1, -6);
    ink.scale(0.5, 0.5);
    laurelClasp(ink);
  } else if (name === "Silver sash") {
    ink.rotate(0.32);
    for (const x of [-4, 3]) {
      ink.translate(x, 0);
      const strip = "M-6 -12Q-2 -7 -5 10L1 16L6 9Q3 -3 6 -12Z";
      path(strip, dark, 1.6);
      path(strip, wash(-5, -2, 6, 0, "#352738", "#8a7893", "#464061", "#afa0af", "#3d324e"));
      path("M-4 7L1 12L5 7M-4 -9L-3 5", steel, 1.3);
      path("M1 7Q-5 1 1 -6Q6 1 1 7", "#e2d9bb");
      scumble(ink, strip, -6, -12, 12, 28, 1.1);
      ink.translate(-x, 0);
      ink.rotate(-0.66);
    }
    disc(-3, -11, 4, 3, steel);
  } else if (name === "Sword") {
    ink.rotate(0.74);
    if (blade === 0) ink.scale(1, 0.76);
    if (blade === 2) ink.scale(1.22, 1.12);
    path("M-2 7L-1.6 -14L0 -20L1.6 -14L2 7Z", steel);
    path("M0 -19L0 7L-1.8 7L-1.4 -14Z", "#d5dfd8");
    rod(0, 7, 0, 16, 3.1, "#542c24");
    path("M-7 9Q0 5 7 9", dark, 3.5);
    path("M-7 8Q0 4 7 8", gold, 2.2);
    disc(0, 7, 1.6, 1.7, glass);
    disc(0, 16, 2.2, 2.4, gold);
  } else if (name === "Bow" || name === "Briar" || name === "Musket") {
    ink.rotate(name === "Bow" ? 0.65 : -0.71);
    ink.scale(0.64, 0.64);
    if (name === "Musket") ink.translate(-20, 0);
    if (name === "Bow") ink.translate(5, 0);
    const index = Math.max(bow, gun, staff);
    paintBasinArm(ink, name, 0, 0, 0, 1, index >= 0 ? { index } : undefined);
  } else if (name === "Skill") {
    for (const side of [-1, 1]) {
      path(`M0 14Q${side * 17} 3 ${side * 10} -11`, gold, 1.5);
      for (let leaf = 0; leaf < 4; leaf++) {
        const across = side * (5 + leaf * 2),
          top = 10 - leaf * 6;
        path(`M${across} ${top}q${side * 7} -1 ${side * 6} -6q${-side * 6} 0 ${-side * 6} 6`, gold);
      }
    }
    path("M0 -16Q2 -6 7 -5Q2 -5 0 5Q-2 -5 -7 -5Q-2 -6 0 -16", glass);
  } else if (/feather/i.test(name)) {
    const feather = "M-10 12Q-13 0 -1 -8L-2 -4Q2 -12 13 -16L9 -4L6 -3L8 -2Q1 9 -10 12Z";
    path(feather, /Red/.test(name) ? wash(0, -14, 5, 9, "#ffc97f", "#cb4f30", "#743032") : steel);
    path("M-14 16Q-3 5 9 -12", "#f3dcab", 1.6);
  } else if (/seal/i.test(name)) {
    for (let petal = 0; petal < 8; petal++) {
      ink.rotate(Math.PI / 4);
      path("M0 -5Q-6 -10 0 -16Q6 -10 0 -5", gold);
    }
    disc(0, 0, 10, 11, dark);
    disc(0, 0, 9, 10, gold);
    disc(0, 0, 7, 8, wash(-2, -7, 1, 9, "#fdeb9c", "#eda628", "#652532"));
    disc(-2, -4, 2, 1.7, "#fffbe8");
  } else if (/mantle/i.test(name)) {
    const silver = /silver/i.test(name);
    const shade = silver ? "#1d2236" : "#371f2a";
    const light = silver ? "#c2ced0" : "#e8be87";
    const fur = silver ? "#748391" : "#9f623f";
    const under = silver ? "#39394b" : "#56372f";
    const wool = wash(-15, -6, 13, 10, shade, fur, light, under, shade, fur);
    path("M-12 -9 Q0 -18 12 -9 L17 12 Q0 21 -17 12Z", dark);
    path("M-11 -9 Q0 -16 11 -9 L16 11 Q0 20 -16 11Z", wool);
    path("M-7 -5 L-10 13 L-3 1 L-4 15 L2 15 L0 -5 L9 14 L6 -7Z", shade);
    path("M-15 10 Q0 18 15 10", light, 1.1);
    path(
      "M-16 -5 Q-10 -18 0 -16 Q10 -18 16 -5 L12 -6 L13 -2 L8 -3 L6 1 L0 -1 L-6 1 L-9 -4 L-14 -2 L-12 -6Z",
      under,
    );
    path(
      "M-15 -7 Q-10 -18 0 -16 Q10 -18 15 -7 L11 -8 L9 -4 L5 -6 L0 -2 L-6 -6 L-10 -4 L-11 -8Z",
      wash(0, -16, 0, -3, light, fur, under),
    );
    path("M-8 -13 Q0 -17 8 -13 Q0 -2 -8 -13", dark);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = side * (3 + i * 2);
        rod(x, -7 - i, x + side * 1.6, -4 - i, silver ? 1.6 : 1, light);
      }
    }
    disc(0, -3, 2.6, 2.6, gold);
    disc(0, -3, 1.3, 1.3, glass);
  } else if (/pelt|harness/.test(name)) {
    path(
      "M-16 9L-9 -11L1 -15L10 -11L16 10L9 7L10 14L-2 9L-10 13L-9 6Z",
      /Silver/.test(name) ? steel : gold,
    );
    path("M-9 -10Q0 5 10 -10L4 -13L-5 -13Z", dark);
    for (const side of [-1, 1]) rod(0, 1, side * 10, -8, 2, "#f7e4b9");
    disc(0, 2, 3, 3, glass);
  } else if (/glass|inlay|cleats|iron|tusk/i.test(name)) {
    ink.rotate(0.54);
    path("M-7 -8L0 -17L7 -8L5 12L0 17L-7 8Z", /iron|cleats/.test(name) ? steel : glass);
    path("M0 -17L2 -5L0 17L7 -8Z", "#ffffff77");
    rod(-6, -7, -6, 7, 1.5, "#fff6dc");
    if (name !== "River glass") rod(-10, 7, 10, 7, 3, gold);
  } else if (/fuel|resin|oil/i.test(name)) {
    path(
      "M-4 -12H4L5 -6Q16 0 10 12Q0 17 -10 12Q-15 0 -5 -6Z",
      wash(-11, 1, 10, 0, "#763424", "#ffc36f", "#b74f20", "#47272a"),
    );
    rod(-5, -12, 5, -12, 5, gold);
    rod(-6, 0, -7, 5, 2, "#fff3c0");
  } else {
    for (let spoke = 0; spoke < 10; spoke++) {
      ink.rotate(Math.PI / 5);
      rod(0, -7, 0, -14, 4, gold);
    }
    disc(0, 0, 12, 12, gold);
    disc(0, 0, 9, 9, dark);
    for (let spoke = 0; spoke < 6; spoke++) {
      ink.rotate(Math.PI / 3);
      rod(0, 0, 0, -10, 2.3, steel);
    }
    disc(0, 0, 5, 5, gold);
    disc(0, 0, 2, 2, dark);
  }
  return icon;
}

function wovenBorder() {
  const { path, rod } = ironwork(pen);
  for (const side of [-1, 1]) {
    pen.save();
    pen.scale(side, 1);
    rod(6.45, 0, 6, 23, 0.8, "#946036");
    path("M6 1Q4 4 5.7 7T5.7 13T5.7 19L5 23", "#f0cd84", 0.62);
    for (const level of [4, 10, 16]) {
      pen.save();
      pen.translate(5, level);
      path("M0 1Q-1.8 0 -1.6 -1.9Q0 -1 0 1", "#ffdda1");
      pen.restore();
    }
    pen.restore();
  }
}

function courtReel(clock) {
  const { rod, disc, wash } = ironwork(pen);
  const worker = town.crew.find((member) => member.work?.stitching);
  const turn = worker ? ((worker.work.beat + (clock % 1)) * Math.PI) / 6.5 : 0;
  pen.save();
  pen.translate(436, 416);
  disc(0, 1, 10, 2, "#21182399");
  rod(-8, 0, 8, 0, 3, "#472429");
  rod(-8, -1, 7, -1, 1, "#be7950");
  pen.save();
  pen.translate(0, -8);
  pen.scale(0.49, 0.49);
  pen.rotate(0.16);
  paintSalvage(pen, salvageParts.get("Reel bearing"));
  pen.restore();
  pen.translate(0, -9);
  disc(0, 0, 3, 3, wash(-2, -2, 2, 3, "#ffe0a4", "#995431", "#43262a"));
  pen.rotate(turn);
  rod(0, 0, 0, 4.3, 1.3, "#c29866");
  disc(0, 4.3, 1.1, 1, "#ffda8b");
  pen.restore();
}

function deckTrades(camera, clock) {
  const { rod, disc, path, wash } = ironwork(pen);
  const [left, base] = camera.project(0, 0);
  pen.save();
  pen.translate(left, base);
  pen.scale(camera.zoom, camera.zoom);
  const brass = "#e8bc76",
    iron = "#282530";
  function spool(across, level, turn) {
    pen.save();
    pen.translate(across, level);
    pen.rotate(turn);
    disc(0, 0, 10, 10, iron);
    disc(0, 0, 9, 9, brass);
    disc(0, 0, 7.6, 7.6, "#493638");
    for (let spoke = 0; spoke < 5; spoke++) {
      pen.rotate(Math.PI * 0.4);
      rod(0, 0, 8, 0, 1.45, "#bc8650");
    }
    disc(0, 0, 2.6, 2.6, brass);
    pen.restore();
  }
  const worker = town.crew.find(
    (member) => member.work?.riveting || (member === town.freight?.smith && member.work?.setting),
  );
  const turn = worker ? (worker.work.beat ?? town.travel) * 0.4 + (clock % 1) * 0.4 : 0;
  disc(609, 390, 32, 4, "#18151f75");
  path("M577 383L602 364L634 365L637 391H589Z", "#382b28");
  path("M584 382L605 368H631L634 386H594Z", "#865032");
  rod(578, 377, 605, 363, 3, iron);
  rod(578, 376, 605, 362, 1, brass);
  rod(593, 389, 637, 389, 3, iron);
  for (const level of [359, 378]) rod(604, level, 628, level, 2, iron);
  rod(603, 370, 603, 389, 5, iron);
  rod(629, 370, 629, 389, 5, iron);
  spool(604, 369, turn);
  spool(628, 369, turn);
  if (town.parts) {
    for (let index = 0; index < Math.min(town.parts, 4); index++) {
      const home = 603 + index * 8;
      disc(home, 386, 5, 6, iron);
      disc(home, 385, 4, 5, brass);
      disc(home, 385, 2.5, 3.5, iron);
    }
  }
  const brocade = town.reelBearing === "installed";
  if (brocade) courtReel(clock);
  for (const member of town.crew) {
    if (!member.embroidery || !member.work?.stitching) continue;
    const across = colourPosition(member.embroidery.slot);
    const sash = member.embroidery.client;
    const phase = (member.work.beat + (clock % 1)) / 78;
    const [, dye, light, trim] =
      clothDyes[member.look.dye] ?? atlas.dyes[costumes.get(member.name)];
    pen.save();
    pen.translate(across, 442);
    const shuttle = Math.sin(phase * 12 * Math.PI) * 7;
    const row = -16 - 19 * phase;
    if (brocade) {
      const start = 436 - across;
      pen.beginPath();
      pen.moveTo(start, -35);
      pen.quadraticCurveTo((start + shuttle) / 2, row + 4, shuttle, row);
      pen.lineWidth = 0.68;
      pen.strokeStyle = "#ffdfa3";
      pen.stroke();
    }
    disc(1, 0, 14, 2.1, "#291c2266");
    for (const side of [-1, 1]) {
      const post = side * 9;
      rod(post - 2, 0, post + 3, 0, 2.8, "#402329");
      rod(post, 0, post, -38, 2.9, "#552c25");
      rod(post - 0.65, -3, post - 0.65, -37, 0.9, "#ba7750");
      disc(post, -39, 1.65, 1.8, brass);
    }
    for (const level of [-36, -14]) {
      rod(-11, level, 11, level, 3.1, "#462427");
      rod(-11, level - 1, 10, level - 1, 1, "#d8995b");
    }
    for (let warp = -6; warp <= 6; warp += 2) rod(warp, -35, warp, -15, 0.58, "#ffe6b3");
    pen.fillStyle =
      member.embroidery.kind === "laurel"
        ? wash(-8, 0, 8, 0, "#142522", "#74804a", "#263c2b", "#596b42", "#1a2925")
        : sash
          ? wash(-8, 0, 8, 0, "#33243e", "#786888", "#43385a", "#aa8a9d", "#34223e")
          : wash(-8, 0, 8, 0, dye, light, dye);
    pen.fillRect(-7, -15 - 19 * phase, 14, 19 * phase);
    if (sash) {
      for (let i = 0; i < 6 && i * 3 + 2 < 19 * phase; i++) {
        const at = -16 - i * 3;
        rod(-6, at, -4, at - 1, 0.86, "#d9d3c8");
        rod(6, at, 4, at - 1, 0.86, "#d9d3c8");
        path(`M0 ${at}q-3 -1 0 -2q3 1 0 2`, "#e4d7b7");
      }
    } else if (brocade) {
      pen.save();
      pen.translate(0, -34);
      pen.beginPath();
      pen.rect(-7, 19 - 19 * phase, 14, 19 * phase);
      pen.clip();
      wovenBorder();
      pen.restore();
    }
    rod(shuttle - 4, row, shuttle + 4, row, 2.5, trim);
    pen.restore();
  }
  const tending = town.crew.some((member) => member.work?.tendingResin);
  if (tending) {
    const drop = (clock % 5) / 5;
    path("M172 303Q220 315 292 299", "#544031", 3);
    for (const root of [188, 212, 262, 281]) {
      const level = 307 + (root < 255 ? 1 : -2);
      rod(root, level, root, level + 4, 2, brass);
      disc(root, level + 6 + drop * drop * 21, 1, 2, "#c7f1e7");
    }
  }
  pen.restore();
}

// The openings and waterline share the coordinates of drownedBell in art/reaches.js.
function drownedVigil(age, clock) {
  if (age <= 2) return;
  const { path, disc, rod, wash } = ironwork(pen);
  pen.save();
  pen.translate(328, 978);
  const opacity = pen.globalAlpha;
  for (const [left, size, delay] of [
    [26, 0.82, 2],
    [-8, 1, 5],
    [-36, 1, 8],
  ]) {
    const awake = smoothUnit((age - delay) / 6);
    if (!awake) continue;
    const breath = Math.sin(clock * 0.19 + left) * 0.05 + Math.sin(clock * 0.08 - left) * 0.06;
    pen.save();
    pen.translate(left, -34);
    pen.scale(size, size);
    pen.globalAlpha = opacity * awake * (0.86 + breath);
    const opening = "M-8 -4V-44Q-8 -59 0 -66Q9 -57 9 -44V-4Z";
    pen.save();
    pen.clip(new Path2D(opening));
    path(opening, wash(0, -67, 0, -2, "#2c465e", "#649baf", "#b0e1d1", "#fff6cd", "#44747e"));
    const drift = 5 * (1 - awake) + 1.4 * Math.sin(clock * 0.067 + left);
    pen.translate(drift, 0);
    // The figures stand behind the stone mullions.
    if (left < -8) {
      pen.translate(-3, 0);
      path(
        "M-11 1Q-8 -18 -6 -28C-7 -36 -3 -41 1 -40Q5 -39 5 -32L3 -30Q5 -26 8 -24L7 -20L3 -21L7 0Z",
        wash(-5, -35, 4, -12, "#34445a", "#32445a", "#16243d"),
      );
      path("M-5 -33Q-3 -43 2 -39Q-3 -38 -2 -29L-8 -16Z", "#97bbc5");
      path("M-2 -27Q3 -25 6 -21L3 -21Z", "#70869a");
      path("M1 -36L4 -35L5 -33L3 -33L2 -30L0 -31Z", "#ced3bc");
    } else if (left > 0) {
      const raise = smoothUnit((age - 5) / 12);
      pen.translate(5, 1);
      path(
        "M-6 1Q-3 -13 -5 -21L-4 -29Q-10 -33 -6 -40Q-1 -46 4 -39L9 -8L6 0Z",
        wash(-6, -36, 3, -9, "#3f536a", "#1d2d46", "#253244"),
      );
      path("M-6 -39Q-2 -43 2 -37L5 -20Q-2 -26 -3 -34Z", "#829ba6");
      path("M-6 -37L-8 -34L-6 -33L-5 -30L-3 -32L-3 -36Z", "#adafa6");
      pen.translate(-2, -26);
      pen.rotate(raise * 0.65);
      path("M1 -2Q-5 1 -7 -2L-8 -8L-10 -6L-9 3Q-3 6 3 3Z", "#293d58");
      path("M-8 -7L-10 -8L-11 -12L-9 -11L-8 -9L-7 -11Z", "#f1dfc8");
    } else {
      rod(3, -4, 3, -26, 2, "#534747");
      path("M0 -24Q3 -31 4 -35Q8 -26 4 -24Z", "#fffbe0");
      path("M-8 -4V-19Q-3 -20 1 -12L6 -15L10 -11V-4Z", "#2a3448");
    }
    pen.restore();
    path("M-10 -36Q-9 -49 0 -44Q10 -50 10 -36M0 -44V0", "#273347", 2.4);
    path("M1 -43L1 -4M-8 -46Q-7 -60 0 -66", "#c1e0d7a3", 0.85);
    const light = pen.createRadialGradient(0, -21, 1, 0, -21, 29);
    light.addColorStop(0, "#bcfff345");
    light.addColorStop(1, "#68a1be00");
    disc(0, -21, 29, 29, light);
    pen.restore();
    for (const [y, w, offset] of [
      [23, 4, 1],
      [29, 7, -1],
      [32, 3, 3],
      [37, 6, 0],
      [41, 8, -4],
      [45, 5, 2],
      [50, 10, 0],
      [56, 6, 3],
      [61, 12, -1],
      [68, 7, -4],
      [75, 11, 6],
      [79, 6, 2],
    ]) {
      const x = left + offset + Math.sin(0.16 * clock + y) * y * 0.085;
      pen.globalAlpha = opacity * awake * (0.35 + 0.12 * Math.sin(y + clock * 0.23));
      rod(x - w, y, x + w, y - 0.6, 1.9, y < 40 ? "#8ec6d0" : "#dcfff0");
    }
  }
  pen.restore();
}
let mereMist;
function freezingFog(road, hazard, clock, age) {
  const lifted = smoothUnit((age - 5) / (bellDelay - 5));
  if (mereMist?.road !== road) {
    const bank = new OffscreenCanvas(208, 72);
    const brush = bank.getContext("2d");
    for (const [across, level, width, height, colour] of [
      [101, 42, 98, 28, "#46759c71"],
      [130, 29, 71, 22, "#b2deef89"],
      [73, 36, 65, 23, "#edfaff92"],
      [117, 23, 42, 13, "#e4faff87"],
      [58, 46, 52, 7, "#e6fcff97"],
      [155, 35, 49, 6, "#d4f4ff81"],
      [91, 29, 60, 4, "#edfaff9c"],
      [40, 39, 35, 3, "#e4faff91"],
    ]) {
      brush.save();
      brush.translate(across, level);
      brush.rotate(-0.065);
      brush.scale(width, height);
      const tint = brush.createRadialGradient(0, 0, 0, 0, 0, 1);
      tint.addColorStop(0, colour);
      tint.addColorStop(1, `${colour.slice(0, 7)}00`);
      brush.fillStyle = tint;
      brush.fillRect(-1, -1, 2, 2);
      brush.restore();
    }
    mereMist = {
      road,
      bank,
      anchors: Array.from({ length: 11 }, (_, index) =>
        position(road, road.length - hazard.at + hazard.radius * (index / 5 - 1)),
      ),
    };
  }
  pen.save();
  const opacity = pen.globalAlpha;
  mereMist.anchors.forEach(([left, base], index) => {
    const phase = (clock * 0.017 + index * 0.382) % 1;
    pen.globalAlpha = opacity * 0.65 * (1 - 0.87 * lifted) * Math.sin(phase * Math.PI) ** 2;
    pen.drawImage(
      mereMist.bank,
      left - 74 + phase * 44,
      base - 21 + Math.cos(index * 14) * 12 - phase * 8 - lifted * (21 + index * 2),
      104,
      36,
    );
  });
  pen.restore();
}

function brokenTread(age) {
  pen.save();
  const stair = hillFlights.find((flight) => flight.role === 7);
  pen.translate(stepsBerth[0] + stair.x, stepsBerth[1] + stair.y);
  pen.scale(-1, 1);
  const { path, disc } = ironwork(pen);
  // The return of the moulding lies face down below the terrace garden.
  path("M-39 -6Q-18 -17 -7 -13L3 -7 -8 -2 -23 -4Z", "#42322b66");
  path("M-29 -11L-13 -17 -8 -16 -1 -13 -4 -8 -21 -5 -29 -7Z", "#755f49");
  path("M-29 -11L-14 -18 -9 -17 -3 -15 -2 -13 -19 -7Z", "#bea581");
  path("M-27 -11L-13 -17 -7 -16M-18 -8L-4 -13", "#ead5aa", 1.3);
  path("M-24 -6L-11 -11 -10 -9 -22 -5Z", "#47382f");
  path("M-28 -5L-20 -9 -17 -4 -22 -2 -28 -3Z", "#927c61");
  path("M-28 -5L-24 -9 -20 -9 -22 -5Z", "#d7c299");
  path("M-8 15L12 7 27 10 24 15 6 20Z", "#4c36284f");
  path("M0 11L6 6 18 7 23 11 20 15 10 14 6 17 1 16Z", "#705743");
  path("M0 11L5 5 15 6 22 9 21 11 10 10 6 14Z", "#b09670");
  path("M3 10L6 6 15 7M11 12L20 13", "#dfc89e", 1.2);
  path("M-13 10L-8 6 -6 8 -7 11ZM-5 -9L2 -12 5 -9 0 -7Z", "#8e7356");
  path("M-13 9L-9 5 -6 7ZM-1 -10L2 -13 5 -10Z", "#d9c296");
  const t = age >= 0 ? Math.min(1, age / treadTicks) : 0;
  const fall = 1 - (1 - t) ** 2;
  const hop = Math.sin(t * Math.PI);
  disc(1 - fall * 17, 3 + fall * 15, 13, 3, "#38212767");
  pen.translate(-17 * fall, 15 * fall - 5 * hop);
  pen.rotate(0.58 * fall);
  path("M-11 -2L-4 -6 4 -4 11 -4 9 1 4 3 -8 2Z", "#68503d");
  path("M-11 -2L-5 -7 4 -5 6 -6 11 -4 5 0 -4 -1Z", "#cbb083");
  path("M-9 -3L-5 -6 3 -4M5 -1L9 -4", "#f0d9ac", 1.4);
  path("M-6 1L4 2 7 0", "#a38562", 1);
  pen.restore();
}

function valveTurn(age) {
  return smoothUnit(age / valveTicks);
}
function dischargeValve(clock, valve) {
  const { path, disc, rod, wash } = ironwork(pen);
  const age = valve?.started == null ? -1 : clock - valve.started - 1;
  const turn = valveTurn(age);
  pen.save();
  pen.translate(1524, 429);
  const bronze = wash(0, -7, 0, 6, "#382723", "#c99c67", "#875139", "#39262a");
  path("M0 -4L21 -7L23 5L0 4Z", "#201e21", 2);
  path("M0 -4L21 -7L23 5L0 4Z", bronze);
  for (const x of [8, 15, 21]) {
    rod(x, -6, x, 5, 3.4, "#392826");
    rod(x - 1, -5, x - 1, 2, 1, "#d19b65");
  }
  // Sliding iron shutter under the pipe mouth. The last water runs off
  // before the mist clears on the lower path.
  const slide = smoothUnit((turn - 0.25) / 0.75);
  if (slide > 0) {
    pen.save();
    pen.beginPath();
    pen.rect(16, 16, 14, 15 * slide);
    pen.clip();
    path("M15 15H30L32 30L14 29Z", wash(16, 0, 30, 0, "#332721", "#81553d", "#624032", "#272225"));
    rod(17, 16, 16, 29, 1.6, "#bd8955");
    rod(21, 16, 21, 28, 1.4, "#3c2921");
    rod(27, 16, 28, 29, 2, "#322524");
    rod(18, 17, 18, 29, 1, "#b89b6b");
    rod(24, 16, 24, 28, 1, "#775348");
    pen.restore();
    rod(15, 16 + slide * 13, 30, 16 + slide * 13, 2, "#2c2321");
    rod(16, 15.4 + slide * 13, 24, 15.4 + slide * 13, 0.7, "#c5a371");
  }
  // Water breaks into short highlights between the pipe lip and the pool.
  for (let i = 0; i < 5; i++) {
    const phase = (clock * 0.21 + i * 0.39) % 1;
    const y = 16 + phase * 13;
    if (y < 16 + slide * 13 || slide === 1) continue;
    const x = 19 + i * 1.65 + Math.sin(i * 5) * phase * phase;
    rod(x, y, x + (i - 2) * phase * 0.55, y + 1.8, 1, "#d6eae3a6");
  }
  pen.rotate(turn * Math.PI * 2);
  for (let i = 0; i < 4; i++) {
    rod(0, 0, 6, 0, 2.4, "#371e19");
    rod(1, -0.45, 6, -0.45, 1, "#b66d41");
    pen.rotate(Math.PI / 2);
  }
  pen.beginPath();
  pen.arc(0, 0, 6, 0, Math.PI * 2);
  for (const [width, paint] of [
    [3.2, "#241c1d"],
    [1.7, "#a45432"],
  ]) {
    pen.lineWidth = width;
    pen.strokeStyle = paint;
    pen.stroke();
  }
  disc(0, 0, 2.7, 2.7, "#422b21");
  disc(-0.4, -0.5, 1.5, 1.5, "#d4a46d");
  disc(4.5, 0, 1.8, 1.6, "#e9bd80");
  pen.restore();
  return 1 - smoothUnit((age - valveTicks) / coolingTicks);
}
function bankWeather(region, clock, packs = town.packs) {
  if (region === 4) {
    terraceSpring(clock);
    return brokenTread(clock - packs[2].clearedAt);
  }
  const hazard = circuit[region]?.hazard;
  if (!hazard) return;
  const road =
    region === 2 ? (packs === town.packs ? trails(town) : slagTrails)[2] : farTrails[region];
  const heat = region === 2 ? dischargeValve(clock, packs[2].valve) : 1;
  if (region === 3) {
    const age = clock - (packs[1].started ?? Infinity);
    drownedVigil(age, clock);
    pen.save();
    const current = packs === town.packs ? trails(town)[2] : road;
    if (current === lakeTrails[2]) pen.translate(mereBerth, 0);
    freezingFog(current, hazard, clock, age);
    pen.restore();
    return;
  }
  const { disc, rod } = ironwork(pen);
  pen.save();
  for (let index = 0; index < 32; index++) {
    const [left, base] = position(
      road,
      road.length - hazard.at + hazard.radius * (index / 15.5 - 1),
    );
    const offset = Math.sin(index * 16.2) * 14;
    const phase = (clock * 0.029 + index * 0.382) % 1;
    if (region === 2) {
      const flow = (phase - 0.5) * 18;
      pen.globalAlpha = Math.sin(phase * Math.PI);
      rod(
        1624 + offset + flow,
        493 + offset * 0.32 + flow * 0.42,
        1628 + offset + flow,
        493 + offset * 0.32 + flow * 0.42,
        1,
        "#f4e4bea3",
      );
      pen.globalAlpha = 1;
    }
    const drift = 8;
    const across = left + (road === slagTrails[2] ? calderBerth : 0) + offset + phase * drift,
      level = base - phase * 43;
    const mist = pen.createRadialGradient(across, level, 0, across, level, drift + 9);
    mist.addColorStop(0, "#ffe8ca75");
    mist.addColorStop(1, "#e7ebff00");
    pen.globalAlpha = heat * Math.sin(phase * Math.PI);
    disc(across, level, drift + 9, drift + 9, mist);
    pen.globalAlpha = 1;
  }
  pen.restore();
}
