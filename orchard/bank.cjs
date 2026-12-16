const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

async function footStudy(page) {
  const sheet = await page.evaluate(() => {
    const panel = document.createElement("canvas");
    panel.width = 1200;
    panel.height = 600;
    const proof = panel.getContext("2d");
    proof.fillStyle = "#384842";
    proof.fillRect(0, 0, 1200, 600);
    const layer = document.createElement("canvas");
    layer.width = 480;
    layer.height = 400;
    const ctx = layer.getContext("2d", { willReadFrequently: true });
    for (const right of [false, true]) {
      for (let frame = 0; frame <= 72; frame++) {
        const beat = frame / 3 - 12;
        const pack = {
          west: right,
          charge: Math.max(0, -Math.floor(beat)),
          lastHit: -100,
          rootUntil: -1,
          rush: beat < 0 ? undefined : 12,
          landing: [0, 0],
        };
        const fall = smoothUnit((beat - 4) / 8);
        const pose = drakeBeat(pack, frame / 3, [0, 0], 0, 0, false, 0, fall, commonDrakeSize);
        ctx.clearRect(0, 0, 480, 400);
        ctx.save();
        ctx.translate(224, 304);
        ctx.scale(2, 2);
        paintDrake(ctx, pose, false, right);
        ctx.restore();
        const bottom = ctx.getImageData(132, 280, 184, 60).data;
        let last = -25;
        for (let i = 3; i < bottom.length; i += 4)
          if (bottom[i] > 127) last = Math.floor(i / (4 * 184)) - 24;
        if (last > 3 || (!pose.tuck && !fall && last < -2) || (pose.tuck > 0.98 && last > -4))
          throw Error("Foot contact " + [frame, right, last]);
        const cell = [0, 30, 36, 54, 72].indexOf(frame);
        if (cell < 0) continue;
        proof.drawImage(layer, 84, 148, 280, 175, 240 * cell, 150 * Number(right), 240, 150);
        proof.drawImage(layer, 146, 236, 156, 97, 240 * cell, 300 + 150 * Number(right), 240, 149);
      }
    }
    return panel.toDataURL();
  });
  fs.writeFileSync(
    path.join(__dirname, "dist/drake-feet.png"),
    Buffer.from(sheet.split(",")[1], "base64"),
  );
}

