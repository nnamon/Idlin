// A landing worker pays once at the quay and carries one unit to the far stop.
// The threshold stops new work. It doesn't cancel a batch already in flight.
type Recipe = {
  input: "oil" | "iron";
  output: "fuel" | "parts";
  cost: number;
  largeCrewCost: number;
  stopAt: number;
  idle: string;
  working: string;
};

export const recipes = {
  "still-v1": {
    input: "oil",
    output: "fuel",
    cost: 1,
    largeCrewCost: 2,
    stopAt: 3,
    idle: "Tending the still",
    working: "Refining oil",
  },
  "forge-v1": {
    input: "iron",
    output: "parts",
    cost: 1,
    largeCrewCost: 2,
    stopAt: 3,
    idle: "Tending the forge",
    working: "Forging fittings",
  },
} as const satisfies Record<string, Recipe>;

// Saves identify paid batches by role. Keep these bindings when adding recipes.
export function landingRecipe(role: number) {
  if (role === 2) return recipes["still-v1"];
  if (role === 3) return recipes["forge-v1"];
  return undefined;
}

export function batchCost(recipe: Recipe, citizens: number) {
  return citizens < 10 ? recipe.cost : recipe.largeCrewCost;
}
