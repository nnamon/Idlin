type Hand = {
  booking?: unknown;
  settingTrip?: unknown;
  garden?: unknown;
  embroidery?: unknown;
};
type Jobs = {
  freight?: { driver?: object; porter?: object; smith?: object } | null;
  kiln?: { maker: object } | null;
  hawk?: { keeper: object } | null;
  commission?: { client: object; maker: object } | null;
};
type Shift = "freight" | "kiln" | "mews" | "garden" | "loan" | "loom" | "anvil" | "bottle";

// Only consult jobs already booked for this crossing. Later records can
// still describe the previous crossing. The upper and lower decks separate
// garden and mews workers from freight and the two sides of a glass loan.
export function available(town: Jobs, member: Hand, shift: Shift, garden = member.garden) {
  if (shift === "freight") return !member.settingTrip;
  if (member.booking) return false;
  if (shift === "mews" || shift === "garden") return member !== town.kiln?.maker;
  if (member === town.freight?.driver || member === town.freight?.porter) return false;
  if (shift === "kiln") return true;
  if (member === town.kiln?.maker) return false;
  if (shift === "loan") return true;
  if (
    member === town.hawk?.keeper ||
    member === town.commission?.maker ||
    member === town.commission?.client
  )
    return false;
  // Bottling is work at the garden press during an existing shift.
  if (shift === "bottle") return !!member.garden && member !== town.freight?.smith;
  return !garden && (shift === "loom" || !member.embroidery);
}

export function canBottle(town: Jobs & { phase: string; expedition?: unknown }, member: Hand) {
  return town.phase === "travel" && !town.expedition && available(town, member, "bottle");
}

export function loomHand(
  town: Jobs & { crew: Hand[]; iron: number; parts: number },
  member: Hand,
  pending: number,
  trade: "iron" | "oil" | null,
  garden = member.garden,
) {
  // A sole smith can weave a paid order when the forge has no work.
  return (
    available(town, member, "loom", garden) &&
    (!trade || (town.crew.length === 1 && pending > 0 && (!town.iron || town.parts >= 3)))
  );
}

type Bookings<T> = Record<
  | "bookShops"
  | "assignFreight"
  | "planKiln"
  | "bookMews"
  | "bookGarden"
  | "bookCommission"
  | "dressCourt"
  | "staffAnvil",
  (town: T) => void
>;
export function book<T>(town: T, jobs: Bookings<T>) {
  jobs.bookShops(town);
  jobs.assignFreight(town);
  jobs.planKiln(town);
  jobs.bookMews(town);
  jobs.bookGarden(town);
  jobs.bookCommission(town);
  jobs.dressCourt(town);
  jobs.staffAnvil(town);
}
