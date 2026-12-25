/**
 * Anchor of the paint-stable window content.
 *
 * The rows render inside a `windowContent` box whose `paddingTop` places them at
 * `offsetTop - anchorTop`, cancelled visually by a `translateY` of the same magnitude.
 * Retained rows keep their offsets inside the composited layer for as long as the anchor holds, so only
 * entering rows rasterize — and every anchor move costs one whole-window raster.
 *
 * The anchor is therefore held while the scroll moves and re-quantized once it settles,
 * where that raster lands with nothing moving to expose it. Two cases force a move
 * mid-scroll:
 * - the offset dropped below the anchor (scrolling up past it), as the pad cannot go
 *   negative;
 * - the pad grew past `MAX_ANCHOR_BLOCKS` blocks. Tiles only rasterize near the visible
 *   area, so a taller box costs the compositor tile bookkeeping rather than memory
 *   proportional to its height, but it isn't free — the cap bounds a scroll that never
 *   settles.
 *
 * Re-anchoring quantizes to `ANCHOR_BLOCK` instead of landing on the offset itself:
 * a zero pad would re-anchor again on the very next upward update, and what is left of
 * the pad is the slack an upward scroll consumes before paying for another raster.
 */
export const ANCHOR_BLOCK = 40_000;

/**
 * Hard cap on the pad, counted in `ANCHOR_BLOCK`s.
 */
export const MAX_ANCHOR_BLOCKS = 5;

const MAX_ANCHOR_PAD = ANCHOR_BLOCK * MAX_ANCHOR_BLOCKS;

function quantizeAnchor(offsetTop: number) {
  return Math.floor(offsetTop / ANCHOR_BLOCK) * ANCHOR_BLOCK;
}

/**
 * The anchor to use for `offsetTop`, given the current one. Returns the current anchor
 * whenever it can still be held.
 */
export function nextAnchorTop(anchorTop: number, offsetTop: number, isSettled: boolean) {
  const padTop = offsetTop - anchorTop;
  if (isSettled || padTop < 0 || padTop > MAX_ANCHOR_PAD) {
    return quantizeAnchor(offsetTop);
  }
  return anchorTop;
}

/**
 * Paint-stable window content.
 *
 * Rows paint into the sticky window's composited layer, which re-rasterizes any region
 * whose offset within the layer changes. Each render-context update moves the window in
 * the flow, so painting rows directly into it would shift every retained row and
 * re-rasterize the whole window — seen as blank frames at the leading edge on fast
 * scroll. Instead the rows live in a `windowContent` box with `paddingTop` of
 * `offsetTop - anchorTop` and a counter `translateY`: the visual position is unchanged,
 * but retained rows keep fixed layer offsets, so only entering rows rasterize. The
 * anchor is held while scrolling and re-quantized once it settles, so the unavoidable
 * whole-window raster lands with nothing moving to expose it (see the anchor comment above).
 *
 * Vertical axis only: column-direction updates still move every cell within the layer,
 * so they re-rasterize the whole window. A horizontal counter-translation would fix
 * that, but it sits above the sticky pinned cells, and sticky resolves in layout
 * coordinates before transforms apply — it would drag them off their clamped position.
 *
 * Avoid `will-change: transform` or a background on this box: neither reduces
 * invalidation here, and both regress text antialiasing and tile memory (a background
 * also turns the pad into painted content that invalidates on every change).
 */
export function padTopFor(offsetTop: number, anchorTop: number) {
  // Clamped: row positions can change without a context update (e.g. a row-height
  // change), and a negative padding would be dropped while the counter-translation kept
  // applying, displacing the rows. At least 1, so the rows' layer has unpainted area at the top
  // of the scroll as it does elsewhere: one painted edge to edge can count as opaque, which
  // would hide a `useScrollUnderlay` underlay and keep the browser from drawing it.
  return Math.max(1, offsetTop - anchorTop);
}
