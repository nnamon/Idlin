const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { once } = require("node:events");

const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

async function compare(browser, folder) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const { names } = load("crew").readCrew();
  const file = path.join(folder, "trip.json");
  const open = () => load("clock").openVoyage(names, file);
  let owner = open();
  let clock = 1;
  const advance = (to) => {
    while (clock < to) {
      owner.step();
      clock++;
    }
  };
  advance(2284);
  const roster = [...names].sort();
  const command = (i, text) => assert.ok(owner.chat(roster[i], "!" + text), text);

  for (let i = 0; i < roster.length; i++) command(i, "recall");
  for (const text of ["sword", "gather Opal", "push"]) command(0, text);
  for (const text of ["bow", "gather River glass", "push"]) command(1, text);
  advance(3583);
  const initial = owner.snapshot();
  owner.stop();
  owner = open();
  assert.equal(owner.snapshot(), initial);
  const legacy = load("runtime").unpackWorld(fs.readFileSync(file, "utf8"), names);
  legacy.crew[0].skill = 8;
  for (const scout of legacy.expedition.crew) {
    scout.earnedSkill = 0;
    delete scout.pendingHunting;
  }
  // The current checkpoint writer drops the retired earnedSkill field.
  const bytes = load("runtime").packGraph(legacy);
  const oldFile = path.join(folder, "legacy.json");
  fs.writeFileSync(oldFile, bytes);
  const restored = load("clock").openVoyage(names, oldFile);
  const frame = restored.snapshot();
  restored.stop();
  // Compare browser storage with the owner's checkpoint. The broadcast
  // frame uses a different encoding and omits private rules.
  const migrated = fs.readFileSync(oldFile, "utf8");
  const again = load("clock").openVoyage(names, oldFile);
  assert.equal(again.snapshot(), frame);
  again.stop();
  assert.equal(fs.readFileSync(oldFile, "utf8"), migrated);
  const local = await browser.newPage({ reducedMotion: "reduce" });
  await local.route("**/*", (route) =>
    route.fulfill({
      path: path.join(folder, "orchard", new URL(route.request().url()).pathname),
    }),
  );
  await local.addInitScript((data) => {
    if (!localStorage.getItem("idlin.orchard.voyage.v1"))
      localStorage.setItem("idlin.orchard.voyage.v1", data);
  }, bytes);
  await local.goto("http://orchard.test/index.html?voyage");
  await local.waitForFunction(() => window.built);
  assert.equal(
    await local.evaluate(() => {
      if (!get("save-status").hidden || progression.damage(town.crew[0]) !== 2)
        throw Error("Legacy browser save failed");
      local.checkpoint();
      return localStorage.getItem(saveKey);
    }),
    migrated,
  );
  await local.close();

  const errors = [];
  const display = load("broadcast").broadcast(owner, true, (e) => errors.push(e.message));
  try {
    await once(display.server, "listening");
    const pages = await Promise.all(
      [false, true].map(async (replay) => {
        const page = await browser.newPage({
          viewport: { width: 1920, height: 1080 },
          reducedMotion: "reduce",
        });
        page.on("pageerror", (e) => errors.push(e.message));
        if (replay) {
          await page.route("**/*", (route) => {
            const url = new URL(route.request().url());
            return url.origin === "http://orchard.test"
              ? route.fulfill({ path: path.join(folder, "orchard", url.pathname) })
              : route.abort();
          });
          await page.addInitScript(
            (data) => {
              window.orchardStream = data;
            },
            { initial, names, arrivals: [] },
          );
        }
        await page.goto(
          replay ? "http://orchard.test/index.html?voyage" : "http://127.0.0.1:4320/",
        );
        await page.waitForFunction(() => window.built && visible.length === 15);

        return page;
      }),
    );
    const [live, replay] = pages;
    for (const [at, stage] of [
      [3584, "carried"],
      [3585, "pending"],
      [3586, "field-death"],
      [4936, "kit"],
      [4937, "skills"],
      [4938, "loot"],
      [4939, "death"],
    ]) {
      advance(at);
      assert.ok(await replay.evaluate((s) => stream.receive(s), owner.snapshot()));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, at);
      const unchanged = owner.snapshot();
      for (const page of pages) {
        await page.evaluate((stage) => {
          if (!orders.hidden) toggleOrders(true);
          selected =
            stage === "loot"
              ? town.crew.find((m) => m.loot?.length)
              : (town.expedition ?? town).crew[stage.endsWith("death") ? 1 : 0];
          draw();
          toggleOrders(true);
        }, stage);
        if (stage === "skills") await page.getByRole("button", { name: "Show skills" }).click();
      }
      for (const width of [1920, 1280]) {
        const results = [];
        for (const page of pages) {
          await page.setViewportSize({ width, height: (width * 9) / 16 });
          results.push(
            await page.evaluate(() => {
              draw();
              const header = orders.querySelector("header");
              const b = orders.getBoundingClientRect();
              const follow = get("follow").getBoundingClientRect();
              if (
                b.top < 0 ||
                b.left < 0 ||
                b.right > innerWidth ||
                b.bottom > innerHeight ||
                header.scrollWidth > header.clientWidth + 1 ||
                (b.right > follow.left &&
                  b.bottom > follow.top &&
                  b.left < follow.right &&
                  b.top < follow.bottom)
              )
                throw Error("Inventory bounds");
              const trades = orders.querySelector(".trades");
              if (trades) {
                const section = orders.querySelector("section");
                if (
                  section.scrollHeight > section.clientHeight + 1 ||
                  trades.getBoundingClientRect().bottom > section.getBoundingClientRect().bottom + 1
                )
                  throw Error("Skills overflow");
              }
              const text =
                document.body.innerText +
                Array.from(document.querySelectorAll("[title]"), (el) =>
                  el.getAttribute("title"),
                ).join(" ");
              if (/Skill \d|\+\d+ skill|private:|~\d+/.test(text))
                throw Error("Private or retired label");
              return {
                haul: get("haul").innerText,
                saved: selected.saved,
                header: header.innerText,
                titles: Array.from(orders.querySelectorAll("[title]"), (el) => el.title),
                deathTitle: header.querySelector("span")?.title,
                deathLabel: header.querySelector("span")?.getAttribute("aria-label"),
                trades: orders.querySelector(".trades")?.innerText,
                buttons: orders.querySelectorAll("button").length,
              };
            }),
          );
        }
        assert.deepEqual(results[0], results[1]);
        const { haul, header, trades, buttons } = results[0];
        if (at < 4935) assert.equal(buttons, 0);
        if (stage === "carried") assert.doesNotMatch(haul + header, /XP/);
        if (stage === "pending") {
          assert.equal(results[0].saved, 15);
          assert.equal(haul, "Opal");
          assert.match(header, /\+1200 Hunting XP/);
        }
        if (stage === "loot") {
          assert.match(header, /Skills/);
          assert.match(header, /Loot 2/);
        }
        if (stage === "field-death") {
          assert.match(header, /1 death/);
          assert.equal(results[0].deathTitle, "Deaths: 1");
          assert.equal(results[0].deathLabel, "Deaths: 1");
        }
        if (stage === "death") {
          assert.match(header, /Skills/);
          assert.match(header, /1 death/);
          assert.doesNotMatch(header, / · /);
        }
        if (stage === "kit") assert.match(header, /Skills/);
        if (stage === "skills") {
          assert.match(header, /Kit/);
          assert.match(trades, /Hunting 10\s+1200 \/ 1358 XP\s+\+1 hunt damage/);
        }
        assert.equal(owner.snapshot(), unchanged);
        console.log(stage, width, header);
        assert.ok(await live.locator("#save-status").isHidden());
        await live.screenshot({
          path: "orchard/dist/trade-" + stage + "-" + width + ".jpg",
          quality: 95,
        });
      }
    }
    await Promise.all(pages.map((page) => page.close()));
    assert.deepEqual(errors, []);
  } finally {
    const closed = once(display.server, "close");
    display.close();
    await closed;
    owner.stop();
  }
}
async function run() {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "trade-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const folder = path.join(dir, "Idlin");
    portable(folder);
    await compare(browser, folder);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
