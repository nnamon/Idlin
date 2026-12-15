const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://orchard.test") return route.abort();
      return route.fulfill({ path: path.join(__dirname, url.pathname) });
    });
    await page.goto("http://orchard.test/baseline.html");
    assert.equal(await page.locator(".clips img").count(), 85);
    assert.equal(await page.locator("[data-frame]").count(), 45);
    for (const button of await page.locator("[data-frame]").all()) {
      await button.click();
      await page.evaluate(() =>
        Promise.all(Array.from(document.images, (image) => image.decode())),
      );
      assert.equal(await button.getAttribute("aria-pressed"), "true");
      const expected = `dist/${await button.getAttribute("data-frame")}.jpg`;
      assert.equal(await page.locator("#full").getAttribute("href"), expected);
      assert.equal(await page.locator("#scene").getAttribute("src"), expected);
    }
    await page.locator("#toggle").click();
    const dialog = page.locator("dialog");
    const slider = dialog.locator("input");
    await page
      .locator(".clips figure")
      .filter({ hasText: "musket, bow and briar" })
      .getByRole("button")
      .click();
    await dialog.waitFor();
    assert.equal(await slider.getAttribute("max"), "167");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await slider.inputValue(), "167");
    await page.keyboard.press("ArrowRight");
    assert.equal(await slider.inputValue(), "0");
    await slider.fill("83");
    const frame = () => dialog.locator("canvas").evaluate((canvas) => canvas.toDataURL());
    const before = await frame();
    await page.locator("#next").click();
    assert.equal(await slider.inputValue(), "84");
    assert.ok(before !== (await frame()), "Second strip never appeared");
    await page.locator("#slow").click();
    await page.waitForFunction(() => document.querySelector("dialog input").valueAsNumber > 84);
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => !document.querySelector(".clips").classList.contains("paused"),
    );
    assert.ok(
      await page.locator(".clips img").evaluateAll((images) =>
        images.every((image) => {
          const probe = document.createElement("canvas");
          probe.width = 32;
          probe.height = Number(image.style.getPropertyValue("--frames")) * 8;
          const brush = probe.getContext("2d");
          brush.drawImage(image, 0, 0, probe.width, probe.height);
          const data = brush.getImageData(0, 0, probe.width, probe.height).data;
          for (let alpha = 3; alpha < data.length; alpha += 4) if (data[alpha] < 250) return false;
          return true;
        }),
      ),
      "Motion crop outside the render surface",
    );
    assert.ok(
      await page.locator(".clips img").evaluateAll((images) =>
        images.every((image) => {
          const style = getComputedStyle(image);
          return (
            style.animationPlayState === "running" &&
            image.naturalHeight ===
              Number(style.getPropertyValue("--frames")) * image.parentElement.clientHeight
          );
        }),
      ),
    );
    await page.locator("#toggle").click();
    await page
      .locator(".clips figure")
      .filter({ hasText: "Opal · fifth hit" })
      .getByRole("button")
      .click();
    await slider.fill("42");
    await dialog.screenshot({ path: "orchard/dist/study.png" });
    await page.locator("#close").click();
    assert.ok(await page.locator(".clips.paused").count());
    await page.locator('[data-frame="2471"]').click();
    await page.screenshot({ path: "orchard/dist/reference.jpg", fullPage: true });
  } finally {
    await browser.close();
  }
});
