import { afterEach, expect, it, vi } from "vitest";
import { NO_HAUL } from "./citizen-sheet.ts";
import { Draw } from "./draw.ts";
import { lookOf } from "./figure.ts";
import { ACT } from "./fray.ts";
import { drawLiveCitizen, groundFigure } from "./live-citizen.ts";
import type { Surface } from "./surface.ts";

afterEach(() => vi.unstubAllGlobals());

it("selects the family's contact drawing and keeps the pickup, hit and down distinct", () => {
  const look = lookOf(9);
  const body = { x: 0, y: 0, z: 0, face: -1, since: 0, act: ACT.idle as number, ink: 1, wake: 0 };
  const c = { look, body, id: look.id, chest: false, weapon: "blade" as const, life: 0.16 };
  for (const [weapon, since, drawing] of [
    ["blade", 0.24, "contact"],
    ["maul", 0.43, "maulContact"],
    ["spear", 0.31, "thrustContact"],
    ["bow", 0.16, "loose"],
  ] as const)
    expect(
      groundFigure({ ...c, weapon, body: { ...body, act: ACT.swing, since } }, NO_HAUL),
    ).toMatchObject({ drawing, face: -1, kit: { family: weapon } });
  for (const [act, drawing] of [
    [ACT.take, "take"],
    [ACT.hurt, "hit"],
    [ACT.thrown, "fall"],
    [ACT.down, "down"],
  ] as const)
    expect(groundFigure({ ...c, body: { ...body, act } }, NO_HAUL).drawing).toBe(drawing);
});

it("reuses the bitmap at a new foot position and separates visible kit, dye, facing and cover", () => {
  const ctx = {
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    fill() {},
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
  const sprite = vi.fn<NonNullable<Surface["sprite"]>>(() => true);
  const d = new Draw({ sprite } as unknown as Surface);
  const look = lookOf(7);
  const art = {
    drawing: "stand",
    face: -1,
    kit: { family: "spear", head: 2, coat: 3, base: 2 },
  } as const;
  drawLiveCitizen(d, look, art, 100, 200, 40);
  drawLiveCitizen(d, look, art, 103.5, 199.25, 40);
  const [first, moved] = sprite.mock.calls;
  expect(moved?.[0]).toBe(first?.[0]);
  expect((moved?.[1] ?? 0) - (first?.[1] ?? 0)).toBe(3.5);
  expect((moved?.[2] ?? 0) - (first?.[2] ?? 0)).toBe(-0.75);
  drawLiveCitizen(d, look, art, 100, 200, 40, true);
  drawLiveCitizen(d, look, { ...art, face: 1 }, 100, 200, 40);
  drawLiveCitizen(d, { ...look, hood: 0x123456 }, art, 100, 200, 40);
  drawLiveCitizen(d, look, { ...art, kit: { ...art.kit, coat: 0 } }, 100, 200, 40);
  drawLiveCitizen(d, look, art, 100, 200, 60);
  drawLiveCitizen(d, look, { ...art, drawing: "down" }, 100, 200, 40);
  expect(new Set(sprite.mock.calls.map(([bitmap]) => bitmap)).size).toBe(7);
});