async function bankStudy(page, spring) {
  await page.goto("http://orchard.test/index.html" + (spring ? "?basin&spring" : ""));
  await page.waitForFunction(() => window.built);
  const result = await page.evaluate((spring) => {
    let guard;
    if (spring) {
      guard = town.sites.find((site) => site.name === "Opal");
      while (town.tick < 528) stepBasin(town);
    } else {
      while (town.tick < 5500) {
        guard = town.packs[2];
        if (guard.guard === "drake" && guard.entry === town.tick) break;
        stepTown(town);
      }
      if (guard.guard !== "drake" || guard.entry !== town.tick) throw Error("Missed the elder");
    }
    const start = town.tick;
    const film = document.createElement("canvas"),
      contact = document.createElement("canvas");
    const width = spring ? 360 : 424,
      height = spring ? 300 : 276;
    film.width = width;
    film.height = height * 54;
    contact.width = width * 3;
    contact.height = height * 2;
    const ink = film.getContext("2d"),
      proof = contact.getContext("2d");
    ink.fillStyle = "#384842";
    ink.fillRect(0, 0, width, film.height);
    const paint = paintDrake;
    const station = neckStation;
    let rows;
    neckStation = (head, level, shoulder, base, t) => {
      const point = station(head, level, shoulder, base, t);
      rows.push({ head, level, shoulder, base, t, point });
      return point;
    };
    const poses = [];
    // Read the paths sent to the painter, independently of the geometry helpers.
    const tools = ironwork;
    const study = document.createElement("canvas");
    const cellWidth = 544,
      cellHeight = 448;
    study.width = 4 * cellWidth;
    study.height = 2 * cellHeight;
    const sample = study.getContext("2d");
    sample.fillStyle = "#384842";
    sample.fillRect(0, 0, study.width, study.height);
    let drift = 0,
      clearance = Infinity;
    function checkWing(pose, elder, right) {
      const ribs = [],
        veins = [],
        spots = [];
      let clip, eye;
      const cell = [0, 18, 48, 53].indexOf(poses.length);
      ironwork = (ctx) => {
        const brush = tools(ctx);
        return {
          ...brush,
          path(shape, color, width) {
            if (color === "#200f2591" || color === "#ffbf7229" || color === "#2e192239") {
              const curve = shape
                .slice(1)
                .split(/[Q, ]+/)
                .map(Number);
              if (curve.length !== 6 || !curve.every(Number.isFinite))
                throw Error("Invalid wing curve");
              (color === "#200f2591" ? ribs : veins).push(curve);
            }
            if (cell >= 0) brush.path(shape, color, width);
          },
          disc(x, y, w, h, color) {
            if (color === "#edb35c") eye = x;
            if (color === "#e3bc879c") spots.push([x, y, w, h, clip]);
            if (cell >= 0) brush.disc(x, y, w, h, color);
          },
        };
      };
      sample.save();
      sample.beginPath();
      sample.rect(cell * cellWidth, Number(right) * cellHeight, cellWidth, cellHeight);
      sample.clip();
      sample.translate(cell * cellWidth + cellWidth / 2, Number(right) * cellHeight + 344);
      const originalClip = sample.clip;
      sample.clip = function (path) {
        clip = path;
        originalClip.call(this, path);
      };
      sample.scale(2, 2);
      try {
        paint(sample, pose, elder, right);
      } finally {
        sample.clip = originalClip;
        sample.restore();
        ironwork = tools;
      }
      if (ribs.length !== 8 || veins.length !== 42 || spots.length !== (spring ? 12 : 0))
        throw Error("Missing wing pigment");
      const at = (rib, t, axis) =>
        (1 - t) ** 2 * rib[axis] + 2 * t * (1 - t) * rib[axis + 2] + t * t * rib[axis + 4];
      for (let panel = 0; panel < 6; panel++) {
        const start = panel + Math.floor(panel / 3);
        const a = ribs[start],
          b = ribs[start + 1];
        for (let v = 1; v <= 7; v++) {
          const vein = veins[panel * 7 + v - 1];
          for (let k = 0; k < 6; k++)
            drift = Math.max(drift, Math.abs(vein[k] - (a[k] + ((b[k] - a[k]) * v) / 8)));
        }
        if (!spring || panel < 3) continue;
        for (let j = 0; j < 4; j++) {
          const [x, y, w, h, membrane] = spots[(panel - 3) * 4 + j];
          if (!(w > 0 && h > 0)) throw Error("Collapsed wing spot");
          // Test the actual clip in wing coordinates after restoring the transform.
          for (let k = 0; k < 32; k++) {
            const angle = (k * Math.PI) / 16;
            if (
              !membrane ||
              !sample.isPointInPath(
                membrane,
                x + (w + 0.1) * Math.cos(angle),
                y + (h + 0.1) * Math.sin(angle),
              )
            )
              throw Error("Clipped wing spot " + [poses.length, right, panel - 3, j]);
          }
          const t = (panel === 3 ? [0.54, 0.59, 0.64, 0.69] : [0.45, 0.53, 0.61, 0.69])[j];
          const centre = (axis) => (at(a, t, axis) + at(b, t, axis)) / 2;
          drift = Math.max(drift, Math.hypot(x - centre(0), y - centre(1)));
          for (const rib of [a, b])
            for (let k = 0; k <= 100; k++) {
              const dx = at(rib, k / 100, 0) - x,
                dy = at(rib, k / 100, 1) - y;
              clearance = Math.min(clearance, Math.hypot(dx, dy) - Math.max(w, h) - 1.1);
            }
        }
      }
      if (right && eye !== 8) throw Error("Right profile lost at " + town.tick);
      if (!(drift < 1e-6 && clearance > 0))
        throw Error("Wing pigment " + [town.tick, right, drift, clearance]);
    }
    // Follow the skull at five pixels per drawing unit. Repaint the live pose
    // on either side of each old switch without advancing the rest of the body.
    const face = document.createElement("canvas"),
      faces = document.createElement("canvas"),
      steps = document.createElement("canvas");
    face.width = faces.width = 300;
    face.height = 250;
    faces.height = 54 * face.height;
    steps.width = 6 * 180;
    steps.height = 9 * 150;
    const close = face.getContext("2d", { willReadFrequently: true });
    const reel = faces.getContext("2d"),
      grid = steps.getContext("2d");
    const jumps = [0, 0, 0],
      crossings = [0, 0, 0];
    function studyFace(pose, elder, head, level) {
      function render(glance) {
        close.fillStyle = "#384842";
        close.fillRect(0, 0, 300, 250);
        close.save();
        close.translate(170 - 5 * head, 130 - 5 * level);
        close.scale(5, 5);
        paint(close, { ...pose, glance }, elder, false);
        close.restore();
        return close.getImageData(0, 0, 300, 250).data;
      }
      function difference(low, high) {
        const a = render(low),
          b = render(high);
        let delta = 0;
        for (let j = 0; j < a.length; j++) delta += Math.abs(a[j] - b[j]);
        return Math.round(delta / 255);
      }
      if (!poses.length && difference(0, 1e-7) > 8) throw Error("Discontinuous resting profile");
      const prev = poses.at(-1)?.[0] ?? 0;
      for (const [i, cut] of [0.12, 0.28, 0.65].entries()) {
        if (prev > cut === pose.glance > cut) continue;
        crossings[i]++;
        jumps[i] = Math.max(jumps[i], difference(cut - 1e-7, cut + 1e-7));
      }
      render(pose.glance);
      const frame = poses.length;
      reel.drawImage(face, 0, frame * 250);
      const x = (frame % 6) * 180,
        y = Math.floor(frame / 6) * 150;
      grid.drawImage(face, x, y, 180, 150);
      grid.fillStyle = "#fff";
      grid.fillText(String(frame), x + 4, y + 12);
    }
    let recorded = false;
    paintDrake = (ctx, pose, elder, right) => {
      rows = [];
      paint(ctx, pose, elder, right);
      if (spring ? !pose.springDrake : !elder) return;
      if (rows.length !== 7) throw Error("Missing neck scales");
      for (const { head, level, shoulder, base, t, point } of rows) {
        const [x, y, angle] = point;
        const progress = (x - head) / (shoulder - head);
        if (
          !Number.isFinite(x + y + angle) ||
          Math.abs(progress - t) > 0.07 ||
          Math.abs(y - level) > Math.abs(base - level) + 0.001
        )
          throw Error("Scale row detached at " + town.tick);
      }
      const { head, level, shoulder, base } = rows[0];
      const pixels = ctx.getImageData(0, 0, 480, 400).data;
      for (let i = 0; i <= 12; i++) {
        const [x, y] = station(head, level, shoulder, base, i / 40);
        for (let offset = -2; offset <= 2; offset++) {
          const pixel = Math.floor(224 + x * 2) + 480 * Math.floor(304 + (y + offset) * 2);
          if (!(pixels[pixel * 4 + 3] >= 245))
            throw Error("Open neck at " + [town.tick, i, offset]);
        }
      }
      studyFace(pose, elder, head, level);
      for (const bearing of [false, true]) checkWing(pose, elder, bearing);
      recorded = true;
      if (spring) ink.drawImage(ctx.canvas, 0, poses.length * height, width, height);
      poses.push([pose.glance, pose.bank, pose.trail]);
      if (!spring) {
        const transform = pen.getTransform();
        const limit = Math.floor(224 + (2 * (canvas.width - transform.e)) / transform.a);
        for (let y = 0; y < 400; y++)
          for (let x = Math.max(0, limit - 4); x < 480; x++)
            if (pixels[(y * 480 + x) * 4 + 3])
              throw Error("Elder clipped by camera at " + town.tick);
      }
      for (let x = 0; x < 480; x++)
        if (pixels[x * 4 + 3] || pixels[(399 * 480 + x) * 4 + 3])
          throw Error("Vertical clip at " + town.tick);
      for (let y = 0; y < 400; y++)
        if (pixels[y * 480 * 4 + 3] || pixels[(y * 480 + 479) * 4 + 3])
          throw Error("Wing clipped at " + town.tick);
    };
    try {
      for (let frame = 0; frame < 54; frame++) {
        while (town.tick < start + Math.floor(frame / 3)) spring ? stepBasin(town) : stepTown(town);
        elapsed = ((frame % 3) * 100) / 3;
        recorded = false;
        draw();
        if (!recorded || visible.length !== 15) throw Error("Missing actors at " + town.tick);
        if (!spring) {
          const ratio = canvas.width / 1920;
          ink.drawImage(
            canvas,
            (1920 - width) * ratio,
            280 * ratio,
            width * ratio,
            height * ratio,
            0,
            frame * height,
            width,
            height,
          );
        }
        const i = (spring ? [0, 9, 15, 24, 41, 48] : [0, 6, 12, 15, 21, 30]).indexOf(frame);
        if (i >= 0)
          proof.drawImage(
            film,
            0,
            frame * height,
            width,
            height,
            (i % 3) * width,
            Math.floor(i / 3) * height,
            width,
            height,
          );
      }
    } finally {
      paintDrake = paint;
      neckStation = station;
    }
    return {
      start,
      poses,
      drift,
      clearance,
      jumps,
      crossings,
      faceStrip: faces.toDataURL("image/webp", 0.97),
      faceSheet: steps.toDataURL(),
      bearings: study.toDataURL(),
      strip: film.toDataURL("image/webp", 0.96),
      sheet: contact.toDataURL(),
    };
  }, spring);
  assert.equal(result.poses.length, 54);
  const peak = result.poses.map((p) => p[1]);
  assert.ok(Math.max(...peak) > 0.99);
  assert.ok(peak.at(-1) < 0.001);
  if (spring) {
    const [head, body, tail] = result.poses[8];
    assert.ok(head > body && body > tail);
  }
  const name = spring ? "spring-bank" : "elder-bank";
  assert.deepEqual(result.crossings, [2, 2, 2]);
  // Allow a few channels of raster rounding at five times the drawing size.
  assert.ok(
    result.jumps.every((delta) => delta <= 8),
    name + " discontinuity " + result.jumps,
  );
  assert.ok(result.faceStrip.startsWith("data:image/webp;base64,"));
  console.log(name, "face jumps", result.jumps, "crossings", result.crossings);
  for (const [ext, data] of [
    ["png", result.faceSheet],
    ["webp", result.faceStrip],
  ])
    fs.writeFileSync(
      path.join(__dirname, "dist", name + "-face." + ext),
      Buffer.from(data.split(",")[1], "base64"),
    );
  console.log(
    name,
    result.start,
    peak.indexOf(Math.max(...peak)),
    result.drift,
    spring ? result.clearance : "no spots",
  );
  fs.writeFileSync(
    path.join(__dirname, "dist", name + "-bearings.png"),
    Buffer.from(result.bearings.split(",")[1], "base64"),
  );
  assert.ok(result.strip.startsWith("data:image/webp;base64,"));
  for (const [ext, data] of [
    ["png", result.sheet],
    ["webp", result.strip],
  ])
    fs.writeFileSync(
      path.join(__dirname, "dist", name + "." + ext),
      Buffer.from(data.split(",")[1], "base64"),
    );
}

