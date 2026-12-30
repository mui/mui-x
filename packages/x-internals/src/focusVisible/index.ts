type CssLength = string | number;

const toCssLength = (value: CssLength) => (typeof value === 'number' ? `${value}px` : value);

export function getFocusVisibleReach({
  outlineWidth = 0,
  outlineOffset = 0,
}: {
  outlineWidth?: CssLength;
  outlineOffset?: CssLength;
}) {
  if (typeof outlineWidth === 'number' && typeof outlineOffset === 'number') {
    return `${Math.max(0, outlineWidth + outlineOffset)}px`;
  }
  return `max(0px, ${toCssLength(outlineWidth)} + ${toCssLength(outlineOffset)})`;
}
