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
    page.on("pageerror", (error) => {
      errors.push(error.message);
      console.error(error);
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://orchard.test") return route.abort();
      return route.fulfill({ path: path.join(__dirname, url.pathname) });
    });
    await page.goto("http://orchard.test/index.html?basin");
    await page.waitForFunction(() => window.built, null, { timeout: 5000 });
    const views = await page.evaluate(() => {
      for (const site of town.sites.filter((entry) => entry.engine)) {
        const [edge] = site.road.points.at(-1);
        const [approach] = site.road.points.at(-2);
        const [center] = basinTarget(site);
        if ((edge - approach) * (center - edge) <= 0)
          throw Error(`Machine faces away from ${site.name} road`);
        const fallen = { ...site, spent: true, fall: town.tick };
        if (basinTarget(fallen, town.tick + 11)[1] - basinTarget(site, town.tick)[1] < 26)
          throw Error(`Impact missed the falling hull at ${site.name}`);
      }
      const original = pen.drawImage;
      const widths = [];
      pen.drawImage = function (image, ...args) {
        if (image === cityArt || image === get("basinGround"))
          widths.push((this.getTransform().a * args[2] * 1920) / canvas.width);
        return original.call(this, image, ...args);
      };
      for (const zoom of [town.zoom, 2, 4]) {
        town.zoom = zoom;
        draw();
      }
      pen.drawImage = original;
      resetBasin(town);
      return widths.map(Math.round);
    });
    assert.deepEqual(views, [1920, 146, 3840, 291, 7680, 582]);
    const lookout = await page.evaluate(() => {
      const party = town.crew.slice(0, 3);
      const pitch = town.sites.find((site) => site.name === "Pitch");
      for (const member of party) member.site = pitch;
      const crossing = 444;
      town.focus = [2040, 1329];
      town.zoom = 4;
      while (town.tick < crossing - 12) stepBasin(town);
      const strip = document.createElement("canvas");
      strip.width = 560;
      strip.height = 320 * 50;
      const ink = strip.getContext("2d"),
        ratio = canvas.width / 1920;
      for (let i = 0; i < 50; i++) {
        if (i && i % 2 === 0) stepBasin(town);
        const expected = i >= 24;
        if (pitchTraffic(town) !== expected) throw Error("Pitch gallery changed early or late");
        drawBasin(town, (i % 2) / 2);
        ink.drawImage(
          canvas,
          680 * ratio,
          380 * ratio,
          560 * ratio,
          320 * ratio,
          0,
          i * 320,
          560,
          320,
        );
      }
      while (town.tick < basinDeadline && pitchTraffic(town)) stepBasin(town);
      return {
        crossing,
        clear: town.tick,
        lit: pitchTraffic(town),
        film: strip.toDataURL("image/webp", 0.95),
      };
    });
    assert.equal(lookout.lit, false);
    assert.equal(lookout.clear, 832);
    console.log("Pitch gallery", lookout.crossing, lookout.clear);
    fs.writeFileSync(
      "orchard/dist/pitch-gallery.webp",
      Buffer.from(lookout.film.split(",")[1], "base64"),
    );
    await page.goto("http://orchard.test/index.html?basin&post");
    await page.waitForFunction(() => window.built);
    const signal = await page.evaluate(() => {
      draw();
      return [town.tick, postTraffic(town), visible.length];
    });
    console.log("East post", signal);
    assert.deepEqual(signal.slice(1), [[true, true, true], 15]);
    await page.screenshot({ path: "orchard/dist/east-post.jpg", quality: 96 });
    const traffic = await page.evaluate(() => {
      while (town.tick < basinDeadline && postTraffic(town).some(Boolean)) stepBasin(town);
      return postTraffic(town);
    });
    assert.deepEqual(traffic, [false, false, false]);
    const post = await page.evaluate((start) => {
      resetBasin(town);
      town.crew[12].site = town.sites.find((site) => site.name === "Lead");
      town.focus = [2670, 440];
      town.zoom = 4;
      while (town.tick < start) stepBasin(town);
      const strip = document.createElement("canvas");
      strip.width = 768;
      strip.height = 396 * 40;
      const ink = strip.getContext("2d");
      const ratio = canvas.width / 1920;
      const changes = [];
      for (let i = 0; i < 40; i++) {
        if (i && i % 2 === 0) stepBasin(town);
        drawBasin(town, (i % 2) / 2);
        const lamps = postTraffic(town).filter(Boolean).length;
        if (changes.at(-1) !== lamps) changes.push(lamps);
        ink.drawImage(
          canvas,
          570 * ratio,
          301 * ratio,
          768 * ratio,
          396 * ratio,
          0,
          i * 396,
          768,
          396,
        );
      }
      return { changes, image: strip.toDataURL("image/webp", 0.95) };
    }, signal[0] - 13);
    assert.ok(post.changes.length > 1 && post.changes.at(-1) === 3);
    fs.writeFileSync(
      "orchard/dist/east-post.webp",
      Buffer.from(post.image.split(",")[1], "base64"),
    );
    await page.goto("http://orchard.test/index.html?basin");
    await page.waitForFunction(() => window.built);
    const milling = await page.evaluate(() => {
      const run = (stop) => {
        while (town.tick < basinDeadline && !stop()) stepBasin(town);
        if (!stop()) throw Error("Missed mill stop");
      };
      const order = () => {
        resetBasin(town);
        selected = town.crew.find((member) => member.site.name === "Barley");
        window.onkeydown({ key: "m" });
        const carrier = selected;
        selected = null;
        run(() => carrier.site === town.mill);
        if (carrier.saved || carrier.bundle !== 8 || basinCargo(carrier) !== "Barley")
          throw Error("Quay banked unmilled grain");
        return carrier;
      };
      const carrier = order();
      const film = document.createElement("canvas");
      film.width = 360;
      film.height = 202 * 80;
      const stills = document.createElement("canvas");
      stills.width = 720;
      stills.height = 404;
      const ink = film.getContext("2d"),
        ratio = canvas.width / 1920;
      town.zoom = 4;
      town.focus = [1192, 260];
      run(() => carrier.state === "mill");
      const start = town.tick;
      for (let frame = 0; frame < 80; frame++) {
        if (frame && frame % 2 === 0) stepBasin(town);
        drawBasin(town, (frame % 2) / 2);
        ink.drawImage(
          canvas,
          729 * ratio,
          410 * ratio,
          462 * ratio,
          260 * ratio,
          0,
          frame * 202,
          360,
          202,
        );
        const sample = [0, 32, 65, 78].indexOf(frame);
        if (sample >= 0)
          stills
            .getContext("2d")
            .drawImage(
              film,
              0,
              frame * 202,
              360,
              202,
              (sample % 2) * 360,
              Math.floor(sample / 2) * 202,
              360,
              202,
            );
        if (basinCargo(carrier) !== (frame < 72 ? "Barley" : "Flour") || carrier.saved !== 0)
          throw Error("Load changed before work ended");
      }
      run(() => carrier.saved > 0);
      const flour = [carrier.saved, town.mill.banked, town.sites[12].banked];
      const recalled = order();
      run(() => recalled.state === "mill" && recalled.beat === 35);
      basinOrder(recalled, null);
      run(() => recalled.saved > 0);
      const grain = [recalled.saved, town.mill.banked, town.sites[12].banked];
      resetBasin(town);
      return {
        start,
        flour,
        grain,
        film: film.toDataURL("image/webp", 0.96),
        stills: stills.toDataURL(),
      };
    });
    assert.deepEqual(milling.flour, [12, 12, 0]);
    assert.deepEqual(milling.grain, [8, 0, 8]);
    console.log("Mill", milling.start, milling.flour, milling.grain);
    fs.writeFileSync(
      "orchard/dist/milling.webp",
      Buffer.from(milling.film.split(",")[1], "base64"),
    );
    fs.writeFileSync(
      "orchard/dist/milling.png",
      Buffer.from(milling.stills.split(",")[1], "base64"),
    );
    const harvest = await page.evaluate(() => {
      const chart = document.createElement("canvas");
      chart.width = 1100;
      chart.height = 132 * Math.ceil(town.sites.length / 4);
      const ink = chart.getContext("2d");
      ink.fillStyle = "#253533";
      ink.fillRect(0, 0, chart.width, chart.height);
      ink.font = "15px Georgia";
      ink.textAlign = "center";
      ink.fillStyle = "#f4e4c8";
      const citizen = town.crew[0];
      const images = [new Set(), new Set(), new Set()];
      for (const [index, site] of town.sites.entries()) {
        const left = (index % 4) * 275,
          top = Math.floor(index / 4) * 132;
        ink.fillText(site.name, left + 137, top + 123);
        for (const bearing of [0, 1, 2]) {
          const cycle = atlas.frames[citizen.look.face][6 + atlas.modes * bearing];
          const pose = cycle[3];
          const frame = detailedFigure(
            citizen.look.face,
            pose,
            6,
            cycle,
            citizen.look,
            true,
            site.name,
          );
          const probe = frame.layer.getContext("2d").getImageData(144, 58, 92, 76);
          let digest = 0;
          for (const byte of probe.data) digest = (Math.imul(digest, 31) + byte) >>> 0;
          images[bearing].add(digest);
          ink.drawImage(frame.layer, 92, 15, 152, 202, left + 9 + bearing * 86, top + 3, 78, 104);
        }
      }
      return { sheet: chart.toDataURL(), variants: images.map((set) => set.size) };
    });
    assert.deepEqual(harvest.variants, [22, 22, 22]);
    fs.writeFileSync("orchard/dist/loads.png", Buffer.from(harvest.sheet.split(",")[1], "base64"));
    const barley = await page.evaluate(() => {
      const carrier = town.crew.find((member) => member.site.name === "Barley");
      const site = carrier.site;
      while (town.tick < basinDeadline && carrier.state !== "gather") stepBasin(town);
      if (carrier.state !== "gather") throw Error("No barley harvest");
      town.zoom = 4;
      town.focus = site.road.points.at(-1);
      const panel = document.createElement("canvas");
      panel.width = 356;
      panel.height = 360;
      const ink = panel.getContext("2d");
      const ratio = canvas.width / 1920;
      const counts = [];
      const original = pen.drawImage;
      pen.drawImage = function (image, ...args) {
        if (image === stookSheet) counts[counts.length - 1]++;
        return original.call(this, image, ...args);
      };
      for (const [index, ticks] of [25, 1].entries()) {
        for (let tick = 0; tick < ticks; tick++) stepBasin(town);
        counts.push(0);
        drawBasin(town, 0);
        if (
          carrier.bundle !== index * site.yieldSize ||
          counts[index] * site.yieldSize !== site.stock
        )
          throw Error("Barley stock mismatch");
        ink.drawImage(
          canvas,
          823 * ratio,
          420 * ratio,
          356 * ratio,
          180 * ratio,
          0,
          index * 180,
          356,
          180,
        );
      }
      pen.drawImage = original;
      const tick = town.tick;
      resetBasin(town);
      return { counts, tick, sheet: panel.toDataURL() };
    });
    assert.deepEqual(barley.counts, [6, 5]);
    console.log("Barley pickup", barley.tick, barley.counts);
    fs.writeFileSync(
      "orchard/dist/barley-pickup.png",
      Buffer.from(barley.sheet.split(",")[1], "base64"),
    );
    const beds = await page.evaluate(() => {
      const panel = document.createElement("canvas");
      panel.width = 720;
      panel.height = 4 * 184;
      const ink = panel.getContext("2d");
      const ratio = canvas.width / 1920;
      const ticks = {};
      for (const [row, name] of ["Flax", "Reeds", "Hemp", "Madder"].entries()) {
        resetBasin(town);
        const site = town.sites.find((entry) => entry.name === name);
        const carrier = town.crew.find((member) => member.site === site) ?? town.crew[3];
        basinOrder(carrier, site);
        town.zoom = 4;
        town.focus = site.road.points.at(-1);
        while (town.tick < basinDeadline && carrier.state !== "gather") stepBasin(town);
        if (carrier.state !== "gather") throw Error(`Could not reach ${name}`);
        for (const [column, steps] of [25, 1].entries()) {
          for (let tick = 0; tick < steps; tick++) stepBasin(town);
          const original = pen.drawImage;
          const cells = [];
          pen.drawImage = function (image, ...args) {
            if (image === bedSheets.get(name)) cells.push(args[1]);
            return original.call(this, image, ...args);
          };
          drawBasin(town, 0);
          pen.drawImage = original;
          if (
            cells.length !== 6 ||
            cells.filter((level) => level === 112).length !== column ||
            site.stock !== (6 - column) * site.yieldSize ||
            carrier.bundle !== column * site.yieldSize
          )
            throw Error(`${name} harvest mismatch at ${town.tick}`);
          ink.drawImage(
            canvas,
            780 * ratio,
            426 * ratio,
            360 * ratio,
            184 * ratio,
            column * 360,
            row * 184,
            360,
            184,
          );
        }
        ticks[name] = town.tick;
      }
      resetBasin(town);
      return { ticks, sheet: panel.toDataURL() };
    });
    console.log("First harvest", beds.ticks);
    fs.writeFileSync(
      "orchard/dist/bed-pickups.png",
      Buffer.from(beds.sheet.split(",")[1], "base64"),
    );
    const flax = await page.evaluate(() => {
      const carrier = town.crew.find((member) => member.site.name === "Flax");
      while (town.tick < 320 && carrier.state !== "gather") stepBasin(town);
      if (carrier.state !== "gather" || carrier.bundle) throw Error("Missing flax harvest");
      town.zoom = 4;
      town.focus = carrier.site.road.points.at(-1);
      const [fieldX, fieldY] = town.focus;
      for (const { road, name } of town.sites) {
        for (let run = 0; run <= road.length; run++) {
          const [x, y] = position(road, run);
          if (x > fieldX - 114 && x < fieldX + 44 && y > fieldY - 82 && y < fieldY - 36)
            throw Error(`Drying green crosses the ${name} road`);
        }
      }
      const strip = document.createElement("canvas");
      strip.width = 320;
      strip.height = 176 * 90;
      const ink = strip.getContext("2d");
      const ratio = canvas.width / 1920;
      for (let tick = 0; tick < 12; tick++) stepBasin(town);
      const paintCitizen = dressedPose;
      let rendered;
      dressedPose = (member, pose, mode, cycle, cargo) => {
        if (member === carrier) rendered = { cargo, mode, facing: Math.sign(pen.getTransform().a) };
        return paintCitizen(member, pose, mode, cycle, cargo);
      };
      for (let frame = 0; frame < 90; frame++) {
        if (frame && frame % 3 === 0) stepBasin(town);
        rendered = null;
        drawBasin(town, (frame % 3) / 3);
        if (
          rendered?.cargo !== (frame < 42 ? "" : "Flax") ||
          (frame >= 42 && (rendered.mode !== 6 || rendered.facing !== 1))
        )
          throw Error(`Flax pose at ${frame}: ${JSON.stringify(rendered)}`);
        if (carrier.bundle !== (frame < 42 ? 0 : 3))
          throw Error(`Flax pickup changed at frame ${frame}`);
        ink.drawImage(
          canvas,
          790 * ratio,
          390 * ratio,
          320 * ratio,
          176 * ratio,
          0,
          176 * frame,
          320,
          176,
        );
      }
      while (town.tick < 320 && carrier.bundle) stepBasin(town);
      rendered = null;
      drawBasin(town, 0);
      dressedPose = paintCitizen;
      if (rendered?.cargo !== "") throw Error("Flax still drawn after deposit");
      if (carrier.run || carrier.bundle || carrier.saved !== 3 || carrier.site.banked !== 3)
        throw Error("Flax deposit mismatch");
      resetBasin(town);
      const samples = document.createElement("canvas");
      samples.width = 640;
      samples.height = 352;
      const paint = samples.getContext("2d");
      for (const [index, frame] of [8, 41, 42, 80].entries())
        paint.drawImage(
          strip,
          0,
          frame * 176,
          320,
          176,
          (index % 2) * 320,
          Math.floor(index / 2) * 176,
          320,
          176,
        );
      return { film: strip.toDataURL("image/webp", 0.96), contact: samples.toDataURL() };
    });
    assert.ok(flax.film.startsWith("data:image/webp;base64,"));
    fs.writeFileSync("orchard/dist/flax.webp", Buffer.from(flax.film.split(",")[1], "base64"));
    fs.writeFileSync(
      "orchard/dist/flax-contact.png",
      Buffer.from(flax.contact.split(",")[1], "base64"),
    );
    const routes = await page.evaluate(() =>
      basinCrossings.map((bridge) => {
        const checked = [];
        for (const site of town.sites) {
          const road = site.road;
          if (
            !road.points.some(
              ([left, base]) =>
                Math.abs(left - bridge.left - bridge.width / 2) < 25 &&
                Math.abs(base - bridge.base) < 50,
            )
          )
            continue;
          for (const direction of [1, -1]) {
            let samples = 0;
            for (let step = 0; step < road.length; step++) {
              const [left, base] = position(road, direction === 1 ? step : road.length - step);
              if (left < bridge.left || left > bridge.left + bridge.width) continue;
              if (Math.abs(base - bridge.base) > 1)
                throw Error(`Off bridge: ${site.name} at ${left}`);
              samples++;
            }
            if (samples < bridge.width - 1) throw Error(`Skipped deck: ${site.name}`);
          }
          checked.push(site.name);
        }
        return checked;
      }),
    );
    assert.deepEqual(routes, [
      ["Silver", "Salt", "Cider apples"],
      ["Copper", "River glass", "Quartz", "Hemp", "Lead", "Pitch"],
    ]);
    const crossing = await page.evaluate(() => {
      town.zoom = 4;
      town.focus = [1300, 540];
      const walkers = basinCrossings.map(() => new Set());
      const film = document.createElement("canvas");
      film.width = 448;
      film.height = 180 * 75;
      const ink = film.getContext("2d");
      const ratio = canvas.width / 1920;
      while (town.tick < 162) stepBasin(town);
      for (let frame = 0; frame < 75; frame++) {
        if (frame && frame % 3 === 0) stepBasin(town);
        drawBasin(town, (frame % 3) / 3);
        for (const [index, bridge] of basinCrossings.entries()) {
          for (const unit of visible) {
            const across = unit.left - bridge.left;
            if (across < 0 || across > bridge.width || Math.abs(unit.base - bridge.base) > 50)
              continue;
            if (Math.abs(unit.base - bridge.base) > 12)
              throw Error(`Outside railing: ${unit.member.name}`);
            walkers[index].add(unit.member.name);
          }
        }
        ink.drawImage(
          canvas,
          736 * ratio,
          672 * ratio,
          448 * ratio,
          180 * ratio,
          0,
          180 * frame,
          448,
          180,
        );
      }
      return { counts: walkers.map((set) => set.size), film: film.toDataURL("image/webp", 0.96) };
    });
    assert.deepEqual(crossing.counts, [2, 4]);
    assert.ok(crossing.film.startsWith("data:image/webp;base64,"));
    fs.writeFileSync(
      "orchard/dist/crossing.webp",
      Buffer.from(crossing.film.split(",")[1], "base64"),
    );
    await page.screenshot({
      path: "orchard/dist/crossings.png",
      clip: { x: 630, y: 185, width: 660, height: 705 },
    });
    await page.evaluate(() => resetBasin(town));
    const amber = await page.evaluate(() => {
      const site = town.sites.find((site) => site.name === "Amber");
      town.zoom = 4;
      town.focus = site.road.points.at(-1);
      while (town.tick < 320 && site.charge !== 12) stepBasin(town);
      const start = town.tick;
      const strip = document.createElement("canvas");
      strip.width = 256;
      strip.height = 144 * 90;
      const brush = strip.getContext("2d");
      const ratio = canvas.width / 1920;
      for (let frame = 0; frame < 90; frame++) {
        if (frame && frame % 3 === 0) stepBasin(town);
        drawBasin(town, (frame % 3) / 3);
        brush.drawImage(
          canvas,
          808 * ratio,
          444 * ratio,
          256 * ratio,
          144 * ratio,
          0,
          frame * 144,
          256,
          144,
        );
      }
      const snap = drakeBeat(site, site.rush, [100, 50], -62, 0, 0, 0, 0, commonDrakeSize);
      if (Math.abs(snap.left + 53 * commonDrakeSize) > 0.01 || snap.base !== 0)
        throw Error("Amber bite missed its original lane");
      const proof = {
        start,
        hit: site.rush,
        west: site.west,
        landed: site.landing,
        film: strip.toDataURL("image/webp", 0.96),
      };
      resetBasin(town);
      return proof;
    });
    assert.equal(amber.west, true);
    assert.equal(amber.hit, amber.start + 12);
    assert.deepEqual(amber.landed, [0, 0]);
    assert.ok(amber.film.startsWith("data:image/webp;base64,"));
    fs.writeFileSync("orchard/dist/amber.webp", Buffer.from(amber.film.split(",")[1], "base64"));
    for (const tick of [337, 455, 820, 902, 2650]) {
      const status = await page.evaluate((tick) => {
        while (town.tick < tick) stepBasin(town);
        selected = tick === 902 ? town.crew[13] : null;
        draw();
        return [visible.length, town.banked, town.lost, town.sites[8].banked];
      }, tick);
      console.log(tick, status);
      assert.equal(status[0], 15);
      if (tick === 2650) {
        assert.ok(status[1] > 0);
        assert.equal(status[3], 0);
      }
      await page.screenshot({ path: `orchard/dist/basin-${tick}.jpg`, quality: 95 });
      if (tick === 820) {
        await page.evaluate(() => {
          town.zoom = 4;
          town.focus = [819, 466];
          draw();
        });
        await page.screenshot({ path: "orchard/dist/basin-local.jpg", quality: 95 });
        for (const [name, left, base] of [
          ["north-bridge", 1309, 370],
          ["headrace", 1190, 282],
          ["barley", -127, 1660],
          ["terrace", 243, 1295],
          ["pitch-road", 1910, 1240],
          ["west-oaks", -510, 265],
          ["bluebells", -300, 715],
          ["east-blossom", 2120, 240],
          ["wool-hall", -1320, 117],
          ["cellar", -1159, 1115],
          ["lookout", 2150, 1358],
          ["press", 465, 413],
          ["cart", 345, 810],
          ["kilns", 1645, 421],
          ["spire", 1600, 153],
        ]) {
          await page.evaluate(
            (focus) => {
              town.focus = focus;
              draw();
            },
            [left, base],
          );
          await page.screenshot({
            path: `orchard/dist/basin-${name}.png`,
            clip: { x: 740, y: 374, width: 440, height: 276 },
          });
        }
        await page.keyboard.press("Escape");
      }
      if (tick === 337) {
        await page.evaluate(() => {
          selected = town.crew[8];
          draw();
        });
        await page.mouse.move(1220, 558);
        for (const zoom of [2, 4]) {
          await page.mouse.wheel(0, -100);
          await page.waitForFunction((value) => town.zoom === value, zoom, { timeout: 2000 });
        }
        await page.screenshot({ path: "orchard/dist/basin-copper.jpg", quality: 95 });
        const film = await page.evaluate(() => {
          selected = null;
          const strip = document.createElement("canvas");
          strip.width = 420;
          strip.height = 240 * 60;
          const brush = strip.getContext("2d");
          for (let frame = 0; frame < 60; frame++) {
            if (frame && frame % 2 === 0) stepBasin(town);
            drawBasin(town, (frame % 2) / 2);
            const ratio = canvas.width / 1920;
            brush.drawImage(
              canvas,
              805 * ratio,
              353 * ratio,
              420 * ratio,
              240 * ratio,
              0,
              frame * 240,
              420,
              240,
            );
          }
          return strip.toDataURL("image/webp", 0.94);
        });
        assert.ok(film.startsWith("data:image/webp;base64,"));
        fs.writeFileSync(
          "orchard/dist/basin-fight.webp",
          Buffer.from(film.split(",")[1], "base64"),
        );
        await page.keyboard.press("Escape");
      }
    }
    const result = await page.evaluate(() => {
      resetBasin(town);
      const copper = town.sites[8];
      basinOrder(town.crew[0], copper);
      const stock = () => town.sites.reduce((sum, site) => sum + site.stock, 0);
      const initial = stock();
      while (town.tick < basinDeadline) stepBasin(town);
      const assisted = {
        hp: copper.hp,
        saved: copper.banked,
        balance: initial - stock() - town.banked - town.lost,
      };
      resetBasin(town);
      const scout = town.crew[0],
        flax = town.sites[3];
      for (const member of town.crew) basinOrder(member, null);
      const disembark = Math.ceil(scout.deckPath.length / deckPace);
      while (town.tick < basinDeadline - disembark - Math.ceil(flax.road.length / basinPace) - 48)
        stepBasin(town);
      basinOrder(scout, flax);
      while (town.tick < basinDeadline) stepBasin(town);
      return { assisted, lost: town.lost, state: scout.state };
    });
    console.log(result);
    assert.equal(result.assisted.hp, 0);
    assert.ok(result.assisted.saved > 0);
    assert.equal(result.assisted.balance, 0);
    assert.equal(result.state, "stranded");
    assert.equal(result.lost, 3);
    await page.evaluate(() => {
      resetBasin(town);
      selected = null;
      draw();
    });
    await page.keyboard.press("f");
    await page.keyboard.press("h");
    assert.equal(await page.evaluate(() => selected.state), "home");
    await page.mouse.click(1215, 553);
    assert.equal(await page.evaluate(() => selected.site.name), "Copper");
    await page.keyboard.press("Space");
    await page.waitForFunction(() => town.tick >= 2, null, { timeout: 2000 });
    await page.keyboard.press("Space");
    await page.goto("http://orchard.test/index.html?basin&mill");
    await page.waitForFunction(() => window.built, null, { timeout: 5000 });
    assert.deepEqual(
      await page.evaluate(() => {
        const carrier = town.crew.find((member) => member.site === town.mill);
        return [town.zoom, carrier.state, basinCargo(carrier), carrier.saved];
      }),
      [4, "out", "Barley", 0],
    );
    await page.screenshot({ path: "orchard/dist/mill-approach.jpg", quality: 95 });
    await page.goto("http://orchard.test/index.html?basin&fold");
    await page.waitForFunction(() => window.built, null, { timeout: 5000 });
    const fold = await page.evaluate(() => {
      const carrier = town.crew.find((member) => member.site.name === "Wool");
      const site = carrier.site;
      if (carrier.state !== "out" || town.zoom !== 4) throw Error("Missed pasture approach");
      while (town.tick < basinDeadline && carrier.state !== "gather") stepBasin(town);
      const film = document.createElement("canvas");
      film.width = 360;
      film.height = 200 * 80;
      const paint = film.getContext("2d");
      const ratio = canvas.width / 1920;
      const start = town.tick;
      for (let frame = 0; frame < 80; frame++) {
        if (frame && frame % 2 === 0) stepBasin(town);
        const picked = frame >= 52;
        if (
          site.stock !== (picked ? 35 : 42) ||
          basinCargo(carrier) !== (picked ? "Wool" : "") ||
          site.banked
        )
          throw Error(`Wool transfer at ${frame}`);
        drawBasin(town, (frame % 2) / 2);
        paint.drawImage(
          canvas,
          328 * ratio,
          466 * ratio,
          396 * ratio,
          220 * ratio,
          0,
          frame * 200,
          360,
          200,
        );
      }
      draw();
      return { start, film: film.toDataURL("image/webp", 0.96) };
    });
    assert.ok(fold.film.startsWith("data:image/webp;base64,"));
    fs.writeFileSync("orchard/dist/fold.webp", Buffer.from(fold.film.split(",")[1], "base64"));
    await page.screenshot({ path: "orchard/dist/fold.jpg", quality: 96 });
    assert.deepEqual(
      await page.evaluate(() => {
        const carrier = town.crew.find((member) => member.site.name === "Wool");
        while (town.tick < basinDeadline && !carrier.saved) stepBasin(town);
        return [carrier.saved, carrier.site.banked, carrier.site.stock];
      }),
      [7, 7, 35],
    );
    console.log("Wool gathered", fold.start + 26);
    await page.goto("http://orchard.test/index.html?basin&glassworks");
    await page.waitForFunction(() => window.built, null, { timeout: 5000 });
    await page.screenshot({ path: "orchard/dist/glassworks.jpg", quality: 95 });
    const yards = await page.evaluate(() => {
      const film = document.createElement("canvas");
      film.width = 420;
      film.height = 72 * 224;
      const panel = document.createElement("canvas");
      panel.width = 960;
      panel.height = 640;
      const ratio = canvas.width / 1920;
      const ticks = {};
      for (const [row, name] of ["River glass", "Salt"].entries()) {
        const site = town.sites.find((entry) => entry.name === name);
        const party = town.crew.filter((member) => member.site === site);
        town.zoom = 4;
        town.focus = site.road.points.at(-1);
        if (!row) {
          if (!site.hp || party.length !== 2 || town.crew[11].state !== "fight")
            throw Error("Glassworks start");
          for (let frame = 0; frame < 72; frame++) {
            if (frame && frame % 2 === 0) stepBasin(town);
            drawBasin(town, (frame % 2) / 2);
            film
              .getContext("2d")
              .drawImage(
                canvas,
                680 * ratio,
                301 * ratio,
                560 * ratio,
                299 * ratio,
                0,
                frame * 224,
                420,
                224,
              );
          }
        }
        while (
          town.tick < basinDeadline &&
          !party.some((member) => member.state === "gather" && member.beat === 25)
        )
          stepBasin(town);
        if (site.hp || town.tick === basinDeadline) throw Error(`No gathering at ${name}`);
        for (let column = 0; column < 2; column++) {
          if (column) stepBasin(town);
          const original = pen.drawImage;
          let loads = 0;
          pen.drawImage = function (image, ...args) {
            if (image === riverSheets.get(name)) loads++;
            return original.call(this, image, ...args);
          };
          drawBasin(town, 0);
          pen.drawImage = original;
          const carried = party.reduce((sum, member) => sum + member.bundle, 0);
          if (
            loads * site.yieldSize !== site.stock ||
            carried + site.stock !== 6 * site.yieldSize ||
            Boolean(carried) !== Boolean(column)
          )
            throw Error(`${name} transfer ${loads} ${site.stock} ${carried}`);
          panel
            .getContext("2d")
            .drawImage(
              canvas,
              720 * ratio,
              290 * ratio,
              480 * ratio,
              320 * ratio,
              column * 480,
              row * 320,
              480,
              320,
            );
        }
        ticks[name] = town.tick;
        while (town.tick < basinDeadline && !site.banked) stepBasin(town);
        if (site.banked < site.yieldSize) throw Error(`No delivery: ${name}`);
        resetBasin(town);
      }
      return { ticks, panel: panel.toDataURL(), film: film.toDataURL("image/webp", 0.95) };
    });
    console.log("River pickups", yards.ticks);
    assert.ok(yards.film.startsWith("data:image/webp;base64,"));
    fs.writeFileSync(
      "orchard/dist/river-pickups.png",
      Buffer.from(yards.panel.split(",")[1], "base64"),
    );
    fs.writeFileSync(
      "orchard/dist/glassworks.webp",
      Buffer.from(yards.film.split(",")[1], "base64"),
    );
    for (const [scene, resource, amount, expected, crop] of [
      ["quarry", "Quartz", 11, [916, 940], [540, 327, 9]],
      ["foundry", "Lead", 14, [905, 924, 963], [1050, 432, 0]],
      ["slate", "Slate", 13, [856, 876, 882], [213, 365, 0]],
      ["spring", "Opal", 15, [590, 604, 611], [542, 489, 9]],
    ]) {
      await page.goto(`http://orchard.test/index.html?basin&${scene}`);
      await page.waitForFunction(() => window.built, null, { timeout: 5000 });
      await page.screenshot({ path: `orchard/dist/${scene}.jpg`, quality: 96 });
      const trip = await page.evaluate(
        ({ resource, amount, count, crop }) => {
          const site = town.sites.find((entry) => entry.name === resource);
          const party = town.crew.filter((member) => member.site === site);
          const [left, top, delay] = crop;
          if (party.length !== count || !site.hp || party.at(-1).state !== "fight")
            throw Error(`Missed ${resource} approach`);
          const film = document.createElement("canvas");
          film.width = 480;
          film.height = 200 * 80;
          const ink = film.getContext("2d");
          const ratio = canvas.width / 1920;
          const start = town.tick;
          const pickups = [];
          const original = pen.drawImage;
          const cable = resource === "Lead" ? document.createElement("canvas") : null;
          if (cable) {
            cable.width = 448;
            cable.height = 304 * 50;
          }
          const study = resource === "Opal" ? document.createElement("canvas") : null;
          if (study) {
            study.width = 1440;
            study.height = 800;
            const ground = study.getContext("2d");
            ground.fillStyle = "#384842";
            ground.fillRect(0, 0, study.width, study.height);
          }
          let peak = 0,
            pinned = false,
            landed = false,
            interruptedDive = false;
          let cells = 0;
          pen.drawImage = function (image, ...args) {
            if (image === riverSheets.get(resource)) cells++;
            return original.call(this, image, ...args);
          };
          while (town.tick < basinDeadline && pickups.length < count) {
            if (resource === "Opal" && site.hp) {
              const poseAt = (tick, pack = site, fall = 0) =>
                drakeBeat(
                  pack,
                  tick,
                  site.target ? basinAim(site.target) : null,
                  62,
                  0,
                  0,
                  0,
                  fall,
                  commonDrakeSize,
                );
              const pose = poseAt(town.tick);
              const cell = [10, 17, 18, 23, 25, 26].indexOf(town.tick - start);
              if (cell >= 0) {
                const sheet = study.getContext("2d");
                sheet.save();
                sheet.translate(-480, 0);
                drawGuard(
                  sheet,
                  site,
                  62,
                  0,
                  town.tick,
                  site.target ? basinAim(site.target) : null,
                );
                sheet.restore();
                sheet.drawImage(guardSurface.canvas, (cell % 3) * 480, Math.floor(cell / 3) * 400);
              }
              peak = Math.max(peak, pose.lift);
              if (site.charge === 4 && town.tick < site.rootUntil - 1) {
                const held = poseAt(town.tick + 0.95);
                if (
                  held.left !== pose.left ||
                  held.base !== pose.base ||
                  held.flight !== pose.flight
                )
                  throw Error("Briar lets the drake restart its dive between ticks");
                pinned = true;
              }
              if (site.charge === 2) {
                const interrupted = { ...site, hp: 1 };
                basinHit(interrupted, "Sword", town.tick);
                if (interrupted.spent) {
                  interruptedDive = true;
                  const down = poseAt(town.tick + 8, interrupted, 1);
                  if (down.left !== pose.left || down.base !== pose.base || down.lift !== 0)
                    throw Error("Falling drake moved back to its perch");
                }
              }
              if (site.rush === town.tick) {
                if (
                  Math.abs(pose.left - 62 * commonDrakeSize - site.landing[0]) > 0.01 ||
                  pose.base !== site.landing[1] ||
                  pose.lift > 4
                )
                  throw Error("Spring drake missed its target");
                landed = true;
              }
            }
            const frame = (town.tick - start - delay) * 2;
            const swing = (town.tick - site.fall) * 2;
            if (cable && site.spent && swing < 50) {
              for (let part = 0; part < 2; part++) {
                drawBasin(town, part / 2);
                cable
                  .getContext("2d")
                  .drawImage(
                    canvas,
                    1124 * ratio,
                    182 * ratio,
                    672 * ratio,
                    456 * ratio,
                    0,
                    (swing + part) * 304,
                    448,
                    304,
                  );
              }
            }
            if (frame >= 0 && frame < 80) {
              for (let part = 0; part < 2; part++) {
                drawBasin(town, part / 2);
                ink.drawImage(
                  canvas,
                  left * ratio,
                  top * ratio,
                  720 * ratio,
                  300 * ratio,
                  0,
                  (frame + part) * 200,
                  480,
                  200,
                );
              }
            }
            const stock = site.stock;
            stepBasin(town);
            if (stock === site.stock) continue;
            cells = 0;
            drawBasin(town, 0);
            pickups.push(town.tick);
            if (
              site.hp ||
              stock - site.stock !== amount ||
              cells !== 6 - pickups.length ||
              party.reduce((sum, member) => sum + member.bundle, 0) !== amount * pickups.length
            )
              throw Error(`${resource} yield mismatch`);
          }
          pen.drawImage = original;
          if (resource === "Opal" && (peak < 47 || !pinned || !landed || !interruptedDive))
            throw Error("Missing spring flight, hold or contact");
          while (town.tick < basinDeadline && site.banked < amount * count) stepBasin(town);
          return {
            start,
            pickups,
            banked: site.banked,
            study: study?.toDataURL(),
            cable: cable?.toDataURL("image/webp", 0.97),
            film: film.toDataURL("image/webp", 0.96),
          };
        },
        { resource, amount, count: expected.length, crop },
      );
      console.log(resource, trip.start, trip.pickups, trip.banked);
      assert.equal(trip.banked, amount * expected.length);
      assert.deepEqual(trip.pickups, expected);
      if (resource === "Lead")
        fs.writeFileSync(
          "orchard/dist/ore-cable.webp",
          Buffer.from(trip.cable.split(",")[1], "base64"),
        );
      if (resource === "Opal")
        fs.writeFileSync(
          "orchard/dist/spring-poses.png",
          Buffer.from(trip.study.split(",")[1], "base64"),
        );
      assert.ok(trip.film.startsWith("data:image/webp;base64,"));
      fs.writeFileSync(
        `orchard/dist/${scene}.webp`,
        Buffer.from(trip.film.split(",")[1], "base64"),
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
