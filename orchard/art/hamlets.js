// Coordinates are relative to the farmyard, with the road on the near side.
function hamlets({ brush, local, rand, pick, path, stroke, patch, wash, mist, ivy, spray }) {
  const stone = ["#917459", "#b1946d", "#baa480", "#827259", "#d1b48b"];
  const slate = ["#34464c", "#365154", "#506767", "#48605e", "#556e6b"];
  const orchard = ["#22322c", "#394a32", "#596937", "#929251", "#bab36a"];
  function beam(line, width = 3) {
    path(line, "#302525", width + 1.6);
    path(line, "#6a4330", width);
    local(-0.6, -0.7, 1, () => path(line, "#d4a26a", 0.7));
  }
  function surface(outline, left, top, width, height, tiles = false) {
    path(outline, tiles ? "#172a31" : "#584b43");
    brush.save();
    brush.clip(new Path2D(outline));
    const h = tiles ? 4 : 5;
    for (let y = top; y < top + height + 18; y += h) {
      for (let x = left - rand(9); x < left + width; ) {
        const w = tiles ? 6 + rand(2) : 5 + rand(9),
          v = y - (x - left) * 0.103;
        path(
          `M${x} ${v}l${w - 0.5} ${-w * 0.103} 1 ${h - 0.4} ${0.5 - w} ${w * 0.103}Z`,
          pick(tiles ? slate : stone),
        );
        stroke(x + 1, v + 1, x + w - 1, v - w * 0.103 + 1, tiles ? "#bacbb444" : "#ffe4ab71", 0.66);
        x += w;
      }
    }
    path(outline, wash(top, top + height, "#eae1b32b", "#84685617", "#191b298d"));
    brush.restore();
    path(outline, "#2e2825", 1.5);
  }
  function casement(x, y) {
    local(x, y, 1, () => {
      path("M-5 0V-12Q0 -20 5 -12V0Z", "#2a2022");
      for (const dx of [-2, 2])
        stroke(dx, -11, dx, -3, pick(["#db9d59", "#f7d18e", "#90613b"]), 2.4);
      stroke(-5, -8, 5, -8, "#412d25", 1.4);
      stroke(-6, 1, 6, 1, "#dbb686", 1.55);
    });
  }
  function woolHall() {
    mist(63, 13, 98, 22, "#19272ce9");
    path("M3 15L46 34L159 19L110 -7Z", "#19232a66");
    surface("M3 13V-44L112 -56V4L32 17Z", 2, -49, 112, 67);
    path("M7 10V-18L37 -21V15Z", "#322723");
    for (let u = 10; u < 37; u += 4) stroke(u, -17, u, 9, "#6e4832", 2.8);
    beam("M9 7L35 -15M7 -17H36M7 10H36", 1.8);
    for (const x of [54, 73, 92]) casement(x, 4 - x * 0.115);
    path("M-3 -18V-51L19 -87L119 -63V-30L40 -14Z", wash(-53, -15, "#704b39", "#e0c399", "#9d7858"));
    surface("M17 -85L99 -93L124 -61L41 -47Z", 16, -90, 111, 48, true);
    beam(
      "M-9 -45L18 -86L42 -47L124 -61M-3 -19L39 -15L119 -30M-2 -48L41 -47V-15M-1 -48V-19M19 -82V-50M4 -56L36 -56",
    );
    for (const x of [51, 69, 87, 105]) {
      casement(x, -21 - (x - 41) * 0.177);
      stroke(x + 9, -48 - (x - 41) * 0.16, x + 9, -17 - (x - 41) * 0.18, "#472e24", 2.5);
    }
    path("M9 -19V-43H29V-17Z", "#251d1d");
    for (const x of [10, 18]) {
      path(`M${x} -19v-10h8v10Z`, "#a38358");
      stroke(x + 4, -29, x + 4, -19, "#513524", 1.4);
    }
    beam("M19 -61L19 -52L-10 -52L19 -61", 2);
    stroke(-9, -52, -9, -12, "#342823", 1.7);
    patch(-9, -51, 3, 3, "#ae8041");
    path("M-9 -13q-1 7 4 2", "#342823", 1.6);
    path("M42 -46L115 -59V-55L43 -41Z", "#2f24238f");
    for (let i = 0; i < 250; i++)
      patch(44 + rand(70), -50 - rand(7), rand(1.9), rand(1), pick(["#25382e2b", "#c6ad6c38"]));
    ivy(44, -43, 47, 8);
    for (let i = 0; i < 44; i++)
      patch(40 + rand(9), -rand(37), 1.2, 1, pick(["#a14539", "#dd8052", "#e6c48a"]));
    ivy(113, -37, 40, 10);
    // Fleeces on the rails by the doors.
    for (const x of [45, 77, 103]) stroke(x, 21 - x * 0.1, x, 4 - x * 0.1, "#453424", 2.4);
    beam("M42 3L106 -4", 1.9);
    for (const x of [50, 61, 81, 90]) {
      for (let n = 0; n < 88; n++) {
        const dx = rand(9),
          dy = rand(13);
        patch(
          x + dx,
          3 - x * 0.1 + dy,
          1.7,
          2,
          dy > 10 ? "#978168" : pick(["#f7e5c0", "#c6b593", "#dfcfb1"]),
          0.4,
        );
      }
    }
    spray(115, 8, 18, 6, orchard, 135, 3.2, -0.1);
  }
  function cellar() {
    brush.translate(-57, 7);
    mist(-83, 7, 106, 22, "#1d2225c2");
    path("M-152 4Q-144 -61 -79 -52Q-45 -49 -32 1Z", wash(-52, 2, "#ada45b", "#5c693b", "#2d402a"));
    for (let n = 0; n < 1600; n++) {
      const angle = rand(Math.PI),
        r = Math.sqrt(rand());
      const x = -94 + Math.cos(angle) * 65 * r,
        y = 3 - Math.sin(angle) * 55 * r;
      patch(
        x,
        y,
        1 + rand(4),
        rand(2.2),
        orchard[Math.min(4, Math.floor(rand(2) - y / 18 + 0.3))],
        0.4,
      );
    }
    path("M-83 14Q-31 37 47 15", "#c2aa7764", 12);
    surface("M-139 4V-20Q-103 -74 -66 -22V5Z", -141, -51, 78, 57);
    path("M-127 4V-11A23 23 0 0 1 -81 -11V5Z", wash(-31, 4, "#17191d", "#362724", "#785139"));
    for (let i = 0; i < 13; i++) {
      const a = (Math.PI * (i + 0.5)) / 13;
      stroke(
        -104 + 24 * Math.cos(a),
        -11 - 24 * Math.sin(a),
        -104 + 31 * Math.cos(a),
        -11 - 31 * Math.sin(a),
        pick(stone),
        5.6,
      );
    }
    for (const [x, y] of [
      [-116, 1],
      [-133, 9],
      [-74, 8],
      [-57, 11],
    ]) {
      local(x, y, 1, () => {
        patch(5, 1, 13, 3, "#1f202887");
        path("M-7 0Q-12 -10 -6 -16H7Q11 -7 7 0Z", "#704024");
        for (let dx = -6; dx < 7; dx += 3)
          stroke(dx, -14, dx, -1, dx < 1 ? "#be8347" : "#966132", 2);
        for (const v of [-12, -4]) path(`M-8 ${v}q8 3 16 0`, "#29272a", 2);
        patch(0, -16, 7, 2, "#b7884e");
        patch(0, -16, 5.6, 1.3, "#795332");
      });
    }
    spray(-105, -43, 29, 6, orchard, 185, 3, 0.02);
    ivy(-134, -34, 33, 10);
    spray(-142, 4, 21, 7, orchard, 119, 3, 0);
  }
  function lookout() {
    mist(27, 5, 88, 17, "#24322bcd");
    surface("M-5 5V-81L41 -87L54 -76V-4Z", -6, -87, 62, 93);
    path("M40 -83L54 -76V-5L40 -9Z", "#27262a80");
    for (const x of [6, 26]) casement(x, -31 - 0.1 * x);
    path("M-14 -53V-90L40 -96L62 -83V-53L42 -47Z", "#342828");
    for (let x = -10; x < 62; x += 13) {
      stroke(x, -86, x, -52, "#91603b", 3);
      stroke(x - 1, -84, x - 1, -53, "#e1bb84", 0.9);
      stroke(x + 6, -77, x + 6, -65, "#6b5540", 3);
    }
    beam("M-14 -54L41 -48L62 -54M-14 -65L41 -59L62 -65M-6 -53L7 -40M54 -51L43 -40");
    surface("M-22 -83Q8 -98 19 -132Q39 -98 69 -88L41 -79Z", -23, -133, 94, 56, true);
    beam("M-21 -83L41 -79L68 -88M19 -130L41 -79", 1.7);
    stroke(19, -131, 19, -150, "#402d24", 2);
    surface("M-13 -26L36 -32L70 -13L-2 -4Z", -14, -32, 85, 30, true);
    beam("M-2 7V-4L70 -13M60 -11V3", 2);
    ivy(43, -51, 53, 9);
    spray(59, 4, 25, 7, orchard, 125, 3, -0.19);
  }
  return { woolHall, cellar, lookout };
}
