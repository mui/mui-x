import type { LineSeriesType, ShowMarkParams } from '../models/seriesType/line';

export const MARK_RADIUS = 5;
export const MARK_STROKE_WIDTH = 2;
export const HIGHLIGHT_RADIUS = 5;

export function isMarkShown(showMark: LineSeriesType['showMark'], params: ShowMarkParams) {
  if (!showMark || showMark === 'start' || showMark === 'end') {
    return false;
  }
  return showMark === true || showMark(params);
}
