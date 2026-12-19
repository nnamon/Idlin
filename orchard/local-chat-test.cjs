const assert = require("node:assert/strict");
const fs = require("node:fs");
const { once } = require("node:events");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { preview } = require("./preview.cjs");
const origin = "http://127.0.0.1:4320";
const dir = fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "preview-"));

async function check() {
  let app, browser;
  const open = async (enabled) => {
    app = preview(dir, enabled, false);
    await once(app.display.server, "listening");
  };
  const close = async () => {
    const closed = once(app.display.server, "close");
    app.stop();
    await closed;
    app = null;
  };
  const post = (body, key = app.chat.token, from = origin) =>
    fetch(origin + "/chat/api", {
      method: "POST",
      headers: {
        Connection: "close",
        "Content-Type": "application/json",
        "X-Chat": key,
        Origin: from,
      },
      body: JSON.stringify(body),
    });
  const state = async (handle) => (await post({ action: "state", handle })).json();
  const advance = (t) => {
    while (app.owner.currentTick() < t) app.owner.step();
  };
  try {
    await open(false);
    assert.equal((await fetch(origin + "/chat", { headers: { Connection: "close" } })).status, 404);
    await close();
    // Resume a pre-hero expedition with the shield lens ready and the first coat in a bag.
    const path = require("node:path");
    const crew = require("./crew.cjs").readCrew(path.join(dir, "crew.json"));
    const oldFile = path.join(dir, "earlier.json");
    const earlier = require("./clock.cjs").openVoyage(crew.names, oldFile, undefined, crew);
    while (earlier.currentTick() < 4100) earlier.step();
    earlier.checkpoint();
    fs.renameSync(oldFile, path.join(dir, "voyage.json"));
    await open(true);
    assert.equal((await post({}, "")).status, 403);
    assert.equal((await post({}, app.chat.token, "http://localhost:4320")).status, 403);
    const { accounts } = await state();
    assert.equal(accounts.length, 15);
    const host = accounts.find((a) => a.streamer);
    const fake = { action: "message", handle: "local:0", text: "!lens", nonce: "0".repeat(32) };
    assert.equal((await post(fake)).status, 409);
    assert.equal(app.owner.currentTick(), 4100);
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const page = await browser.newPage({ viewport: { width: 360, height: 680 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const get = (id) => page.locator("#" + id);
    const wait = async (id, text) =>
      page.waitForFunction(
        ([id, text]) =>
          id === "title"
            ? document.getElementById("feed").getAttribute("aria-label") === "Chat as " + text
            : document.getElementById(id).innerText.includes(text),
        [id, text],
        { timeout: 5000 },
      );
    const choose = async (name) => {
      await get("account").selectOption({ label: name });
      await wait("title", name);
    };
    const send = async (text) => {
      await get("text").fill(text);
      await get("text").press("Enter");
      await page.waitForFunction(() => !document.querySelector("#text").disabled);
    };
    const change = async (action, name) => {
      await get(action).click();
      await get("name").fill(name);
      await get("apply").click();
      await wait("title", name);
    };
    const shot = async (name) => {
      assert.equal(page.frames().length, 1);
      assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      await page.screenshot({ path: "orchard/dist/test-chat-" + name + ".png" });
    };
    // Drive the chat interval explicitly to test slow responses in either order.
    await page.addInitScript(() => {
      if (window !== window.top) return;
      const every = window.setInterval;
      window.setInterval = (callback, ms, ...args) => {
        if (ms !== 1000) return every(callback, ms, ...args);
        window.pollChat = callback;
        return 0;
      };
    });
    await page.goto(origin + "/chat#" + app.chat.token);
    await wait("title", host.name);
    assert.equal(await page.locator("a").getAttribute("href"), "/");
    assert.equal(await page.locator("a").getAttribute("target"), "_blank");
    if (process.argv.includes("--recipes")) {
      const savedWorld = () => {
        app.owner.checkpoint();
        const { world } = JSON.parse(
          fs.readFileSync(require("node:path").join(dir, "voyage.json"), "utf8"),
        );
        assert(world);
        return JSON.stringify(world);
      };
      for (const [tick, who, id, expected] of [
        [21548, "dunkmaster3000", 43, "!stock starch"],
        [32400, "xXxKittyKatxXx", 54, "!reel 54 keep 1"],
      ]) {
        advance(tick);
        const before = savedWorld(),
          frame = app.owner.frame();
        await choose(who);
        await send("!item " + id);
        await wait("feed", expected);
        assert.equal(savedWorld(), before);
        assert.equal(app.owner.frame(), frame);
        assert.deepEqual(await (await fetch(origin + "/room")).json(), []);
        await shot("recipe-" + id);
        await choose("pixel_pete");
        assert(!(await get("feed").innerText()).includes(expected));
      }
      assert.deepEqual(errors, []);
      console.log("Private recipes matched both owners without changing the save or frame");
      return;
    }
    const swatches = fs
      .readFileSync("orchard/portrait.js", "utf8")
      .split("];")[0]
      .match(/#[0-9a-f]{6}/g);
    const members = require("./runtime.cjs").unpackWorld(
      app.owner.frame(),
      app.owner.names,
      [],
      true,
    ).crew;
    for (const m of members)
      if (!m.look.dye) assert.equal(app.owner.cloth(m.name), swatches[m.look.face * 4 + 2]);
    await choose("OatmilkOtis");
    await send("!hero");
    await wait("feed", "!hero storm");
    await send("!risk");
    await wait("feed", "!risk guard");
    assert.deepEqual(await (await fetch(origin + "/room")).json(), []);
    await get("host").click();
    await wait("title", host.name);
    await send("Who has a spare coat?");
    await choose("pixel_pete");
    assert.doesNotMatch(await get("feed").innerText(), /!hero storm|!risk guard/);
    await send("!lens");
    await wait("feed", "Only the streamer");
    await shot("refused");
    await send("!help city");
    await wait("feed", "!lens ready");
    await shot("city");
    await send("!bag");
    await wait("feed", "#1 Plated padded coat");
    await send("!item 1");
    await wait("feed", "lightning res");
    await send("I can trade at the next crossing.");
    const feed = await get("feed").innerText();
    assert.match(
      feed,
      /spare coat.*!lens.*Only the streamer.*!bag.*Plated padded coat.*next crossing/s,
    );
    const color = await page
      .locator("#feed p:not(.private) b")
      .last()
      .evaluate((el) => el.style.color);
    assert.equal(
      color,
      await page.evaluate((hex) => {
        const el = document.createElement("b");
        el.style.color = hex;
        return el.style.color;
      }, app.owner.cloth("pixel_pete")),
    );
    await shot("bag");
    assert.doesNotMatch(
      (await page.locator("#feed p:not(.private)").allInnerTexts()).join(""),
      /Plated padded coat|lightning res/,
    );
    await choose("LuckyLuka_");
    await send("!status");
    await wait("feed", "3 carried · 9 banked");
    await shot("status");
    assert.doesNotMatch(
      (await page.locator("#feed p:not(.private)").allInnerTexts()).join(""),
      /!status|3 carried/,
    );
    await choose("tinytoaster");
    assert.doesNotMatch(await get("feed").innerText(), /!status|3 carried/);
    await send("!stock bind");
    await wait("feed", "!rule site copper if stock<2");
    await send("!stock reeds");
    await wait("feed", "before settlement");
    await shot("stock");
    await send("!skills");
    await wait("feed", "!skills hunting");
    await send("!skills engineering");
    await wait("feed", "Next:");
    await shot("skills");
    assert.doesNotMatch(
      (await page.locator("#feed p:not(.private)").allInnerTexts()).join(""),
      /!stock|!skills|Next:|Bindweed|before settlement|stock<2/,
    );
    await get("host").click();
    await wait("title", host.name);
    assert.doesNotMatch(
      await get("feed").innerText(),
      /Only the streamer|Plated padded coat|lightning res|!lens ready|!stock|!skills|Next:|Bindweed|before settlement/,
    );
    await send("!lens");
    await wait("feed", "shield lens");
    await shot("streamer");
    await send("!rule hunt stay if ticks>137");
    await send("!rules hunt");
    await wait("feed", "ticks>137");
    await send("!rule hunt bad");
    await wait("feed", "Choose stay");
    assert.equal(await get("feedback").innerText(), "");
    await shot("correction");
    assert.doesNotMatch(JSON.stringify(await state(accounts[1].handle)), /ticks>137/);
    // Hold a poll containing the streamer's private plan while switching seats.
    const held = Promise.withResolvers();
    const release = Promise.withResolvers();
    const delivered = Promise.withResolvers();
    await page.route(
      "**/chat/api",
      async (route) => {
        const response = await route.fetch();
        held.resolve();
        await release.promise;
        await route.fulfill({ response });
        delivered.resolve();
      },
      { times: 1 },
    );
    const oldPoll = page.evaluate(() => window.pollChat());
    await held.promise;
    await choose("pixel_pete");
    release.resolve();
    await delivered.promise;
    await oldPoll;
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    assert.doesNotMatch(await get("feed").innerText(), /ticks>137/);
    assert.match(await get("feed").getAttribute("aria-label"), /pixel_pete/);
    await get("host").click();
    await wait("title", host.name);
    await change("rename", "Captain");
    await change("join", host.name);
    await wait("status", "Waiting");
    await send("!help");
    await wait("feed", "Decisions");
    await change("rename", "Iris");
    await get("leave").click();
    await wait("status", "Offline");
    const offline = await get("account").inputValue();
    // The previous poll finishes while the new citizen is still loading.
    await page.evaluate(() => {
      const send = window.fetch;
      window.replies = [];
      window.fetch = (...args) =>
        new Promise((resolve) => {
          const response = send(...args);
          window.replies.push(() => resolve(response));
        });
      window.restoreFetch = () => {
        window.fetch = send;
      };
      window.offlinePoll = window.pollChat();
    });
    await get("host").click();
    const label = await get("leave").innerText();
    const pending = await page.evaluate(async () => {
      window.replies[0]();
      await window.offlinePoll;
      window.pollChat();
      window.restoreFetch();
      for (const reply of window.replies.slice(1)) reply();
      return window.replies.length;
    });
    assert.deepEqual({ label, pending }, { label: "Disconnect", pending: 2 });
    await wait("title", "Captain");
    await wait("feed", "ticks>137");
    await get("account").selectOption(offline);
    await wait("title", "Iris");
    await wait("status", "Offline");
    await get("leave").click();
    await wait("status", "Waiting");
    await page.setViewportSize({ width: 390, height: 844 });
    await send("<img src=x onerror=alert(1)>");
    await wait("feed", "<img");
    assert.equal(await page.locator("#feed img").count(), 0);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    await shot("pending");
    const duplicate = { ...fake, handle: host.handle, text: "hi" };
    assert.equal((await post(duplicate)).status, 200);
    assert.equal((await post(duplicate)).status, 409);
    const source = await (
      await fetch(origin + "/view.js", { headers: { Connection: "close" } })
    ).text();
    assert(!source.includes(app.chat.token));
    assert.doesNotMatch(source, /ticks>137|onerror=alert|local:0/);
    assert(!app.owner.frame().includes("ticks>137"));
    const publicLines = async () =>
      (await fetch(origin + "/room", { headers: { Connection: "close" } })).json();
    const lines = await publicLines();
    assert.equal(lines.length, 4);
    assert(lines.some((line) => line.text === "!lens"));
    assert.doesNotMatch(
      JSON.stringify(lines),
      /ticks>137|local:|!status|3 carried|!help|!bag|!stock|!skills|Next:|Bindweed|!rule|Only the streamer|Plated|session|handle/,
    );
    assert(!JSON.stringify(lines).includes(app.chat.token));
    const screen = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    screen.on("pageerror", (e) => errors.push(e.message));
    await screen.goto(origin);
    await screen.waitForSelector("#on-air p");
    assert.equal(await screen.locator("#on-air img").count(), 0);
    assert.match(await screen.locator("#on-air").innerText(), /onerror=alert/);
    await get("host").click();
    await wait("title", "Captain");
    await send("!where");
    await send("On my way back");
    await choose("pixel_pete");
    await send("Watch the shield");
    await send("!where");
    await screen.waitForFunction(() =>
      document.querySelector("#on-air p:last-child")?.innerText.includes("pixel_pete !where"),
    );
    for (const width of [1280, 1920]) {
      await screen.setViewportSize({ width, height: (width * 9) / 16 });
      assert.equal(await screen.locator("#on-air p").count(), 4);
      assert.equal(
        await screen
          .locator("#on-air strong")
          .last()
          .evaluate((el) => el.style.getPropertyValue("--cloth")),
        app.owner.cloth("pixel_pete"),
      );
      await screen.screenshot({ path: "orchard/dist/public-room-" + width + ".png" });
    }
    advance(4168);
    await screen.waitForFunction(() => {
      const line = document.querySelector("#on-air p");
      return (
        line &&
        Number.parseFloat(getComputedStyle(line).opacity) < 0.9 &&
        Number.parseFloat(getComputedStyle(line).opacity) > 0
      );
    });
    advance(4181);
    await screen.waitForFunction(() => document.querySelector("#on-air")?.childElementCount === 0);
    assert.deepEqual(await publicLines(), []);
    await screen.close();
    await page.close();
    await close();
    await open(true);
    const resumed = (await state()).accounts;
    assert.equal(resumed.find((a) => a.streamer).name, "Captain");
    assert.equal(resumed.at(-1).name, "Iris");
    assert.equal(resumed.at(-1).session, 2);
    advance(5001);
    const trade = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await trade.goto(origin + "/chat#" + app.chat.token);
    await trade.waitForSelector("#account option", { state: "attached" });
    await trade.fill("#text", "Who needs a spare piece?");
    await trade.press("#text", "Enter");
    await trade.waitForFunction(() =>
      document.querySelector("#feed").textContent.includes("spare piece"),
    );
    for (const [name, order] of [
      ["pixel_pete", "!give 1 xXxKittyKatxXx"],
      ["xXxKittyKatxXx", "!accept 1"],
    ]) {
      await trade.selectOption("#account", { label: name });
      await trade.waitForFunction(
        (name) => document.querySelector("#feed").getAttribute("aria-label") === "Chat as " + name,
        name,
      );
      await trade.fill("#text", order);
      await trade.press("#text", "Enter");
      await trade.waitForFunction(
        () => document.querySelector("#feed").textContent.includes("Order accepted"),
        undefined,
        { timeout: 4000 },
      );
    }
    await trade.screenshot({ path: "orchard/dist/test-chat-trade.png" });
    const receiver = require("./runtime.cjs")
      .unpackWorld(app.owner.frame(), app.owner.names, app.owner.arrivals(), true)
      .crew.find((m) => m.name === "xXxKittyKatxXx");
    assert(receiver.loot.some((item) => item.id === 1));
    advance(6500);
    assert.equal((await state()).accounts.at(-1).pending, false);
    await trade.close();
    for (let i = (await state()).accounts.length; i < 100; i++)
      assert(app.owner.join("local:" + i, "Guest" + i));
    assert(app.owner.connection("local:99", 1, false));
    assert(app.owner.join("local:100", "Robin"));
    assert(app.owner.connection("local:99", 2, true));
    await close();
    await open(true);
    const full = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await full.goto(origin + "/chat#" + app.chat.token);
    await full.waitForSelector("#account option", { state: "attached" });
    await full.selectOption("#account", { label: "Guest99 · no seat" });
    await full.waitForFunction(() => document.querySelector("#status").textContent === "Crew full");
    assert.equal(await full.innerText("#count"), "100 / 100");
    await full.screenshot({ path: "orchard/dist/test-chat-full.png" });
    advance(11000);
    const seats = (await state()).accounts;
    const robin = seats.find((a) => a.name === "Robin");
    const guest = seats.find((a) => a.name === "Guest99");
    assert.equal(robin.pending, false);
    assert.equal(guest.standby, true);
    const reply = await post({
      action: "message",
      handle: robin.handle,
      session: robin.session,
      nonce: "a".repeat(32),
      text: "!rule hunt stay if ticks>139",
    });
    assert.equal(reply.status, 200);
    assert.match(JSON.stringify((await state(robin.handle)).feed), /ticks>139/);
    assert.doesNotMatch(JSON.stringify((await state(guest.handle)).feed), /ticks>139/);
    assert.deepEqual(errors, []);
    console.log("Test chat: isolation, rename, admission, lens, trade and restart passed");
  } finally {
    await browser?.close();
    if (app) await close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
check();
