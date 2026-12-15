const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { once } = require("node:events");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

async function check() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "crew-view-"));
  let browser, display;
  try {
    const bundle = path.join(folder, "Idlin");
    portable(bundle);
    const { openClock } = require(path.join(bundle, "orchard/clock.cjs"));
    const { readCrew } = require(path.join(bundle, "orchard/crew.cjs"));
    const { broadcast } = require(path.join(bundle, "orchard/broadcast.cjs"));
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const errors = [];
    for (const count of [1, 5, 8, 15]) {
      const config = path.join(folder, "crew.json");
      const citizens = [
        "Elspeth",
        "Hazel",
        "Margot",
        "Robin",
        "Sable",
        "Weir",
        "Ysabel",
        "June",
        "Fern",
        "May",
        "Grey",
        "Iris",
        "Wren",
        "Rowan",
        "Brook",
      ]
        .slice(0, count)
        .map((name, i) => ({ id: "private:" + i, name }));
      if (count === 1) citizens[0].name = "W".repeat(25);
      fs.writeFileSync(config, JSON.stringify({ citizens, streamer: citizens[0].id }));
      const { names, binding } = readCrew(config);
      const save = path.join(folder, count + ".json");
      const owner = openClock(names, save, undefined, true, binding);
      let tick = 1;
      for (const target of [610, 2285]) {
        while (tick < target) {
          owner.step();
          tick++;
        }
        if (target > 2000) {
          while (tick < 12000 && !JSON.parse(owner.snapshot())[0].expedition) {
            for (let i = 0; i < 100; i++) {
              owner.step();
              tick++;
            }
          }
        }
        display = broadcast(owner, true, (e) => errors.push(e.message));
        await once(display.server, "listening");
        const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
        page.setDefaultTimeout(5000);
        page.on("pageerror", (e) => {
          errors.push(e.message);
          console.error(e.message);
        });
        await page.goto("http://127.0.0.1:4320/");
        await page.waitForFunction(() => window.built && visible.length);
        assert.deepEqual(
          await page.evaluate(() => visible.map((v) => v.member.name).sort()),
          names.slice().sort(),
        );
        assert.ok(!(await page.evaluate(() => JSON.stringify(stream))).includes("private:"));
        await page.keyboard.press("f");
        owner.step();
        tick++;
        await page.waitForFunction((t) => town.tick === t && selected, tick);
        assert.deepEqual(
          await page.evaluate(() => [
            selected.name,
            !!town.expedition,
            localStorage.getItem(saveKey),
          ]),
          [names.slice().sort()[0], target > 2000, null],
        );
        if (count === 5 && target === 610)
          await page.screenshot({ path: "orchard/dist/crew.jpg", quality: 96 });
        await page.keyboard.press("i");
        const panel = page.locator("#orders.inventory");
        await panel.waitFor({ state: "visible" });
        assert.ok(
          await panel.evaluate((p) => p.scrollWidth <= p.clientWidth),
          "Inventory overflow",
        );
        await page.close();
        display.close();
        display = null;
        console.log(count, tick);
      }
      owner.stop();
    }
    assert.deepEqual(errors, []);
  } finally {
    display?.close();
    await browser?.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
check();
