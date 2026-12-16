const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

async function yardClip(page, file, task, left, top, deadline, approach = false) {
  const [tick, strip] = await page.evaluate(
    ({ task, left, top, deadline, approach }) => {
      const worker = () =>
        town.crew.find((member) =>
          approach
            ? member.role === 1 &&
              member.direction === 1 &&
              member.road.length - member.progress < 48 &&
              !member.hold
            : member.action === task && member.hold === 22,
        );
      while (!worker() && town.tick < deadline) stepTown(town);
      const operator = worker();
      if (!operator) throw Error(`Missing activity: ${task}`);
      const start = town.tick;
      const film = document.createElement("canvas");
      film.width = 336;
      film.height = 224 * 72;
      const context = film.getContext("2d");
      const samples = approach ? 2 : 3;
      let arrived;
      for (let frame = 0; frame < 72; frame++) {
        if (frame && frame % samples === 0) stepTown(town);
        elapsed = ((frame % samples) * 100) / samples;
        draw();
        const ratio = canvas.width / 1920;
        context.drawImage(
          canvas,
          left * ratio,
          top * ratio,
          336 * ratio,
          224 * ratio,
          0,
          frame * 224,
          336,
          224,
        );
        if (operator.action === task && operator.hold === 22) arrived = town.tick;
        if (
          arrived !== undefined &&
          town.tick - arrived < 22 &&
          (operator.load || operator.hold !== 22 - (town.tick - arrived))
        )
          throw Error(`Early pickup: ${task}`);
      }
      elapsed = 0;
      if (arrived === undefined || !operator.load || operator.direction !== -1)
        throw Error(`Missing return load: ${task}`);
      return [start, film.toDataURL("image/webp", 0.96)];
    },
    { task, left, top, deadline, approach },
  );
  console.log(file, tick);
  assert.ok(strip.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, `dist/${file}.webp`),
    Buffer.from(strip.split(",")[1], "base64"),
  );
}

