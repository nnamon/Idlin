const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

async function run() {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === "http://orchard.test"
        ? route.fulfill({ path: path.join(__dirname, url.pathname) })
        : route.abort();
    });
    await page.goto("http://orchard.test/index.html?voyage");
    await page.waitForFunction(() => window.built);
    const sheets = await page.evaluate((baseline) => {
      function panel(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#37443e";
        ctx.fillRect(0, 0, width, height);
        return ctx;
      }
      const cast = panel(720, 516),
        register = panel(768, 1680),
        walk = panel(576, 24 * 240);
      const piece = (base, id) => ({ item: { base }, state: "worn", id });
      const coat = piece("padded_coat", 1),
        charm = piece("charm", 2);
      const both = [coat, charm];
      const faces = new Set();
      for (const m of town.crew) {
        showLikeness({ ...m, loot: both });
        faces.add(get("likeness").toDataURL());
        cast.drawImage(get("likeness"), (m.look.face % 5) * 144, Math.floor(m.look.face / 5) * 172);
      }
      if (faces.size !== 15) throw Error("Worn gear obscured citizen identity");
      const cloaked = new Set();
      const mantle = piece("silver_mantle", 3);
      for (const m of town.crew) {
        showLikeness({ ...m, loot: [...both, mantle], mantle: loot.rank(mantle) });
        cloaked.add(get("likeness").toDataURL());
      }
      if (cloaked.size !== 15) throw Error("Mantle obscured citizen identity");
      const wearer = { ...town.crew[3] };
      selected = wearer;
      function figure(ctx, dir, i, y) {
        const cycle = atlas.frames[wearer.look.face][3 + atlas.modes * (dir + 1)];
        dressedPose(wearer, cycle[i], 3, cycle);
        ctx.drawImage(
          outfits.get(wearer).layer,
          64,
          0,
          192,
          240,
          ctx.canvas.width - 576 + 192 * (dir + 1),
          y,
          192,
          240,
        );
      }
      function sample(loot) {
        wearer.loot = loot;
        showLikeness(wearer);
        const ink = panel(768, 240);
        ink.drawImage(get("likeness"), 24, 32);
        for (const dir of [-1, 0, 1]) figure(ink, dir, 2, 0);
        return ink.canvas;
      }
      const clean = sample([]).toDataURL();
      for (const state of ["stored", "carried"])
        if (sample(both.map((p) => ({ ...p, state }))).toDataURL() !== clean)
          throw Error(state + " changed appearance");
      const actions = panel(960, 5 * 240);
      function checkActions() {
        const look = dressedLook(wearer);
        const face = wearer.look.face;
        for (const [column, style] of ["Sword", "Bow", "Musket"].entries()) {
          const cycle = sortieCycle(atlas.frames[face][1 + atlas.modes], style);
          for (const [row, phase] of [
            0.1,
            basinStyles[style].release / basinStyles[style].cycle,
          ].entries()) {
            const pose = cycle[Math.floor(phase * cycle.length)];
            const frame = detailedFigure(
              face,
              pose,
              1,
              cycle,
              look,
              true,
              "",
              style === "Sword" ? "" : style,
            );
            actions.drawImage(frame.layer, column * 320, row * 240);
          }
          const carry = atlas.frames[face][6 + column * atlas.modes];
          actions.drawImage(
            detailedFigure(face, carry[4], 6, carry, look, true, "Copper", "Bow").layer,
            column * 320,
            480,
          );
          const hit = atlas.frames[face][10 + atlas.modes];
          const pose = hit[Math.floor((hit.length * (column + 1)) / 4)];
          actions.drawImage(
            detailedFigure(face, pose, 10, hit, look, true).layer,
            column * 320,
            720,
          );
          actions.drawImage(
            detailedFigure(face, pose, 13, hit, look, true).layer,
            column * 320,
            960,
          );
        }
        const replacement = dressedLook({
          ...wearer,
          loot: both.map((p) => ({ ...p, id: p.id + 10 })),
        });
        const cycle = atlas.frames[face][3 + atlas.modes];
        for (const fine of [false, true]) {
          const frame = (appearance) => detailedFigure(face, cycle[0], 3, cycle, appearance, fine);
          if (frame(look) !== frame(replacement) || frame(look) === frame(wearer.look))
            throw Error("Wrong equipment key in walking cache");
        }
        const a = receivePose(face, 0.5, look);
        if (receivePose(face, 0.5, replacement) !== a)
          throw Error("Rolled replacement discarded the handoff pose");
        if (receivePose(face, 0.5, wearer.look) === a) throw Error("Stale gear during handoff");
      }
      const seen = new Set();
      for (const [i, loot] of [[], [coat], [charm], both, both, both, both].entries()) {
        if (i >= 4)
          Object.assign(wearer, {
            mantle: i === 6 ? 0 : i - 3,
            jewel: { kind: "drake" },
            laurel: { worn: i === 6 },
            sash: { worn: true },
            harness: true,
            seal: true,
            look: { ...wearer.look, floweringHem: true },
          });
        const row = sample(loot);
        if (i < 4) seen.add(row.toDataURL());
        register.drawImage(row, 0, i * 240);
        if (i === 3 && !baseline) checkActions();
        if (i === 3)
          for (const dir of [-1, 0, 1])
            for (let frame = 0; frame < 24; frame++) figure(walk, dir, frame, frame * 240);
      }
      if (!baseline && seen.size !== 4) throw Error("Missing equipment state");
      const fleece = panel(768, 960);
      for (const [index, face] of [0, 14].entries()) {
        Object.assign(
          wearer,
          town.crew.find((m) => m.look.face === face),
          { mantle: 0, laurel: null, sash: null, seal: false, harness: false, jewel: null },
        );
        fleece.drawImage(sample([charm]), 0, index * 480);
        fleece.drawImage(sample(both), 0, index * 480 + 240);
      }
      return {
        fleece: fleece.canvas.toDataURL(),
        actions: actions.canvas.toDataURL(),
        cast: cast.canvas.toDataURL(),
        register: register.canvas.toDataURL(),
        walk: walk.canvas.toDataURL("image/webp", 0.96),
        clean,
      };
    }, process.argv.includes("--baseline"));
    for (const [name, data] of Object.entries(sheets))
      fs.writeFileSync(
        path.join(__dirname, "dist", "hunt-" + name + (name === "walk" ? ".webp" : ".png")),
        Buffer.from(data.split(",")[1], "base64"),
      );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
