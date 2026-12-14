function paintShelf(context, ratio) {
  let seed = 1987;
  const rand = (bound) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed / 4294967296) * bound;
  };
  const pick = (tones) => tones[Math.floor(rand(tones.length))];
  function dab(left, base, length, depth, tone, tilt = 0) {
    context.beginPath();
    context.ellipse(left, base, length, depth, tilt, 0, Math.PI * 2);
    context.fillStyle = tone;
    context.fill();
  }
  const edge = [
    [946, 478],
    [967, 421],
    [1008, 384],
    [1042, 376],
    [1076, 343],
    [1109, 347],
    [1137, 334],
    [1163, 336],
    [1170, 329],
    [1221, 340],
    [1255, 329],
    [1302, 345],
    [1342, 339],
    [1360, 375],
    [1329, 397],
    [1318, 405],
    [1291, 420],
    [1257, 425],
    [1225, 415],
    [1203, 433],
    [1160, 419],
    [1134, 424],
    [1083, 424],
    [1075, 410],
    [1047, 416],
    [1037, 430],
    [993, 453],
    [975, 491],
    [946, 478],
  ];
  const bank = new Path2D(),
    lip = [];
  bank.moveTo(...edge[0]);
  for (let segment = 1; segment < edge.length; segment++) {
    const [start, top] = edge[segment - 1],
      [end, level] = edge[segment];
    const steps = Math.ceil(Math.hypot(end - start, level - top) / 2);
    for (let step = 1; step <= steps; step++) {
      const left = start + ((end - start) * step) / steps + rand(4) - 2,
        base = top + ((level - top) * step) / steps + rand(5) - 2;
      bank.lineTo(left, base);
      if (segment >= 14) lip.push([left, base]);
    }
  }
  bank.closePath();
  context.save();
  context.scale(ratio, ratio);
  context.beginPath();
  context.rect(900, 300, 520, 215);
  context.moveTo(1318, 450);
  context.lineTo(1354, 396);
  context.lineTo(1394, 450);
  context.lineTo(1394, 510);
  context.lineTo(1318, 510);
  context.closePath();
  context.clip("evenodd");
  for (let mark = 0; mark < 480; mark++) {
    const left = 1010 + rand(276),
      base = 411 + rand(53);
    dab(left, base, rand(23), rand(2), pick(["#15354936", "#142f3c43", "#adccd842", "#efffff46"]));
  }
  for (const [left, base] of lip) {
    dab(left + 1, base + 10, rand(13) + 4, rand(5) + 2, "#1b3a4780");
    dab(
      left,
      base + 4,
      rand(4) + 2,
      rand(6) + 4,
      pick(["#437b87", "#81b7ba", "#396378", "#abd5d9"]),
      rand(0.5) - 0.25,
    );
  }
  context.save();
  context.clip(bank);
  const bed = context.createLinearGradient(0, 327, 0, 436);
  for (const [stop, tone] of [
    [0, "#a6c4d0"],
    [0.24, "#c7dfe3"],
    [0.49, "#83b5be"],
    [0.72, "#46778a"],
    [1, "#275163"],
  ])
    bed.addColorStop(stop, tone);
  context.fillStyle = bed;
  context.fill(bank);
  for (let mark = 0; mark < 2800; mark++) {
    const left = 948 + rand(438),
      base = 325 + rand(122);
    dab(
      left,
      base,
      rand(21),
      rand(1.85),
      pick(["#e8f1e931", "#53819024", "#3c607129", "#f1f6ee37"]),
      -0.16 + rand(0.21),
    );
  }
  for (let crack = 0; crack < 43; crack++) {
    let left = 970 + rand(382),
      level = rand(1) < 0.5 ? 328 : 430;
    const sign = level === 328 ? 1 : -1;
    context.beginPath();
    context.moveTo(left, level);
    for (let part = 0; part < 4; part++) {
      left += rand(33) - 16;
      level += sign * rand(19);
      context.lineTo(left, level);
    }
    context.strokeStyle = "#20495f8a";
    context.lineWidth = 1.5;
    context.stroke();
    context.translate(1, 1);
    context.strokeStyle = "#ecffffbc";
    context.lineWidth = 0.9;
    context.stroke();
    context.translate(-1, -1);
  }
  context.restore();
  for (const [left, base] of lip) {
    for (let chip = 0; chip < 6; chip++)
      dab(
        left + rand(9) - 4,
        base + rand(8) - 4,
        rand(7),
        rand(2.7),
        pick(["#daedf0", "#abcbd2", "#edf3f1", "#90b2c1"]),
        rand(0.8) - 0.4,
      );
  }
  for (const [center, base, radius, tilt] of [
    [993, 422, 46, -0.78],
    [1066, 360, 37, -0.46],
    [1140, 338, 61, -0.08],
    [1230, 342, 74, 0.03],
    [1320, 356, 57, 0.09],
    [1281, 417, 38, -0.17],
    [1140, 418, 58, 0.08],
    [1034, 411, 17, -0.4],
  ]) {
    for (let mark = 0; mark < 144; mark++) {
      const across = rand(radius * 2) - radius,
        level = base + across * tilt + (rand(20) - 10) * (1 - Math.abs(across / radius));
      dab(
        center + across,
        level,
        rand(12),
        rand(3.6),
        pick(["#a2bacba6", "#d6e5e8", "#eef3ef", "#f5f8f3b5"]),
        tilt + rand(0.4) - 0.2,
      );
    }
  }
  for (let chip = 0; chip < 44; chip++) {
    const left = 1065 + rand(196),
      level = 443 + rand(43),
      length = 2 + rand(12);
    dab(left, level + 3, length, 1.8, "#27505c7a");
    dab(left, level, length, rand(3), "#e4eeeeac", rand(0.24) - 0.12);
  }
  for (const [left, level] of [
    [968, 462],
    [992, 415],
    [1013, 404],
    [1323, 354],
    [1307, 345],
    [1271, 340],
  ]) {
    for (let stalk = 0; stalk < 22; stalk++) {
      const root = left + rand(22) - 11,
        base = level + rand(7),
        tip = root + rand(15) - 10;
      context.beginPath();
      context.moveTo(root, base);
      context.quadraticCurveTo(root - 3, base - 10, tip, base - 6 - rand(18));
      context.strokeStyle = pick(["#6f5443", "#ab8157", "#856a50", "#d9b589"]);
      context.lineWidth = rand(1.6) + 0.4;
      context.stroke();
      dab(root, base, rand(9), rand(3), "#e9f3f4bd", -0.2);
    }
  }
  context.restore();
}
