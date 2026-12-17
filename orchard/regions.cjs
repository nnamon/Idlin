const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

async function regions(browser) {
  for (const [index, name] of [
    [2, "works"],
    [3, "mere"],
    [4, "steps"],
    ["basin", "basin"],
  ]) {
    const page = await browser.newPage();
    for (const file of [
      "dist/rules",
      "world",
      "road",
      "art/foundry",
      "art/banks",
      "art/shelf",
      "art/reaches",
      "art/beds",
      "art/quarry",
      "art/winding-house",
      "art/tarn",
      "art/spring",
      "art/dyehouse",
      "art/south-green",
      "art/woodland",
      "art/salt-house",
      "art/post-house",
      "art/hamlets",
      "basin",
      "art/basin",
    ])
      await page.addScriptTag({ path: path.join(__dirname, `${file}.js`) });
    const image = await page.evaluate(
      (region) => paintBanks(Boolean(region % 2), region).toDataURL("image/webp", 0.93),
      index,
    );
    if (!image.startsWith("data:image/webp;base64,")) throw Error(name);
    const bytes = Buffer.from(image.split(",")[1], "base64");
    fs.writeFileSync(path.join(__dirname, `dist/lock-${name}.webp`), bytes);
    console.log(name, bytes.length);
    await page.close();
  }
}
module.exports = regions;
if (require.main === module)
  chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
    try {
      await regions(browser);
    } finally {
      await browser.close();
    }
  });
