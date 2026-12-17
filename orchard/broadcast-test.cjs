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
  const args = [path.join(bundle, "orchard", "owner.cjs"), file, "--voyage", "--viewer"];
  let binding;
  const chat = process.argv.includes("--chat-events");
  async function start() {
    owner = spawn(process.execPath, args, {
      cwd: bundle,
      env: {
        ...process.env,
        IDLIN_HOST: "0.0.0.0",
        IDLIN_ORIGINS: "https://preview.invalid, http://preview.invalid:4320",
      },
      stdio: ["pipe", "ignore", "pipe"],
    });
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
    assert.equal(typeof require(path.join(bundle, "orchard/twitch.cjs")).twitchReader, "function");
    assert.throws(() => portable(bundle), /EEXIST/);
    if (chat) {
      const config = path.join(folder, "crew.json");
      const citizens = names.map((name, i) => ({ name, id: "adapter:" + i }));
      fs.writeFileSync(config, JSON.stringify({ streamer: citizens[1].id, citizens }));
      binding = require("./crew.cjs").readCrew(config);
      args.push("--crew", config);
    }
    const seed = openVoyage(names, file, undefined, binding);
    for (let i = 1; i < 690; i++) seed.step();
    seed.stop();
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    if (chat) {
      // A delivery can replace the notice on the very next tick. Step a
      // separate owner once so the ticker and its accessible name stay put.
      const tickerFile = path.join(folder, "ticker.json");
      fs.copyFileSync(file, tickerFile);
      const ticker = openVoyage(names, tickerFile, undefined, binding);
      const { broadcast } = require(path.join(bundle, "orchard/broadcast.cjs"));
      const display = broadcast(ticker, true, (error) => errors.push(error.message));
      try {
        await once(display.server, "listening");
        await page.goto(url);
        await page.waitForFunction(() => window.built);
        assert.ok(ticker.chat("LuckyLuka_", "!stay lift_eta > 180"));
        ticker.step();
        await page.waitForFunction((tick) => town.tick === tick, ticker.currentTick());
        await page.waitForFunction(
          () => document.getElementById("job").textContent === "Hunt rule",
        );
        assert.equal(await page.locator("#job").getAttribute("aria-label"), "fight Hunt rule");
        assert.doesNotMatch(await page.content(), /lift_eta|> 180/);
        await page.screenshot({ path: "orchard/dist/hunt-ticker.jpg", quality: 95 });
        await page.goto("about:blank");
      } finally {
        display.close();
        ticker.stop();
      }
    }
    await start();
    const hud = path.join(bundle, "orchard", "hud.js");
    const original = fs.readFileSync(hud, "utf8");
    const changed = original + "\n// Next viewer build\n";
    fs.writeFileSync(hud, changed);
    const served = async () =>
      (await fetch(url + "hud.js", { headers: { Connection: "close" } })).text();
    assert.equal((await served()) === original, true, "running viewer changed after startup");
    for (const [host, origin, status] of [
      ["localhost:4320", "http://localhost:4320", 409],
      ["preview.invalid", "https://preview.invalid", 409],
      ["preview.invalid:4320", "http://preview.invalid:4320", 409],
      ["preview.invalid", "http://preview.invalid", 403],
      ["other.invalid:4320", undefined, 403],
      ["localhost:4320", "http://127.0.0.1:4320", 403],
      ["localhost:4320", "null", 403],
    ]) {
      const code = await new Promise((resolve, reject) => {
        const headers = { Host: host };
        if (origin) headers.Origin = origin;
        require("node:http")
          .get(url + "frame", { headers }, (res) => {
            res.resume();
            resolve(res.statusCode);
          })
          .on("error", reject);
      });
      assert.equal(code, status, host);
    }
    for (const [route, options, status] of [
      ["frame", {}, 409],
      ["owner.cjs", {}, 404],
      ["input.cjs", {}, 404],
      ["twitch.cjs", {}, 404],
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
    const order = chat
      ? {
          type: "message",
          id: "chat-order",
          account: "adapter:" + names.indexOf(first.name),
          login: "changed_login",
          display: "Changed_Login",
          text: "!trail",
          role: "viewer",
          emotes: [],
        }
      : { sender: first.name, message: "!trail" };
    owner.stdin.write(JSON.stringify(order) + "\n");
    await page.waitForFunction(() => selected.destination === 0);
    if (chat) {
      owner.stdin.write(
        JSON.stringify({ ...order, id: "chat-hunt", text: "!stay lift_eta > 180" }) + "\n",
      );
      await page.waitForFunction(() => selected.huntPlan === "custom");
      assert.doesNotMatch(await page.content(), /lift_eta|> 180/);
      assert.ok(await page.evaluate(() => !("huntCondition" in selected)));
    }
    await page.screenshot({ path: "orchard/dist/broadcast.jpg", quality: 95 });
    await stop();
    await page.locator("#save-status").waitFor({ state: "visible", timeout: 5000 });
    const held = await page.evaluate(() => town.tick);
    if (chat) {
      const config = args.at(-1);
      const roster = JSON.parse(fs.readFileSync(config, "utf8"));
      roster.citizens.find((member) => member.name === first.name).name = "Rowan";
      roster.citizens.reverse();
      fs.writeFileSync(config, JSON.stringify(roster));
      binding = require("./crew.cjs").readCrew(config);
    }
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => town.tick), held);
    await start();
    assert.equal((await served()) === changed, true, "restart missed updated viewer");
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
    if (chat) {
      const response = once(owner.stderr, "data", { signal: AbortSignal.timeout(5000) });
      owner.stdin.write(JSON.stringify({ ...order, id: "chat-hunt", text: "!hunt first" }) + "\n");
      const [reply] = await response;
      assert.equal(reply.toString().trim(), "rejected");
      await page.waitForFunction(() => document.getElementById("name").textContent === "Rowan");
      await page.keyboard.press("/");
      await page.locator("#query").fill(first.name);
      assert.equal(await page.getByRole("option").count(), 0);
      await page.locator("#query").fill("rowan");
      await page.keyboard.press("Enter");
      assert.equal(await page.locator("#current-name").innerText(), "Rowan");
      await page.screenshot({ path: "orchard/dist/renamed.jpg", quality: 95 });
    }
    await page.keyboard.press("i");
    await page.locator("#orders.inventory").waitFor({ state: "visible" });
    if (chat) assert.match(await page.locator("#orders header").innerText(), /^Rowan/);
    if (chat) {
      assert.match(await page.locator("#orders").innerText(), /Hunt rule/);
      assert.doesNotMatch(await page.content(), /lift_eta|> 180/);
      assert.ok(await page.evaluate(() => !("huntCondition" in selected)));
      await page.screenshot({ path: "orchard/dist/hunt-plan.jpg", quality: 95 });
    }
    await stop();
    const crossing = openVoyage(names, file, undefined, binding);
    for (let t = JSON.parse(crossing.snapshot()).town.tick; t < 4484; t++) crossing.step();
    crossing.stop();
    await start();
    await page.waitForFunction(() => window.built && town.expedition && visible.length === 15);
    if (chat) assert.match(await page.locator("#name").innerText(), /^Rowan/);
    await page.waitForFunction(() => town.tick > 4488);
    await page.keyboard.press("/");
    await page.locator("#query").fill(chat ? "Rowan" : first.name);
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#current-name").innerText(), chat ? "Rowan" : first.name);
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
    const returnTrip = openVoyage(names, file, undefined, binding);
    for (let t = JSON.parse(returnTrip.snapshot()).town.tick; t < 4840; t++) returnTrip.step();
    returnTrip.stop();
    await start();
    await page.waitForFunction(() => window.built && town.tick >= 4840 && town.expedition);
    await page.waitForFunction(
      () => selected && get("name").textContent === citizenLabel(selected.name),
    );
    assert.equal(await page.locator("#name .glyph,#name .life").count(), 0);
    await page.waitForFunction(() => town.tick >= 4936 && !town.expedition && !circuitControls);
    assert.equal(await page.locator("#name").getAttribute("data-icon"), null);
    assert.equal(await page.locator("#name .glyph").count(), 0);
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
    await page.getByRole("button", { name: "Show skills" }).click();
    const xp = await page.evaluate(() => selected.xp.hauling);
    assert.ok(xp > 0);
    assert.ok((await page.locator("#orders .trades").innerText()).includes(xp + " / "));
    await page.getByRole("button", { name: "Show equipment" }).click();
    if (chat) {
      const donor = await page.evaluate(() =>
        town.crew.find((m) => m.loot?.some((p) => p.state === "stored")),
      );
      const piece = donor.loot.find((p) => p.state === "stored");
      const from = { ...order, account: "adapter:" + names.indexOf(donor.name) };
      owner.stdin.write(
        JSON.stringify({ ...from, id: "gift", text: "!give " + piece.id + " Rowan" }) + "\n",
      );
      owner.stdin.write(
        JSON.stringify({ ...order, id: "receive", text: "!accept " + piece.id }) + "\n",
      );
      await page.waitForFunction((id) => selected.loot?.some((p) => p.id === id), piece.id);
      await page.getByRole("button", { name: "Inspect loot" }).click();
      const reward = page.locator("#orders .reward");
      assert.match(await reward.innerText(), /Stored/);
      assert.equal(await reward.locator("button").count(), 0);
      owner.stdin.write(
        JSON.stringify({ ...order, id: "put-on", text: "!wear " + piece.id }) + "\n",
      );
      await page.waitForFunction(() =>
        document.querySelector("#orders .reward small")?.textContent.includes("worn"),
      );
      assert.equal(await reward.locator("button").count(), 0);
      await page.screenshot({ path: "orchard/dist/broadcast-loot.jpg", quality: 95 });
    }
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
