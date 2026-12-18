const assert = require("node:assert/strict");
// Capture through mantle-view.cjs --stash.
const { names } = require("./crew.cjs").readCrew();
const loot = require("./loot.ts");
module.exports = (run, r) => {
  const trip = run(names, "pixel_pete");
  trip.shot(31982, "reserve-bag", 1, /Bag 6\/6 · Stash 0\/12/);
  trip.order("stash 1");
  trip.shot(31983, "reserve-stash", 1, /Bag 5\/6 · Stash 1\/12/);
  trip.restart();
  trip.shot(34475, "reserve-drop", 64, /carried/i);
  trip.shot(34944, "reserve-bank", 64, /Bag 6\/6 · Stash 1\/12/);
  trip.refuse("pixel_pete", "take 1");
  trip.order("stash 3");
  trip.order("take 1");
  trip.shot(34945, "reserve-take", 1, /stored/i);
  const t = trip.state(),
    p = t.crew[10];
  while (loot.stashed(p.loot) < loot.stashCapacity) {
    const item = p.loot.find((i) => i.item.level && i.state === "stored");
    if (!r.issueOrder(t, p.name, "stash " + item.id)) throw Error("Cannot fill stash");
    loot.drop(t, p);
    loot.bank(p);
  }
  const full = run(names, p.name, r.packWorld(t));
  full.shot(34946, "reserve-full", 1, /Bag 6\/6 · Stash 12\/12/);
  full.shot(34947, "reserve-new", p.loot.at(-1).id, /Bag 6\/6 · Stash 12\/12/);
};

