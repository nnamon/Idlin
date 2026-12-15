const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("../tools/capture/node_modules/playwright");
const output = path.join(__dirname, "dist");

async function bake(browser) {
  const page = await browser.newPage();
  page.on("console", (message) => console.log(message.text()));
  await page.addScriptTag({ path: path.join(__dirname, "art/silk.js") });
  for (const file of ["portrait.js", "art/oils.js"])
    await page.addScriptTag({ path: path.join(__dirname, file) });
  const images = await page.evaluate(
    async (background) => {
      function sheet(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        return canvas.getContext("2d", { willReadFrequently: true });
      }
      const scene = new Image();
      const { silkMoth, silkGoods } = globalThis.silkArt;
      scene.src = `data:image/jpeg;base64,${background}`;
      await scene.decode();
      const flight = sheet(352 * 8, 320 * 6),
        detail = sheet(704, 640),
        proof = sheet(640, 360);
      function check(brush, left, top, width, height) {
        const pixels = brush.getImageData(left, top, width, height).data;
        let count = 0;
        for (let index = 0; index < width * height; index++) {
          if (!pixels[index * 4 + 3]) continue;
          if (
            index % width < 2 ||
            index % width >= width - 2 ||
            index < width * 2 ||
            index >= width * (height - 2)
          )
            throw Error(`Clipped at ${left},${top}: ${index % width},${Math.floor(index / width)}`);
          count++;
        }
        if (count < 200) throw Error("Empty cell");
        return pixels;
      }
      const frames = [];
      for (let index = 0; index < 48; index++) {
        const left = (index % 8) * 352,
          top = Math.floor(index / 8) * 320;
        flight.save();
        flight.translate(left + 176, top + 160);
        flight.scale(2, 2);
        silkMoth(flight, index / 48);
        flight.restore();
        frames.push(check(flight, left, top, 352, 320));
      }
      const changes = frames.map((frame, index) => {
        const prior = frames.at(index - 1);
        let difference = 0;
        for (let offset = 3; offset < frame.length; offset += 4)
          difference += Math.abs(frame[offset] - prior[offset]);
        return Math.round(difference / 255);
      });
      const peak = Math.max(...changes.slice(1));
      console.log(
        `Flight silhouette change in pixels: wrap ${changes[0]}, peak within loop ${peak}`,
      );
      if (Math.min(...changes) === 0 || changes[0] > peak * 1.2)
        throw Error("Repeated frame or abrupt flight seam");
      detail.drawImage(scene, 1192, 262, 176, 160, 0, 0, 704, 640);
      detail.translate(352, 320);
      detail.scale(4, 4);
      silkMoth(detail, 0.25);
      proof.drawImage(scene, 960, 154, 640, 360, 0, 0, 640, 360);
      proof.fillStyle = "#19253842";
      proof.beginPath();
      proof.ellipse(325, 252, 45, 8, -0.14, 0, Math.PI * 2);
      proof.fill();
      proof.drawImage(flight.canvas, 352 * 4, 320, 352, 320, 232, 108, 176, 160);
      const images = {
        "lock-moth.webp": flight.canvas.toDataURL("image/webp", 0.94),
        "moth.png": detail.canvas.toDataURL(),
        "moth-bank.png": proof.canvas.toDataURL(),
      };
      const poses = sheet(704, 640);
      for (let index = 0; index < 16; index++)
        poses.drawImage(
          flight.canvas,
          (index % 8) * 352,
          Math.floor(index / 8) * 320,
          352,
          320,
          (index % 4) * 176,
          Math.floor(index / 4) * 160,
          176,
          160,
        );
      images["moth-poses.png"] = poses.canvas.toDataURL();
      const goods = sheet(960, 240);
      for (const [index, kind] of ["bough", "cocoon", "reel", "clasp"].entries()) {
        goods.save();
        goods.translate(120 + 240 * index, 120);
        goods.scale(3, 3);
        silkGoods(goods, kind);
        goods.restore();
        check(goods, 240 * index, 0, 240, 240);
      }
      images["lock-silk.webp"] = goods.canvas.toDataURL("image/webp", 0.97);
      images["silk.png"] = goods.canvas.toDataURL();
      const fitting = sheet(864, 344);
      for (const [index, slot] of [3, 6, 13].entries()) {
        const portrait = cameo(slot, [], (brush, pose) => {
          brush.save();
          brush.translate(pose[13] - (pose[17] ? 2 : 0), pose[14]);
          brush.rotate(pose[15] * 0.83);
          brush.translate(-0.25, 0.12);
          brush.shadowColor = "#160e20cf";
          brush.shadowBlur = 4;
          brush.shadowOffsetY = 3;
          brush.drawImage(goods.canvas, 720, 0, 240, 240, -2.5, -2.5, 5, 5);
          brush.restore();
        });
        fitting.drawImage(portrait, index * 288, 0);
      }
      images["silk-fitting.png"] = fitting.canvas.toDataURL();
      return images;
    },
    fs.readFileSync(path.join(output, "3262.jpg"), "base64"),
  );
  for (const [name, image] of Object.entries(images)) {
    const bytes = Buffer.from(image.split(",")[1], "base64");
    fs.writeFileSync(path.join(output, name), bytes);
    console.log(name, bytes.length);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(pathToFileURL(path.join(__dirname, "silk.html")).href);
  await page.waitForFunction(() => document.querySelector("output").value === "13 / 48");
  await page.click("button");
  await page.waitForFunction(() => document.querySelector("input").valueAsNumber !== 12);
  await page.click("button");
  if ((await page.textContent("button")) !== "Play") throw Error("Could not pause flight");
}

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    await bake(browser);
  } finally {
    await browser.close();
  }
});
