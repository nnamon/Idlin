// The capture command's arguments, parsed apart from the rest so they can be tested.

export interface Args {
  readonly outDir: string;
  /** Named single frames, as `name:tick[:width[:height]]`: the tick of the city's first cycles to draw. */
  readonly shots: readonly string[];
  readonly review: boolean;
  /** A folder holding an earlier review's storyboard to compare with. */
  readonly baseline: string | null;
  /** A crowd file in content/chat/, by name, whose chatters are the citizens of the shots. */
  readonly chat: string | null;
  /** The look-development scenes to shoot (`all` for every one), or null for the game itself. */
  readonly lookdev: readonly string[] | null;
  /** With `--lookdev`: stills only, without the bursts, clips and bench. */
  readonly stills: boolean;
  /** Every page of the citizen sheet (`?citizen=<page>`) instead of the game. */
  readonly citizen: boolean;
  /** Every page of the landing set's sheet (`?landing=<page>`) instead of the game. */
  readonly landing: boolean;
  /** With shots: names, numbers and the corners on (`--no-names` turns them off). */
  readonly names: boolean;
  /** With shots: frames to time after each one (`--bench <n>`), saved beside it; 0 for none. */
  readonly bench: number;
  /** With shots: frames to save after each one, a sixth of a tick apart (`--seq <n>`); 0 for none. */
  readonly seq: number;
  /** With shots: a kit file in content/kits/, by name, that starts the crowd dressed (`--kit`). */
  readonly kit: string | null;
  /**
   * With shots: the landing drawn by the 3D renderer (`--3d`, the viewer's `?3d`). With
   * `--citizen`: the lit citizen's sheet (`?citizen3d=<page>`) in place of the 2D one.
   */
  readonly three: boolean;
  /** With shots: the 3D landing's camera on one fighting citizen at 250 px (`--close`, `?3d=close`). */
  readonly close: boolean;
  /**
   * With shots: one page for them all (`--keep`), each later shot run on from the one before
   * and drawn every 10 ticks on the way, as a page left open draws, instead of a page opened
   * at its tick, which sees only the last 20 seconds before it. Shots must then be in order.
   */
  readonly keep: boolean;
  /** With shots: more of the viewer's query string (`--query mock=b`), for lookdev switches. */
  readonly query: string | null;
}

/** Transit, the landing set down, the peace and the siege of the first cycle. */
const DEFAULT_SHOTS = ["transit:300", "legs:1800", "peace:3000", "siege:6600"];

/** Returns the arguments, or a message saying what is wrong with them. */
export function parseArgs(argv: readonly string[]): Args | string {
  const plain: string[] = [];
  let review = false;
  let stills = false;
  let citizen = false;
  let landing = false;
  let baseline: string | null = null;
  let chat: string | null = null;
  let lookdev: string[] | null = null;
  let names = true;
  let bench = 0;
  let seq = 0;
  let kit: string | null = null;
  let three = false;
  let close = false;
  let keep = false;
  let query: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === "") return "an argument is empty";
    if (arg === "--review") review = true;
    else if (arg === "--keep") keep = true;
    else if (arg === "--query") {
      const value = argv[++i];
      if (!value || !/^[a-z0-9=&_.-]{1,200}$/i.test(value)) return "--query needs k=v&k=v";
      query = value;
    }
    else if (arg === "--no-names") names = false;
    else if (arg === "--3d") three = true;
    else if (arg === "--close") {
      three = true;
      close = true;
    } else if (arg === "--bench") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 1 || value > 10_000)
        return "--bench needs a number of frames from 1 to 10000";
      bench = value;
    } else if (arg === "--seq") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 1 || value > 600)
        return "--seq needs a number of frames from 1 to 600";
      seq = value;
    } else if (arg === "--stills") stills = true;
    else if (arg === "--citizen") citizen = true;
    else if (arg === "--landing") landing = true;
    else if (arg === "--baseline") {
      const value = argv[++i];
      if (!value || value.startsWith("--")) return "--baseline needs a folder";
      baseline = value;
    } else if (arg === "--chat") {
      const value = argv[++i];
      if (!value || !/^[a-z0-9_-]{1,64}$/.test(value)) return "--chat needs a crowd file's name";
      chat = value;
    } else if (arg === "--kit") {
      const value = argv[++i];
      if (!value || !/^[a-z0-9_-]{1,64}$/.test(value)) return "--kit needs a kit file's name";
      kit = value;
    } else if (arg === "--lookdev") {
      const value = argv[++i];
      if (!value || value.startsWith("--")) return "--lookdev needs scene names, or all";
      lookdev = value.split(",").filter((name) => name !== "");
    } else if (arg.startsWith("--")) return `unknown option ${arg}`;
    else plain.push(arg);
  }
  if (baseline !== null && !review) return "--baseline only works with --review";
  // The review always hears the 15-chatter crowd, so two runs of it compare.
  if (chat !== null && review) return "--chat works with shots, not with --review";
  if (lookdev !== null && review) return "--lookdev and --review are separate runs";
  if (lookdev !== null && chat !== null) return "--lookdev draws its own crowd, not --chat";
  if (stills && lookdev === null) return "--stills only works with --lookdev";
  if (citizen && (review || lookdev !== null || chat !== null))
    return "--citizen is a run of its own, without --review, --lookdev or --chat";
  if (landing && (citizen || review || lookdev !== null || chat !== null))
    return "--landing is a run of its own, without --citizen, --review, --lookdev or --chat";
  if (
    (!names || close || keep || bench > 0 || seq > 0) &&
    (review || lookdev !== null || citizen || landing)
  )
    return "--no-names, --close, --keep, --bench and --seq work with shots only";
  if (three && (review || lookdev !== null || landing))
    return "--3d works with shots, or with --citizen for the lit citizen's sheet";
  if (kit !== null && (review || lookdev !== null || citizen || landing || chat === "none"))
    return "--kit dresses a crowd's shots, so it works with shots and a crowd only";
  const [outDir = "captures/manual", ...shots] = plain;
  return {
    outDir,
    shots:
      shots.length > 0 || review || lookdev !== null || citizen || landing ? shots : DEFAULT_SHOTS,
    review,
    baseline,
    chat:
      review || lookdev !== null || citizen || landing || chat === "none"
        ? null
        : (chat ?? "crowd-15"),
    lookdev,
    stills,
    citizen,
    landing,
    names,
    bench,
    seq,
    kit,
    three,
    close,
    keep,
    query,
  };
}
