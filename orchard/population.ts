export const foundingCast = [
  "LuckyLuka_",
  "OatmilkOtis",
  "Ravenclaw_Rae",
  "SirNapsAlot",
  "brb_snacks",
  "dunkmaster3000",
  "frogsong_",
  "goofguy",
  "joshyboy88",
  "moss_and_mud",
  "pixel_pete",
  "quietkoala",
  "tinytoaster",
  "xXxKittyKatxXx",
  "zzz_jen",
];
export const clothDyes = {
  madder: ["#421f2b", "#9e3434", "#ec8662", "#f3c478"],
  indigo: ["#18213b", "#304f83", "#859fbd", "#dfd3af"],
  myrtle: ["#17302c", "#27624f", "#91b68a", "#e7ba75"],
  mulberry: ["#372138", "#754261", "#c38193", "#f5e6c6"],
};
export const hairstyles: Record<string, number> = { braid: 11, knot: 5, crop: 7, flowers: 3 };
export const garments: Record<string, number> = { apron: 7, gown: 3, coat: 10, fleece: 14 };
type Look = { face: number; dye: string | null; hair: string | null; garment: string | null };
type Citizen = { index: number; name: string; identity: number; look: Look };
export function startingLook(name: string, identity: number): Look {
  const founder = foundingCast.indexOf(name);
  if (founder >= 0) return { face: founder, dye: null, hair: null, garment: null };
  const palette = Object.keys(clothDyes);
  return {
    face: identity % foundingCast.length,
    dye: palette[Math.floor(identity / foundingCast.length) % palette.length]!,
    hair: Object.keys(hairstyles)[Math.floor(identity / 61) % 4]!,
    garment: Object.keys(garments)[Math.floor(identity / 251) % 4]!,
  };
}
// Preserve settled faces first, then reserve free founder designs.
export function assignLikenesses(crew: Citizen[], settled = 0) {
  const taken = new Set(crew.slice(0, settled).map((m) => m.look.face));
  const waiting = new Set<Citizen>();
  for (const member of crew.slice(settled)) {
    if (!foundingCast.includes(member.name)) continue;
    if (taken.has(member.look.face)) waiting.add(member);
    else taken.add(member.look.face);
  }
  const outfits = new Set(
    crew.slice(0, settled).map(({ look }) => look.garment + ":" + look.hair + ":" + look.dye),
  );
  const dyes = Object.keys(clothDyes);
  for (const member of crew) {
    if (member.index < settled || foundingCast.includes(member.name)) continue;
    const look = member.look;
    if (taken.has(look.face)) waiting.add(member);
    else taken.add(look.face);
    const first = dyes.indexOf(look.dye ?? "");
    for (let i = 0; i < dyes.length; i++) {
      const dye = dyes[(first + i) % dyes.length]!;
      const key = look.garment + ":" + look.hair + ":" + dye;
      if (outfits.has(key)) continue;
      outfits.add(key);
      look.dye = dye;
      break;
    }
  }
  const spare = foundingCast.map((_, slot) => slot).filter((slot) => !taken.has(slot));
  const assigned = crew.filter((m) => !waiting.has(m)).map((m) => m.look);
  const counts = foundingCast.map(() => 0);
  const used = new Set<string>(),
    combinations = new Set<string>();
  function remember(look: Look) {
    counts[look.face] = (counts[look.face] ?? 0) + 1;
    const key = [look.garment, look.hair, look.dye].join(":");
    used.add(key);
    combinations.add(look.face + ":" + key);
  }
  for (const look of assigned) remember(look);
  for (const member of waiting) {
    const look = member.look;
    if (spare.length) {
      const index = Math.floor(member.identity / foundingCast.length) % spare.length;
      look.face = spare.splice(index, 1)[0]!;
    } else {
      // A founder's default cut and hair use their face index in portrait.js.
      const free = (face: number) => counts[face]! < 2;
      if (!free(look.face)) look.face = foundingCast.findIndex((_, face) => free(face));
      if (look.face < 0) {
        look.face = counts.indexOf(Math.min(...counts));
      }
      const prior = assigned.find((other) => other.face === look.face)!;
      // Several founder portraits use variants of the same silhouette.
      const locks = hairstyles[prior.hair ?? ""] ?? prior.face;
      const family = ({ 0: 11, 2: 5, 12: 5, 9: 3 } as Record<number, number>)[locks] ?? locks;
      const hair = Object.keys(hairstyles).filter((key) => hairstyles[key] !== family);
      const native = [
        "myrtle",
        "madder",
        "mulberry",
        "madder",
        "indigo",
        "myrtle",
        "mulberry",
        "madder",
        "myrtle",
        "myrtle",
        "indigo",
        "indigo",
        "madder",
        "mulberry",
        "indigo",
      ];
      const cloth = prior.dye ?? native[prior.face];
      const cuts = Object.keys(garments).filter(
        (key) => garments[key] !== (garments[prior.garment ?? ""] ?? prior.face),
      );
      const peers = assigned.filter((other) => other.face === look.face);
      const distinct = [];
      const newDyes = new Set(dyes);
      for (const peer of peers) newDyes.delete(peer.dye ?? native[peer.face]!);
      const choices = [];
      const alternatives = [];
      for (const cut of cuts)
        for (const style of hair)
          for (const dye of dyes) {
            const key = [cut, style, dye].join(":");
            if (!combinations.has(look.face + ":" + key))
              alternatives.push({ garment: cut, hair: style, dye });
            if (
              peers.length > 1 &&
              peers.every(
                (other) =>
                  Number(other.garment === cut) +
                    Number(other.hair === style) +
                    Number(other.dye === dye) <=
                  1,
              )
            )
              distinct.push({ garment: cut, hair: style, dye });
            if (dye !== cloth && !used.has(key)) choices.push({ garment: cut, hair: style, dye });
          }
      const fresh = distinct.filter((look) => newDyes.has(look.dye));
      const pool = fresh.length ? fresh : distinct;
      const varied = pool.filter((look) =>
        peers.every((p) => p.hair !== look.hair && p.garment !== look.garment),
      );
      const available = varied.length
        ? varied
        : pool.length
          ? pool
          : choices.length
            ? choices
            : alternatives;
      if (available.length) Object.assign(look, available[member.identity % available.length]);
    }
    assigned.push(look);
    remember(look);
  }
}
