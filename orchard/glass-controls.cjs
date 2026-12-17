// Exercise the interactive page. The broadcast and its replay are read-only.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { names } = require("./crew.cjs").readCrew();
const r = require("./runtime.cjs");

async function run() {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) =>
      route.fulfill({ path: path.join(__dirname, new URL(route.request().url()).pathname) }),
    );
    await page.goto("http://orchard.test/index.html?voyage");
    await page.waitForFunction(() => window.built);
    const t = r.valley(names, true);
    t.voyage = true;
    const open = async (tick, who) => {
      while (t.tick < tick) r.stepVoyage(t);
      await page.evaluate(
        ({ save, who, names }) => {
          if (!orders.hidden) toggleOrders(true);
          town = unpackWorld(save, names);
          selected = town.crew.find((m) => m.name === who);
          elapsed = 0;
          draw();
          toggleOrders(true);
          orders.querySelector('[aria-label="Inspect loot"]').click();
          for (let i = 0; i < selected.loot.length && !orders.querySelector(".reward.glass"); i++)
            orders.querySelector('[aria-label="Next item"]').click();
          if (!orders.querySelector(".reward.glass")) throw Error("No glass card");
        },
        { save: r.packWorld(t), who, names },
      );
    };
    const button = (name) => page.locator("#orders").getByRole("button", { name, exact: true });
    await open(5057, "SirNapsAlot");
    assert.equal(await button("Store").count(), 0);
    for (const who of ["pixel_pete", "dunkmaster3000"]) {
      await open(13411, who);
      const read = () =>
        page.evaluate(() => {
          draw();
          const p = orchardRules.glass.find(selected);
          const layer = outfits.get(selected).layer,
            copy = document.createElement("canvas");
          copy.width = layer.width;
          copy.height = layer.height;
          copy.getContext("2d").drawImage(layer, 0, 0);
          return {
            tick: town.tick,
            id: p.id,
            state: p.state,
            figure: copy.toDataURL(),
            portrait: get("likeness").toDataURL(),
            total: town.setGlass,
          };
        });
      const first = await read();
      assert.equal(first.state, "worn");
      await button("Store").click({ timeout: 3000 });
      const stored = await read();
      assert.equal(stored.id, first.id);
      assert.equal(stored.state, "stored");
      assert.equal(stored.total, first.total);
      assert.equal(await button("Discard").count(), 0);
      assert(stored.figure !== first.figure);
      await page.screenshot({ path: "orchard/dist/glass-buttons-" + who + ".png" });
      await button("Wear").click({ timeout: 3000 });
      assert.deepEqual(await read(), first);
    }
    assert.deepEqual(errors, []);
    console.log("Both kit buttons restore the same figure and portrait on the order tick");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
