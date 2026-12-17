const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("../tools/capture/node_modules/playwright");

async function inspectHunt(page) {
  const advance = async (tick, name) =>
    page.evaluate(
      ({ tick, name }) => {
        while (town.tick < tick) stepTown(town);
        selected = town.crew.find((member) => member.name === name);
        draw();
      },
      { tick, name },
    );
  const panel = page.locator("#orders");
  const card = page.locator("#haul");
  await advance(805, "SirNapsAlot");
  assert.ok(await panel.isHidden());
  assert.ok(await card.isVisible());
  assert.match(await card.innerText(), /First kill/);
  await page.keyboard.press("i");
  assert.match(await panel.innerText(), /Silver heron feather/);
  await page.keyboard.press("Escape");
  await advance(805, "SirNapsAlot");
  assert.ok(await panel.isHidden());
  await page.keyboard.press("i");
  await advance(805, "moss_and_mud");
  assert.ok(await panel.isHidden());
  assert.equal(await page.locator("#activity").innerText(), "Fighting");
  const recalled = await page.evaluate(() => {
    const copy = unpackWorld(packWorld(town), viewers);
    if (!issueOrder(copy, selected.name, "home")) return false;
    stepTown(copy);
    return copy.crew[selected.index].action;
  });
  assert.equal(recalled, "return:recall");
  await page.keyboard.press("o");
  await panel.getByText("Inventory", { exact: false }).click({ timeout: 2000 });
  assert.match(await panel.innerText(), /Silver heron feather/);
  await advance(996, "moss_and_mud");
  assert.match(await panel.innerText(), /Red heron feather/);
  assert.equal(await card.innerText(), "Heron cleared");
  await advance(1100, "moss_and_mud");
  assert.doesNotMatch(await panel.innerText(), /feather/);
  assert.notEqual(await card.textContent(), "Heron cleared");
  await advance(8241, "pixel_pete");
  assert.ok(await panel.isHidden());
  assert.equal(await page.locator("#activity").innerText(), "Preparing");
  await page.screenshot({ path: "orchard/dist/following.jpg", quality: 94 });
  await advance(8243, "pixel_pete");
  assert.equal(await page.locator("#activity").innerText(), "Returning");
  await page.keyboard.press("i");
  const group = (title) => panel.locator("dl").filter({ hasText: title }).innerText();
  assert.match(await group("Carried"), /Red heron feather/);
  for (const [width, height] of [
    [1920, 950],
    [1280, 720],
    [1600, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const bounds = await panel.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const rows = [...element.querySelectorAll("dd")];
      const inside = rows.every((row) => {
        const rect = row.getBoundingClientRect();
        return (
          rect.height > 0 &&
          rect.top >= box.top &&
          rect.bottom <= box.bottom &&
          rect.right <= box.right
        );
      });
      return { inside, height: box.height, left: box.left, bottom: box.bottom };
    });
    assert.ok(
      bounds.inside &&
        bounds.height <= 205 &&
        bounds.left > width * 0.73 &&
        bounds.bottom <= height,
      JSON.stringify(bounds),
    );
  }
  await page.screenshot({ path: "orchard/dist/inventory.jpg", quality: 94 });
  const state = await page.evaluate(() => packWorld(town));
  await panel.getByRole("button", { name: "Show skills" }).click();
  const levels = await panel.innerText();
  assert.match(levels, /Hunting \d+/);
  assert.match(levels, /Engineering \d+/);
  assert.match(levels, /Hauling \d+/);
  await panel.screenshot({ path: "orchard/dist/skills.png" });
  await panel.getByRole("button", { name: "Show equipment" }).click();
  assert.ok(state === (await page.evaluate(() => packWorld(town))));
  await advance(8362, "pixel_pete");
  assert.doesNotMatch(await group("Carried"), /feather/);
  assert.match(await group("Equipped"), /Red heron feather/);
  await page.keyboard.press("Escape");
  assert.ok(await panel.isHidden());
}

