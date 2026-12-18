const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("../tools/capture/node_modules/playwright");

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      route.fulfill({ path: path.join(__dirname, new URL(route.request().url()).pathname) }),
    );
    await page.goto("http://orchard.test/index.html");
    await page.waitForFunction(() => window.built);
    const result = await page.evaluate(() => {
      const strip = document.createElement("canvas");
      strip.width = 480;
      strip.height = 152 * 90;
      const ink = strip.getContext("2d");
      const ratio = canvas.width / 1920;
      const seen = new Set(),
        planted = new Map();
      let drift = 0;
      let worst = 0,
        contacts = 0;
      for (const start of [7866, 7910, 7959, 8008]) {
        const column = [7910, 8008].indexOf(start);
        while (town.tick < start) stepTown(town);
        selected = town.crew.find((m) => m.role === 7 && m.grip);
        const end = [7910, 7959, 8008, 8038].find((tick) => tick > start);
        for (let i = 0; i < 3 * (end - start); i++) {
          while (town.tick < start + Math.floor(i / 3)) stepTown(town);
          elapsed = ((i % 3) * 100) / 3;
          draw();
          for (const { member, stair, left, base, size } of visible) {
            if (!stair?.on) continue;
            const entry = outfits.get(member),
              { flight } = stair,
              outfit = costumes.get(member.name);
            if (
              entry.footing !== flight ||
              entry.pose[17] !== (flight.run < 0 ? member.face : -member.face)
            )
              throw Error("Wrong stair pose");
            const cycle =
              atlas.frames[outfit][atlas.modes * (1 - member.face * Math.sign(flight.run))];
            const { anchors } = detailedFigure(
              outfit,
              entry.pose,
              0,
              cycle,
              member.look,
              entry.fine,
              "",
              huntStyle(member),
              flight,
            );
            const anchor = cycle.indexOf(entry.pose) < 12 ? 10 : 7;
            const unit = size * atlas.scale[outfit] * 0.756;
            const x = left + member.face * unit * anchors[anchor];
            const y =
              base +
              unit *
                (anchors[anchor + 1] +
                  soleDepth(flight.run < 0 ? member.face : -member.face, anchors[anchor + 2]) +
                  0.28);
            // Intersect the planted sole with the lines painted across the treads.
            const pitch = flight.rise + flight.edge * flight.run;
            const n =
              (flight.y + stepsBerth[1] - 1 + flight.edge * (x - stepsBerth[0] - flight.x) - y) /
              pitch;
            const miss = Math.abs(n - Math.round(n)) * pitch;
            const prior = planted.get(member);
            if (prior?.flight === flight && prior.face === member.face && prior.anchor === anchor) {
              const slide = Math.hypot(prior.x - x, prior.y - y);
              drift = Math.max(drift, slide);
              if (slide > flight.pitch / 6 + 0.001 || prior.tread !== Math.round(n))
                throw Error("Moving stance " + [member.name, town.tick, i, slide]);
            } else {
              planted.set(member, {
                flight,
                face: member.face,
                anchor,
                x,
                y,
                tread: Math.round(n),
              });
            }
            worst = Math.max(worst, miss);
            contacts++;
            seen.add(member.face * flight.x);
            if (miss > 0.61) throw Error("Missed tread " + [member.name, town.tick, i, n, miss]);
          }
          if (visible.length !== 15) throw Error("Missing crew");
          if (column >= 0 && i < 90)
            ink.drawImage(
              canvas,
              1510 * ratio,
              325 * ratio,
              240 * ratio,
              152 * ratio,
              column * 240,
              i * 152,
              240,
              152,
            );
        }
      }
      const sheet = document.createElement("canvas");
      sheet.width = 960;
      sheet.height = 152 * 6;
      for (let i = 0; i < 12; i++)
        sheet
          .getContext("2d")
          .drawImage(
            strip,
            0,
            (16 + i * 4) * 152,
            480,
            152,
            (i % 2) * 480,
            Math.floor(i / 2) * 152,
            480,
            152,
          );
      if (seen.size !== 6 || contacts < 250)
        throw Error("Missing flights " + [...seen] + " " + contacts);
      const small = valley(viewers.slice(0, 3));
      small.journeys = 4;
      assignments(small);
      for (const member of small.crew)
        for (const flight of hillFlights) {
          member.role = flight.role;
          member.road = smallRoute(small, member, member.role);
          const at = member.road.stairStart + flight.offset + flight.pitch * 2;
          const stair = stairPosition(member, at);
          if (!stair?.on || stair.flight !== flight || Math.abs(stair.at - 2) > 0.001)
            throw Error("Berth offset");
        }
      return [{ contacts, worst, drift }, strip.toDataURL("image/webp", 0.98), sheet.toDataURL()];
    });
    assert.deepEqual(errors, []);
    console.log(result.shift());
    await page.goto("http://stair.test/index.html?performance");
    await page.waitForFunction(() => window.built);
    for (const start of [7910, 8008]) {
      const pace = await page.evaluate(require("./pace.cjs"), {
        start,
        combat: { name: "pixel_pete" },
      });
      assert.equal(pace.tick, start);
      assert.ok(pace.travellingFrames > 60);
      console.log("Stair playback", pace);
    }
    assert.deepEqual(errors, []);
    const name = "orchard/dist/tread-pair";
    for (const [i, suffix] of ["webp", "png"].entries())
      fs.writeFileSync(name + "." + suffix, Buffer.from(result[i].split(",")[1], "base64"));
  } finally {
    await browser.close();
  }
});
