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
    const data = await page.evaluate(() => {
      const strip = document.createElement("canvas"),
        still = document.createElement("canvas");
      strip.width = 396;
      strip.height = 202 * 80;
      still.width = 792;
      still.height = 606;
      const ratio = canvas.width / 1920;
      const ink = strip.getContext("2d");
      const seen = new Set();
      const lastFoot = new Map();
      let contacts = 0,
        drift = 0,
        error = 0,
        loads = 0;
      function check() {
        for (const { member, stair, left, base, size } of visible) {
          if (!stair?.on || !stair.flight.deck) continue;
          const entry = outfits.get(member),
            { flight } = stair;
          if (entry.footing !== flight || entry.pose[17] !== member.face)
            throw Error("Incorrect deck bearing " + [town.tick, member.name]);
          const outfit = costumes.get(member.name);
          const mode = member.work?.carrying || (member.role < 5 && member.load) ? 6 : 3;
          const cycle = atlas.frames[outfit][mode + atlas.modes * (1 + member.face)];
          const pose = cycle.indexOf(entry.pose);
          if (pose < 0) throw Error("Incorrect load pose " + [town.tick, member.name]);
          const mount = pose < 12 ? 10 : 7,
            foot = entry.mounts;
          const unit = size * atlas.scale[outfit] * 0.756;
          const x = left + member.face * unit * foot[mount];
          const y =
            base + unit * (foot[mount + 1] + soleDepth(member.face, foot[mount + 2]) + 0.28);
          const tread = Math.round((flight.y - 1 - y) / flight.rise);
          const gap = Math.abs(y - (flight.y - 1 - tread * flight.rise));
          if (gap > flight.rise / 12 + 0.001 || Math.abs(x - (flight.x - tread * flight.run)) > 10)
            throw Error("Missed deck tread " + [member.name, town.tick, tread, x, y, gap]);
          error = Math.max(error, gap);
          const prev = lastFoot.get(member);
          if (
            prev?.flight === flight &&
            prev.mount === mount &&
            prev.face === member.face &&
            town.tick - prev.tick < 2
          ) {
            const slide = Math.hypot(x - prev.x, y - prev.y);
            drift = Math.max(drift, slide);
            if (slide > flight.pitch / 6 + 0.001)
              throw Error("Deck slide " + [member.name, town.tick, slide]);
            prev.tick = town.tick;
          } else lastFoot.set(member, { flight, mount, face: member.face, x, y, tick: town.tick });
          contacts++;
          if (mode === 6) loads++;
          seen.add(member.face * flight.x);
        }
      }
      while (town.tick < 102) stepTown(town);
      for (let i = 0; i < 80; i++) {
        if (i && i % 2 === 0) stepTown(town);
        elapsed = (i % 2) * 50;
        draw();
        check();
        if (visible.length !== 15) throw Error("Incomplete crew");
        const crop = [canvas, 490 * ratio, 255 * ratio, 396 * ratio, 202 * ratio];
        ink.drawImage(...crop, 0, i * 202, 396, 202);
        const j = [4, 16, 28, 40, 52, 72].indexOf(i);
        if (j >= 0)
          still
            .getContext("2d")
            .drawImage(...crop, (j % 2) * 396, Math.floor(j / 2) * 202, 396, 202);
      }
      elapsed = 0;
      for (const [start, end] of [
        [1840, 1910],
        [2720, 2850],
      ]) {
        while (town.tick < start) stepTown(town);
        while (town.tick < end) {
          draw();
          check();
          stepTown(town);
        }
      }
      if (seen.size !== 4 || loads < 50 || contacts < 300)
        throw Error("Missing crossing " + [...seen, loads, contacts]);
      return [
        { contacts, loads, error, drift },
        strip.toDataURL("image/webp", 0.98),
        still.toDataURL(),
      ];
    });
    console.log(data.shift());
    assert.deepEqual(errors, []);
    for (const [i, suffix] of ["webp", "png"].entries())
      fs.writeFileSync(
        "orchard/dist/deck-foot." + suffix,
        Buffer.from(data[i].split(",")[1], "base64"),
      );
  } finally {
    await browser.close();
  }
});
