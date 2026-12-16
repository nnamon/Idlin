const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

// Reload while all six spurs are committed, before any load disappears.
function silverClaims(legacy) {
  const r = require("./runtime.cjs");
  const { names } = require("./crew.cjs").readCrew();
  const world = r.valley(names, true);
  world.voyage = true;
  while (world.tick < 2284) r.stepVoyage(world);
  const field = world.expedition;
  const site = field.sites.find((s) => s.id === "silver");
  if (legacy) delete site.furnaceYard;
  for (const member of field.crew.slice(0, 6))
    assert.ok(r.fieldCommand(field, member.name, "gather Silver"));
  while (field.tick < 400 && field.crew.filter((m) => m.site === site && m.pickup).length < 6)
    r.stepVoyage(world);
  assert.equal(site.picked, 0);
  return { names, saved: r.packWorld(world), legacy };
}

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
    await page.goto("http://orchard.test/index.html?basin");
    await page.waitForFunction(() => window.built);
    await page.evaluate(() => {
      for (const state of ["approach", "gather"]) {
        resetBasin(town);
        const site = town.sites[0];
        const workers = town.crew.slice(0, 7);
        for (const [index, member] of workers.entries()) {
          member.site = site;
          member.delay = index === 6 ? 14 : 0;
        }
        while (town.tick < 400 && workers[0].state !== "approach") stepBasin(town);
        const claims = workers.slice(0, 6).map((member) => member.pickup.index);
        if (new Set(claims).size !== 6) throw Error("Duplicate pear claim");
        const first = workers[0];
        while (town.tick < 400 && first.state !== state) stepBasin(town);
        stepBasin(town);
        if (first.state !== state) throw Error("Missed recall window");
        basinOrder(first, null);
        const retreat = first.run;
        stepBasin(town);
        if (retreat - first.run > basinPace + 0.0001 || site.picked || first.bundle)
          throw Error("Recall moved the load or skipped the return path");
        while (town.tick < 400 && !workers[6].pickup) stepBasin(town);
        if (workers[6].pickup?.index !== claims[0]) throw Error("Pear claim remained locked");
        while (town.tick < 400 && site.stock) stepBasin(town);
        if (site.picked !== 63 || first.bundle || site.stock)
          throw Error("Reassigned harvest failed");
      }
    });
    for (const legacy of [false, true]) {
      await page.evaluate(({ names, saved, legacy }) => {
        const world = unpackWorld(saved, names);
        const field = world.expedition;
        const site = field.sites.find((s) => s.id === "silver");
        const [x, y] = site.road.points.at(-1);
        const loads = new Map();
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.drawImage = (image, sx, sy, w, h, dx, dy) => {
          if (image === harvestArt.get("Silver").loads) loads.set(sx / 144, [dx + 18, dy + 26]);
        };
        drawHarvest(ctx, site, x, y, field.tick);
        const claims = field.crew.filter((m) => m.site === site && m.pickup);
        if (loads.size !== 6 || claims.length !== 6) throw Error("Missing Silver claims");
        for (const m of claims) {
          const { index, facing, spur } = m.pickup;
          const [left, base] = loads.get(index);
          const [foot, ground] = spur.points.at(-1);
          if (legacy ? left > x + 3 : left < x + 44 || left > x + 65 || facing !== 1)
            throw Error("Silver load outside its yard");
          if (foot + facing * 8 !== left || ground + basinLane(m) - 4 !== base)
            throw Error("Silver spur missed its painted load");
          loads.delete(index);
        }
        while (field.tick < 850) stepVoyage(world);
        if (site.picked !== 63 || site.stock !== 0 || site.banked !== 60)
          throw Error("Missing Silver after reload");
      }, silverClaims(legacy));
    }
    const result = await page.evaluate(() => {
      const sites = [
        "Pears",
        "Cider apples",
        "Bog oak",
        "Amber",
        "Silver",
        "Tin",
        "Resin",
        "Pitch",
      ];
      const sheet = document.createElement("canvas");
      sheet.width = 880;
      sheet.height = 4 * 240;
      const brush = sheet.getContext("2d");
      const contact = document.createElement("canvas");
      contact.width = 3 * 354;
      contact.height = sites.length * 156;
      const review = contact.getContext("2d");
      const film = document.createElement("canvas");
      film.width = 440;
      film.height = 192 * 84;
      const moving = film.getContext("2d");
      const pickups = {};
      const ratio = canvas.width / 1920;
      for (const [index, name] of sites.entries()) {
        resetBasin(town);
        const site = town.sites.find((entry) => entry.name === name);
        const [left, base] = site.road.points.at(-1);
        town.focus = name === "Silver" ? [left + 39, base - 26] : [left, base - 45];
        town.zoom = 4;
        drawBasin(town, 0);
        brush.drawImage(
          canvas,
          740 * ratio,
          420 * ratio,
          440 * ratio,
          240 * ratio,
          (index % 2) * 440,
          Math.floor(index / 2) * 240,
          440,
          240,
        );
        const crew = town.crew.slice(0, 6);
        for (const member of town.crew) {
          if (crew.includes(member)) {
            member.site = site;
            member.style = ["Musket", "Bow", "Briar"][member.index % 3];
            member.delay += member.index * 13;
          } else if (member.site === site) basinOrder(member, null);
        }
        let last = 7;
        pickups[name] = [];
        const seen = new Set();
        while (town.tick < basinDeadline) {
          stepBasin(town);
          for (const member of crew) {
            if (!member.pickup || member.state !== "gather") continue;
            const [across, level] = yardPositions(site)[member.pickup.index];
            const [foot, ground] = position(member.pickup.spur, member.run - site.road.length);
            if (
              Math.abs(foot + member.pickup.facing * 8 - left - across) > 0.001 ||
              Math.abs(ground + basinLane(member) - 4 - base - level) > 0.001
            )
              throw Error(`Unreachable ${name} load`);
          }
          if (site.hp || !crew.some((member) => member.state === "gather" || member.bundle))
            continue;
          const remaining = site.stock / site.yieldSize;
          if (remaining === last) continue;
          const delivered = crew.reduce((sum, member) => sum + member.bundle + member.saved, 0);
          if (site.stock + delivered !== 6 * site.yieldSize)
            throw Error(`Cargo mismatch at ${name}`);
          const original = pen.drawImage;
          let loads = 0;
          pen.drawImage = function (image, ...args) {
            if (image === harvestArt.get(name).loads) loads++;
            return original.call(this, image, ...args);
          };
          drawBasin(town, 0);
          pen.drawImage = original;
          if (visible.length !== 15 || remaining !== loads)
            throw Error(`Missing load at ${name}: ${remaining} and ${loads}`);
          last = remaining;
          pickups[name].push([town.tick, remaining]);
          const column = remaining === 6 ? 0 : remaining === 0 ? 2 : remaining <= 3 ? 1 : -1;
          if (column >= 0 && !seen.has(column)) {
            seen.add(column);
            review.drawImage(
              canvas,
              783 * ratio,
              (name === "Silver" ? 495 : 475) * ratio,
              354 * ratio,
              156 * ratio,
              column * 354,
              index * 156,
              354,
              156,
            );
          }
          if (!remaining) break;
        }
        if (last || seen.size !== 3)
          throw Error(`Unfinished harvest: ${name} ${JSON.stringify(pickups[name])}`);
        if (name === "Cider apples") {
          resetBasin(town);
          const destination = town.sites.find((entry) => entry.name === name);
          for (const member of town.crew.slice(0, 3)) member.site = destination;
          town.focus = [left, base - 28];
          town.zoom = 4;
          while (town.tick < basinDeadline && town.crew[0].state !== "approach") stepBasin(town);
          const start = town.tick;
          for (let frame = 0; frame < 84; frame++) {
            while (town.tick < start + Math.floor((frame * 2) / 3)) stepBasin(town);
            drawBasin(town, ((frame * 2) % 3) / 3);
            moving.drawImage(
              canvas,
              740 * ratio,
              444 * ratio,
              440 * ratio,
              192 * ratio,
              0,
              frame * 192,
              440,
              192,
            );
          }
          if (destination.stock !== 3 * destination.yieldSize)
            throw Error("Cider clip missed the third pickup");
        }
      }
      return {
        stock: sheet.toDataURL(),
        contact: contact.toDataURL(),
        film: film.toDataURL("image/webp", 0.96),
        pickups,
      };
    });
    console.log(result.pickups);
    for (const [name, data] of [
      ["harvest.png", result.stock],
      ["harvest-pickups.png", result.contact],
      ["cider.webp", result.film],
    ]) {
      assert.ok(data.startsWith(name.endsWith("png") ? "data:image/png;" : "data:image/webp;"));
      fs.writeFileSync(
        path.join(__dirname, "dist", name),
        Buffer.from(data.split(",")[1], "base64"),
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