// Measure ground contacts independently of the camera and the body root.
function keeperContacts() {
  const layer = document.createElement("canvas");
  layer.width = 480;
  layer.height = 400;
  const ctx = layer.getContext("2d", { willReadFrequently: true });
  const aim = [-148.55, -28.09];
  const rooted = { rootUntil: 105, charge: 5, lastHit: -100 };
  const poseAt = (pack, clock, fall = 0) => keeperBeat(pack, clock, aim, 45, 0, 0, fall, 0.8);
  const held = poseAt(rooted, 100);
  for (let frame = 1; frame <= 120; frame++) {
    const pose = poseAt(rooted, 100 + frame / 30);
    for (const key of ["left", "base", "front", "rear", "frontLift", "rearLift"])
      if (pose[key] !== held[key]) throw Error("Rooted keeper moved " + key);
  }
  if (
    poseAt(rooted, 104.5).left >= held.left ||
    Math.abs(poseAt(rooted, 105 - 1e-8).left - poseAt({ ...rooted, charge: 4 }, 105).left) > 1e-5
  )
    throw Error("Keeper failed to resume stride");
  for (const beat of [-3, 1]) {
    const live = beat < 0 ? { charge: -beat } : { rush: 100 - beat, landing: aim };
    const start = poseAt({ ...live, lastHit: 100 }, 100);
    const dead = { spent: true, fall: 100, lastHit: 100, lastShove: { beat, target: aim } };
    for (let frame = 0; frame <= 240; frame++) {
      const pose = keeperBeat(
        dead,
        100 + frame / 30,
        [0, 0],
        45,
        0,
        0,
        smoothUnit(frame / 240),
        0.8,
      );
      if (pose.left !== start.left || pose.base !== start.base)
        throw Error("Keeper moved during fall");
      if (frame === 240 && (pose.frontRise || pose.rearRise || pose.brace))
        throw Error("Keeper still stepping");
    }
  }
  // Sun Steps common and elder, Silver sword and bow, then a lane change.
  for (const [size, scale, left, landing, short] of [
    [0.8, 1, 58, [-20.8, -10.36], false],
    [1, 1, 58, [20.8, 10.36], true],
    [1, 1, 58, [-19, -23.7], false],
    [1, 1, 58, [7, -13], false],
    [0.8, 0.55, 45, [0, 0], true],
    [0.8, 0.55, 45, [-148.55, -28.09], false],
    [0.8, 0.55, 45, [0, 20], false],
    // Tin reverses the direction of travel. Quartz has a steeper approach.
    [0.8, 0.55, 45, [86.19, 30.08], false],
    [0.8, 0.55, 45, [-208.38, 156.12], false],
  ]) {
    const planted = {},
      lifts = { front: 0, rear: 0 };
    for (let frame = -330; frame <= 285; frame++) {
      const beat = frame / 30;
      const pack = {
        lastHit: -100,
        charge: -Math.floor(beat),
        rush: beat < 0 ? undefined : 100,
        landing,
      };
      const pose = keeperBeat(pack, 100 + beat, beat < 0 ? landing : [95, 29], left, 0, 0, 0, size);
      if (
        frame === 0 &&
        (Math.abs(pose.left - size * 43 - landing[0]) > 1e-6 ||
          Math.abs(pose.base - landing[1]) > 1e-6)
      )
        throw Error("Keeper missed contact");
      if (
        frame === 270 &&
        (pose.front !== -12 || pose.rear !== 11 || pose.left !== left || pose.base !== 0)
      )
        throw Error("Keeper missed recovery");
      for (const side of ["front", "rear"]) {
        const near = side === "front",
          rise = pose[side + "Rise"],
          lift = pose[side + "Lift"];
        const x = pose[side],
          y = (near ? -3 : 0) - lift;
        const reach = Math.hypot(x - pose.hip - (near ? -4 : 5), y - pose.waist);
        if (!(reach <= 40 && rise >= 0 && rise <= 6))
          throw Error("Keeper leg reach " + [side, beat, reach]);
        if (rise > 1e-6) {
          if (frame === 0 || (short && !near)) throw Error("Lost brace");
          if (planted[side]) lifts[side]++;
          planted[side] = null;
        } else {
          const point = [(pose.left + x * size) * scale, (pose.base + y * size) * scale];
          planted[side] ??= point;
          if (distance(point, planted[side]) > 1e-6) throw Error("Sliding boot " + [side, beat]);
        }
      }
      if (!planted.front && !planted.rear) throw Error("Unplanted keeper");
      if (frame % 10) continue;
      ctx.clearRect(0, 0, 480, 400);
      ctx.save();
      ctx.translate(224, 304);
      ctx.scale(2, 2);
      paintKeeper(ctx, pose, size === 1);
      ctx.restore();
      const data = ctx.getImageData(0, 0, 480, 400).data;
      for (let y = 0; y < 400; y++)
        for (let x = 0; x < 480; x += y === 0 || y === 399 ? 1 : 479)
          if (data[(480 * y + x) * 4 + 3]) throw Error("Keeper clipped");
    }
    if (lifts.front < 2 || (!short && lifts.rear < 2)) throw Error("Missing keeper steps");
  }
}

