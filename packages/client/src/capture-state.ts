import { type Actor, ADVENTURER } from "@idlin/sim";

/** Counts chatters' citizens aboard the city and out on the landing. */
export function countCitizens(actors: readonly Pick<Actor, "kind">[]): number {
  return actors.filter((actor) => actor.kind === ADVENTURER).length;
}
