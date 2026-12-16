const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://orchard.test") return route.abort();
      return route.fulfill({ path: path.join(__dirname, url.pathname) });
    });
    await page.goto("http://orchard.test/index.html?basin");
    await page.waitForFunction(() => window.built);
    const approach = await page.evaluate(() => {
      for (const moth of town.siege.flight) {
        for (let tick = moth.start; tick <= moth.contact; tick++) {
          const { left, base } = mothFlight(moth, tick);
          const distance = Math.hypot(
            (left - canopy.left) / canopy.width,
            (base - canopy.base) / canopy.rise,
          );
          if (tick === moth.contact ? Math.abs(distance - 1) > 1e-6 : distance < 1)
            throw Error(`Bad arrival ${moth.wave}/${moth.index} at ${tick}`);
        }
      }
      return town.siege.flight.length;
    });
    assert.equal(approach, 180);
    await page.keyboard.press("b");
    assert.equal(await page.evaluate(() => town.siege.lens), false);
    await page.evaluate(() => {
      while (town.tick < 1929) stepBasin(town);
      town.zoom = 4;
      town.focus = [684, 315];
    });
    for (const enabled of [true, false, true]) {
      await page.keyboard.press("b");
      assert.equal(await page.evaluate(() => town.siege.lens), enabled);
    }
    const lens = await page.evaluate(() => {
      const film = document.createElement("canvas");
      film.width = 312;
      film.height = 208 * 76;
      const ink = film.getContext("2d");
      const ratio = canvas.width / 1920;
      const sheet = document.createElement("canvas");
      sheet.width = 936;
      sheet.height = 416;
      for (let frame = 0; frame < 76; frame++) {
        if (frame && frame % 2 === 0) stepBasin(town);
        drawBasin(town, (frame % 2) / 2);
        if (visible.length !== 15 || town.siege.spent !== (frame < 2 ? 0 : 3))
          throw Error(`Lens state at ${town.tick}`);
        ink.drawImage(
          canvas,
          804 * ratio,
          412 * ratio,
          312 * ratio,
          208 * ratio,
          0,
          208 * frame,
          312,
          208,
        );
        const cell = [0, 2, 22, 38, 55, 75].indexOf(frame);
        if (cell >= 0)
          sheet
            .getContext("2d")
            .drawImage(
              film,
              0,
              208 * frame,
              312,
              208,
              312 * (cell % 3),
              208 * Math.floor(cell / 3),
              312,
              208,
            );
      }
      return [film.toDataURL("image/webp", 0.97), sheet.toDataURL()];
    });
    fs.writeFileSync("orchard/dist/lens.webp", Buffer.from(lens[0].split(",")[1], "base64"));
    fs.writeFileSync("orchard/dist/lens.png", Buffer.from(lens[1].split(",")[1], "base64"));
    await page.keyboard.press("b");
    await page.evaluate(() => {
      while (town.tick < 2119) stepBasin(town);
      town.focus = [809, 420];
      drawBasin(town, 0);
      if (!town.siege.lens || town.siege.charge !== 29) throw Error("Lens failed to charge");
    });
    await page.screenshot({ path: "orchard/dist/lens.jpg", quality: 96 });
    const defense = await page.evaluate(() => {
      while (town.tick < basinDeadline) stepBasin(town);
      const { spent, breaches, spoiled } = town.siege;
      const result = [town.banked, spent, breaches, spoiled, wardStock(town)];
      resetBasin(town);
      return result;
    });
    assert.deepEqual(defense, [279, 3, 2, 3, 273]);
    const combined = await page.evaluate(() => {
      const silver = town.sites.find((site) => site.id === "silver");
      while (town.tick < 701) stepBasin(town);
      if (silver.banked !== 0 || lensAvailable(town))
        throw Error("Offered the lens before delivery");
      stepBasin(town);
      if (silver.banked !== silver.yieldSize || !lensAvailable(town))
        throw Error("Missing lens after delivery");
      town.siege.lens = true;
      while (town.tick < 1990) stepBasin(town);
      basinOrder(town.crew[0], null);
      while (town.tick < basinDeadline) stepBasin(town);
      const result = [town.siege.turned, town.siege.spoiled, wardStock(town)];
      resetBasin(town);
      return result;
    });
    assert.deepEqual(combined, [180, 0, 273]);
    const queue = await page.evaluate(() => {
      resetBasin(town);
      const workers = town.crew.slice(10);
      for (const member of workers) basinOrder(member, null);
      town.zoom = 4;
      town.focus = [889, 421];
      const strip = document.createElement("canvas");
      strip.width = 560;
      strip.height = 214 * 76;
      const ink = strip.getContext("2d");
      const sheet = document.createElement("canvas");
      sheet.width = 1120;
      sheet.height = 428;
      const ratio = canvas.width / 1920;
      while (town.tick < 24) stepBasin(town);
      for (let i = 0; i < 76; i++) {
        stepBasin(town);
        drawBasin(town, 0);
        ink.drawImage(
          canvas,
          680 * ratio,
          433 * ratio,
          560 * ratio,
          214 * ratio,
          0,
          i * 214,
          560,
          214,
        );
        if (i % 24 === 0) {
          const slot = i / 24;
          sheet
            .getContext("2d")
            .drawImage(
              strip,
              0,
              i * 214,
              560,
              214,
              (slot % 2) * 560,
              Math.floor(slot / 2) * 214,
              560,
              214,
            );
        }
      }
      resetBasin(town);
      return [strip.toDataURL("image/webp", 0.96), sheet.toDataURL()];
    });
    for (const [i, ext] of ["webp", "png"].entries())
      fs.writeFileSync(
        "orchard/dist/ward-queue." + ext,
        Buffer.from(queue[i].split(",")[1], "base64"),
      );
    const boarding = await page.evaluate(() => {
      const climber = town.crew[12];
      while (town.tick < 1477) stepBasin(town);
      town.zoom = 4;
      town.focus = [853, 396];
      const strip = document.createElement("canvas");
      strip.width = 324;
      strip.height = 168 * 96;
      const ink = strip.getContext("2d");
      const sheet = document.createElement("canvas");
      sheet.width = 972;
      sheet.height = 336;
      const ratio = canvas.width / 1920;
      let lastPoint;
      for (let frame = 0; frame < 96; frame++) {
        if (frame && frame % 2 === 0) stepBasin(town);
        drawBasin(town, (frame % 2) / 2);
        const unit = visible.find((unit) => unit.member === climber);
        const current = [unit.left, unit.base];
        if (lastPoint && distance(current, lastPoint) > deckPace / 2 + 0.001)
          throw Error(`Deck jump at ${frame}`);
        lastPoint = current;
        ink.drawImage(
          canvas,
          798 * ratio,
          456 * ratio,
          324 * ratio,
          168 * ratio,
          0,
          168 * frame,
          324,
          168,
        );
        const slot = [0, 16, 32, 48, 64, 95].indexOf(frame);
        if (slot >= 0)
          sheet
            .getContext("2d")
            .drawImage(
              strip,
              0,
              168 * frame,
              324,
              168,
              (slot % 3) * 324,
              Math.floor(slot / 3) * 168,
              324,
              168,
            );
      }
      resetBasin(town);
      for (const member of town.crew) basinOrder(member, null);
      while (town.tick < 1930) stepBasin(town);
      if (town.siege.workers !== 15) throw Error("Not all stations occupied");
      basinOrder(climber, town.sites[0]);
      const steps = Math.ceil((climber.deckPath.length - 110) / deckPace);
      for (let step = 0; step < steps; step++) stepBasin(town);
      const pivot = climber.deckAt;
      if (town.siege.workers !== 14 || climber.run)
        throw Error("Worker still winding on the stairs");
      basinOrder(climber, null);
      stepBasin(town);
      if (Math.abs(climber.deckAt - pivot - deckPace) > 0.001 || town.siege.workers !== 14)
        throw Error("Recall skipped deck route");
      for (let step = 1; step < steps; step++) stepBasin(town);
      if (town.siege.workers !== 15) throw Error("Worker did not return");
      resetBasin(town);
      return [strip.toDataURL("image/webp", 0.97), sheet.toDataURL()];
    });
    fs.writeFileSync(
      "orchard/dist/ward-stairs.webp",
      Buffer.from(boarding[0].split(",")[1], "base64"),
    );
    fs.writeFileSync(
      "orchard/dist/ward-stairs.png",
      Buffer.from(boarding[1].split(",")[1], "base64"),
    );
    for (const [tick, zoom, title] of [
      [2080, 1, "approach"],
      [2170, 4, "shield"],
      [2203, 4, "breach"],
      [2370, 1, "west"],
      [2570, 4, "deck"],
    ]) {
      const counts = await page.evaluate(
        ({ tick, zoom }) => {
          while (town.tick < tick) stepBasin(town);
          if (town.tick !== tick) throw Error("Capture order changed");
          town.zoom = zoom;
          town.focus = [809, 420];
          drawBasin(town, 0);
          const { turned, breaches, charge, workers } = town.siege;
          return { turned, breaches, charge, workers, visible: visible.length };
        },
        { tick, zoom },
      );
      console.log(title, counts);
      assert.equal(counts.visible, 15);
      await page.screenshot({ path: `orchard/dist/siege-${title}.jpg`, quality: 96 });
    }
    const results = await page.evaluate(() => {
      const art = document.createElement("canvas");
      art.width = 768;
      art.height = 384;
      const brush = art.getContext("2d");
      brush.fillStyle = "#7f989a";
      brush.fillRect(0, 0, 768, 384);
      for (let frame = 0; frame < 8; frame++)
        brush.drawImage(
          nightwing(frame * 3, true),
          (frame % 4) * 192,
          Math.floor(frame / 4) * 192,
          192,
          165,
        );
      const runs = [];
      const contact = document.createElement("canvas");
      contact.width = 1152;
      contact.height = 336;
      for (const recall of [false, true]) {
        resetBasin(town);
        town.focus = [809, 420];
        town.zoom = 4;
        const strip = document.createElement("canvas");
        strip.width = 384;
        strip.height = 168 * 90;
        const ink = strip.getContext("2d");
        while (town.tick < 2200) {
          stepBasin(town);
          if (recall && town.tick === 1990) basinOrder(town.crew[0], null);
        }
        const ratio = canvas.width / 1920;
        for (let frame = 0; frame < 90; frame++) {
          if (frame && frame % 3 === 0) stepBasin(town);
          drawBasin(town, (frame % 3) / 3);
          ink.drawImage(
            canvas,
            932 * ratio,
            234 * ratio,
            384 * ratio,
            168 * ratio,
            0,
            frame * 168,
            384,
            168,
          );
          const column = [42, 54, 78].indexOf(frame);
          if (column >= 0)
            contact
              .getContext("2d")
              .drawImage(strip, 0, frame * 168, 384, 168, column * 384, recall ? 168 : 0, 384, 168);
        }
        while (town.tick < basinDeadline) stepBasin(town);
        const { flight, turned, spoiled, breaches } = town.siege;
        if (flight.some((moth) => typeof moth.turned !== "boolean"))
          throw Error("Unresolved siege");
        runs.push({
          turned,
          spoiled,
          breaches,
          banked: town.banked,
          film: strip.toDataURL("image/webp", 0.95),
        });
      }
      return { runs, art: art.toDataURL(), contact: contact.toDataURL() };
    });
    const [late, early] = results.runs;
    assert.deepEqual([late.turned, late.breaches, late.spoiled, late.banked], [175, 5, 6, 279]);
    assert.deepEqual([early.turned, early.breaches, early.spoiled, early.banked], [177, 3, 4, 276]);
    for (const [name, image] of [
      ["nightwing.png", results.art],
      ["siege-contact.png", results.contact],
      ["siege.webp", late.film],
      ["siege-recall.webp", early.film],
    ])
      fs.writeFileSync(`orchard/dist/${name}`, Buffer.from(image.split(",")[1], "base64"));
    for (const zoom of [1, 4]) {
      const timing = await page.evaluate(async (zoom) => {
        resetBasin(town);
        town.focus = [809, 420];
        town.zoom = zoom;
        while (town.tick < 2140) stepBasin(town);
        const intervals = [];
        let previous = 0;
        playing = true;
        last = elapsed = 0;
        request = requestAnimationFrame(frame);
        for (let sample = 0; sample < 135; sample++) {
          const now = await new Promise((resolve) => requestAnimationFrame(resolve));
          if (sample >= 15) intervals.push(now - previous);
          previous = now;
        }
        playing = false;
        cancelAnimationFrame(request);
        intervals.sort((first, second) => first - second);
        return {
          zoom,
          end: town.tick,
          median: intervals[59],
          p95: intervals[113],
          over33: intervals.filter((value) => value > 33).length,
        };
      }, zoom);
      assert.ok(timing.end > 2140);
      console.log("siege", timing);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