async function inspectFinder(page) {
  const press = (key) => page.keyboard.press(key);
  const advance = (tick) =>
    page.evaluate((target) => {
      while (town.tick < target) stepTown(town);
      draw();
    }, tick);
  const save = () => page.evaluate(() => packWorld(town));
  const shot = (name) =>
    page.screenshot({ path: "orchard/dist/find-" + name + ".jpg", quality: 95 });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await advance(750);
  const before = await save();
  await shot("landing");
  await press("/");
  await page.keyboard.type("ifoh ");
  assert.equal(await page.locator("#query").inputValue(), "ifoh ");
  assert.equal(await page.locator("#matches").innerText(), "No matches");
  await page.locator("#query").fill("PiX");
  await shot("search");
  await press("Enter");
  assert.equal(await page.locator("#current-name").innerText(), "pixel_pete");
  assert.equal(await page.locator("#danger").innerText(), "Incoming");
  assert.equal(await save(), before);
  await shot("incoming");
  await advance(759);
  assert.equal(await page.locator("#danger").innerText(), "Staggered");
  await shot("stagger");
  await advance(805);
  assert.notEqual(await page.locator("#danger").innerText(), "Staggered");
  await advance(3262);
  await page.locator("#find").click();
  await press("ArrowDown");
  await press("ArrowUp");
  await press("Escape");
  assert.equal(await page.locator("#current-name").innerText(), "pixel_pete");
  await press("/");
  await page.locator("#query").fill("Luka");
  await page.getByRole("option", { name: "LuckyLuka_" }).click();
  assert.equal(await page.locator("#current-name").innerText(), "LuckyLuka_");
  await shot("winter");
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: (width * 9) / 16 });
    await press("/");
    assert.ok(
      await page.evaluate(() =>
        ["finder", "follow"].every((id) => {
          const r = get(id).getBoundingClientRect();
          return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
        }),
      ),
    );
    await press("Escape");
  }
}

