export type Point = [number, number];
export type Route = {
  points: Point[];
  stops: number[];
  length: number;
  stairStart?: number | undefined;
  stairEnd?: number | undefined;
  ice?: boolean | undefined;
  split?: boolean | undefined;
  refuge?: number | undefined;
  trail?: Route | undefined;
};
// Keep drawing coordinates in saves. Quantise both operands before stepping
// so a whole number of strides lands on the last tick, even after a reload.
export const scale = 1_000_000;
export const units = (distance: number) => Math.round(distance * scale);
export function advanceRoute(at: number, stride: number, limit: number) {
  const next = units(at) + units(stride);
  if (next <= 0) return 0;
  // Route ends and firing positions are compared by exact equality.
  return next >= units(limit) ? limit : next / scale;
}

export const distance = (from: Point, to: Point) => Math.hypot(from[0] - to[0], from[1] - to[1]);
export function route(points: Point[]): Route {
  const stops = [0];
  for (let index = 1; index < points.length; index++)
    stops.push(stops[index - 1]! + distance(points[index - 1]!, points[index]!));
  return { points, stops, length: stops.at(-1)! };
}
export function position(path: Route, travel: number): Point {
  const end = path.stops.findIndex((value) => value >= travel);
  if (end < 1) return path.points[end === 0 ? 0 : path.points.length - 1]!;
  const weight = (travel - path.stops[end - 1]!) / (path.stops[end]! - path.stops[end - 1]!);
  const [x, y] = path.points[end]!;
  const [fromX, fromY] = path.points[end - 1]!;
  return [x * weight + fromX * (1 - weight), y * weight + fromY * (1 - weight)];
}

export const ridgeRise = 190;
export const mereBerth = 804;
export const mereStations: Point[] = [
  [164, 73],
  [166, 270],
];
export const stepsBerth: Point = [345, 354];
export const calderBerth = 450;

