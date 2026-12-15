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
      recorded = true;
      if (spring) ink.drawImage(ctx.canvas, 0, poses.length * height, width, height);
      poses.push([pose.glance, pose.bank, pose.trail]);
      const pixels = ctx.getImageData(0, 0, 480, 400).data;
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
    return { start, poses, strip: film.toDataURL("image/webp", 0.96), sheet: contact.toDataURL() };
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
  console.log(name, result.start, peak.indexOf(Math.max(...peak)));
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
    await entrance(page, "keeper");
  } finally {
    await browser.close();
  }
});
