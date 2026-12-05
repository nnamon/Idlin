// Reads what lettering widths need from a TrueType file: units per em, the
// character map, each glyph's advance, the `kern` table, and the ligatures of
// the GSUB features a browser applies by default to Latin text with no
// language set. Written for the three IM Fell files in assets/fonts/, and it
// throws on anything in a file it doesn't read (a GPOS table, a cmap or kern
// format they don't use) rather than get a width wrong.

export interface Font {
  upm: number;
  /** Character code to glyph id. */
  cmap: Map<number, number>;
  /** Advance by glyph id, in font units. */
  advances: number[];
  /** Kerning pairs [left, right, units]. */
  kern: [number, number, number][];
  /** Ligature lookups in the order they apply: each a list of [glyphs in, glyph out]. */
  ligatures: [number[], number][][];
  /** Default features in the file that this doesn't read. */
  skipped: string[];
}

/** The GSUB features HarfBuzz turns on by default for horizontal Latin text. */
const DEFAULT_FEATURES = new Set(["ccmp", "locl", "rlig", "liga", "clig", "calt", "rvrn"]);

export function readFont(b: Buffer, name: string): Font {
  const u16 = (o: number): number => b.readUInt16BE(o);
  const i16 = (o: number): number => b.readInt16BE(o);
  const tables = new Map<string, number>();
  for (let i = 0; i < u16(4); i++) {
    const o = 12 + i * 16;
    tables.set(b.toString("latin1", o, o + 4), b.readUInt32BE(o + 8));
  }
  const at = (tag: string): number => {
    const o = tables.get(tag);
    if (o === undefined) throw new Error(`${name} has no ${tag} table`);
    return o;
  };
  if (tables.has("GPOS")) throw new Error(`${name} has a GPOS table, which this doesn't read`);

  const upm = u16(at("head") + 18);
  const glyphs = u16(at("maxp") + 4);
  const metrics = u16(at("hhea") + 34);
  const advances: number[] = [];
  for (let g = 0; g < glyphs; g++) advances.push(u16(at("hmtx") + Math.min(g, metrics - 1) * 4));

  // The Windows Unicode subtable, format 4: these files have nothing past U+FFFF.
  const cmap = new Map<number, number>();
  const c = at("cmap");
  for (let i = 0; i < u16(c + 2); i++) {
    const rec = c + 4 + i * 8;
    if (u16(rec) !== 3 || u16(rec + 2) !== 1) continue;
    const s = c + b.readUInt32BE(rec + 4);
    if (u16(s) !== 4) throw new Error(`${name}: cmap subtable format ${u16(s)}`);
    const segs = u16(s + 6) / 2;
    const ends = s + 14;
    const starts = ends + segs * 2 + 2;
    const deltas = starts + segs * 2;
    const offsets = deltas + segs * 2;
    for (let k = 0; k < segs; k++) {
      const start = u16(starts + k * 2);
      const end = u16(ends + k * 2);
      const delta = i16(deltas + k * 2);
      const ro = u16(offsets + k * 2);
      for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
        let g = ro === 0 ? cp + delta : u16(offsets + k * 2 + ro + (cp - start) * 2);
        if (ro !== 0 && g !== 0) g += delta;
        g &= 0xffff;
        if (g !== 0) cmap.set(cp, g);
      }
    }
  }
  if (cmap.size === 0) throw new Error(`${name}: no Windows Unicode cmap`);

  // The kern table: version 0, horizontal format 0 subtables.
  const kern: [number, number, number][] = [];
  const k = at("kern");
  if (u16(k) !== 0) throw new Error(`${name}: kern version ${u16(k)}`);
  let sub = k + 4;
  for (let t = 0; t < u16(k + 2); t++) {
    const coverage = u16(sub + 4);
    if (coverage !== 1) throw new Error(`${name}: kern subtable coverage ${coverage}`);
    for (let p = 0; p < u16(sub + 6); p++) {
      const o = sub + 14 + p * 6;
      kern.push([u16(o), u16(o + 2), i16(o + 4)]);
    }
    sub += u16(sub + 2);
  }

  // GSUB: the default features of the latn script's default language, in lookup order.
  const g = at("GSUB");
  const scriptList = g + u16(g + 4);
  const featureList = g + u16(g + 6);
  const lookupList = g + u16(g + 8);
  let langSys = -1;
  for (let i = 0; i < u16(scriptList); i++) {
    const rec = scriptList + 2 + i * 6;
    const tag = b.toString("latin1", rec, rec + 4);
    const script = scriptList + u16(rec + 4);
    if ((tag === "latn" || (tag === "DFLT" && langSys < 0)) && u16(script) !== 0)
      langSys = script + u16(script);
  }
  if (langSys < 0) throw new Error(`${name}: no default language for latn`);
  const featureIndices: number[] = [];
  if (u16(langSys + 2) !== 0xffff) featureIndices.push(u16(langSys + 2));
  for (let i = 0; i < u16(langSys + 4); i++) featureIndices.push(u16(langSys + 6 + i * 2));
  const lookups = new Set<number>();
  const skipped = new Set<string>();
  for (const f of featureIndices) {
    const rec = featureList + 2 + f * 6;
    const tag = b.toString("latin1", rec, rec + 4);
    if (!DEFAULT_FEATURES.has(tag)) continue;
    const feature = featureList + u16(rec + 4);
    for (let i = 0; i < u16(feature + 2); i++) {
      const l = u16(feature + 4 + i * 2);
      const type = u16(lookupList + u16(lookupList + 2 + l * 2));
      if (type === 4) lookups.add(l);
      else skipped.add(`${tag} (lookup ${l}, type ${type})`);
    }
  }
  const coverageOf = (o: number): number[] => {
    const out: number[] = [];
    if (u16(o) === 1) for (let i = 0; i < u16(o + 2); i++) out.push(u16(o + 4 + i * 2));
    else
      for (let i = 0; i < u16(o + 2); i++)
        for (let x = u16(o + 4 + i * 6); x <= u16(o + 6 + i * 6); x++) out.push(x);
    return out;
  };
  const ligatures: [number[], number][][] = [];
  for (const l of [...lookups].sort((a, z) => a - z)) {
    const lookup = lookupList + u16(lookupList + 2 + l * 2);
    const list: [number[], number][] = [];
    for (let s = 0; s < u16(lookup + 4); s++) {
      const st = lookup + u16(lookup + 6 + s * 2);
      if (u16(st) !== 1) throw new Error(`${name}: ligature subtable format ${u16(st)}`);
      const first = coverageOf(st + u16(st + 2));
      for (let set = 0; set < u16(st + 4); set++) {
        const ls = st + u16(st + 6 + set * 2);
        for (let i = 0; i < u16(ls); i++) {
          const lig = ls + u16(ls + 2 + i * 2);
          const seq = [first[set] as number];
          for (let n = 1; n < u16(lig + 2); n++) seq.push(u16(lig + 4 + (n - 1) * 2));
          list.push([seq, u16(lig)]);
        }
      }
    }
    ligatures.push(list);
  }
  return { upm, cmap, advances, kern, ligatures, skipped: [...skipped] };
}
