function paintCast() {
  const source = document.createElement("canvas");
  source.width = 196;
  source.height = 152;
  const brush = source.getContext("2d", { willReadFrequently: true });
  const frames = [],
    sheets = [];
  const stride = [24, 48, 1, 24, 1, 48, 24, 22, 1, 32, 20, 18];
  const pixels = 1.08,
    origin = 83,
    foot = 137;
  for (let person = 0; person < residents.length; person++) {
    frames[person] = [];
    for (const direction of [0, -1, 1])
      for (const [mode, count] of stride.entries()) {
        if (direction && ![0, 3, 6].includes(mode)) continue;
        const poses = [];
        frames[person][mode + stride.length * (direction + 1)] = poses;
        for (let cell = 0; cell < count; cell++) {
          brush.clearRect(0, 0, 196, 152);
          brush.save();
          brush.translate(origin, foot);
          brush.scale(pixels, pixels);
          const mounts = [];
          miniature(brush, person, mode >= 10 ? mode + 1 : mode, cell / count, direction, mounts);
          brush.restore();
          const rgba = brush.getImageData(0, 0, 196, 152).data;
          let left = 196,
            top = 152,
            right = 0,
            base = 0;
          for (let offset = 3; offset < rgba.length; offset += 4)
            if (rgba[offset]) {
              const across = (offset >> 2) % 196,
                level = Math.floor((offset >> 2) / 196);
              left = Math.min(left, across);
              right = Math.max(right, across);
              top = Math.min(top, level);
              base = Math.max(base, level);
            }
          if (left < 2 || right >= 194 || top < 2 || base >= 150 || right <= left)
            throw Error(JSON.stringify({ person, direction, mode, cell, left, right, top, base }));
          const width = right - left + 3,
            height = base - top + 3;
          const entry = [
            0,
            0,
            0,
            width,
            height,
            left - 1 - origin,
            top - 1 - foot,
            ...mounts.map((value) => Math.round(value * 1000) / 1000),
          ];
          poses.push(entry);
          const data = brush.getImageData(left - 1, top - 1, width, height);
          for (let offset = 0; offset < data.data.length; offset += 4) {
            if (!data.data[offset + 3]) continue;
            const level = top - 1 + Math.floor(offset / 4 / width);
            const light = 0.09 + 0.23 * Math.min(1, Math.max(0, (foot - level - 12) / 70));
            for (let channel = offset; channel < offset + 3; channel++) {
              const tone = data.data[channel];
              data.data[channel] =
                tone + light * 4 * tone * (1 - tone / 255) * Math.min(1, tone / 125);
            }
          }
          sheets.push({ entry, data });
        }
      }
  }
  const pages = [];
  let across = 0,
    level = 0,
    row = 0,
    context;
  for (const { entry, data } of sheets.sort((first, second) => second.entry[4] - first.entry[4])) {
    if (across + data.width > 4096) {
      across = 0;
      level += row;
      row = 0;
    }
    if (!context || level + data.height > 4096) {
      const sheet = document.createElement("canvas");
      sheet.width = sheet.height = 4096;
      context = sheet.getContext("2d");
      pages.push(sheet);
      level = 0;
      across = 0;
      row = 0;
    }
    context.putImageData(data, across, level);
    entry[0] = pages.length - 1;
    entry[1] = across;
    entry[2] = level;
    across += data.width + 1;
    row = Math.max(row, data.height + 1);
  }
  const last = pages.pop(),
    tail = document.createElement("canvas");
  tail.width = 4096;
  tail.height = level + row;
  tail.getContext("2d").drawImage(last, 0, 0);
  pages.push(tail);
  return {
    dyes: residents.map((row) => row.slice(0, 4)),
    frames,
    modes: stride.length,
    scale: residents.map((values) => values.at(-1)),
    count: sheets.length,
    rows: pages.map((sheet) => sheet.height),
    pages: pages.map((sheet) => sheet.toDataURL("image/webp", 0.82)),
  };
}