async function smoke(browser, finder = false) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error(error.message);
  });
  page.on("requestfailed", (request) => errors.push(request.url()));
  const entry = process.argv[2] ?? path.join(__dirname, "index.html");
  await page.goto(`${pathToFileURL(entry).href}?route=lock`);
  await page.waitForFunction(() => window.built);
  const snapshot = () =>
    page.evaluate(() => [town.tick, town.crew.length, visible.length, canvas.width]);
  assert.deepEqual(await snapshot(), [1, 15, 15, 1600]);
  if (finder) {
    await inspectFinder(page);
    assert.deepEqual(errors, []);
    await page.close();
    return;
  }
  await page.keyboard.press("f");
  assert.equal(
    await page.locator("#name").textContent(),
    await page.evaluate(() => town.crew[0].name),
  );
  assert.ok(await page.locator("#follow").isVisible());
  assert.ok(await page.evaluate(() => outfits.get(selected).fine));
  assert.ok(
    await page.evaluate(() => get("likeness").dataset.appearance.startsWith(`${selected.name}:`)),
  );
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#follow").isHidden());
  assert.ok(await page.evaluate(() => town.crew.every((member) => !outfits.get(member).fine)));
  await page.keyboard.press("Space");
  await page.waitForFunction(() => town.tick >= 4, null, { timeout: 3000 });
  await page.keyboard.press("Space");
  for (const target of [610, 2471, 3262]) {
    if (target === 3262) {
      const steps = await page.evaluate(() => {
        while (town.tick < 2919) stepTown(town);
        const lastOff = town.crew.find((member) => member.transfer.at > 0);
        const foot = (milliseconds) => {
          elapsed = milliseconds;
          draw();
          const unit = visible.find((entry) => entry.member === lastOff);
          return [unit.left, unit.base];
        };
        const before = foot(100);
        stepTown(town);
        const start = foot(0);
        const middle = foot(50);
        const end = foot(100);
        stepTown(town);
        return [
          distance(before, start),
          distance(start, middle),
          distance(middle, end),
          distance(end, foot(0)),
        ];
      });
      assert.ok(steps[0] < 0.01 && steps[3] < 0.01, `Gangway discontinuity: ${steps}`);
      assert.ok(steps[1] > 0 && Math.abs(steps[1] - steps[2]) < 0.01);
    }
    await page.evaluate((tick) => {
      while (town.tick < tick) stepTown(town);
      elapsed = 50;
      draw();
    }, target);
    assert.deepEqual(await snapshot(), [target, 15, 15, 1600]);
    await page.screenshot({ path: `orchard/dist/${target}.jpg`, quality: 88 });
  }
  await page.keyboard.press("f");
  await page.locator("#cameo").click({ timeout: 2000 });
  assert.equal(
    await page
      .locator("#orders button")
      .filter({ hasText: /river glass|for the tow/ })
      .count(),
    0,
  );
  assert.ok(
    await page.evaluate(() => {
      const menu = document.getElementById("orders").getBoundingClientRect();
      const label = document.getElementById("name").getBoundingClientRect();
      return (
        menu.right < label.left ||
        menu.left > label.right ||
        menu.bottom < label.top ||
        menu.top > label.bottom
      );
    }),
  );
  assert.ok(
    await page.evaluate(() => {
      const menu = document.getElementById("orders").getBoundingClientRect();
      const frame = canvas.getBoundingClientRect();
      return menu.left >= frame.left && menu.right < frame.left + frame.width * 0.49;
    }),
    "Orders should leave the crossing and ferry clear",
  );
  await page.screenshot({ path: "orchard/dist/orders.jpg", quality: 90 });
  const kit = page.locator("#orders button").filter({ hasText: /Fit .* first/ });
  const before = await page.evaluate(() => selected.bootsFirst);
  await kit.click({ timeout: 2000 });
  assert.equal(await page.evaluate(() => selected.bootsFirst), !before);
  await page.keyboard.press("b");
  assert.equal(await page.evaluate(() => selected.bootsFirst), before);
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#orders").isHidden());
  assert.ok(await page.locator("#follow").isVisible());
  await page.keyboard.press("b");
  assert.ok(
    await page.evaluate(() => {
      const previous = packWorld(town);
      const other = town.crew.find((member) => member.role < 5);
      return (
        !issueOrder(town, "missing", "kit") &&
        !issueOrder(town, other.name, "home") &&
        !issueOrder(town, selected.name, "unknown") &&
        previous === packWorld(town)
      );
    }),
  );
  const saved = await page.evaluate(() => packWorld(town));
  assert.ok(await page.evaluate((text) => localStorage.getItem(saveKey) === text, saved));
  await page.reload();
  await page.waitForFunction(() => window.built);
  assert.deepEqual(await snapshot(), [3262, 15, 15, 1600]);
  assert.ok(await page.evaluate((text) => packWorld(town) === text, saved));
  assert.ok(
    await page.evaluate(() => {
      const control = valley(viewers, true, true);
      while (control.tick < 3262) stepTown(control);
      const member = control.crew[0];
      member.bootsFirst = !member.bootsFirst;
      control.notice = town.notice.slice();
      while (control.tick < 4300) stepTown(control);
      while (town.tick < 4300) stepTown(town);
      return packWorld(town) === packWorld(control);
    }),
  );
  await page.reload();
  await page.waitForFunction(() => window.built);
  assert.deepEqual(await snapshot(), [4300, 15, 15, 1600]);
  await page.evaluate(() => localStorage.setItem(saveKey, "damaged"));
  await page.reload();
  await page.waitForFunction(() => window.built);
  assert.ok(await page.locator("#save-status").isVisible());
  await page.keyboard.press("f");
  await page.keyboard.press("b");
  assert.equal(await page.evaluate(() => localStorage.getItem(saveKey)), "damaged");
  await page.screenshot({ path: "orchard/dist/session.jpg", quality: 88 });
  await page.evaluate(() => localStorage.removeItem(saveKey));
  await page.reload();
  await page.waitForFunction(() => window.built);
  await inspectHunt(page);
  await page.evaluate(() => {
    town = valley(viewers, true, true);
    while (town.tick < 799) stepTown(town);
    selected = town.crew.find((m) => m.name === "SirNapsAlot");
    draw();
  });
  await page.keyboard.press("1");
  assert.equal(await page.evaluate(() => selected.huntPlan), "pair");
  await page.keyboard.press("i");
  assert.match(await page.locator("#orders").innerText(), /Stay in pairs · over 15 s left/);
  assert.ok(
    await page.evaluate(() => {
      while (town.tick < 805) stepTown(town);
      draw();
      return selected.fighting;
    }),
  );
  await page.screenshot({ path: "orchard/dist/hunt-pair.jpg", quality: 95 });
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    town = valley(viewers, true, true);
    while (town.tick < 2300) stepTown(town);
    selected = town.crew.find((m) => m.name === "pixel_pete");
    draw();
  });
  await page.keyboard.press("i");
  const equipment = page.locator("#orders");
  await equipment.getByRole("button", { name: "Inspect loot" }).click({ timeout: 3000 });
  const first = equipment.locator("article").first();
  await first.getByRole("button", { name: "Next item" }).click();
  assert.match(await first.innerText(), /#1\s+Magic\s+Coat\s+Lv 1/);
  assert.match(await first.innerText(), /Stored/);
  await first.getByRole("button", { name: "Wear" }).click();
  assert.match(await first.innerText(), /Worn/);
  assert.ok(await page.evaluate(() => selected.loot[0].state === "worn"));
  assert.ok(
    await first.evaluate((row) => {
      const panel = row.parentElement;
      const lines = [...row.querySelectorAll("p")];
      return (
        panel.scrollHeight <= panel.clientHeight &&
        lines.length === 4 &&
        lines[3].textContent === "Bag 2/6 · Stash 0/12" &&
        lines.every(
          (line, i) =>
            line.scrollWidth <= line.clientWidth &&
            (!i || lines[i - 1].getBoundingClientRect().bottom <= line.getBoundingClientRect().top),
        )
      );
    }),
  );
  await equipment.screenshot({ path: "orchard/dist/loot.png" });
  await page.screenshot({ path: "orchard/dist/loot.jpg", quality: 94 });
  await first.getByRole("button", { name: "Store" }).click();
  assert.match(await first.innerText(), /Stored/);
  assert.deepEqual(errors, []);
  console.log("Passed: launch, follow, playback, crossing, both landings and resume");
}

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    await smoke(browser, true);
    await smoke(browser);
  } finally {
    await browser.close();
  }
});
