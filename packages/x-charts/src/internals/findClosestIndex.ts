import { getAsNumber } from './getAsNumber';

/**
 * Returns the index of the entry in `axisData` whose numeric value is closest
 * to `valueAsNumber`. Returns -1 if `axisData` is empty.
 */
export function findClosestIndex(axisData: readonly any[], valueAsNumber: number): number {
  let closestIndex = -1;
  let closestDistance = Infinity;
  let closestValue = -Infinity;

  for (let index = 0; index < axisData.length; index += 1) {
    const value = getAsNumber(axisData[index]);
    const distance = Math.abs(valueAsNumber - value);

    if (distance < closestDistance || (distance === closestDistance && value >= closestValue)) {
      closestIndex = index;
      closestDistance = distance;
      closestValue = value;
    }
  }

  return closestIndex;
}
