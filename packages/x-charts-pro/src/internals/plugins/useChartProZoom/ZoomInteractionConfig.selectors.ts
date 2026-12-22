import { createSelector } from '@base-ui/utils/store';
import { selectorChartZoomState } from './useChartProZoom.selectors';
import type {
  DefaultizedZoomInteractionConfig,
  ZoomInteractionName,
  PanInteractionName,
} from './ZoomInteractionConfig.types';

export const selectorZoomInteractionConfig: (
  state: Parameters<typeof selectorChartZoomState>[0],
  interactionName: ZoomInteractionName,
) => NonNullable<DefaultizedZoomInteractionConfig['zoom'][ZoomInteractionName]> | null =
  createSelector(
    selectorChartZoomState,
    (zoomState, interactionName: ZoomInteractionName) =>
      zoomState.zoomInteractionConfig.zoom[interactionName] ?? null,
  );

export const selectorPanInteractionConfig: (
  state: Parameters<typeof selectorChartZoomState>[0],
  interactionName: PanInteractionName,
) => NonNullable<DefaultizedZoomInteractionConfig['pan'][PanInteractionName]> | null =
  createSelector(
    selectorChartZoomState,
    (zoomState, interactionName: PanInteractionName) =>
      zoomState.zoomInteractionConfig.pan[interactionName] ?? null,
  );