async function keeperStudy(page, rank, hit) {
  const name = rank ? "keeper-elder" : "keeper-common";
  const [motion, sheet] = await page.evaluate(
    ({ rank, hit }) => {
      const strip = document.createElement("canvas"),
        proof = document.createElement("canvas");
      strip.width = 300;
      strip.height = 216 * 54;
      proof.width = 300 * 4;
      proof.height = 216 * 3;
      const ink = strip.getContext("2d"),
        grid = proof.getContext("2d");
      const scale = canvas.width / 1920;
      for (let frame = 0; frame < 54; frame++) {
        while (town.tick < hit - 8 + Math.floor(frame / 3)) stepTown(town);
        elapsed = ((frame % 3) * 100) / 3;
        draw();
        const pack = town.packs[2];
        if (pack.guard !== "keeper" || Number(pack.rank) !== rank || visible.length !== 15)
          throw Error("Missing keeper at " + town.tick);
        if (frame === 24 && (pack.rush !== hit || pack.target.knock !== hit))
          throw Error("Missing shove");
        ink.drawImage(
          canvas,
          1610 * scale,
          344 * scale,
          300 * scale,
          216 * scale,
          0,
          frame * 216,
          300,
          216,
        );
        const cell = [0, 10, 13, 16, 19, 22, 24, 28, 34, 40, 46, 53].indexOf(frame);
        if (cell >= 0)
          grid.drawImage(
            strip,
            0,
            frame * 216,
            300,
            216,
            (cell % 4) * 300,
            Math.floor(cell / 4) * 216,
            300,
            216,
          );
      }
      elapsed = 0;
      return [strip.toDataURL("image/webp", 0.97), proof.toDataURL()];
    },
    { rank, hit },
  );
  assert.ok(motion.startsWith("data:image/webp;base64,"));
  for (const [ext, data] of [
    ["webp", motion],
    ["png", sheet],
  ])
    fs.writeFileSync(
      path.join(__dirname, "dist", name + "." + ext),
      Buffer.from(data.split(",")[1], "base64"),
    );
  console.log(name, hit);
}

