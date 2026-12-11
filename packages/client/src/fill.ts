// The live viewer's frame, sized to the window (#977). The layout is the window in CSS pixels,
// so lettering and the corner panels keep their size on screen and a wider window shows more
// ground. The drawing buffer is the layout times a pixel ratio: the screen's own, but at most 2
// and never more pixels than twice a 1920 by 1080 frame, which keeps the 3D renderer's cost
// near what it was on the fixed frame.

/** The most pixels the drawing buffer holds. */
export const MOST_PIXELS = 2 * 1920 * 1080;
/** The highest pixel ratio the buffer is drawn at, whatever the screen's. */
export const MOST_RATIO = 2;

export interface FrameSize {
  /** The frame's layout size in CSS pixels. */
  readonly w: number;
  readonly h: number;
  /** Buffer pixels per layout pixel. */
  readonly ratio: number;
  /** The drawing buffer's size in pixels. */
  readonly bufferW: number;
  readonly bufferH: number;
}

/** The frame for a window `width` by `height` CSS pixels on a screen of pixel ratio `dpr`. */
export function frameSize(width: number, height: number, dpr: number): FrameSize {
  const w = Math.max(1, Math.round(Number.isFinite(width) ? width : 1));
  const h = Math.max(1, Math.round(Number.isFinite(height) ? height : 1));
  const screen = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const ratio = Math.min(MOST_RATIO, screen, Math.sqrt(MOST_PIXELS / (w * h)));
  // Rounding up could take the buffer a pixel past the cap; down keeps it inside.
  return {
    w,
    h,
    ratio,
    bufferW: Math.max(1, Math.floor(w * ratio)),
    bufferH: Math.max(1, Math.floor(h * ratio)),
  };
}
