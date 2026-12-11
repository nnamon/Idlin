import { describe, expect, it } from "vitest";
import { parseArgs } from "./args.ts";

const NONE = {
  chat: null,
  lookdev: null,
  stills: false,
  citizen: false,
  landing: false,
  names: true,
  bench: 0,
  seq: 0,
  kit: null,
  three: false,
  close: false,
  keep: false,
  size: null,
  dpr: 1,
};

describe("the capture command's arguments", () => {
  it("takes a folder and the shots named after it", () => {
    expect(parseArgs(["captures/now", "dawn:6", "noon:12"])).toEqual({
      outDir: "captures/now",
      shots: ["dawn:6", "noon:12"],
      review: false,
      baseline: null,
      ...NONE,
      chat: "crowd-15",
      three: true,
    });
    expect(parseArgs(["captures/now", "dawn:6"])).toMatchObject({ shots: ["dawn:6"] });
  });

  it("falls back to four shots with crowd-15, and a default folder", () => {
    expect(parseArgs([])).toMatchObject({
      outDir: "captures/manual",
      shots: ["transit:300", "legs:1800", "peace:3000", "siege:6600"],
      chat: "crowd-15",
    });
    expect(parseArgs(["out"])).toMatchObject({
      outDir: "out",
      shots: ["transit:300", "legs:1800", "peace:3000", "siege:6600"],
      chat: "crowd-15",
    });
  });

  it("takes --review and --baseline anywhere, and adds no shots of its own to a review", () => {
    expect(parseArgs(["out", "--review"])).toEqual({
      outDir: "out",
      shots: [],
      review: true,
      baseline: null,
      ...NONE,
      three: true,
    });
    expect(parseArgs(["--baseline", "before", "out", "--review", "extra:9"])).toEqual({
      outDir: "out",
      shots: ["extra:9"],
      review: true,
      baseline: "before",
      ...NONE,
      three: true,
    });
  });

  it("takes --chat with a crowd file's name or none for shots", () => {
    expect(parseArgs(["out", "--chat", "crowd-150", "noon:12"])).toEqual({
      outDir: "out",
      shots: ["noon:12"],
      review: false,
      baseline: null,
      ...NONE,
      chat: "crowd-150",
      three: true,
    });
    expect(parseArgs(["out", "--chat", "none", "empty:0"])).toMatchObject({
      shots: ["empty:0"],
      chat: null,
    });
    expect(parseArgs(["out", "--chat"])).toBe("--chat needs a crowd file's name");
    expect(parseArgs(["out", "--chat", "../secrets"])).toBe("--chat needs a crowd file's name");
    expect(parseArgs(["out", "--review", "--chat", "crowd-15"])).toBe(
      "--chat works with shots, not with --review",
    );
    expect(parseArgs(["out", "--review", "--chat", "none"])).toBe(
      "--chat works with shots, not with --review",
    );
  });

  it("leaves the names off and times frames after each shot when asked", () => {
    const got = parseArgs(["out", "fight:2163", "--no-names", "--bench", "120"]);
    expect(got).toMatchObject({ shots: ["fight:2163"], names: false, bench: 120 });
    expect(parseArgs(["out", "--bench"])).toBe("--bench needs a number of frames from 1 to 10000");
    expect(parseArgs(["out", "--bench", "0"])).toBe(
      "--bench needs a number of frames from 1 to 10000",
    );
    expect(parseArgs(["out", "--bench", "2.5"])).toBe(
      "--bench needs a number of frames from 1 to 10000",
    );
    expect(typeof parseArgs(["out", "--review", "--no-names"])).toBe("string");
    expect(typeof parseArgs(["out", "--landing", "--bench", "10"])).toBe("string");
  });

  it("draws the 3D landing by default, and the old one with --2d", () => {
    expect(parseArgs(["out", "peace:3000"])).toMatchObject({ three: true });
    expect(parseArgs(["out", "peace:3000", "--3d"])).toMatchObject({
      shots: ["peace:3000"],
      three: true,
    });
    expect(parseArgs(["out", "peace:3000", "--2d"])).toMatchObject({ three: false });
    expect(parseArgs(["out", "--review", "--2d"])).toMatchObject({ review: true, three: false });
    expect(typeof parseArgs(["out", "--lookdev", "all", "--3d"])).toBe("string");
    expect(typeof parseArgs(["out", "--landing", "--3d"])).toBe("string");
    for (const other of [["--3d"], ["--close"], ["--citizen"], ["--landing"], ["--lookdev", "all"]])
      expect(parseArgs(["out", "--2d", ...other])).toBe(
        "--2d draws the old landing in shots or a review, without --3d or --close",
      );
    // The sheets and scenes draw their own pages.
    expect(parseArgs(["out", "--citizen"])).toMatchObject({ three: false });
    expect(parseArgs(["out", "--landing"])).toMatchObject({ three: false });
    expect(parseArgs(["out", "--lookdev", "all"])).toMatchObject({ three: false });
  });

  it("takes a window size and a pixel ratio for shots", () => {
    expect(parseArgs(["out", "--size", "1920x950", "peace:3000"])).toMatchObject({
      shots: ["peace:3000"],
      size: { width: 1920, height: 950 },
      dpr: 1,
    });
    expect(parseArgs(["out", "--dpr", "2", "peace:3000"])).toMatchObject({ size: null, dpr: 2 });
    for (const bad of ["1920", "1920x", "x950", "0x950", "1920x9000", "a1920x950"])
      expect(parseArgs(["out", "--size", bad])).toBe(
        "--size needs a width and height from 1 to 8000, as 1920x950",
      );
    expect(parseArgs(["out", "--size"])).toBe(
      "--size needs a width and height from 1 to 8000, as 1920x950",
    );
    for (const bad of ["0", "4", "x"])
      expect(parseArgs(["out", "--dpr", bad])).toBe("--dpr needs a pixel ratio from 1 to 3");
    expect(parseArgs(["out", "--review", "--size", "1920x950"])).toBe(
      "--size and --dpr work with shots only",
    );
    expect(parseArgs(["out", "--citizen", "--dpr", "2"])).toBe(
      "--size and --dpr work with shots only",
    );
  });

  it("takes the lit citizen's sheet, and the close view of a fight", () => {
    expect(parseArgs(["out", "--citizen", "--3d", "close"])).toMatchObject({
      shots: ["close"],
      citizen: true,
      three: true,
    });
    expect(parseArgs(["out", "fight:3600", "--close"])).toMatchObject({
      shots: ["fight:3600"],
      three: true,
      close: true,
    });
    expect(typeof parseArgs(["out", "--citizen", "--close"])).toBe("string");
  });

  it("saves a run of full-rate frames after each shot when asked", () => {
    expect(parseArgs(["out", "ramp:2046", "--seq", "36"])).toMatchObject({ seq: 36 });
    expect(parseArgs(["out", "--seq", "0"])).toBe("--seq needs a number of frames from 1 to 600");
    expect(typeof parseArgs(["out", "--review", "--seq", "36"])).toBe("string");
  });

  it("keeps one page for all the shots when asked", () => {
    expect(parseArgs(["out", "a:7260", "b:9600"])).toMatchObject({ keep: false });
    expect(parseArgs(["out", "a:7260", "b:9600", "--keep"])).toMatchObject({ keep: true });
    expect(typeof parseArgs(["out", "--review", "--keep"])).toBe("string");
  });

  it("takes the look-development scenes to shoot, and adds no shots of the game to them", () => {
    expect(parseArgs(["out", "--lookdev", "deck,expedition", "--stills"])).toEqual({
      outDir: "out",
      shots: [],
      review: false,
      baseline: null,
      chat: null,
      lookdev: ["deck", "expedition"],
      stills: true,
      citizen: false,
      landing: false,
      names: true,
      bench: 0,
      seq: 0,
      kit: null,
      three: false,
      close: false,
      keep: false,
      size: null,
      dpr: 1,
    });
    expect(parseArgs(["out", "--lookdev"])).toBe("--lookdev needs scene names, or all");
    expect(parseArgs(["out", "--lookdev", "all", "--review"])).toBe(
      "--lookdev and --review are separate runs",
    );
    expect(parseArgs(["out", "--lookdev", "all", "--chat", "crowd-15"])).toBe(
      "--lookdev draws its own crowd, not --chat",
    );
    expect(parseArgs(["out", "--stills"])).toBe("--stills only works with --lookdev");
  });

  it("takes --citizen as a run of its own, with no game shots", () => {
    expect(parseArgs(["out", "--citizen"])).toEqual({
      outDir: "out",
      shots: [],
      review: false,
      baseline: null,
      ...NONE,
      citizen: true,
    });
    expect(parseArgs(["out", "--citizen", "--review"])).toBe(
      "--citizen is a run of its own, without --review, --lookdev or --chat",
    );
  });

  it("takes --landing as a run of its own, with no game shots", () => {
    expect(parseArgs(["out", "--landing"])).toEqual({
      outDir: "out",
      shots: [],
      review: false,
      baseline: null,
      ...NONE,
      landing: true,
    });
    for (const other of [["--citizen"], ["--review"], ["--lookdev", "all"], ["--chat", "crowd-15"]])
      expect(parseArgs(["out", "--landing", ...other])).toBe(
        "--landing is a run of its own, without --citizen, --review, --lookdev or --chat",
      );
  });

  it("says what is wrong instead of guessing", () => {
    expect(parseArgs(["out", "--review", "--baseline"])).toBe("--baseline needs a folder");
    expect(parseArgs(["out", "--baseline", "--review"])).toBe("--baseline needs a folder");
    expect(parseArgs(["out", "--baseline", "before"])).toBe("--baseline only works with --review");
    expect(parseArgs(["out", "--reveiw"])).toBe("unknown option --reveiw");
    expect(parseArgs(["out", ""])).toBe("an argument is empty");
    expect(parseArgs(["out", "--review", "--baseline", ""])).toBe("--baseline needs a folder");
  });

  it("takes --kit for a crowd's shots, and refuses it anywhere else", () => {
    expect(parseArgs(["out", "--kit", "mixed", "fight:2163"])).toMatchObject({
      shots: ["fight:2163"],
      chat: "crowd-15",
      kit: "mixed",
    });
    expect(parseArgs(["out", "--kit"])).toBe("--kit needs a kit file's name");
    expect(parseArgs(["out", "--kit", "../x"])).toBe("--kit needs a kit file's name");
    for (const other of [["--review"], ["--chat", "none"], ["--citizen"], ["--lookdev", "all"]])
      expect(parseArgs(["out", "--kit", "mixed", ...other])).toBe(
        "--kit dresses a crowd's shots, so it works with shots and a crowd only",
      );
  });
});