async function entrance(page, kind) {
  const result = await page.evaluate((kind) => {
    while (town.tick < 60000) {
      const pack = town.packs[2];
      if (pack.guard === kind && pack.entry === town.tick && pack.rank) break;
      stepTown(town);
    }
    if (town.tick >= 60000) throw Error("Entry missing " + kind);
    const start = town.tick,
      strip = document.createElement("canvas"),
      sheet = document.createElement("canvas");
    strip.width = 248;
    strip.height = 300 * 36;
    sheet.width = 744;
    sheet.height = 600;
    const ink = strip.getContext("2d"),
      proof = sheet.getContext("2d");
    ink.fillStyle = "#45534f";
    ink.fillRect(0, 0, 248, strip.height);
    const original = kind === "veil" ? paintWidow : paintKeeper;
    let n = 0;
    const turns = [];
    if (kind === "keeper") {
      // The close-up tracks the root. Test each planted ankle in ground space.
      for (const [start, end, side] of [
        [0, 24, "front"],
        [24, 50, "rear"],
        [50, 74, "front"],
        [74, 100, "rear"],
      ]) {
        let planted;
        for (let step = start; step <= end; step++) {
          const pose = keeperBeat(
            { lastHit: -100 },
            step / 10,
            null,
            100,
            100,
            1 - step / 100,
            0,
            1,
          );
          const x = pose.left + pose[side],
            y = pose.base - pose[side + "Lift"];
          planted ??= [x, y];
          if (Math.hypot(x - planted[0], y - planted[1]) >= 1e-6)
            throw Error("Keeper slides on " + side + " step " + step);
        }
      }
    }
    const capture = (context, pose, elder) => {
      original(context, pose, elder);
      if (!elder) return;
      turns.push(pose.turn);
      ink.drawImage(context.canvas, 108, 26, 248, 300, 0, n * 300, 248, 300);
    };
    if (kind === "veil") paintWidow = capture;
    else paintKeeper = capture;
    try {
      for (; n < 36; n++) {
        while (town.tick < start + Math.floor(n / 3)) stepTown(town);
        elapsed = ((n % 3) * 100) / 3;
        draw();
        if (visible.length !== 15 || turns.length !== n + 1)
          throw Error("Missing guard or crew " + town.tick);
        const slot = [0, 8, 14, 18, 22, 31].indexOf(n);
        if (slot >= 0)
          proof.drawImage(
            strip,
            0,
            n * 300,
            248,
            300,
            (slot % 3) * 248,
            Math.floor(slot / 3) * 300,
            248,
            300,
          );
      }
    } finally {
      if (kind === "veil") paintWidow = original;
      else paintKeeper = original;
    }
    return { start, turns, film: strip.toDataURL("image/webp", 0.98), sheet: sheet.toDataURL() };
  }, kind);
  assert.equal(result.turns[0], 1);
  assert.equal(result.turns.at(-1), 0);
  assert.ok(result.turns.filter((v) => v > 0 && v < 1).length >= 6);
  for (const [ext, data] of [
    ["png", result.sheet],
    ["webp", result.film],
  ])
    fs.writeFileSync(
      path.join(__dirname, "dist", kind + "-entry." + ext),
      Buffer.from(data.split(",")[1], "base64"),
    );
  console.log(kind, "arrival", result.start);
}

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: "reduce",
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://orchard.test") return route.abort();
      return route.fulfill({ path: path.join(__dirname, url.pathname) });
    });
    await bankStudy(page, true);
    await footStudy(page);
    await bankStudy(page, false);
    await entrance(page, "veil");
    await page.evaluate(keeperContacts);
    await keeperStudy(page, 0, 7965);
    await entrance(page, "keeper");
    await keeperStudy(page, 1, 27220);
  } finally {
    await browser.close();
  }
});
