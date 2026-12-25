/**
 * A range of timestamps, with an exclusive end.
 */
export interface TimeRange {
  start: number;
  end: number;
}

/**
 * Returns the smallest range covering the parts of `range` that `covered` leaves out, or `null`
 * when it covers all of it.
 */
export function getMissingRange(range: TimeRange, covered: readonly TimeRange[]): TimeRange | null {
  const sorted = [...covered].sort((a, b) => a.start - b.start);
  let { start, end } = range;
  for (const entry of sorted) {
    if (entry.start > start) {
      break;
    }
    start = Math.max(start, entry.end);
  }
  if (start >= end) {
    return null;
  }
  sorted.sort((a, b) => b.end - a.end);
  for (const entry of sorted) {
    if (entry.end < end) {
      break;
    }
    end = Math.min(end, entry.start);
  }
  return { start, end };
}
