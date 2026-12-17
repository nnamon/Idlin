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
    await open(true);
    assert.equal((await post({}, "")).status, 403);
    assert.equal((await post({}, app.chat.token, "http://localhost:4320")).status, 403);
    const { accounts } = await state();
    assert.equal(accounts.length, 15);
    const host = accounts.find((a) => a.streamer);
    const fake = { action: "message", handle: "local:0", text: "!lens", nonce: "0".repeat(32) };
    assert.equal((await post(fake)).status, 409);
    advance(4100);
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const get = (id) => page.locator("#" + id);
    const wait = async (id, text) =>
      page.waitForFunction(
        ([id, text]) => document.getElementById(id).innerText.includes(text),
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
      const frame = page.frames().find((f) => f !== page.mainFrame());
      await frame.waitForFunction(() => window.built);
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
    await choose("pixel_pete");
    await send("!lens");
    await wait("inbox", "Only the streamer");
    await shot("refused");
    await send("!bag");
    await wait("inbox", "#1 Plated padded coat");
    await send("!item 1");
    await wait("inbox", "lightning res");
    await shot("bag");
    assert.doesNotMatch(await get("room").innerText(), /Plated padded coat|lightning res/);
    await get("host").click();
    await wait("title", host.name);
    assert.doesNotMatch(
      await get("inbox").innerText(),
      /Only the streamer|Plated padded coat|lightning res/,
    );
    await send("!lens");
    await wait("room", "shield lens");
    await shot("streamer");
    await send("!rule hunt stay if ticks>137");
    await send("!rules hunt");
    await wait("inbox", "ticks>137");
    await send("!rule hunt bad");
    await wait("feedback", "refused");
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
    assert.doesNotMatch(await get("inbox").innerText(), /ticks>137/);
    assert.match(await get("title").innerText(), /pixel_pete/);
    await get("host").click();
    await wait("title", host.name);
    await change("rename", "Captain");
    await change("join", host.name);
    await wait("status", "Waiting");
    await send("!help");
    await wait("inbox", "Decisions");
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
    await wait("inbox", "ticks>137");
    await get("account").selectOption(offline);
    await wait("title", "Iris");
    await wait("status", "Offline");
    await get("leave").click();
    await wait("status", "Waiting");
    await page.setViewportSize({ width: 390, height: 844 });
    await send("<img src=x onerror=alert(1)>");
    await wait("room", "<img");
    assert.equal(await page.locator("#room img").count(), 0);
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
    await trade.frames()[1].waitForFunction(() => window.built);
    await trade.fill("#text", "Who needs a spare piece?");
    await trade.press("#text", "Enter");
    await trade.waitForFunction(() =>
      document.querySelector("#room").textContent.includes("spare piece"),
    );
    for (const [name, order] of [
      ["pixel_pete", "!give 1 xXxKittyKatxXx"],
      ["xXxKittyKatxXx", "!accept 1"],
    ]) {
      await trade.selectOption("#account", { label: name });
      await trade.waitForFunction(
        (name) => document.querySelector("#title").textContent.includes(name),
        name,
      );
      await trade.fill("#text", order);
      await trade.press("#text", "Enter");
      await trade.waitForFunction(
        () => document.querySelector("#inbox").textContent.includes("Order accepted"),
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
    for (let i = (await state()).accounts.length; i < 64; i++)
      assert(app.owner.join("local:" + i, "Guest" + i));
    assert(app.owner.connection("local:63", 1, false));
    assert(app.owner.join("local:64", "Robin"));
    assert(app.owner.connection("local:63", 2, true));
    await close();
    await open(true);
    const full = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await full.goto(origin + "/chat#" + app.chat.token);
    await full.waitForSelector("#account option", { state: "attached" });
    await full.selectOption("#account", { label: "Guest63 · no seat" });
    await full.waitForFunction(() => document.querySelector("#status").textContent === "Crew full");
    assert.equal(await full.innerText("#count"), "64 / 64");
    await full.frames()[1].waitForFunction(() => window.built);
    await full.screenshot({ path: "orchard/dist/test-chat-full.png" });
    assert.deepEqual(errors, []);
    console.log("Test chat: isolation, rename, admission, lens, trade and restart passed");
  } finally {
    await browser?.close();
    if (app) await close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
check();
