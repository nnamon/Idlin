// Capture through mantle-view.cjs --stash.
const { names } = require("./crew.cjs").readCrew();
const loot = require("./loot.ts");
module.exports = (run, r) => {
  const trip = run(names, "pixel_pete");
  trip.shot(31982, "reserve-bag", 1, /Bag 6\/6 · Stash 0\/12/);
  trip.order("stash 1");
  trip.shot(31983, "reserve-stash", 1, /Bag 5\/6 · Stash 1\/12/);
  trip.restart();
  trip.shot(34450, "reserve-drop", 64, /carried/i);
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

module.exports.controls = async (browser, folder, r, temper = false) => {
  const path = require("node:path");
  const t = r.valley(names, true);
  t.voyage = true;
  while (t.tick < 31982) r.stepVoyage(t);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route("http://orchard.test/**", (route) =>
    route.fulfill({ path: path.join(folder, "orchard", new URL(route.request().url()).pathname) }),
  );
  await page.addInitScript(
    (save) => localStorage.setItem("idlin.orchard.voyage.v1", save),
    r.packWorld(t),
  );
  await page.goto("http://orchard.test/index.html?voyage");
  await page.waitForFunction(() => window.built);
  await page.evaluate(() => {
    selected = town.crew.find((m) => m.name === "pixel_pete");
    draw();
    toggleOrders(true);
    orders.querySelector('[aria-label="Inspect loot"]').click();
    for (
      let i = 0;
      i < selected.loot.length && !orders.querySelector("small").textContent.startsWith("#1 ");
      i++
    )
      orders.querySelector('[aria-label="Next item"]').click();
  });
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
