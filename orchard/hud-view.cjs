const fs = require("fs"),
  path = require("path"),
  { chromium } = require("../tools/capture/node_modules/playwright"),
  { withBroadcast } = require("./lift-view.cjs");
const assert = require("node:assert/strict");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "hud-"));
const reference = process.argv[2];
const folder = path.join(dir, "current");
require("./portable.cjs").portable(folder);
(async () => {
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    for (const build of [reference && path.resolve(reference), folder].filter(Boolean))
      for (const size of [15, 64]) {
        const names =
          size === 15
            ? require("./crew.cjs").readCrew().names
            : Array.from({ length: size }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
        await withBroadcast(
          b,
          build,
          names,
          path.resolve(dir, (build === folder ? "current" : "base") + "trip" + size),
          async ({ pages, owner, advance }) => {
            const [live, replay] = pages;
            for (const p of pages) p.on("pageerror", (e) => console.log(e.message));
            await live.evaluate(() => {
              const f = AbortSignal.timeout.bind(AbortSignal);
              AbortSignal.timeout = (n) => f(n === 2500 ? 20000 : n);
            });
            for (const tick of size === 15
              ? [329, 1920, 2300, 2600, 4730, 5936]
              : [329, 780, 788, 796, 816, 1920, 2300, 2600, 4730, 9351]) {
              advance(tick);
              const snapshot = owner.snapshot();
              assert.ok(await replay.evaluate((s) => stream.receive(s), snapshot));
              await live.waitForFunction((t) => town.tick === t, tick);
              for (const width of [1280, 1920]) {
                const pics = [];
                for (const page of pages) {
                  await page.setViewportSize({ width, height: (width * 9) / 16 });
                  const result = await page.evaluate(async () => {
                    playing = false;
                    cancelAnimationFrame(request);
                    elapsed = 99.99;
                    await document.fonts.ready;
                    const paint = () =>
                      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                    await paint();
                    resize();
                    draw();
                    const labels = [get("pin"), get("locators")];
                    for (const el of labels) el.style.visibility = "hidden";
                    await paint();
                    for (const el of labels) el.style.visibility = "";
                    await paint();
                    if (!get("save-status").hidden) throw Error("signal");
                    return [
                      town.tick,
                      town.crew.length,
                      town.phase,
                      document.body.innerText.length,
                    ];
                  });
                  pics.push(await page.screenshot({ type: "png" }));
                  if (page === live) console.log(width, result);
                }
                const name = "hud-" + size + "-" + tick + "-" + width;
                assert.ok(pics[0].equals(pics[1]), name + " replay");
                const base = path.join(dir, name + ".png");
                if (build !== folder) {
                  fs.writeFileSync(base, pics[0]);
                  continue;
                }
                if (size === 64 && tick === 796)
                  assert.equal(await live.textContent("#tank"), "At risk 26");
                const file = "orchard/dist/" + name;
                await live.screenshot({ path: file + ".jpg", quality: 95 });
                if (reference) {
                  const strip = await replay.evaluate(
                    async (pair) => {
                      const canvas = document.createElement("canvas");
                      canvas.width = innerWidth;
                      canvas.height = 2 * innerHeight;
                      const ctx = canvas.getContext("2d");
                      for (const [i, png] of pair.entries()) {
                        const img = new Image();
                        img.src = "data:image/png;base64," + png;
                        await img.decode();
                        ctx.drawImage(img, 0, i * innerHeight);
                      }
                      return canvas.toDataURL().split(",")[1];
                    },
                    [fs.readFileSync(base).toString("base64"), pics[0].toString("base64")],
                  );
                  fs.writeFileSync(file + "-strip.png", Buffer.from(strip, "base64"));
                }
              }
            }
          },
        );
      }
  } finally {
    await b.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
