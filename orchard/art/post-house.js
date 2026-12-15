// The thatched cart shed stands on the west side of the yard.
function paintPostHouse(tools) {
  const { brush, path, patch, stroke, mist, spray, ivy, scatter, pick, rand, wash, local } = tools;
  const slate = ["#283b41", "#445452", "#4c6361", "#536461", "#364548"];
  const leaf = ["#203332", "#344638", "#647342", "#95a261"];
  const beam = (d, w = 3) => {
    path(d, "#332425", w + 1.3);
    path(d, "#704332", w);
    local(-0.6, -0.7, 1, () => path(d, "#c68b57", 0.72));
  };
  function roof(d, x, y, w, h) {
    path(d, "#1f2b31");
    brush.save();
    brush.clip(new Path2D(d));
    for (let i = 0; i < h + 25; i += 4) {
      for (let j = -rand(7); j < w; j += 7) {
        const v = y + i - j * 0.095;
        path(`M${x + j} ${v}l7 -.65 2 4 -7 .8Z`, pick(slate));
        stroke(
          x + j + 2,
          v + 4,
          x + j + 8,
          v + 3.3,
          pick(["#c1c6a969", "#252638a6", "#8c987d9d"]),
          0.55,
        );
      }
    }
    path(d, wash(y, y + h, "#d6d1a135", "#37434911", "#1117289b"));
    brush.restore();
    path(d, "#302828", 1.2);
  }
  mist(16, 0, 142, 43, "#142127ef");
  path("M-59 -4L3 36L142 2L83 -44Z", "#17253273");
  const lane = "M-147 81C-139 46 -147 28 -101 19S-37 20 -13 1";
  path(lane, "#8c784e45", 23);
  path(lane, "#c4af7f89", 12);
  path(lane, "#cdba8b75", 5);
  for (let i = 0; i < 780; i++) {
    const t = rand(),
      u = 1 - t;
    const x = -147 * u * u * u - 139 * 3 * u * u * t - 147 * 3 * u * t * t - 101 * t * t * t;
    const y = 81 * u * u * u + 46 * 3 * u * u * t + 28 * 3 * u * t * t + 19 * t * t * t;
    patch(
      x + rand(20) - 10,
      y + rand(7) - 3,
      rand(2.3),
      rand(1.2),
      pick(["#e4d0a653", "#67493458", "#c5b58066", "#69623961"]),
      -0.4,
    );
  }
  mist(-25, 11, 139, 30, "#8a785be6");
  scatter(-39, 14, 81, 15, ["#9f815f96", "#c1ae839c", "#45393083"], 740, 2.3);
  for (let row = 0; row < 4; row++) {
    for (let x = -55 + rand(5); x < 74; x += 5 + rand(3)) {
      const y = 8 + row * 2.6 - 0.102 * x;
      stroke(x, y, x + 4, y - 0.42, "#534436b3", 3);
      stroke(x, y - 0.5, x + 4, y - 0.92, pick(["#ab9673", "#807058", "#96876e", "#88785d"]), 2);
    }
  }
  for (const x of [-40, 38]) {
    path(`M${x} -77v-47l12 -2v49Z`, "#593831");
    for (let y = -123; y < -82; y += 3)
      stroke(x + 1, y, x + 8, y - 0.9, pick(["#a96848", "#87503a", "#b57758"]), 2.6);
    stroke(x - 2, -124, x + 13, -126, "#38292a", 4);
    stroke(x - 2, -126, x + 13, -128, "#c18561", 1.6);
  }
  const hall = "M-70 -62L70 -75V-10L-42 4L-70 -6Z";
  path(hall, wash(-73, 1, "#584037", "#cfb787", "#a97e54", "#493734"));
  brush.save();
  brush.clip(new Path2D(hall));
  scatter(0, -35, 101, 55, ["#fff3c438", "#3b252457", "#85453069"], 1700, 2.3);
  brush.restore();
  path("M-70 -6V-62L-58 -104L-42 -55V4Z", "#684734");
  for (const x of [-68, -56, -44]) beam(`M${x} -58v51`);
  for (let y = -57; y < -7; y += 4) stroke(-66, y, -46, y + 6, "#ad774a85", 0.8);
  path("M-60 -19V-42L-51 -39V-17Z", "#30292a");
  stroke(-56, -40, -56, -20, "#bc8d63", 1.5);
  stroke(-59, -32, -52, -30, "#b59669", 1.3);
  beam("M-43 -30L73 -43M-43 -54L70 -66M-44 3L70 -10", 4);
  for (let i = 0; i < 5; i++) {
    local(-42 + i * 22, -i * 2.5, 1, () => {
      beam("M0 1V-54M0 -30L8 -37M22 -32L17 -38");
      path("M5 -38V-51L17 -52V-39Z", "#352729");
      for (const x of [7, 12]) {
        stroke(x + 1, -49, x + 1, -41, pick(["#d99452", "#63453b", "#c0844c", "#966444"]), 3.4);
        stroke(x, -48, x + 2, -48, "#fff1af89", 0.9);
      }
      path("M3 -1V-20Q10 -36 20 -22V-3Z", wash(-28, -1, "#211d24", "#352726", "#613b2a"));
      path("M3 -1V-20Q10 -36 20 -22V-3", "#b88960", 1.7);
      if (i !== 1) for (let j = 6; j < 20; j += 3) stroke(j, -3, j, -19, "#90634483", 1.2);
    });
  }
  roof("M-78 -54L-59 -105L46 -115L78 -69L-41 -55L-59 -96Z", -79, -117, 160, 66);
  beam("M-78 -54L-59 -105L46 -115M-42 -55L78 -69", 2.7);
  for (const x of [-27, 21])
    local(x, -73 - x * 0.11, 1, () => {
      path("M-9 1V-11L0 -23L9 -13V-1Z", "#ad8358");
      path("M-5 -2V-12L4 -13V-3Z", "#372730");
      beam("M-12 -9L0 -24L12 -12", 2);
      stroke(0, -12, 0, -3, "#e0bc76", 1.6);
    });
  // A hipped copper lantern above the three road lights.
  path(
    "M48 -7V-98L76 -106L93 -97V-12L63 -4Z",
    wash(-100, -4, "#60453a", "#d4b58a", "#916346", "#453538"),
  );
  path("M63 -4L48 -7V-98L63 -91Z", "#694935");
  for (const x of [49, 63, 92]) beam(`M${x} -95V-10`);
  for (const y of [-89, -66, -41, -13]) beam(`M46 ${y - 5}l17 5 32 -7`);
  path("M68 -10V-30Q75 -49 87 -34V-14Z", wash(-39, -9, "#131f26", "#512d25", "#261f24"));
  path("M68 -10V-30Q75 -49 87 -34V-14", "#caa675", 2);
  for (let x = 72; x < 87; x += 4) stroke(x, -16, x, -32, "#9762439e", 1.2);
  for (let i = 0; i < 4; i++)
    stroke(67 - i, -10 + 2 * i, 88 + i, -14 + 2 * i, i % 2 ? "#45352c" : "#af9270", 2.2);
  patch(81, -24, 1.6, 1.7, "#c59456");
  for (const x of [68, 77, 86]) path(`M${x - 3} -74v-10l3 -5 3 4v10Z`, "#27252a");
  path(
    "M39 -98Q67 -111 70 -151Q75 -119 101 -102L63 -91Z",
    wash(-145, -90, "#233c40", "#4c766b", "#779075", "#243d40"),
  );
  path("M40 -98Q67 -111 70 -151Q68 -115 63 -91Z", "#294442");
  path("M40 -98L63 -91L101 -102M63 -91Q70 -125 70 -159M84 -97Q74 -120 70 -150", "#d2ac6f", 1.3);
  patch(70, -155, 2.7, 3, "#e6bf7e");
  ivy(-36, -56, 44, 16);
  ivy(52, -67, 42, 9);
  for (const x of [-57, 29, 98]) {
    spray(x, -5, 23, 11, leaf, 240, 3, 0);
    spray(x - 4, -12, 13, 6, ["#9b5a55", "#d99276", "#efc2a2"], 42, 1.8, 0);
  }
  for (const x of [-20, 8, 45]) {
    stroke(x, 9, x, -2, "#352523", 3);
    patch(x, -2, 1.7, 0.9, "#c69c69");
  }
  beam("M-20 2L8 1L45 -3", 1.8);
  for (const [x, y] of [
    [-110, 39],
    [-82, 40],
    [-62, 36],
    [60, 25],
    [88, 17],
    [111, 9],
    [-168, 20],
  ]) {
    mist(x + 3, y, 32, 9, "#182b2cdb");
    spray(x, y - 5, 18, 7, leaf, 145, 2.9, -0.17);
    spray(x - 3, y - 9, 13, 4, ["#ac9372", "#d0b574", "#e0cf91"], 25, 1.7, -0.19);
  }
}