async function expeditions(browser) {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error(error);
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://orchard.test") return route.abort();
    return route.fulfill({ path: path.join(__dirname, url.pathname) });
  });
  await page.goto("http://orchard.test/index.html");
  await page.waitForFunction(() => window.built);
  const descent = await page.evaluate(() => {
    while (town.tick < 3284) stepTown(town);
    const strip = document.createElement("canvas");
    strip.width = 300;
    strip.height = 144 * 112;
    const brush = strip.getContext("2d");
    const ratio = canvas.width / 1920;
    const previous = new Map();
    let longest = 0;
    for (let frame = 0; frame < 112; frame++) {
      if (frame && !(frame % 2)) stepTown(town);
      elapsed = (frame % 2) * 50;
      draw();
      if (!town.packs[1].operator || visible.length !== 15) throw Error("Missing tow or crew");
      const passengers = visible.filter((unit) => towHitch(unit));
      if (frame === 40 && passengers.length !== 2) throw Error("Expected both tow slings");
      if (frame === 111 && passengers.length) throw Error("Sling over the bridge");
      for (const unit of passengers) {
        const { hook, level, belt } = towHitch(unit);
        const prior = previous.get(unit.member);
        if (prior && distance(prior, [hook, level]) > 6)
          throw Error(
            `Tow jump at ${town.tick}/${frame}: ${prior} to ${hook},${level} at ${unit.travel}`,
          );
        previous.set(unit.member, [hook, level]);
        longest = Math.max(longest, Math.hypot(hook - unit.left, level - belt));
      }
      const progress = Math.min(1, frame / 105);
      const top = 238 + 242 * progress;
      brush.drawImage(
        canvas,
        (1310 - 67 * progress) * ratio,
        top * ratio,
        300 * ratio,
        144 * ratio,
        0,
        frame * 144,
        300,
        144,
      );
    }
    return { film: strip.toDataURL("image/webp", 0.96), longest, count: previous.size };
  });
  assert.equal(descent.count, 2);
  assert.ok(descent.longest < 75);
  assert.ok(descent.film.startsWith("data:image/webp;base64,"));
  console.log("Rimewater tow", descent.count, descent.longest);
  fs.writeFileSync(
    path.join(__dirname, "dist/ice-tow.webp"),
    Buffer.from(descent.film.split(",")[1], "base64"),
  );
  for (const kind of ["reaper", "sower", "dredger"]) {
    if (kind === "sower") {
      const returnTick = await page.evaluate(() => {
        while (town.tick < 5300) {
          if (
            town.crew.some(
              (member) =>
                member.road?.refuge &&
                member.load &&
                member.direction === -1 &&
                Math.abs(shorePoint(member, member.progress)[0] - 1190) < 5,
            )
          ) {
            draw();
            return town.tick;
          }
          stepTown(town);
        }
        return null;
      });
      assert.ok(returnTick, "No loaded return across the Calder piers");
      console.log("Calder return", returnTick);
      await page.screenshot({ path: path.join(__dirname, "dist/calder-return.jpg"), quality: 95 });
      await page.evaluate(() => {
        while (town.tick < 7700 && !(town.journeys === 3 && town.phase === "landing" && town.open))
          stepTown(town);
        if (town.journeys !== 3) throw Error("Missed Pale Mere");
        draw();
      });
      await page.screenshot({ path: path.join(__dirname, "dist/mere.jpg"), quality: 94 });
      await yardClip(page, "mere-oil", "Drawing lamp oil", 279, 704, 6350);
      await yardClip(page, "mere-iron", "Unloading the hoist", 25, 486, 6410, true);
    }
    for (const pose of ["walk", "wind", "drive", "wreck"]) {
      const state = await page.evaluate(
        ({ kind, pose }) => {
          // The first dredger survives boarding. Follow the return visit
          // from approach through the wreck so all four poses share a fight.
          if (kind === "dredger" && pose === "walk") {
            while (town.tick < 18000) stepTown(town);
          }
          while (town.tick < (kind === "dredger" ? 20000 : 15000)) {
            const pack = town.packs[0];
            if (
              pack.engine === kind &&
              town.phase === "landing" &&
              {
                walk: pack.range < 82 && pack.range > 0,
                wind: pack.charge === 5,
                drive: pack.rank && !pack.spent,
                wreck: pack.spent && town.tick - pack.fall === 14,
              }[pose]
            ) {
              draw();
              return [town.tick, pack.range, pack.health, visible.length];
            }
            stepTown(town);
          }
          return null;
        },
        { kind, pose },
      );
      console.log(kind, pose, state);
      assert.ok(state, `Missing ${kind} ${pose}`);
      assert.equal(state[3], 15);
      await page.screenshot({
        path: path.join(__dirname, `dist/${kind}-${pose}.jpg`),
        quality: 95,
        ...(pose === "wind" ? {} : { clip: { x: 1300, y: 75, width: 620, height: 420 } }),
      });
      if (kind === "reaper" && pose === "drive")
        await yardClip(page, "calder-pump", "Pumping waste oil", 0, 560, 4900);
      if (kind === "reaper" && pose === "wreck")
        await yardClip(page, "calder-ore", "Sorting iron ore", 674, 671, 5050);
      if (kind === "sower" && pose === "walk") {
        const clip = await page.evaluate(() => {
          const film = document.createElement("canvas");
          film.width = 480;
          film.height = 256 * 60;
          const brush = film.getContext("2d");
          const walker = town.crew.find((member) => member.role === 5);
          const stair = walker.road.stairStart;
          while (town.phase === "landing" && walker.progress < stair - 45 && town.tick < 7910)
            stepTown(town);
          if (!stair || town.tick >= 7910) throw Error("Missing Sun Steps ascent");
          const start = town.tick;
          for (let frame = 0; frame < 60; frame++) {
            if (frame && frame % 2 === 0) stepTown(town);
            elapsed = (frame % 2) * 50;
            draw();
            const ratio = canvas.width / 1920;
            brush.drawImage(
              canvas,
              1340 * ratio,
              334 * ratio,
              480 * ratio,
              256 * ratio,
              0,
              frame * 256,
              480,
              256,
            );
          }
          elapsed = 0;
          return [start, film.toDataURL("image/webp", 0.94)];
        });
        console.log("climb", clip[0]);
        assert.ok(clip[1].startsWith("data:image/webp;base64,"));
        fs.writeFileSync(
          path.join(__dirname, "dist/climb.webp"),
          Buffer.from(clip[1].split(",")[1], "base64"),
        );
      }
      if (kind === "reaper" && (pose === "walk" || pose === "wind")) {
        const clip = await page.evaluate((ford) => {
          if (ford) {
            while (
              town.tick < 4710 &&
              !town.crew.some(
                (member) =>
                  member.role === 7 &&
                  member.direction === 1 &&
                  member.road.length - member.progress < 279,
              )
            )
              stepTown(town);
          }
          const film = document.createElement("canvas");
          const width = ford ? 420 : 392,
            height = ford ? 240 : 256;
          film.width = width;
          film.height = height * 60;
          const brush = film.getContext("2d");
          const start = town.tick;
          let crossed = false;
          for (let index = 0; index < 60; index++) {
            while (town.tick < start + Math.floor(index / 3)) stepTown(town);
            elapsed = ((index % 3) * 100) / 3;
            draw();
            const ratio = canvas.width / 1920;
            if (
              ford &&
              town.crew.some(
                (member) =>
                  member.role === 7 &&
                  trailPace(town, member, member.road.length - member.progress) < 1,
              )
            )
              crossed = true;
            brush.drawImage(
              canvas,
              (ford ? 1336 : 1490) * ratio,
              (ford ? 337 : 172) * ratio,
              width * ratio,
              height * ratio,
              0,
              index * height,
              width,
              height,
            );
          }
          elapsed = 0;
          if (ford && !crossed) throw Error("No one crossed the hot runoff during the clip");
          return film.toDataURL("image/webp", 0.94);
        }, pose === "walk");
        const name = pose === "walk" ? "runoff" : "reaper";
        assert.ok(clip.startsWith("data:image/webp;base64,"));
        fs.writeFileSync(
          path.join(__dirname, `dist/${name}.webp`),
          Buffer.from(clip.split(",")[1], "base64"),
        );
      }
    }
  }
  await page.goto("about:blank");
  await page.addInitScript(() => localStorage.clear());
  await page.goto("http://orchard.test/index.html");
  await page.waitForFunction(() => window.built);
  for (const kind of ["drake", "veil", "keeper"]) {
    const poses = ["watch", "attack", kind === "drake" ? "fall" : "collapse"];
    for (const pose of poses) {
      const moment = await page.evaluate(
        ({ kind, pose }) => {
          while (town.tick < 65000) {
            const pack = town.packs[2];
            if (
              kind === "veil" &&
              pose === "attack" &&
              pack.guard === kind &&
              pack.rank &&
              !pack.spent &&
              pack.charge === 16
            ) {
              const preview = unpackWorld(
                packWorld(town),
                town.crew.map((member) => member.name),
              );
              for (let tick = 0; tick < pack.charge; tick++) stepTown(preview);
              if (preview.packs[2].rush !== preview.tick) {
                stepTown(town);
                continue;
              }
            }
            if (
              town.phase === "landing" &&
              pack.guard === kind &&
              {
                watch: !pack.charge && !pack.rank,
                attack: pack.rank && !pack.spent && pack.charge === (kind === "veil" ? 16 : 3),
                fall: pack.spent && town.tick - pack.fall === 7,
                collapse: pack.spent && town.tick === pack.fall,
              }[pose]
            ) {
              draw();
              return [town.tick, visible.length];
            }
            stepTown(town);
          }
          return null;
        },
        { kind, pose },
      );
      console.log(kind, pose, moment);
      assert.equal(moment?.[1], 15);
      if (pose !== "collapse")
        await page.screenshot({
          path: path.join(__dirname, `dist/${kind}-${pose}.jpg`),
          quality: 97,
          clip: { x: 1540, y: 315, width: 380, height: 270 },
        });
      if (pose === "attack" || pose === "collapse") {
        const clip = await page.evaluate(() => {
          const strip = document.createElement("canvas");
          strip.width = 300;
          const ink = strip.getContext("2d");
          const start = town.tick;
          const guard = town.packs[2];
          const victim = guard.target;
          const collapse = guard.spent;
          const contactFrame = guard.charge * 3;
          const frames = guard.guard === "veil" && !collapse ? 75 : 48;
          strip.height = 216 * frames;
          let fallen;
          for (let frame = 0; frame < frames; frame++) {
            while (town.tick < start + Math.floor(frame / 3)) stepTown(town);
            elapsed = ((frame % 3) * 100) / 3;
            draw();
            if (guard.guard === "veil" && !collapse && frame === contactFrame) {
              const pose = widowBeat(guard, town.tick, null, 0, 0, 0, 0);
              const actor = visible.find((actor) => actor.member === victim);
              if (
                guard.rush !== town.tick ||
                victim.chilled !== town.tick ||
                pose.frost !== 1 ||
                !actor ||
                Math.hypot(actor.left - pose.target[0], actor.base - pose.target[1]) > 1
              )
                throw Error("Chill missed the hunter's feet");
              const stopped = widowBeat(
                { ...guard, rush: undefined, interruptedCharge: 2, broken: town.tick },
                town.tick,
                [0, 0],
                0,
                0,
                0,
                0,
              );
              if (stopped.frost || stopped.target || !stopped.cast)
                throw Error("Interrupted chill kept spreading or skipped recoil");
            }
            if (guard.guard === "keeper" && !guard.spent && frame === 9) {
              const [left, base] = trails(town)[2].points.at(-1);
              const [hunter, lane] = shorePoint(victim, victim.progress);
              const shove = keeperBeat(guard, town.tick, null, left + 58, base, 0, 0, 1);
              if (
                guard.rush !== town.tick ||
                victim.knock !== town.tick ||
                Math.abs(shove.left + shove.shield - 14 - hunter) > 2 ||
                Math.abs(shove.base - lane) > 0.01
              )
                throw Error("Keeper shove missed the hunter");
            }
            if (guard.guard === "drake" && frame === 9) {
              const [left, base] = shorePoint(victim, victim.progress);
              const bite = drakeBeat(guard, town.tick, null, left + 69, base + 12, 1, 0, 0, 1);
              if (
                guard.rush !== town.tick ||
                victim.knock !== town.tick ||
                Math.abs(bite.left - left - 62) > 0.01 ||
                bite.base !== base
              )
                throw Error("Elder bite missed the stunned hunter");
              const next = drakeBeat(
                guard,
                town.tick + 1,
                [left + 300, base + 100],
                left + 69,
                base + 12,
                1,
                0,
                0,
                1,
              );
              if (Math.hypot(next.left - bite.left, next.base - bite.base) > 2)
                throw Error("Recovery switched targets");
            }
            const ratio = canvas.width / 1920;
            if (collapse && frame === 21) {
              const proof = document.createElement("canvas");
              proof.width = 380;
              proof.height = 270;
              proof
                .getContext("2d")
                .drawImage(
                  canvas,
                  1540 * ratio,
                  315 * ratio,
                  380 * ratio,
                  270 * ratio,
                  0,
                  0,
                  380,
                  270,
                );
              fallen = proof.toDataURL("image/jpeg", 0.97);
            }
            ink.drawImage(
              canvas,
              1550 * ratio,
              (guard.guard === "veil" ? 316 : 344) * ratio,
              360 * ratio,
              259.2 * ratio,
              0,
              frame * 216,
              300,
              216,
            );
          }
          elapsed = 0;
          return { film: strip.toDataURL("image/webp", 0.96), fallen };
        });
        if (pose === "collapse")
          fs.writeFileSync(
            path.join(__dirname, `dist/${kind}-fall.jpg`),
            Buffer.from(clip.fallen.split(",")[1], "base64"),
          );
        fs.writeFileSync(
          path.join(__dirname, `dist/${kind}-${pose === "attack" ? "rush" : "collapse"}.webp`),
          Buffer.from(clip.film.split(",")[1], "base64"),
        );
      }
    }
  }
  await page.reload();
  await page.waitForFunction(() => window.built);
  const lift = await page.evaluate(() => {
    while (town.tick < 5100 && !(town.journeys === 2 && town.packs[1].raised)) stepTown(town);
    if (town.tick === 5100) throw Error("Calder lift never engaged");
    const start = town.tick;
    const strip = document.createElement("canvas");
    strip.width = 384;
    strip.height = 160 * 96;
    const brush = strip.getContext("2d");
    const ratio = canvas.width / 1920;
    for (let frame = 0; frame < 96; frame++) {
      while (town.tick < start + Math.floor(frame / 2)) stepTown(town);
      elapsed = (frame % 2) * 50;
      draw();
      brush.drawImage(
        canvas,
        898 * ratio,
        249 * ratio,
        600 * ratio,
        250 * ratio,
        0,
        frame * 160,
        384,
        160,
      );
    }
    return strip.toDataURL("image/webp", 0.95);
  });
  assert.ok(lift.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, "dist/calder-lift.webp"),
    Buffer.from(lift.split(",")[1], "base64"),
  );
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("http://orchard.test/index.html?trades");
  await page.waitForFunction(() => window.built);
  const shops = await page.evaluate(() => {
    const records = {};
    while (town.tick < 44000 && Object.keys(records).length < 3) {
      stepTown(town);
      if (town.phase !== "travel") continue;
      for (const citizen of town.crew) {
        const trade = tradeDress(citizen);
        if (!trade || records[trade]) continue;
        const work = citizen.work;
        if (
          !(trade === "garden"
            ? work.tendingResin
            : trade === "court"
              ? work.stitching && work.beat === 46
              : work.riveting || work.setting)
        )
          continue;
        selected = citizen;
        draw();
        const spot = visible.find((unit) => unit.member === citizen);
        const study = document.createElement("canvas");
        study.width = 520;
        study.height = 290;
        const brush = study.getContext("2d");
        brush.drawImage(
          canvas,
          Math.max(0, Math.min(1080, (spot.left * 5) / 6 - 245)),
          Math.max(0, Math.min(610, (spot.base * 5) / 6 - 180)),
          520,
          290,
          0,
          0,
          520,
          290,
        );
        brush.drawImage(get("likeness"), 376, 118);
        records[trade] = [town.tick, study.toDataURL("image/jpeg", 0.96)];
      }
    }
    return records;
  });
  for (const [job, [tick, data]] of Object.entries(shops)) {
    console.log(job, tick);
    fs.writeFileSync(
      path.join(__dirname, `dist/trade-${job}.jpg`),
      Buffer.from(data.split(",")[1], "base64"),
    );
  }
  assert.equal(Object.keys(shops).length, 3);
  await page.reload();
  await page.waitForFunction(() => window.built);
  const loom = await page.evaluate(() => {
    while (town.tick < 7196) stepTown(town);
    const film = document.createElement("canvas");
    film.width = 180;
    film.height = 112 * 144;
    const brush = film.getContext("2d");
    const ratio = canvas.width / 1920;
    for (let frame = 0; frame < 144; frame++) {
      while (town.tick < 7196 + Math.floor((frame * 2) / 3)) stepTown(town);
      elapsed = (((frame * 2) % 3) * 100) / 3;
      draw();
      if (visible.length < 15) throw Error("Crew missing from court crossing");
      brush.drawImage(
        canvas,
        659 * ratio,
        605 * ratio,
        320 * ratio,
        200 * ratio,
        0,
        frame * 112,
        180,
        112,
      );
    }
    elapsed = 0;
    if (!town.colours[2].brocade) throw Error("No woven pennon");
    return film.toDataURL("image/webp", 0.98);
  });
  assert.ok(loom.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, "dist/loom.webp"),
    Buffer.from(loom.split(",")[1], "base64"),
  );
  await page.evaluate(() => {
    while (town.tick < 50000 && !town.crew.some((member) => member.jewel)) stepTown(town);
    selected = town.crew.find((member) => member.jewel);
    draw();
    toggleOrders(true);
  });
  // The five-region circuit prepares its banks at broadcast resolution once.
  assert.deepEqual(
    await page.evaluate(() => background.map((bank) => [bank.width, bank.height])),
    Array.from({ length: 5 }, () => [1600, 900]),
  );
  await page.locator("#orders").screenshot({ path: path.join(__dirname, "dist/jewels.png") });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("http://orchard.test/index.html?salvage");
  await page.waitForFunction(() => window.built);
  const haul = await page.evaluate(() => {
    while (town.tick < 5074) stepTown(town);
    selected = town.crew.find((member) => member.scrap?.length === 2);
    if (!selected) throw Error("Missing reaper haul");
    draw();
    toggleOrders(true);
    const unit = visible.find((actor) => actor.member === selected);
    return { left: unit.left, base: unit.base, stock: town.parts };
  });
  await page.screenshot({
    path: path.join(__dirname, "dist/carrier.png"),
    clip: {
      x: Math.round(haul.left) - 170,
      y: Math.round(haul.base) - 155,
      width: 340,
      height: 220,
    },
  });
  for (const [file, heading] of [
    ["haul", "Carried"],
    ["deposit", "Delivered"],
  ]) {
    if (file === "deposit") {
      const stock = await page.evaluate(() => {
        while (selected.scrap.length && town.tick < 5200) stepTown(town);
        draw();
        return { fittings: town.parts, governor: town.governor };
      });
      assert.deepEqual(stock, { fittings: haul.stock + 1, governor: "stored" });
    }
    const ledger = page.locator("#orders");
    assert.equal(await ledger.locator("dt").first().textContent(), heading);
    assert.match(await ledger.textContent(), /Reel bearing.*Governor/);
    await ledger.screenshot({ path: path.join(__dirname, `dist/${file}.png`) });
  }
  await page.evaluate(() => {
    for (let tick = 0; tick < 20; tick++) stepTown(town);
    draw();
  });
  assert.doesNotMatch(await page.locator("#orders").textContent(), /Reel bearing|Governor/);
  const belfry = await page.evaluate(() => {
    toggleOrders(true);
    selected = null;
    while (town.tick < 6400) stepTown(town);
    const worker = town.crew.find((member) => member.role === 6 && member.direction > 0);
    if (!worker || !issueOrder(town, worker.name, "tow")) throw Error("No tow operator");
    const mill = town.packs[1];
    while (town.tick < 6700 && !mill.operator) stepTown(town);
    if (mill.operator !== worker.name || worker.load) throw Error("Bell not paid for");
    const strip = document.createElement("canvas");
    strip.width = 400;
    strip.height = 320 * 48;
    const brush = strip.getContext("2d");
    const ratio = canvas.width / 1920;
    for (let frame = 0; frame < 48; frame++) {
      if (frame && frame % 3 === 0) stepTown(town);
      elapsed = ((frame % 3) * 100) / 3;
      draw();
      brush.drawImage(
        canvas,
        1480 * ratio,
        495 * ratio,
        400 * ratio,
        320 * ratio,
        0,
        320 * frame,
        400,
        320,
      );
    }
    return strip.toDataURL("image/webp", 0.96);
  });
  assert.ok(belfry.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, "dist/belfry.webp"),
    Buffer.from(belfry.split(",")[1], "base64"),
  );
  await page.screenshot({
    path: path.join(__dirname, "dist/belfry.png"),
    clip: { x: 1480, y: 495, width: 400, height: 320 },
  });
  const crossing = await page.evaluate(() => {
    while (town.tick < 6628) stepTown(town);
    const hunter = town.crew.find(
      (member) => member.role === 5 && !member.grip && member.returnRoad,
    );
    if (!hunter) throw Error("No hunter on the bell path");
    const strip = document.createElement("canvas");
    strip.width = 540;
    strip.height = 160 * 96;
    const brush = strip.getContext("2d");
    const ratio = canvas.width / 1920;
    for (let frame = 0; frame < 96; frame++) {
      if (frame && frame % 2 === 0) stepTown(town);
      elapsed = (frame % 2) * 50;
      draw();
      if (!hunter.load || !hunter.returnRoad || visible.length !== 15)
        throw Error(`Missing crossing at ${town.tick}`);
      brush.drawImage(
        canvas,
        970 * ratio,
        276 * ratio,
        540 * ratio,
        160 * ratio,
        0,
        frame * 160,
        540,
        160,
      );
    }
    return strip.toDataURL("image/webp", 0.96);
  });
  assert.ok(crossing.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, "dist/bell-path.webp"),
    Buffer.from(crossing.split(",")[1], "base64"),
  );
  await page.screenshot({ path: path.join(__dirname, "dist/bell-path.jpg"), quality: 96 });
  await page.goto("http://orchard.test/index.html?performance");
  await page.waitForFunction(() => window.built);
  for (const start of [4720, 6471, 7940, 9420]) {
    const combat = await page.evaluate((start) => {
      while (town.tick < start) stepTown(town);
      while (town.tick < start + 80) {
        const member = town.crew.find(
          (citizen) => citizen.fighting && citizen.role === (start === 6471 ? 7 : 5),
        );
        if (member) return { name: member.name };
        stepTown(town);
      }
    }, start);
    assert.ok(combat, `No fighter at ${start}`);
    const result = await page.evaluate(require("./pace.cjs"), { start, combat });
    assert.ok(result.fightingFrames > 0);
    assert.equal(result.phase, "landing");
    assert.ok(result.end > start);
    console.log("expedition", JSON.stringify(result));
  }
  assert.deepEqual(errors, []);
}
chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    await expeditions(browser);
  } finally {
    await browser.close();
  }
});
