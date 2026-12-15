type Point = [number, number];
type Danger = "keeper" | "sower" | "reaper" | "drake" | null;
type Site = [id: string, name: string, yieldSize: number, danger: Danger, ...points: Point[]];

const westRoad: Point[] = [
  [895, 534],
  [736, 552],
  [600, 521],
  [484, 502],
];
const northFord: Point[] = [
  [1066, 463],
  [1174, 393],
  [1240, 370],
  [1386, 370],
  [1464, 341],
];
const southFord: Point[] = [
  [1051, 572],
  [1112, 671],
  [1190, 709],
  [1418, 709],
];
const highRoad: Point[] = [
  [1055, 390],
  [1006, 196],
  [838, 99],
  [605, 23],
  [455, -163],
];
const lowRoad: Point[] = [
  [1051, 572],
  [1112, 671],
  [1074, 783],
  [995, 842],
  [1118, 1026],
  [956, 1172],
  [626, 1270],
];
const westMarch: Point[] = [
  ...westRoad,
  [338, 525],
  [254, 581],
  [-84, 560],
  [-411, 385],
  [-702, 418],
];
const eastMarch: Point[] = [
  ...southFord,
  [1542, 638],
  [1650, 603],
  [1740, 595],
  [2020, 654],
  [2216, 514],
  [2490, 467],
];

export { eastMarch, northFord, southFord };
export const mill = {
  id: "watermill",
  name: "Watermill",
  points: [
    [1066, 463],
    [1163, 402],
    [1123, 364],
    [1137, 327],
  ] as Point[],
};

export function defineSites(rows: Site[]) {
  const ids = new Set([mill.id]);
  const labels = new Set([mill.name.toLowerCase()]);
  return rows.map(([id, name, yieldSize, danger, ...points]) => {
    if (
      typeof id !== "string" ||
      typeof name !== "string" ||
      !/^[a-z]+(-[a-z]+)*$/.test(id) ||
      ids.has(id) ||
      !name.trim() ||
      labels.has(name.toLowerCase()) ||
      !Number.isSafeInteger(yieldSize) ||
      yieldSize < 1 ||
      ![null, "keeper", "drake", "reaper", "sower"].includes(danger) ||
      points.length < 2 ||
      points.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isSafeInteger))
    )
      throw Error("Invalid Basin destination");
    ids.add(id);
    labels.add(name.toLowerCase());
    const west =
      (danger === "drake" || danger === "sower" || danger === "reaper") &&
      (points.at(-1)?.[0] ?? 0) < (points.at(-2)?.[0] ?? 0);
    return { id, name, yieldSize, danger, points, west };
  });
}

// Assignment order is visible to players. IDs stay fixed across label changes.
export const sites = defineSites([
  ["pears", "Pears", 3, null, ...westRoad, [390, 423], [346, 350]],
  ["iron", "Iron", 5, null, ...westRoad, [338, 525], [254, 581]],
  ["bog-oak", "Bog oak", 9, "sower", ...westRoad, [421, 593], [294, 677], [177, 776]],
  ["flax", "Flax", 3, null, [895, 534], [820, 613], [698, 678]],
  ["amber", "Amber", 12, "drake", [895, 534], [820, 613], [774, 735], [642, 793], [492, 864]],
  ["reeds", "Reeds", 4, null, [1051, 572], [1112, 671], [1074, 783], [995, 842]],
  ["silver", "Silver", 10, "keeper", ...northFord, [1572, 287], [1688, 298]],
  ["salt", "Salt", 6, null, ...northFord, [1527, 410], [1539, 493]],
  ["copper", "Copper", 14, "reaper", ...southFord, [1542, 638], [1650, 603], [1740, 595]],
  ["river-glass", "River glass", 16, "drake", ...southFord, [1480, 794], [1550, 853], [1660, 866]],
  ["wool", "Wool", 7, null, ...westMarch, [-883, 266], [-1228, 293], [-1511, 138]],
  ["tin", "Tin", 12, "keeper", ...highRoad, [263, -324], [-21, -351], [-346, -183], [-635, -229]],
  ["barley", "Barley", 8, null, ...lowRoad, [380, 1464], [164, 1504], [-127, 1690]],
  ["quartz", "Quartz", 11, "keeper", ...eastMarch, [2630, 264], [2896, 257], [3230, 33]],
  ["hemp", "Hemp", 8, null, ...eastMarch, [2645, 726], [2539, 1054], [2763, 1295], [3014, 1514]],
  ["slate", "Slate", 13, "reaper", ...westMarch, [-929, 622], [-1232, 761], [-1533, 689]],
  [
    "resin",
    "Resin",
    9,
    "sower",
    ...westRoad,
    [421, 593],
    [294, 677],
    [177, 776],
    [-119, 897],
    [-560, 1028],
    [-881, 1413],
    [-1254, 1505],
  ],
  ["madder", "Madder", 6, null, ...highRoad, [651, -382], [921, -435]],
  ["opal", "Opal", 15, "drake", ...lowRoad, [701, 1558], [912, 1809]],
  ["lead", "Lead", 14, "reaper", ...eastMarch, [2841, 605], [3079, 841], [3507, 762]],
  [
    "cider-apples",
    "Cider apples",
    7,
    null,
    ...northFord,
    [1572, 287],
    [1688, 298],
    [1873, 68],
    [2101, -97],
    [2471, -205],
  ],
  [
    "pitch",
    "Pitch",
    10,
    "sower",
    ...southFord,
    [1480, 794],
    [1550, 853],
    [1660, 866],
    [1964, 1036],
    [1888, 1318],
    [2149, 1680],
  ],
]);

// Frozen spellings in voyages saved before destinations had IDs.
export const legacy = new Map<string, string>([
  ["Pears", "pears"],
  ["Iron", "iron"],
  ["Bog oak", "bog-oak"],
  ["Flax", "flax"],
  ["Amber", "amber"],
  ["Reeds", "reeds"],
  ["Silver", "silver"],
  ["Salt", "salt"],
  ["Copper", "copper"],
  ["River glass", "river-glass"],
  ["Wool", "wool"],
  ["Tin", "tin"],
  ["Barley", "barley"],
  ["Quartz", "quartz"],
  ["Hemp", "hemp"],
  ["Slate", "slate"],
  ["Resin", "resin"],
  ["Madder", "madder"],
  ["Opal", "opal"],
  ["Lead", "lead"],
  ["Cider apples", "cider-apples"],
  ["Pitch", "pitch"],
  ["Watermill", "watermill"],
]);
