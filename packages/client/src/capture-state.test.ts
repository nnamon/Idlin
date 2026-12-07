import { ADVENTURER } from "@idlin/sim";
import { expect, it } from "vitest";
import { countCitizens } from "./capture-state.ts";

it("counts only citizens in capture state", () => {
  const monsters = [{ kind: "fodder" }, { kind: "brute" }];
  expect(countCitizens(monsters)).toBe(0);
  expect(countCitizens([...monsters, { kind: ADVENTURER }])).toBe(1);
});
