const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");
const output = path.join(__dirname, "dist");
const viewers = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));

function save(name, data) {
  if (!data.startsWith("data:image/webp;base64,")) throw Error(`Invalid image: ${name}`);
  fs.writeFileSync(
    path.join(output, `lock${name ? `-${name}` : ""}.webp`),
    Buffer.from(data.split(",")[1], "base64"),
  );
}

async function build(browser) {
  fs.mkdirSync(output, { recursive: true });
  const page = await browser.newPage();
  for (const file of [
    "dist/rules",
    "world",
    "portrait",
    "road",
    "art/foundry",
    "art/country",
    "art/banks",
    "art/shelf",
    "art/hart",
    "art/herd",
    "art/lynx",
    "art/cast",
    "art/oils",
  ]) {
    await page.addScriptTag({ path: path.join(__dirname, `${file}.js`) });
  }
  const banks = await page.evaluate(() =>
    [...paintBanks(), paintBanks(true)].map((layer, index) =>
      layer.toDataURL(
        "image/webp",
        index === 2 || (index >= 5 && index < 10) ? 0.89 : [1, 3].includes(index) ? 0.92 : 0.95,
      ),
    ),
  );
  [
    "",
    "ship",
    "pass",
    "screen",
    "bridge",
    "grove",
    "snowfield",
    "scree",
    "fen",
    "chalk",
    "winter",
  ].forEach((name, index) => {
    save(name, banks[index]);
  });
  const [herd, harts, blossoms] = await page.evaluate(() => paintHerd());
  if (blossoms.some((tips) => tips.length !== 7 || !tips.flat().every(Number.isFinite)))
    throw Error("Missing crown blossom positions");
  save("harts", herd);
  save(
    "lynx",
    await page.evaluate(() => {
      const cats = snowCats(),
        sheet = document.createElement("canvas");
      sheet.width = cats.width;
      sheet.height = cats.height;
      sheet.getContext("2d").drawImage(cats, 0, 0);
      return sheet.toDataURL("image/webp", 0.91);
    }),
  );
  const { pages, ...atlas } = await page.evaluate(() => paintCast());
  if (pages.length !== 2 || viewers.length !== atlas.dyes.length)
    throw Error("Cast does not match broadcast layout");
  for (const [index, data] of pages.entries()) save(`cast-${index}`, data);
  const portraits = await page.evaluate(() => {
    const fittings = [];
    const faces = document.createElement("canvas");
    faces.width = residents.length * 144;
    faces.height = 172;
    const ink = faces.getContext("2d");
    const studies = document.createElement("canvas");
    studies.width = 3 * 288;
    studies.height = Math.ceil(residents.length / 3) * 344;
    const gallery = studies.getContext("2d");
    ink.imageSmoothingQuality = "high";
    residents.forEach((_, index) => {
      const panel = cameo(index, fittings);
      ink.drawImage(panel, index * 144, 0, 144, 172);
      gallery.drawImage(panel, (index % 3) * 288, Math.floor(index / 3) * 344);
    });
    return {
      sheet: faces.toDataURL("image/webp", 0.95),
      studies: studies.toDataURL("image/webp", 0.97),
      fittings,
    };
  });
  save("faces", portraits.sheet);
  save("studies", portraits.studies);
  atlas.portraits = portraits.fittings;
  fs.writeFileSync(
    path.join(output, "data.js"),
    `const viewers=${JSON.stringify(viewers)},atlas=${JSON.stringify({ ...atlas, harts, blossoms })};`,
  );
  console.log(`Built orchard/index.html assets for ${viewers.length} citizens`);
}

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    await import("../packages/client/orchard.mjs");
    await build(browser);
    await require("./regions.cjs")(browser);
  } finally {
    await browser.close();
  }
});
