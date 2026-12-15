const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");
const { openVoyage } = require("./clock.cjs");

const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const url = "http://127.0.0.1:4320/";
async function check() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "orchard-broadcast-"));
  const file = path.join(folder, "voyage.json");
  let owner, browser;
  const bundle = path.join(folder, "Idlin");
  async function start() {
    owner = spawn(
      process.execPath,
      [path.join(bundle, "orchard", "owner.cjs"), file, "--voyage", "--viewer"],
      { cwd: bundle, stdio: ["pipe", "ignore", "pipe"] },
    );
    const [message] = await once(owner.stderr, "data", { signal: AbortSignal.timeout(5000) });
    assert.equal(message.toString().trim(), "Viewer " + url);
  }
  async function stop() {
    if (!owner || owner.exitCode !== null) return;
    const exit = once(owner, "exit");
    owner.stdin.end();
    assert.equal((await exit)[0], 0);
  }
  try {
    portable(bundle);
    assert.throws(() => portable(bundle), /EEXIST/);
    const seed = openVoyage(names, file);
    for (let i = 1; i < 690; i++) seed.step();
    seed.stop();
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await start();
    for (const [route, options, status] of [
      ["frame", {}, 409],
      ["owner.cjs", {}, 404],
      ["dist/hunt.jpg", {}, 404],
      ["frame", { method: "POST" }, 405],
      ["view.js", { headers: { Origin: "http://elsewhere.invalid" } }, 403],
      ["?basin", {}, 404],
    ]) {
      const response = await fetch(url + route, options);
      assert.equal(response.status, status, route);
    }
    await page.goto(url);
    await page.waitForFunction(() => window.built && window.orchardStream.serial > 1);
    assert.equal(page.url(), url + "?voyage");
    await page.keyboard.press("f");
    const first = await page.evaluate(() => ({
      tick: town.tick,
      name: selected.name,
      session: stream.session,
    }));
    assert.equal(first.name, "LuckyLuka_");
    await page.keyboard.press("t");
    await page.keyboard.press("Space");
    await page.waitForFunction((t) => town.tick > t + 3, first.tick);
    assert.equal(await page.evaluate(() => selected.destination ?? null), null);
    owner.stdin.write(JSON.stringify({ sender: first.name, message: "!trail" }) + "\n");
    await page.waitForFunction(() => selected.destination === 0);
    await page.screenshot({ path: "orchard/dist/broadcast.jpg", quality: 95 });
    await stop();
    await page.locator("#save-status").waitFor({ state: "visible", timeout: 5000 });
    const held = await page.evaluate(() => town.tick);
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => town.tick), held);
    await start();
    await page.waitForFunction(
      (prior) =>
        window.built && window.orchardStream.session !== prior && window.orchardStream.serial > 1,
      first.session,
    );
    const resumed = await page.evaluate(() => [
      town.tick,
      selected?.name,
      selected?.destination,
      localStorage.getItem(saveKey),
      visible.length,
    ]);
    assert.ok(resumed[0] > held);
    assert.deepEqual(resumed.slice(1), [first.name, 0, null, 15]);
    await page.keyboard.press("i");
    await page.locator("#orders.inventory").waitFor({ state: "visible" });
    await stop();
    const crossing = openVoyage(names, file);
    for (let t = JSON.parse(crossing.snapshot())[0].tick; t < 4484; t++) crossing.step();
    crossing.stop();
    await start();
    await page.waitForFunction(() => window.built && town.expedition && visible.length === 15);
    await page.waitForFunction(() => town.tick > 4488);
    assert.equal(await page.evaluate(() => selected?.name), first.name);
    await page.screenshot({ path: "orchard/dist/broadcast-siege.jpg", quality: 95 });
    await page.keyboard.press("i");
    const fieldTick = await page.evaluate(() => town.tick);
    await page.waitForFunction((t) => town.tick > t + 3, fieldTick);
    const manifest = page.locator("#orders.inventory");
    assert.ok(await manifest.isVisible());
    assert.match(await manifest.innerText(), /Banked[\s\S]*Pears/);
    assert.equal(await manifest.locator("button").count(), 0);
    await page.getByRole("button", { name: "Resource sites" }).click();
    await page.waitForFunction(() => showingSites);
    assert.ok(await manifest.isHidden());
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => showingSites), false);
    await stop();
    const returnTrip = openVoyage(names, file);
    for (let t = JSON.parse(returnTrip.snapshot())[0].tick; t < 4840; t++) returnTrip.step();
    returnTrip.stop();
    await start();
    await page.waitForFunction(() => window.built && town.tick >= 4840 && town.expedition);
    await page.waitForFunction(() => town.tick >= 4936 && !town.expedition && !circuitControls);
    await page.getByRole("button", { name: "Inventory" }).click();
    await page.locator("#orders.inventory").waitFor({ state: "visible" });
    assert.equal(await page.evaluate(() => selected?.name), first.name);
    assert.ok(await page.evaluate(() => town.lastBasin.stock > 0));
    const receipt = page.locator("#orders dl").filter({ hasText: "Last Basin" });
    assert.match(await receipt.innerText(), /Pears/);
    const panel = await page.locator("#orders.inventory").innerText();
    assert.match(panel, /Sword/);
    assert.doesNotMatch(panel, /—/);
    assert.ok(await receipt.locator("canvas").count());
    assert.ok(await page.evaluate(() => selected.basinReceipt.Pears > 0));
    await page.screenshot({ path: "orchard/dist/broadcast-home.jpg", quality: 95 });
    assert.deepEqual(errors, []);
    console.log("Local broadcast, held frame and restart", first.tick, held, resumed);
  } finally {
    await stop();
    await browser?.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
