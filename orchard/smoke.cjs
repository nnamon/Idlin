const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("../tools/capture/node_modules/playwright");

async function smoke(browser) {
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
  await page.goto(pathToFileURL(path.join(__dirname, "index.html")).href);
  await page.waitForFunction(() => window.built, null, { timeout: 5000 });
  const snapshot = () =>
    page.evaluate(() => [town.tick, town.crew.length, visible.length, canvas.width]);
  assert.deepEqual(await snapshot(), [1, 15, 15, 1600]);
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
    await page.evaluate((tick) => {
      while (town.tick < tick) stepTown(town);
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
  await page.waitForFunction(() => window.built, null, { timeout: 5000 });
  assert.deepEqual(await snapshot(), [3262, 15, 15, 1600]);
  assert.ok(await page.evaluate((text) => packWorld(town) === text, saved));
  assert.ok(
    await page.evaluate(() => {
      const control = valley(viewers, true);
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
  await page.waitForFunction(() => window.built, null, { timeout: 5000 });
  assert.deepEqual(await snapshot(), [4300, 15, 15, 1600]);
  await page.evaluate(() => localStorage.setItem(saveKey, "damaged"));
  await page.reload();
  await page.waitForFunction(() => window.built, null, { timeout: 5000 });
  assert.ok(await page.locator("#save-status").isVisible());
  await page.keyboard.press("f");
  await page.keyboard.press("b");
  assert.equal(await page.evaluate(() => localStorage.getItem(saveKey)), "damaged");
  await page.screenshot({ path: "orchard/dist/session.jpg", quality: 88 });
  assert.deepEqual(errors, []);
  console.log("Passed: launch, follow, playback, crossing, both landings and resume");
}

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    await smoke(browser);
  } finally {
    await browser.close();
  }
});
