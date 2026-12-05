import { describe, expect, it } from "vitest";
import { faceWidth, glyphsOf } from "./faces.ts";
import { lossText } from "./stage.ts";
import { measure } from "./surface.ts";

// Widths measureText gives in headless Chromium in the capture container. The
// full check is tools/capture/src/faces.ts; these keep a broken table out of
// the gate, which has no browser.
describe("lettering widths without a browser", () => {
  it("are the browser's for names the look pass on #541 measured, at 20 px", () => {
    expect(measure("roman", 20, "mossy_dan")).toBe(90);
    expect(measure("roman", 20, "xXxKittyKatxXx")).toBe(148);
    expect(measure("roman", 20, "NotABot_")).toBe(89);
    expect(measure("roman", 20, "definitely_not_a_goblin_7")).toBe(216);
  });

  it("make the ligatures, so fi is one glyph and ffi another", () => {
    expect(glyphsOf("roman", "fi")).toHaveLength(1);
    expect(glyphsOf("roman", "ffi")).toHaveLength(1);
    expect(glyphsOf("roman", "fl")).toHaveLength(1);
    expect(faceWidth("roman", 20, "fi")).toBe(12);
  });

  it("kern as Chromium does, half a pair's kerning to each glyph and each glyph on a whole pixel", () => {
    expect(faceWidth("roman", 20, "AV")).toBe(27);
    expect(faceWidth("roman", 32, "To")).toBe(39);
    expect(faceWidth("roman", 32, "inyT")).toBe(64);
    expect(faceWidth("roman", 32, "TinyTurnip")).toBe(157);
    expect(faceWidth("italic", 24, "xTinyWalrusx")).toBe(129);
  });

  it("count a character the face lacks as half the size, a stand-in and not the browser's width", () => {
    expect(faceWidth("roman", 20, "mossy_dan\u{1F600}")).toBe(100);
  });

  it("throw at a size the table has no advances for", () => {
    expect(() => faceWidth("roman", 28, "mossy_dan")).toThrow(/28 px/);
  });

  it("set the shield's loss in a character the face has", () => {
    expect(lossText(12.4)).toBe("–12%");
    expect(lossText(0.4)).toBe("0%");
    expect(glyphsOf("roman", lossText(12.4))).not.toContain(-1);
  });
});