module.exports.controls = async (
  browser,
  folder,
  r,
  temper = false,
  reforge = false,
  hoist = false,
) => {
  const path = require("node:path");
  const t =
    hoist === "bind"
      ? require("./legacy-herd.cjs")(r, names, 32400, "briar")
      : r.valley(names, true);
  t.voyage = true;
  const starch = hoist === "starch";
  if (starch) {
    while (t.tick < 2285) r.stepVoyage(t);
    r.fieldCommand(t.expedition, "tinytoaster", "mill", t);
  }
  const reel = hoist === "reel";
  const fletch = hoist === "fletch";
  if (fletch) for (const m of t.crew) r.programs.edit(m, "else style bow");
  const bind = hoist === "bind";
  if (reforge) {
    const pete = t.crew.find((m) => m.name === "pixel_pete");
    r.programs.edit(pete, "else site copper");
    r.programs.edit(pete, "else bench bank");
  }
  while (t.tick < (fletch ? 32200 : bind || reel ? 32400 : hoist ? 21548 : reforge ? 6550 : 31982))
    r.stepVoyage(t);
  if (bind) {
    assert(r.issueOrder(t, "dunkmaster3000", "give 48 xXxKittyKatxXx"));
    assert(r.issueOrder(t, "xXxKittyKatxXx", "accept 48"));
  }
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  // Keep the selected recipe at the saved tick while Playwright clicks it.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("http://orchard.test/**", (route) =>
    route.fulfill({ path: path.join(folder, "orchard", new URL(route.request().url()).pathname) }),
  );
  await page.addInitScript(
    (save) => localStorage.setItem("idlin.orchard.voyage.v1", save),
    r.packWorld(t),
  );
  await page.goto("http://orchard.test/index.html?voyage");
  await page.waitForFunction(() => window.built);
  await page.evaluate((hoist) => {
    selected = town.crew.find(
      (m) =>
        m.name ===
        (hoist === "fletch"
          ? "joshyboy88"
          : hoist === "bind" || hoist === "reel"
            ? "xXxKittyKatxXx"
            : hoist
              ? "dunkmaster3000"
              : "pixel_pete"),
    );
    draw();
    toggleOrders(true);
    orders.querySelector('[aria-label="Inspect loot"]').click();
    for (
      let i = 0;
      i < selected.loot.length &&
      !orders
        .querySelector("small")
        .textContent.startsWith(
          hoist === "reel"
            ? "#54 "
            : hoist === "bind"
              ? "#48 "
              : hoist === "fletch"
                ? "#53 "
                : hoist
                  ? "#43 "
                  : "#1 ",
        );
      i++
    )
      orders.querySelector('[aria-label="Next item"]').click();
  }, hoist);
  if (starch) {
    await page.locator(".starch summary").click({ timeout: 3000 });
    await page.locator(".starch button").last().click({ timeout: 3000 });
    if (!(await page.evaluate(() => town.stores.Flour === 12 && selected.stash === 4)))
      throw Error("Early starch charge");
    await page.locator("#orders").screenshot({ path: "orchard/dist/starch-confirm.png" });
    await page
      .getByRole("button", { name: "Spend 3 glass + 8 Flour + 2 Wool?", exact: true })
      .click({ timeout: 3000 });
    await page.waitForFunction(
      () =>
        selected.loot.find((p) => p.id === 43).item.unique === "buckram" &&
        town.stores.Flour === 4 &&
        town.stores.Wool === 12 &&
        selected.stash === 1,
      null,
      { timeout: 3000 },
    );
    await page.close();
    return;
  }
  if (hoist) {
    await page.locator(".hoist summary").click({ timeout: 3000 });
    await page
      .locator(".hoist button")
      .nth(fletch ? 1 : 0)
      .click({ timeout: 3000 });
    if (fletch) {
      if (
        !(await page.evaluate(
          () => town.stores.Flax === 54 && town.stores.Salt === 72 && selected.stash === 7,
        ))
      )
        throw Error("Early fletching charge");
      await page.locator("#orders").screenshot({ path: "orchard/dist/fletch-confirm.png" });
      await page
        .getByRole("button", { name: "Spend 3 glass + 4 Flax + 6 Salt?", exact: true })
        .click({ timeout: 3000 });
      await page.waitForFunction(
        () =>
          selected.loot.find((p) => p.id === 53).item.unique === "kestrel" &&
          town.stores.Flax === 50 &&
          town.stores.Salt === 66 &&
          selected.stash === 4,
        null,
        { timeout: 3000 },
      );
      await page.close();
      return;
    }
    if (reel) {
      if (
        !(await page.evaluate(
          () => town.stores.Tin === 24 && town.stores.Flax === 39 && selected.stash === 9,
        ))
      )
        throw Error("Early tool charge");
      await page.locator("#orders").screenshot({ path: "orchard/dist/reel-confirm.png" });
      await page
        .getByRole("button", { name: "Spend 3 glass + 4 Tin + 6 Flax?", exact: true })
        .click({ timeout: 3000 });
      await page.waitForFunction(
        () =>
          selected.loot.find((p) => p.id === 54).item.unique === "reel" &&
          town.stores.Tin === 20 &&
          town.stores.Flax === 33 &&
          selected.stash === 6,
        null,
        { timeout: 3000 },
      );
      await page.close();
      return;
    }
    if (bind) {
      if (
        !(await page.evaluate(
          () => town.stores.Reeds === 72 && town.stores.Copper === 126 && selected.stash === 4,
        ))
      )
        throw Error("Early binding charge");
      await page.locator("#orders").screenshot({ path: "orchard/dist/bind-confirm.png" });
      await page
        .getByRole("button", { name: "Spend 3 glass + 4 Reeds + 2 Copper?", exact: true })
        .click({ timeout: 3000 });
      await page.waitForFunction(
        () =>
          selected.loot.find((p) => p.id === 48).item.unique === "bindweed" &&
          town.stores.Reeds === 68 &&
          town.stores.Copper === 124 &&
          selected.stash === 1,
        null,
        { timeout: 3000 },
      );
      await page.close();
      return;
    }
    if (!(await page.evaluate(() => town.stores.Hemp === 16 && selected.stash === 4)))
      throw Error("Early charge");
    await page.locator("#orders").screenshot({ path: "orchard/dist/hoist-confirm.png" });
    await page
      .getByRole("button", { name: "Spend 3 glass + 4 Hemp + 2 Wool?", exact: true })
      .click({ timeout: 3000 });
    await page.waitForFunction(
      () =>
        selected.loot.find((p) => p.id === 43).item.unique === "hoist" &&
        town.stores.Hemp === 12 &&
        town.stores.Wool === 12 &&
        selected.stash === 1,
      null,
      { timeout: 3000 },
    );
    await page.close();
    return;
  }
  if (reforge) {
    await page.locator(".reforge summary").click({ timeout: 4000 });
    if (!(await page.locator(".reforge button").last().isDisabled()))
      throw Error("Missing stock allowed");
    await page.locator(".reforge button").first().click({ timeout: 3000 });
    if (!(await page.evaluate(() => town.stores.Copper === 84 && selected.stash === 4)))
      throw Error("Charged before confirmation");
    await page.locator("#orders").screenshot({ path: "orchard/dist/reforge-confirm.png" });
    await page
      .getByRole("button", { name: "Spend 1 glass + 2 Copper?", exact: true })
      .click({ timeout: 3000 });
    await page.waitForFunction(
      () =>
        selected.loot.find((p) => p.id === 1).item.lines[0].line === "fire_res" &&
        town.stores.Copper === 82 &&
        selected.stash === 3,
      null,
      { timeout: 3000 },
    );
    await page.close();
    return;
  }
  if (temper) {
    await page.locator(".temper summary").click();
    const line = page.locator(".temper button").first();
    await line.click();
    await page.locator("#orders").screenshot({ path: "orchard/dist/temper-confirm.png" });
    await page
      .getByRole("button", { name: "Spend 1 glass?", exact: true })
      .click({ timeout: 3000 });
    await page.waitForFunction(
      () => selected.loot.find((p) => p.id === 1).item.lines[0].value === 7,
      null,
      { timeout: 3000 },
    );
    await page.close();
    return;
  }
  for (const [button, state] of [
    ["Stash", "stashed"],
    ["Take", "stored"],
  ]) {
    await page.locator("#orders").screenshot({ path: "orchard/dist/stash-" + button + ".png" });
    await page.getByRole("button", { name: button, exact: true }).click({ timeout: 3000 });
    await page.waitForFunction(
      (expected) => selected.loot.find((p) => p.id === 1).state === expected,
      state,
      { timeout: 3000 },
    );
  }
  await page.close();
};