// Landmark registration belongs to one world script and its save reader.
export function createRoutes() {
  const fixedPaths = new Map<string, Route>();
  function namedRoute(id: string, points: Point[]) {
    if (fixedPaths.has(id)) throw Error("Duplicate route " + id);
    const path = route(points);
    fixedPaths.set(id, path);
    return path;
  }
  const roads = [
    namedRoute("orchard/press", [
      [866, 532],
      [738, 564],
      [599, 600],
      [473, 645],
      [332, 728],
      [238, 767],
    ]),
    namedRoute("orchard/sort", [
      [866, 532],
      [738, 564],
      [599, 600],
      [495, 645],
      [605, 678],
      [708, 743],
      [782, 849],
    ]),
    namedRoute("deck/west", [
      [241, 402],
      [503, 402],
    ]),
    namedRoute("deck/east", [
      [734, 401],
      [544, 401],
    ]),
    namedRoute("quay", [
      [786, 444],
      [875, 549],
      [970, 606],
    ]),
    namedRoute("orchard/north", [
      [985, 602],
      [1370, 602],
      [1455, 569],
      [1503, 511],
      [1533, 436],
      [1620, 384],
    ]),
    namedRoute("orchard/sluice", [
      [985, 602],
      [1370, 602],
      [1430, 588],
      [1544, 666],
      [1651, 672],
    ]),
    namedRoute("orchard/east", [
      [985, 602],
      [1370, 602],
      [1455, 569],
      [1503, 511],
      [1580, 502],
      [1696, 534],
    ]),
  ];
  const snowRoads = [
    namedRoute("winter/press", [
      [866, 532],
      [822, 584],
      [790, 654],
      [770, 742],
      [734, 811],
      [662, 879],
      [594, 911],
      [539, 923],
    ]),
    namedRoute("winter/sort", [
      [866, 532],
      [755, 533],
      [636, 550],
      [522, 586],
      [446, 625],
      [343, 649],
      [245, 648],
    ]),
  ];
  const workplace = (town: { journeys: number }, role: number) =>
    role < 2 && town.journeys % 2 ? snowRoads[role] : roads[role];
  const winterTrails = [
    namedRoute("winter/north", [
      [985, 602],
      [1414, 578],
      [1456, 423],
      [1494, 336],
    ]),
    namedRoute("winter/tow", [
      [985, 602],
      [1368, 602],
      [1463, 712],
      [1536, 758],
      [1599, 744],
    ]),
    namedRoute("winter/east", [
      [985, 602],
      [1414, 581],
      [1443, 518],
      [1550, 509],
      [1635, 472],
      [1734, 465],
    ]),
  ];
  // Keep the tow, hunting window and combat approach timed like the old crossing.
  const eastRidge = [
    route([
      [985, 602],
      [1070, 512],
      [1190, 476],
      [1318, 483],
      [1404, 470],
      [1456, 423],
      [1494, 336],
    ]),
    route([
      [985, 602],
      [1042, 718],
      [1171, 789],
      [1325, 810],
      [1476, 789],
      [1599, 744],
    ]),
    route([
      [985, 602],
      [1148, 619],
      [1299, 624],
      [1458, 577],
      [1550, 509],
      [1635, 472],
      [1734, 465],
    ]),
  ];
  for (const [index, path] of eastRidge.entries()) timeIceRoute(path, winterTrails[index]!.length);
  const ridgeTrails = [
    eastRidge[0]!,
    eastRidge[1]!,
    timeIceRoute(
      route([
        [985, 602],
        [845, 584],
        [678, 590],
        [541, 565],
        [424, 572],
        [343, 606],
        [300, 669],
        [288, 731],
        [248, 768],
        [216, 772],
      ]),
      winterTrails[2]!.length,
    ),
  ];
  const sunStair: Point[] = [
    [985, 602],
    [1370, 602],
    [1428, 565],
  ];
  const sunTrails = [
    route([...sunStair, [1434, 509], [1461, 463], [1508, 435], [1541, 384], [1585, 370]]),
    route([
      [985, 602],
      [1370, 602],
      [1440, 624],
      [1496, 662],
      [1558, 677],
      [1651, 672],
    ]),
    route([...sunStair, [1504, 544], [1570, 554], [1621, 537], [1666, 503], [1732, 491]]),
  ];
  sunTrails[0]!.stairStart = sunTrails[0]!.stops[3]!;
  sunTrails[0]!.stairEnd = sunTrails[0]!.stops[6]!;
  sunTrails[2]!.stairStart = sunTrails[2]!.stops[5]!;
  sunTrails[2]!.stairEnd = sunTrails[2]!.stops[6]!;
  // Projected tread centres and edge slope, shared by the scenery and walk.
  function flights(paths: Route[], runs: [number, number, number, number][]) {
    return runs.map(([routeIndex, index, count, width]) => {
      const trail = paths[routeIndex]!;
      const [x, y] = trail.points[index]!;
      const [end, top] = trail.points[index + 1]!;
      const run = (end - x) / count,
        rise = (y - top) / count;
      return {
        role: routeIndex + 5,
        x,
        y,
        run,
        rise,
        count,
        width,
        edge: (0.21 * run) / rise,
        pitch: Math.hypot(run, rise),
        depth: 0.7 + (y + top + (paths === sunTrails ? 0 : 2 * stepsBerth[1])) * 0.00017,
        offset: trail.stops[index]! - trail.stairStart!,
      };
    });
  }
  const sunFlights = flights(sunTrails, [
    [0, 3, 9, 26],
    [0, 5, 10, 27],
    [2, 5, 7, 21],
  ]);
  const climb = (points: Point[]) =>
    route(points.map(([x, y]) => [x - stepsBerth[0], y - stepsBerth[1]]));
  const hillTrails = [
    climb([
      [1330, 956],
      [1346, 861],
      [1343, 743],
      [1350, 611],
      [1353, 448],
      [1340, 368],
      [1282, 309],
      [1237, 284],
    ]),
    climb([
      [1330, 956],
      [1452, 938],
      [1511, 883],
      [1562, 766],
      [1674, 733],
      [1760, 663],
      [1717, 547],
    ]),
    climb([
      [1330, 956],
      // Each leg keeps its former length so saved progress and stair ticks still agree.
      [1258, 1028],
      [1135, 1024],
      [1041, 970],
      [925, 972],
      [810, 1001],
      [728, 1026],
      [683, 965],
      [645, 937],
    ]),
  ];
  hillTrails[0]!.stairStart = hillTrails[0]!.stops[4]!;
  hillTrails[0]!.stairEnd = hillTrails[0]!.stops[6]!;
  hillTrails[2]!.stairStart = hillTrails[2]!.stops[6]!;
  hillTrails[2]!.stairEnd = hillTrails[2]!.stops[7]!;
  const hillFlights = flights(hillTrails, [
    [0, 4, 14, 32],
    [0, 5, 11, 30],
    [2, 6, 12, 29],
  ]);
  // Leave a flat landing at the turn between the two upper flights.
  hillFlights[0]!.count -= 4;
  const farTrails = {
    2: route([...roads[7]!.points.slice(0, 3), [1510, 554], [1548, 468], [1676, 462], [1696, 534]]),
    3: route([...winterTrails[2]!.points.slice(0, 3), [1520, 467], [1590, 439], [1734, 465]]),
    4: sunTrails[2]!,
  };
  const worksTrails = [
    route([
      [985, 602],
      [1370, 602],
      [1411, 545],
      [1418, 467],
      [1421, 425],
      [1440, 399],
      [1514, 376],
      [1620, 384],
    ]),
    route([
      [985, 602],
      [1370, 602],
      [1435, 642],
      [1517, 640],
      [1591, 677],
      [1651, 672],
    ]),
    farTrails[2],
  ];
  worksTrails[0]!.stairStart = worksTrails[0]!.stops[2]!;
  worksTrails[0]!.stairEnd = worksTrails[0]!.stops[5]!;
  // Design the yard in landscape coordinates. Travel and deck transfers share a local origin.
  const slagRoute = (points: Point[]) => route(points.map(([x, y]) => [x - calderBerth, y]));
  const slagTrails = [
    slagRoute([
      [1435, 602],
      [1515, 622],
      [1621, 631],
      [1672, 586],
      [1612, 525],
      [1501, 545],
      [1508, 467],
      [1470, 414],
      [1472, 348],
      [1520, 322],
      [1590, 340],
    ]),
    slagRoute([
      [1435, 602],
      [1390, 682],
      [1355, 741],
      [1322, 832],
      [1420, 867],
      [1565, 820],
      [1607, 726],
      [1651, 672],
    ]),
    slagRoute([
      [1435, 602],
      [1320, 669],
      [1158, 714],
      [1055, 803],
      [1008, 918],
      [927, 976],
      [824, 982],
      [760, 967],
    ]),
  ];
  slagTrails[0]!.stairStart = slagTrails[0]!.stops[5]!;
  slagTrails[0]!.stairEnd = slagTrails[0]!.stops[8]!;
  // Existing voyages can still be halfway across the original lift.
  const liftTrails = [
    route([
      [985, 602],
      [1374, 597],
      [1411, 534],
      [1394, 463],
      [1413, 393],
      [1494, 336],
    ]),
    route([
      [985, 602],
      [1368, 602],
      [1460, 634],
      [1492, 689],
      [1550, 710],
      [1599, 744],
    ]),
    farTrails[3],
  ];
  for (const trail of liftTrails) trail.ice = true;
  const mereTrails = [
    route([
      [985, 602],
      [1050, 497],
      [1120, 455],
      [1210, 536],
      [1318, 516],
      [1355, 432],
      [1437, 411],
      [1494, 336],
    ]),
    route([
      [985, 602],
      [1075, 635],
      [1193, 652],
      [1292, 663],
      [1372, 746],
      [1470, 776],
      [1599, 744],
    ]),
    route([
      [985, 602],
      [877, 658],
      [885, 747],
      [968, 821],
      [965, 908],
      [1012, 987],
      [1146, 998],
      [1225, 920],
      [1290, 935],
    ]),
  ];
  // Keep the bell and fog on the same stride clock. Rounding the bends to
  // whole paint coordinates changes these runs by less than half a unit.
  for (const [i, trail] of mereTrails.entries()) {
    trail.ice = true;
    const length = liftTrails[i]!.length;
    trail.stops[trail.stops.length - 1] = trail.length = length;
  }
  // On the smooth ice a party covers more ground in the same bell window.
  // Keep the final approach at normal speed for the guard and the fog.
  function skate(index: number, points: Point[], length = mereTrails[index]!.length) {
    return timeIceRoute(route(points.map(([x, y]) => [x - mereBerth, y])), length);
  }
  function timeIceRoute(path: Route, length: number) {
    const coast = path.length - 180;
    path.stops = path.stops.map((at) =>
      at < coast ? (at * (length - 180)) / coast : length - (path.length - at),
    );
    path.length = length;
    path.ice = true;
    return path;
  }
  const lakeTrails = [
    skate(0, [
      [1789, 602],
      [1484, 565],
      [1165, 552],
      [886, 555],
      [770, 432],
      [637, 354],
      [488, 341],
    ]),
    skate(1, [
      [1789, 602],
      [1511, 610],
      [1195, 627],
      [960, 650],
      [777, 636],
      [578, 608],
      [381, 632],
    ]),
    skate(2, [
      [1789, 602],
      [1590, 683],
      [1370, 714],
      [1157, 719],
      [967, 735],
      [858, 888],
      [679, 935],
      [532, 918],
    ]),
  ];
  farTrails[3] = lakeTrails[2]!;
  const shelf = namedRoute("winter/shelf", [
    [985, 602],
    [948, 531],
    [963, 482],
    [1002, 428],
    [1088, 391],
    [1172, 380],
    [1230, 388],
    [1302, 381],
    [1440, 361],
    [1494, 336],
  ]);
  const lakeShelf = skate(
    0,
    [
      [1789, 602],
      [1513, 550],
      [1082, 534],
      [836, 483],
      [637, 354],
      [488, 341],
    ],
    shelf.length,
  );
  return {
    lakeShelf,
    fixedPaths,
    regionalPaths: new Map<string, Route>([
      ["calder/rail", slagTrails[0]!],
      ["calder/gate", slagTrails[1]!],
      ["calder/pit", slagTrails[2]!],
      ["calder/north", worksTrails[0]!],
      ["calder/south", worksTrails[1]!],
      ["calder/east", worksTrails[2]!],
      ["mere/north", liftTrails[0]!],
      ["ridge/stag", ridgeTrails[0]!],
      ["ridge/mill", ridgeTrails[1]!],
      ["ridge/lynx", eastRidge[2]!],
      ["ridge/den", ridgeTrails[2]!],
      ["mere/ice/shelf", lakeShelf],
      ["mere/ice/stag", lakeTrails[0]!],
      ["mere/ice/bell", lakeTrails[1]!],
      ["mere/ice/widow", lakeTrails[2]!],
      ["mere/lake/north", mereTrails[0]!],
      ["mere/south", liftTrails[1]!],
      ["mere/lake/south", mereTrails[1]!],
      ["mere/east", liftTrails[2]!],
      ["mere/lake/east", mereTrails[2]!],
      ["steps/arena", hillTrails[0]!],
      ["steps/court", hillTrails[1]!],
      ["steps/garden", hillTrails[2]!],
      ["steps/north", sunTrails[0]!],
      ["steps/south", sunTrails[1]!],
      ["steps/east", sunTrails[2]!],
    ]),
    namedRoute,
    roads,
    snowRoads,
    workplace,
    winterTrails,
    ridgeTrails,
    eastRidge,
    sunTrails,
    sunFlights,
    hillTrails,
    hillFlights,
    farTrails,
    worksTrails,
    slagTrails,
    mereTrails,
    lakeTrails,
    liftTrails,
    shelf,
  };
}
