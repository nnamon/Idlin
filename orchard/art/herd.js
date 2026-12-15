function paintHerd() {
  const atlas = document.createElement("canvas");
  atlas.width = 176;
  atlas.height = 150;
  const cuts = [],
    frames = [];
  const pen = atlas.getContext("2d", { willReadFrequently: true });
  const motions = [];
  const blossoms = [[], []];
  for (let kind = 0; kind < 6; kind++)
    for (let pose = 0; pose < 5; pose++) motions.push([kind, pose]);
  for (let kind = 0; kind < 4; kind++) motions.push([kind, 5]);
  for (let kind = 0; kind < 4; kind++) motions.push([kind, 6]);
  for (let kind = 2; kind < 4; kind++) motions.push([kind, 7]);
  for (const [kind, pose] of motions) {
    const row = [];
    frames.push(row);
    const count = kind >= 4 && pose === 1 ? 85 : 32;
    for (let cell = 0; cell < count; cell++) {
      if ((pose === 0 || pose >= 6) && cell % 2) {
        row.push(row.at(-1));
        continue;
      }
      if (cell === count - 1 && [1, 2, 4].includes(pose)) {
        row.push(row[0]);
        continue;
      }
      const left = 0,
        base = 0;
      pen.clearRect(0, 0, 176, 150);
      pen.save();
      pen.translate(left + 96, base + 135);
      pen.scale(1.03, 1.03);
      pen.lineJoin = pen.lineCap = "round";
      if (pose >= 6) {
        const progress = cell / 30,
          rank = kind % 2,
          winter = kind >= 2;
        const scale =
          (0.7 + ((winter ? 336 : 384) + (rank ? (winter ? -8 : -24) : 0)) * 0.00034) *
          (rank ? 1.04 : 0.86);
        const distance = (pose === 7 ? 59 : 0) + (winter ? 10 : 8) * (1 - progress) ** 2;
        drawHart(pen, kind, 5, (10 + rank * 0.36 - distance / (42.2 * scale)) % 1, progress);
      } else
        drawHart(pen, kind, pose, cell / (pose === 5 ? count : count - 1), 0, blossoms[kind >> 1]);
      pen.restore();
      const rgba = pen.getImageData(left, base, 176, 150).data;
      let west = 176,
        east = 0,
        north = 150,
        south = 0;
      for (let offset = 3; offset < rgba.length; offset += 4)
        if (rgba[offset]) {
          const across = (offset >> 2) % 176,
            level = Math.floor(offset / 704);
          west = Math.min(west, across);
          east = Math.max(east, across);
          north = Math.min(north, level);
          south = Math.max(south, level);
        }
      if (west < 2 || east > 173 || north < 2 || south > 147)
        throw Error(JSON.stringify({ kind, pose, cell }));
      const entry = [0, 0, east - west + 3, south - north + 3, west - 97, north - 136];
      row.push(entry);
      cuts.push({ entry, pixels: pen.getImageData(west - 1, north - 1, entry[2], entry[3]) });
    }
  }
  let across = 0,
    level = 0,
    row = 0;
  for (const { entry } of cuts.sort((first, second) => second.entry[3] - first.entry[3])) {
    if (across + entry[2] > 2560) {
      level += row;
      across = 0;
      row = 0;
    }
    entry[0] = across;
    entry[1] = level;
    across += entry[2] + 1;
    row = Math.max(row, entry[3] + 1);
  }
  atlas.width = 2560;
  atlas.height = level + row;
  for (const { entry, pixels } of cuts) pen.putImageData(pixels, entry[0], entry[1]);
  return [atlas.toDataURL("image/webp", 0.83), frames, blossoms];
}
