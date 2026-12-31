import { deg2rad } from '../internals/angleConversion';

/**
 * Returns the ratio of the arc bounding box and its center.
 * @param startAngle The start angle (in deg)
 * @param endAngle The end angle (in deg)
 */
export function getArcRatios(startAngle: number, endAngle: number) {
  // Include the center of the gauge in the bounds.
  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;

  function includeAngle(angle: number) {
    const radians = deg2rad(angle);
    const x = Math.sin(radians);
    const y = -Math.cos(radians);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }

  includeAngle(startAngle);
  includeAngle(endAngle);

  // Add cardinal points included in the arc
  const minAngle = Math.min(startAngle, endAngle);
  const maxAngle = Math.max(startAngle, endAngle);

  const initialAngle = Math.floor(minAngle / 90) * 90;

  for (let step = 1; step <= 4; step += 1) {
    const cardinalAngle = initialAngle + step * 90;
    if (cardinalAngle < maxAngle) {
      includeAngle(cardinalAngle);
    }
  }

  return {
    cx: -minX / (maxX - minX),
    cy: -minY / (maxY - minY),
    minX,
    maxX,
    minY,
    maxY,
  };
}

function radiusAtEdge(space: number, extent: number) {
  const ratio = Math.abs(extent);
  return ratio < 0.00001 ? Infinity : space / ratio;
}

export function getAvailableRadius(
  cx: number,
  cy: number,
  width: number,
  height: number,
  {
    minX,
    maxX,
    minY,
    maxY,
  }: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  },
) {
  return Math.min(
    radiusAtEdge(cx, minX),
    radiusAtEdge(width - cx, maxX),
    radiusAtEdge(cy, minY),
    radiusAtEdge(height - cy, maxY),
  );
}
