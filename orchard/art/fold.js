const foldFlock = [
  [-79, 28, 1, 0.96, 2],
  [-24, 34, -1, 0.78, 5],
  [-47, 51, -1, 1.03, 0],
  [-97, 68, 1, 0.85, 3],
  [10, 71, -1, 1, 6],
  [-56, 89, 1, 0.92, 4],
];

function drawFold(ink, site, left, base, clock) {
  const { path, rod, disc, wash } = ironwork(ink);
  ink.save();
  ink.translate(left, base);
  for (const [across, foot, facing, size, phase] of foldFlock) {
    ink.save();
    ink.translate(across, foot);
    ink.scale(size * facing, size);
    const time = phase + clock * (0.097 + phase * 0.004);
    const grazing = smoothUnit((Math.sin(time) + 0.65) * 1.4);
    const lean = Math.sin(time * 2) * 0.65;
    disc(2, -0.3, 13, 2.7, "#1c272963");
    disc(0, -0.6, 8, 1.4, "#1c25278a");
    for (const [root, hoof] of [
      [-6, -5],
      [6, 8],
      [-8, -10],
      [5, 4],
    ]) {
      const near = root === -8 || root === 5;
      const floor = near ? 0 : -1.8;
      const knee = hoof + (root < 0 ? 1 : -0.4);
      path(
        `M${root + lean - 1.6} -10L${knee - 0.7} -4L${hoof - 0.6} ${floor}h1.5L${knee + 0.65} -4L${root + lean + 1.5} -10Z`,
        near ? "#41352d" : "#27272a",
      );
      rod(knee - 0.5, -4, hoof - 0.5, floor - 1, 0.47, "#ab9670");
    }
    ink.translate(lean, 0);
    const dark = phase === 3;
    const fleece = dark
      ? ["#b9a78b", "#78604e", "#413536", "#272629"]
      : ["#fff7d9", "#e0d4b6", "#afa284", "#605748"];
    path(
      "M-10 -14Q-8 -18 -3 -17Q2 -17 7 -18Q12 -18 11 -12Q11 -7 7 -6Q4 -4 -3 -6Q-8 -5 -10 -9Q-12 -11 -10 -14",
      wash(-2, -17, 0, -5, ...fleece),
    );
    for (let lock = 0; lock < 21; lock++) {
      const along = -9 + lock * 0.88;
      const high = -15.6 - Math.cos(lock * 1.74 + phase) * 0.76 + (Math.abs(along) > 7 ? 1 : 0);
      disc(along, high, 1.65, 1.52, fleece[lock % 4 ? 0 : 1]);
      rod(
        along - 0.7,
        high + 3 + (lock % 5),
        along + 0.2,
        high + 2.3 + (lock % 5),
        0.62,
        `${fleece[lock % 3 ? 0 : 3]}71`,
      );
    }
    path("M-9 -14Q-14 -13 -11 -8L-9 -10", fleece[1]);
    ink.translate(8, -12);
    ink.rotate(-0.93 + grazing * 1.59 + 0.04 * Math.sin(time * 7));
    path("M-2 -5Q2 -6 8 -3L8 2Q4 5 -3 4Z", wash(1, -5, 0, 4, ...fleece));
    ink.translate(7, 0);
    ink.rotate(1.33 - grazing * 0.89);
    path(
      "M-1 -3Q2 -5 4 -2L6 2Q6 4 4 4L0 2Q-2 1 -1 -3",
      wash(3, -3, 1, 3, "#89715a", "#473a32", "#221f22"),
    );
    path("M-1 -2Q-4 -4 -5 -1Q-3 1 0 0M3 -2L4 -5Q1 -5 1 -2", "#392d29");
    path("M-2 -2Q-1 -6 3 -3L2 -1Z", fleece[1]);
    disc(2.1, -0.8, 0.59, 0.49, "#19181c");
    disc(2.3, -1, 0.22, 0.2, "#fff5cb");
    rod(3.5, -1, 5.4, 1.8, 0.47, "#ba9575");
    ink.restore();
  }
  disc(-20, 0, 19, 4, "#17242577");
  for (const post of [-32, -9]) {
    rod(post, -9, post, 0, 2.7, "#4e3224");
    rod(post - 0.65, -9, post - 0.65, -3, 0.7, "#c69768");
    rod(post, -7, post + 4, 0, 1.8, "#644431");
  }
  path("M-36 -10H-11L-6 -7H-33Z", "#ae8760");
  rod(-34, -7, -6, -7, 2.4, "#442e27");
  rod(-34, -8, -6, -8, 0.8, "#cd9867");
  for (let load = 0; load * site.yieldSize < site.stock; load++) {
    ink.save();
    ink.translate(-12 - ((load + 1) % 2) * 13, -10 - Math.floor(load / 2) * 4.7);
    ink.rotate(0.1 * Math.cos(load * 3));
    path(
      "M-7 0Q-8 -3 -4 -3Q0 -5 4 -3Q8 -3 6 1Q3 4 -5 3Z",
      wash(-1, -3, 1, 3, "#fff6db", "#cfc6a9", "#a3967e", "#645b4e"),
    );
    path("M-5 -1Q-2 -2 2 -1T6 -1M5 0Q2 2 -1 1", "#fff9dc96", 0.8);
    path("M-2 -3Q-1 -2 -2 3", "#855533", 1);
    ink.restore();
  }
  ink.restore();
}
