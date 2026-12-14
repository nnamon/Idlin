function snowCats(study) {
  const sheet = new OffscreenCanvas(study ? 1380 : 2752, study ? 744 : 2440);
  const brush = sheet.getContext("2d", { willReadFrequently: true });
  const ink = "#201f29",
    ivory = "#fff3db";
  const path = (shape, tone, width) => {
    if (width) {
      brush.lineWidth = width;
      brush.strokeStyle = tone;
      brush.stroke(new Path2D(shape));
    } else {
      brush.fillStyle = tone;
      brush.fill(new Path2D(shape));
    }
  };
  function wash(left, top, right, base, ...colors) {
    const gradient = brush.createLinearGradient(left, top, right, base);
    colors.forEach((color, index) => {
      gradient.addColorStop(index / (colors.length - 1), color);
    });
    return gradient;
  }
  function dot(left, level, wide, high, turn, color) {
    brush.fillStyle = color;
    brush.beginPath();
    brush.ellipse(left, level, wide, high, turn, 0, Math.PI * 2);
    brush.fill();
  }
  function tuft(left, top, across, down, width, tone) {
    brush.fillStyle = tone;
    brush.beginPath();
    brush.moveTo(left, top);
    brush.quadraticCurveTo(
      left + across * 0.55 - width,
      top + down * 0.58,
      left + across,
      top + down,
    );
    brush.quadraticCurveTo(left + across * 0.33 + width, top + down * 0.4, left, top);
    brush.fill();
  }
  if (study) {
    brush.fillStyle = "#bccbd3";
    brush.fillRect(0, 0, 1380, 744);
  }
  const random = Array.from(
    { length: 4096 },
    (_, index) =>
      ((Math.imul(index + 321, 16807) ^ Math.imul(index * index + 17, 2654435761)) >>> 0) /
      4294967296,
  );
  for (let rank = 0; rank < 2; rank++)
    for (let pose = 0; pose < 5; pose++)
      for (let cell = 0; cell < 32; cell++) {
        const sample = study ? study.findIndex((pair) => pair[0] === pose && pair[1] === cell) : -1;
        if (study && sample < 0) continue;
        const beat = (cell * 16) / 31,
          breath = pose === 0 ? Math.sin((beat * Math.PI) / 8) : 0;
        const range = (start, end) => smoothUnit((beat - start) / (end - start));
        const gather = pose === 1 ? range(0, 6) - range(6, 9) : 0;
        const leap =
          pose === 1 ? range(6, 8.8) - range(9, 11.5) : pose === 4 ? range(0, 7) - range(7, 13) : 0;
        const reach =
          pose === 1 ? range(6, 9.5) - range(11, 16) : pose === 4 ? range(2, 8) - range(10, 16) : 0;
        const shock = pose === 2 ? range(0, 4) - range(5, 16) : 0;
        const sink = pose === 3 ? range(0, 14) : 0;
        const landing =
          pose === 1
            ? range(10, 12) - range(12, 16)
            : pose === 4
              ? range(11, 13) - range(13, 16)
              : 0;
        const shoulder = -16 + gather * 6 - 6 * reach + 4 * shock,
          hip = 18 + 4 * gather + leap * 4;
        const chest =
          -36 + gather * 15 + landing * 10 + sink * 25 - 16 * leap - 6 * shock + breath * 0.65;
        const rump = -36 + gather * 8 + sink * 25 - landing * 2 - 12 * leap;
        const coat = rank ? "#68717b" : "#a16440",
          light = rank ? "#bbc6c5" : "#dab17a",
          shade = rank ? "#323244" : "#573a34";
        const sand = rank ? "#dedcce" : "#efce9d",
          under = rank ? "#5c5860" : "#744330";
        brush.save();
        if (study) {
          brush.translate(221 + 460 * sample, 321 + rank * 372);
          brush.scale(3.46, 3.46);
          dot(0, 0, 44, 5, 0, "#33465b55");
        } else
          brush.translate((cell % 16) * 172 + 89, (rank * 10 + pose * 2 + (cell >> 4)) * 122 + 99);
        brush.lineJoin = brush.lineCap = "round";
        function leg(rear, far) {
          const root = (rear ? hip : shoulder) + (far ? -3 : 3),
            top = rear ? rump : chest;
          const foot =
            (rear ? 19 : -18) +
            (far ? -9 : 5) +
            (rear ? leap * (far ? 19 : 25) : -(far ? 24 : 18) * reach - leap * (far ? 14 : 9)) +
            (rear ? 9 : -15) * sink;
          const floor =
            (far ? -2 : 0) -
            leap * (rear ? (far ? 24 : 14) : far ? 34 : 21) -
            reach * (rear ? 0 : 4) * (1 - landing);
          const joint =
            root + (rear ? -8 - 4 * gather + leap * 13 : 4 + gather * 3 - reach * 7) - sink * 7;
          const knee = top + (floor - top) * (rear ? 0.44 : 0.46) - sink * 2;
          const ankle = foot + (rear ? 6 : 1) + (rear ? -1 : 5) * leap;
          const wrist = floor - (rear ? 12 : 7) * (1 - 0.64 * sink - 0.52 * leap);
          const limb = rear
            ? `M${root - 9} ${top - 9} C${root - 11} ${top - 2} ${joint - 9} ${knee - 4} ${joint - 5} ${knee + 1} Q${joint - 1} ${knee + 5} ${ankle - 4} ${wrist + 1} L${foot - 4} ${floor - 3} L${foot + 3} ${floor - 1} Q${ankle + 5} ${wrist + 1} ${ankle + 4} ${wrist - 2} Q${root + 12} ${top + 5} ${root + 11} ${top - 4} Q${root + 9} ${top - 14} ${root - 9} ${top - 9}Z`
            : `M${root - 9} ${top - 6} C${root - 9} ${top + 9} ${joint - 6} ${knee - 4} ${joint - 6} ${knee + 2} Q${ankle - 5} ${wrist - 3} ${foot - 4} ${floor - 2} L${foot + 3} ${floor - 1} Q${ankle + 3} ${wrist - 2} ${joint + 4} ${knee + 2} Q${root + 6} ${top + 8} ${root + 9} ${top - 3} Q${root + 3} ${top - 12} ${root - 9} ${top - 6}Z`;
          const muscle = far
            ? wash(root, top, foot, floor, shade, ink, under, ink)
            : wash(root - 9, top, foot + 6, floor, coat, light, coat, shade, ink);
          path(limb, muscle);
          if (!rear) {
            path(
              `M${root - 6} ${top - 1} Q${root - 2} ${knee + 2} ${foot} ${floor - 3}`,
              muscle,
              7 + leap * 2,
            );
            path(
              `M${root - 8} ${top} Q${root - 6} ${knee} ${foot - 2} ${floor - 5}`,
              far ? "#52434b" : sand + "92",
              1.2,
            );
          }
          brush.save();
          brush.clip(new Path2D(limb));
          for (let index = 0; index < 54; index++) {
            const part = random[index + 55],
              left = root + (foot - root) * part + random[index + 171] * 32 - 16;
            const level = top + (floor - top) * part;
            if (index % 4 === 0) dot(left, level, 1.6, 1, 0.55, ink + "a1");
            tuft(
              left,
              level,
              (rear ? 2 : -1) + leap * (rear ? 5 : -5),
              3,
              0.76,
              index % 2 ? sand + "75" : ink + "55",
            );
          }
          brush.restore();
          brush.save();
          brush.translate(foot, floor - 3);
          brush.rotate((rear ? -0.55 : 0.3) * leap);
          path(
            "M-10 2Q-10 -2 -5 -2Q-2 -6 2 -4Q5 -1 3 2Q-1 4 -10 2Z",
            wash(-3, -4, -2, 3, far ? under : light, shade, ink),
          );
          for (let toe = 0; toe < 3; toe++) {
            dot(-8 + toe * 2.6, 1, 2.1, 1.8, -0.35, far ? shade : under);
            path(`M${-10 + toe * 2.6} 1q.5 -2 2 -1.7`, far ? "#857464" : sand, 0.64);
          }
          brush.restore();
        }
        leg(true, true);
        leg(false, true);
        const tail = breath * 4 + gather * 6 - reach * 10 - sink * 4;
        brush.save();
        brush.translate(hip + 9, rump - 5);
        brush.rotate(tail * 0.058);
        path(
          "M-6 -5C10 -9 21 -1 21 9Q17 17 11 12Q9 4 0 5Z",
          wash(0, -6, 4, 11, light, coat, shade, ink),
        );
        path("M8 5Q16 7 20 3Q25 15 16 15L17 17Q11 15 8 5Z", ink);
        for (let index = 0; index < 12; index++)
          tuft(5 + index, random[index] * 6 - 4, 4, 5, 0.75, light + "69");
        brush.restore();
        const spine = `M${shoulder - 13} ${chest - 3} Q${shoulder - 12} ${chest - 18} -5 ${(rump + chest) / 2 - 13} C8 ${rump - 11} ${hip + 6} ${rump - 21} ${hip + 13} ${rump - 4} Q${hip + 17} ${rump + 8} ${hip} ${rump + 13} C8 ${rump + 11} -5 ${chest + 18} ${shoulder} ${chest + 16} Q${shoulder - 13} ${chest + 13} ${shoulder - 13} ${chest - 3}Z`;
        path(
          spine,
          wash(0, Math.min(chest, rump) - 15, 2, chest + 16, light, coat, under, shade, sand),
        );
        leg(true, false);
        leg(false, false);
        brush.save();
        brush.clip(new Path2D(spine));
        for (const [axis, level, radius] of [
          [hip, rump, 15],
          [shoulder, chest, 14],
        ]) {
          const gloss = brush.createRadialGradient(axis - 3, level - 6, 0, axis, level, radius);
          gloss.addColorStop(0, sand + "bd");
          gloss.addColorStop(0.68, coat + "80");
          gloss.addColorStop(1, shade + "22");
          dot(axis, level, radius, radius, 0, gloss);
        }
        for (let spot = 0; spot < 53; spot++) {
          const fraction = random[spot + 234],
            left = shoulder - 7 + fraction * (hip - shoulder + 20),
            level = chest + (rump - chest) * fraction + random[spot + 318] * 27 - 13;
          dot(
            left,
            level,
            0.68 + random[spot + 428] * 1.7,
            0.47 + random[spot + 492] * 1.3,
            1.3 - fraction,
            ink + "a6",
          );
        }
        for (let hair = 0; hair < 540; hair++) {
          const fraction = random[hair],
            left = shoulder - 12 + fraction * (hip - shoulder + 25),
            level = chest + (rump - chest) * fraction + random[hair + 561] * 32 - 16;
          tuft(
            left,
            level,
            1 + 3 * fraction,
            1 + random[hair + 1150] * 4,
            0.27 + random[hair + 1890] * 0.73,
            [ink + "58", sand + "71", light + "84", shade + "4a"][hair % 4],
          );
        }
        brush.restore();
        for (const [axis, level, direction] of [
          [hip, rump, -1],
          [shoulder, chest, 1],
        ]) {
          const glow = brush.createRadialGradient(axis - 5, level - 5, 0, axis, level, 15);
          glow.addColorStop(0, sand + "8a");
          glow.addColorStop(0.49, coat + "4a");
          glow.addColorStop(1, shade + "00");
          dot(axis, level, 13, 14, 0.3, glow);
          for (let hair = 0; hair < 108; hair++) {
            const along = random[hair + 101],
              top = level - 8 + along * 18;
            const root = axis - 6 + random[hair + 52] * 14 + direction * Math.sin(along * 3) * 2;
            tuft(
              root,
              top,
              direction * (2 - 4 * along),
              3.4,
              0.9,
              hair % 4 ? light + "65" : ink + "47",
            );
          }
        }
        brush.save();
        brush.translate(shoulder - 11 - 5 * reach, chest - 7 + gather * 5 + sink * 3);
        brush.rotate(0.18 * gather - 0.23 * shock - 0.13 * reach - 0.4 * sink);
        const apron = (rank ? 22 : 17) - gather * 4 - sink * 6;
        path(
          `M-11 -5Q5 -17 18 -4Q21 4 15 8Q12 ${apron - 4} 1 ${apron - 2}Q-10 ${apron + 1} -11 -5`,
          wash(2, -9, 9, apron, coat, under, light, sand, shade),
        );
        for (let hair = 0; hair < 220; hair++) {
          const part = random[hair + 189],
            root = -10 + part * 25,
            level = -5 + random[hair + 408] * (apron - 6) * (1 - part * 0.61);
          const tone = part > 0.74 ? coat : level > 6 ? ivory : sand;
          tuft(
            root,
            level,
            part * 10 - 1,
            3 + random[hair + 982] * 6,
            1 + random[hair] * 1.3,
            hair % 5 ? tone + "b0" : shade + "7a",
          );
        }
        for (let lock = 0; lock < 42; lock++) {
          const along = random[lock + 501],
            root = -9 + along * 19,
            level = apron - 10 - 3 * Math.cos(along * 6);
          tuft(
            root,
            level,
            along * 4 - 1,
            5 + random[lock + 209] * 6,
            0.9 + random[lock] * 1.6,
            lock % 4 ? ivory + "a5" : coat + "87",
          );
        }
        function ear(near) {
          brush.save();
          brush.translate(near ? 5 : -8, -9);
          brush.rotate((near ? 0.25 : -0.18) + 0.86 * gather + 0.56 * reach + 0.35 * sink);
          path("M-6 2Q-7 -7 0 -14Q4 -14 5 -1L3 4Z", wash(-6, -8, 4, -4, light, shade, ink));
          path(
            "M-5 0Q-5 -5 0 -11Q2 -9 1 -1Z",
            wash(-5, -5, 1, -1, "#402b30", "#c2866b", creamTone()),
          );
          for (let hair = 0; hair < 10; hair++)
            tuft(-4 + random[hair] * 4, -3 - random[hair + 99] * 4, 1, 5, 0.62, sand + "a6");
          for (let hair = 0; hair < 6; hair++)
            tuft(
              -1 + random[hair + 67] * 3,
              -10,
              random[hair + 4] * 5 - 1,
              -6 - random[hair + 38] * 6,
              0.94,
              ink,
            );
          brush.restore();
        }
        function creamTone() {
          return rank ? "#b8b9af" : "#e1ad7d";
        }
        ear(false);
        path(
          "M-17 -2Q-16 -11 -8 -13Q4 -16 11 -8Q13 -3 10 4Q6 10 -2 10L-13 8L-19 4Z",
          wash(-13, -12, 1, 10, sand, light, coat, shade),
        );
        ear(true);
        for (let stripe = 0; stripe < 5; stripe++)
          tuft(
            -8 + stripe * 2,
            -12 + (stripe % 2),
            -5 + stripe * 0.45,
            4 + (stripe % 3),
            1.8,
            shade + "dc",
          );
        for (let hair = 0; hair < 102; hair++) {
          const part = random[hair + 56],
            level = -6 + 12 * part,
            root = -5 + random[hair + 707] * 15;
          tuft(
            root,
            level,
            4 + random[hair] * 5,
            2 + part * 6,
            1.25,
            hair % 5 === 0 ? shade + "ba" : part > 0.53 ? ivory + "ab" : light + "99",
          );
        }
        path("M-16 -4Q-13 -7 -7 -3L-2 -4Q-6 0 -11 0L-9 3L-16 1Z", shade);
        path("M-16 -5Q-11 -10 -6 -6Q-11 -7 -16 -4Z", ivory);
        for (let hair = 0; hair < 52; hair++) {
          const root = -15 + random[hair + 201] * 11,
            level = -5 - random[hair + 205] * 5;
          tuft(root, level, 3, -1 - random[hair], 0.64, hair % 4 ? light + "91" : shade + "8a");
        }
        path("M-16 -2Q-13 -4 -9 -2Q-12 2 -16 -2Z", ink);
        dot(-12.7, -2, 1.7, 1.42, 0, "#e4a741");
        dot(-13, -2, 0.72, 1.26, 0, ink);
        dot(-13.6, -2.6, 0.54, 0.54, 0, "white");
        path(`M-16 -3Q-13 ${-4 + gather * 2 + sink * 4} -9 -3`, ink, 0.92 + sink * 1.8);
        path("M-16 -2L-20 3Q-15 6 -10 3L-12 0Z", wash(-18, 0, -14, 4, sand, light, under));
        path(
          "M-19 4Q-16 2 -11 3Q-5 2 -4 7Q-8 12 -16 10Q-19 9 -19 4Z",
          wash(-15, 3, -15, 11, ivory, "#e8d7b7", "#968571"),
        );
        path("M-21 3Q-20 2 -16 3L-18.5 5.6Q-21 5 -21 3Z", ink);
        path("M-18.5 5.4Q-19 8 -12 8.1", ink, 0.76);
        for (let hair = 0; hair < 8; hair++) {
          const root = -16 + random[hair] * 6,
            top = 4 + random[hair + 28] * 3;
          dot(root, top, 0.48, 0.34, 0, shade);
          path(
            `M${root} ${top}q-7 -2 ${-8 - random[hair + 40] * 6} ${hair * 0.92 - 2}`,
            ivory + "bb",
            0.29,
          );
        }
        brush.restore();
        brush.restore();
      }
  return sheet.transferToImageBitmap();
}
