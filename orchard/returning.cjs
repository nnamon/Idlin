const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { once } = require("node:events");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

async function check() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "returning-"));
  let browser, display;
  try {
    const bundle = path.join(dir, "Idlin");
    portable(bundle);
    const load = (name) => require(path.join(bundle, "orchard", name + ".cjs"));
    const { readCrew } = load("crew");
    const { openClock } = load("clock");
    const { broadcast } = load("broadcast");
    const { orderInput } = load("input");
    const { unpackWorld, lensAvailable } = load("runtime");
    const config = path.join(dir, "crew.json");
    const save = path.join(dir, "save.json");
    const citizens = readCrew().names.map((name, i) => ({ id: "private:" + i, name }));
    const streamer = citizens[0].id;
    fs.writeFileSync(config, JSON.stringify({ citizens, streamer }));
    let owner, send;
    const open = () => {
      const crew = readCrew(config);
      owner = openClock(crew.names, save, undefined, true, crew);
      send = orderInput(crew, owner);
    };
    const state = () => unpackWorld(owner.snapshot(), owner.names, owner.arrivals(), true);
    const advance = (target) => {
      for (let tick = state().tick; tick < target; tick++) owner.step();
      assert.equal(state().tick, target);
    };
    const errors = [];
    const listen = async () => {
      display = broadcast(owner, true, (e) => errors.push(e.message));
      await once(display.server, "listening");
    };
    const close = async () => {
      const closed = once(display.server, "close");
      display.close();
      display = null;
      await closed;
      owner.stop();
    };

    open();
    const account = "private:first",
      second = "private:second";
    assert.ok(send({ type: "join", account, name: "Iris" }));
    advance(5400);
    assert.equal(state().crew[15].grip, false);
    advance(8700);
    const look = state().crew[15].look;
    assert.equal(state().crew[15].grip, true);
    await listen();
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on("pageerror", (e) => errors.push(e.message));
    const privateData =
      /private:|connections|deliveries|receipt-55|fresh|binding|seats|[a-f0-9]{64}/;
    const ready = async (old, count) => {
      await page.waitForFunction(
        ([prior, n]) => window.built && stream.session !== prior && visible.length === n,
        [old, count],
      );
      const connection = await page.evaluate(() => window.orchardStream);
      assert.doesNotMatch(JSON.stringify(connection), privateData);
      return connection.session;
    };
    const follow = async (name) => {
      await page.keyboard.press("/");
      await page.locator("#query").fill(name);
      assert.equal(await page.getByRole("option").count(), 1);
      await page.keyboard.press("Enter");
    };
    const inspect = async (label, index, boots, shot) => {
      assert.equal(await page.locator("#current-name").innerText(), label);
      assert.equal(await page.locator("#name").textContent(), label);
      assert.equal(await page.locator("#crew-band li strong").nth(index).textContent(), label);
      assert.equal(await page.evaluate(() => selected.index), index);
      assert.equal(
        await page.evaluate(() => selected.name),
        owner.arrivals()[index - citizens.length],
      );
      const portrait = await page.evaluate(() => get("likeness").toDataURL());
      await page.keyboard.press("i");
      const kit = page.locator("#orders.inventory");
      await kit.waitFor({ state: "visible" });
      assert.equal((await kit.innerText()).includes("Ice cleats"), boots);
      assert.doesNotMatch(await page.locator("body").innerText(), /private:|~\d+/);
      if (shot)
        await page.screenshot({ path: "orchard/dist/returning-" + shot + ".jpg", quality: 95 });
      await page.keyboard.press("i");
      return portrait;
    };
    await page.goto("http://127.0.0.1:4320/");
    let session = await ready(null, 16);
    await follow("Iris");
    const original = await inspect("Iris", 15, true, "before");
    assert.ok(send({ type: "rename", account, name: "Linnet", revision: 1 }));
    session = await ready(session, 16);
    assert.ok((await inspect("Linnet", 15, true)) === original);
    assert.ok(send({ type: "join", account: second, name: "Iris" }));
    advance(8800);
    assert.deepEqual(owner.arrivals(), ["Iris", "~16"]);
    session = await ready(session, 17);
    await page.waitForFunction(() => town.tick === 8800);
    assert.deepEqual(await page.evaluate(() => selected.look), look);
    // Forge clothing comes off on landing. Compare portraits at the same tick.
    const landing = await inspect("Linnet", 15, true);

    const order = { type: "message", account, id: "receipt-55", text: "!duty" };
    assert.ok(send(order));
    assert.ok(send({ type: "leave", account, revision: 1 }));
    const saved = owner.snapshot();
    await close();
    open();
    assert.ok(owner.snapshot() === saved);
    await listen();
    session = await ready(session, 17);
    assert.ok((await inspect("Linnet", 15, true, "restart")) === landing);
    await follow("Iris");
    assert.ok((await inspect("Iris", 16, false, "newcomer")) !== landing);
    await follow("Linnet");

    const next = { ...order, id: "fresh", session: 2 };
    assert.equal(send({ ...order, id: "offline" }), false);
    assert.equal(send(next), false);
    assert.ok(send({ type: "rejoin", account, revision: 2 }));
    assert.equal(send({ ...order, session: 2 }), false);
    assert.equal(send({ ...next, session: 1 }), false);
    assert.ok(owner.snapshot() === saved);
    assert.ok(send(next));
    assert.notEqual(
      state().crew[15].preference,
      unpackWorld(saved, owner.names, owner.arrivals(), true).crew[15].preference,
    );
    assert.equal(state().crew[16].preference, 0);
    const frame = page.waitForResponse((r) => r.url().endsWith("/frame") && r.status() === 200);
    owner.step();
    const payload = await (await frame).text();
    assert.doesNotMatch(payload, privateData);
    assert.ok(payload === owner.snapshot());
    assert.equal(await page.evaluate(() => stream.session), session);
    await page.waitForFunction(() => town.tick === 8801);
    assert.ok((await inspect("Linnet", 15, true)) === landing);
    await page.close();
    await close();
    open();
    advance(15500);
    assert.ok(lensAvailable(state().expedition));
    assert.equal(send({ ...next, id: "viewer", text: "!lens" }), false);
    assert.equal(state().expedition.siege.lens, false);
    assert.ok(send({ type: "message", account: streamer, id: "city", text: "!lens" }));
    assert.equal(state().expedition.siege.lens, true);
    owner.stop();
    assert.deepEqual(errors, []);
    console.log(
      "Linnet kept the cleats and Following. Iris boarded separately. Only the streamer toggled the lens.",
    );
  } finally {
    display?.close();
    await browser?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
check();
