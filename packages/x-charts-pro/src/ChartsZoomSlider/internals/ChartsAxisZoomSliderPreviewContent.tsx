import * as React from 'react';
import { cleanId, selectorChartSeriesProcessed, useStore } from '@mui/x-charts/internals';
import type { AxisId, SeriesId } from '@mui/x-charts/internals';
import useId from '@mui/utils/useId';
import { seriesPreviewPlotMap } from './seriesPreviewPlotMap';

export interface ChartsAxisZoomSliderPreviewContentProps {
  axisId: AxisId;
  x: number;
  y: number;
  height: number;
  width: number;
  /**
   * If provided, only the series with these IDs will be shown in the preview.
   */
  seriesIds?: SeriesId[];
}

export function ChartsAxisZoomSliderPreviewContent(props: ChartsAxisZoomSliderPreviewContentProps) {
  const { axisId, x, y, width, height } = props;

  const store = useStore();
  const processedSeries = store.use(selectorChartSeriesProcessed);
  const id = useId();

  const children: React.JSX.Element[] = [];
  const clipId = cleanId(`zoom-preview-clip-${axisId}-${id}`);

  for (const [seriesType, Component] of seriesPreviewPlotMap) {
    const hasSeries = (processedSeries[seriesType]?.seriesOrder?.length ?? 0) > 0;

    if (hasSeries) {
      children.push(<Component key={seriesType} {...props} />);
    }
  }

  return (
    <React.Fragment>
      <clipPath id={clipId}>
        <rect x={x} y={y} width={width} height={height} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>{children}</g>
    </React.Fragment>
  );
}
