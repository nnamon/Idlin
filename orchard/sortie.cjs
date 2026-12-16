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
      return url.origin === "http://orchard.test"
        ? route.fulfill({ path: path.join(__dirname, url.pathname) })
        : route.abort();
    });
    await page.goto("http://orchard.test/index.html?basin&sortie");
    await page.waitForFunction(() => window.built, null, { timeout: 5000 });
    await page.keyboard.press("s");
    await page.waitForFunction(() => basinAudio?.state === "running", null, { timeout: 3000 });
    const result = await page.evaluate(() => {
      const copper = town.sites[8];
      const party = [town.crew[3], town.crew[2], town.crew[1]];
      const start = town.tick;
      const sheet = (width, height) => {
        const layer = document.createElement("canvas");
        layer.width = width;
        layer.height = height;
        return layer.getContext("2d");
      };
      const film = sheet(400, 192 * 84),
        finish = sheet(400, 192 * 84),
        contact = sheet(800, 192 * 5),
        studies = sheet(960, 228 * 3);
      const frames = [0, 26, 30, 33, 58, 82, 93, 108, 125, 148];
      const hits = [],
        launches = [];
      let health = copper.hp;
      for (let frame = 0; frame < 168; frame++) {
        if (frame && frame % 3 === 0) stepBasin(town);
        if (health !== copper.hp) {
          hits.push([town.tick - start, health - copper.hp]);
          health = copper.hp;
        }
        for (const shot of town.shots)
          if (shot.arrival - town.tick === basinStyles[shot.style].flight && frame % 3 === 0)
            launches.push([town.tick - start, shot.style]);
        drawBasin(town, (frame % 3) / 3);
        const ratio = canvas.width / 1920;
        (frame < 84 ? film : finish).drawImage(
          canvas,
          760 * ratio,
          444 * ratio,
          400 * ratio,
          192 * ratio,
          0,
          (frame % 84) * 192,
          400,
          192,
        );
        const index = frames.indexOf(frame);
        if (index >= 0)
          contact.drawImage(
            canvas,
            760 * ratio,
            444 * ratio,
            400 * ratio,
            192 * ratio,
            (index % 2) * 400,
            Math.floor(index / 2) * 192,
            400,
            192,
          );
      }
      studies.fillStyle = "#454d44";
      studies.fillRect(0, 0, 960, 684);
      const close = sheet(224, 144 * 108);
      close.fillStyle = "#454d44";
      close.fillRect(0, 0, close.canvas.width, close.canvas.height);
      for (const [row, member] of party.entries()) {
        const cycle = sortieCycle(atlas.frames[member.look.face][1 + atlas.modes], member.style);
        if (member.style === "Musket") {
          const { cycle: ticks, release } = basinStyles.Musket;
          if (release / ticks !== musketRelease[0] || cycle.length !== 108)
            throw Error("Musket study and combat timing differ");
          for (const [tier, base] of ["carbine", "musket", "long_musket", null].entries()) {
            const look = base
              ? { ...member.look, weapon: { base, index: tier, family: "musket" } }
              : member.look;
            close.fillRect(0, 0, close.canvas.width, close.canvas.height);
            for (const [index, pose] of cycle.entries()) {
              const { layer } = detailedFigure(
                costumes.get(member.name),
                pose,
                1,
                cycle,
                look,
                true,
                "",
                member.style,
              );
              close.drawImage(layer, 96, 0, 224, 144, 0, index * 144, 224, 144);
            }
            const edge = close.getImageData(223, 0, 1, close.canvas.height).data;
            if (edge.some((value, index) => value !== [69, 77, 68, 255][index % 4]))
              throw Error((base ?? "Default musket") + " clipped at the edge of the pose");
          }
        }
        for (const [col, phase] of [
          0,
          basinStyles[member.style].release / basinStyles[member.style].cycle,
          member.style === "Musket" ? 0.36 : 0.58,
        ].entries()) {
          const pose = cycle[Math.floor(phase * cycle.length)];
          const frame = detailedFigure(
            costumes.get(member.name),
            pose,
            1,
            cycle,
            member.look,
            true,
            "",
            member.style,
          );
          studies.drawImage(frame.layer, col * 320, row * 228);
        }
      }
      const rush = copper.rush - start;
      const report = reportTick - start;
      const carried = sheet(660, 684);
      carried.fillStyle = "#454d44";
      carried.fillRect(0, 0, 660, 684);
      for (const [row, member] of party.entries()) {
        for (const column of [0, 1, 2]) {
          const cycle = atlas.frames[member.look.face][6 + column * atlas.modes];
          const pose = cycle[Math.floor(cycle.length * 0.21)];
          const frame = detailedFigure(
            costumes.get(member.name),
            pose,
            6,
            cycle,
            member.look,
            true,
            "Copper",
            member.style,
          );
          carried.drawImage(frame.layer, column * 220 - 50, row * 228);
        }
      }
      while (town.tick < 900 && !party.every((member) => member.bundle)) stepBasin(town);
      if (town.tick === 900) throw Error("Copper party never returned together");
      const returnTrip = sheet(360, 164 * 90);
      for (let frame = 0; frame < 90; frame++) {
        if (frame && frame % 3 === 0) stepBasin(town);
        const carrier = party[1];
        const travel = carrier.priorRun + ((carrier.run - carrier.priorRun) * (frame % 3)) / 3;
        const [left, base] = position(copper.road, travel);
        town.focus = [left, base - 13];
        drawBasin(town, (frame % 3) / 3);
        const ratio = canvas.width / 1920;
        returnTrip.drawImage(
          canvas,
          780 * ratio,
          458 * ratio,
          360 * ratio,
          164 * ratio,
          0,
          164 * frame,
          360,
          164,
        );
      }
      while (town.tick < 900 && party.some((member) => !member.saved)) stepBasin(town);
      const saved = party.map((member) => member.saved);
      resetBasin(town);
      const caster = town.crew[4];
      selected = caster;
      window.onkeydown({ key: "4" });
      while (town.tick < 500 && caster.state !== "fight") stepBasin(town);
      const encounter = town.tick;
      window.onkeydown({ key: "2" });
      while (town.tick < 550 && !caster.wounds) stepBasin(town);
      const [contactX, contactY] = basinTarget(caster.site, town.tick);
      const [casterX, casterY] = position(caster.site.road, caster.run);
      const { lift } = drakeBeat(caster.site, town.tick, null, -62, 0, 0, 0, 0, commonDrakeSize);
      if (
        !Number.isFinite(contactX + contactY) ||
        Math.abs(contactX - casterX + 53 * commonDrakeSize * 0.55) > 0.01 ||
        Math.abs(contactY - casterY + 11 + lift * 0.55) > 0.01
      )
        throw Error("Drake contact did not follow the bite");
      const bite = town.tick - encounter;
      const style = caster.style;
      const recalls = [9, 10].map((beat) => {
        resetBasin(town);
        selected = town.crew[8];
        window.onkeydown({ key: "2" });
        const mine = selected.site;
        const initial = mine.hp;
        while (town.tick < 500 && selected.state !== "fight") stepBasin(town);
        if (selected.state !== "fight") throw Error("Gunner never reached Copper");
        for (let count = 0; count < beat; count++) stepBasin(town);
        window.onkeydown({ key: "h" });
        for (let count = 0; count < 5; count++) stepBasin(town);
        return initial - mine.hp;
      });
      return {
        recalls,
        report,
        hits,
        launches,
        rush,
        saved,
        style,
        bite,
        images: [
          film.canvas.toDataURL("image/webp", 0.96),
          contact.canvas.toDataURL(),
          studies.canvas.toDataURL(),
          finish.canvas.toDataURL("image/webp", 0.96),
          carried.canvas.toDataURL(),
          returnTrip.canvas.toDataURL("image/webp", 0.96),
          close.canvas.toDataURL("image/webp", 0.98),
        ],
      };
    });
    const { images, ...stats } = result;
    console.log(stats);
    for (const [index, name] of [
      "sortie.webp",
      "sortie.png",
      "sortie-poses.png",
      "sortie-finish.webp",
      "sortie-carry.png",
      "sortie-return.webp",
      "sortie-musket.webp",
    ].entries())
      fs.writeFileSync(`orchard/dist/${name}`, Buffer.from(images[index].split(",")[1], "base64"));
    const mines = await page.evaluate(() => {
      const panel = document.createElement("canvas");
      panel.width = 960;
      panel.height = 368;
      const brush = panel.getContext("2d");
      const ratio = canvas.width / 1920;
      selected = null;
      for (const [row, name] of ["Copper", "Iron"].entries()) {
        resetBasin(town);
        const site = town.sites.find((entry) => entry.name === name);
        const [left, base] = site.road.points.at(-1);
        town.focus = [left - 45, base - 25];
        town.zoom = 4;
        const party = town.crew.slice(0, 6);
        for (const member of town.crew) {
          member.style = "Musket";
          if (party.includes(member)) {
            member.site = site;
            if (member.index >= 3) member.delay += 64;
          } else if (member.site === site) basinOrder(member, null);
        }
        let prior = -1;
        let captured = 0;
        while (town.tick < basinDeadline) {
          stepBasin(town);
          if (prior === site.stock || site.hp) continue;
          prior = site.stock;
          const delivered = party.reduce(
            (total, member) => total + member.saved + member.bundle,
            0,
          );
          if (site.stock + delivered !== site.yieldSize * 6) throw Error("Missing ore");
          const original = pen.drawImage;
          let drawn = 0;
          const counts = [];
          pen.drawImage = function (image, ...args) {
            for (const [key, wagon] of oreWagons) {
              if (image !== wagon || !key.startsWith(name + ":")) continue;
              counts.push(Number(key.split(":")[2]));
              drawn++;
            }
            return original.call(this, image, ...args);
          };
          drawBasin(town, 0);
          pen.drawImage = original;
          if (drawn !== 2 || (counts[0] + counts[1]) * site.yieldSize !== site.stock)
            throw Error(`Wrong ${name} loads: ${counts}`);
          const column = [6, 3, 0].indexOf(site.stock / site.yieldSize);
          if (column >= 0) {
            captured++;
            brush.drawImage(
              canvas,
              800 * ratio,
              448 * ratio,
              320 * ratio,
              184 * ratio,
              column * 320,
              row * 184,
              320,
              184,
            );
          }
          if (!site.stock) break;
        }
        if (site.stock || captured !== 3) throw Error(`Missing ${name} pickup frames`);
      }
      return panel.toDataURL();
    });
    fs.writeFileSync("orchard/dist/mine-wagons.png", Buffer.from(mines.split(",")[1], "base64"));
    await page.goto("http://orchard.test/index.html?basin");
    await page.waitForFunction(() => window.built);
    const styles = () => page.evaluate(() => town.crew.slice(0, 4).map((member) => member.style));
    assert.deepEqual(await styles(), ["Sword", "Sword", "Sword", "Sword"]);
    for (const key of ["2", "3", "4"]) {
      await page.keyboard.press("f");
      await page.keyboard.press(key);
    }
    await page.evaluate(() =>
      localStorage.setItem("idlin.basin.style.v1:" + town.crew[3].name, "constructor"),
    );
    await page.reload();
    await page.waitForFunction(() => window.built);
    assert.deepEqual(await styles(), ["Musket", "Bow", "Briar", "Sword"]);
    await page.keyboard.press("f");
    await page.keyboard.press("1");
    await page.reload();
    await page.waitForFunction(() => window.built);
    assert.deepEqual(await styles(), ["Sword", "Bow", "Briar", "Sword"]);
    assert.deepEqual(errors, []);
    assert.deepEqual(stats.recalls, [0, 8]);
    assert.deepEqual(
      stats.launches.slice(0, 3).map((event) => event[1]),
      ["Musket", "Bow", "Briar"],
    );
    assert.deepEqual(
      stats.hits.slice(0, 3).map((event) => event[1]),
      [8, 3, 3],
    );
    assert.equal(stats.hits[0][0], 11);
    assert.equal(stats.rush, 28);
    assert.equal(stats.report, 10);
    assert.deepEqual(stats.hits, [
      [11, 8],
      [22, 3],
      [31, 3],
      [36, 3],
    ]);
    assert.equal(stats.style, "Briar");
    assert.equal(stats.bite, 26);
    assert.ok(stats.saved.every((value) => value >= 14));
  } finally {
    await browser.close();
  }
});
