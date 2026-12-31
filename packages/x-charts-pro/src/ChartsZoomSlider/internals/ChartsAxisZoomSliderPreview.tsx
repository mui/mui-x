import * as React from 'react';
import { styled } from '@mui/material/styles';
import { cleanId, selectorChartAxisZoomOptionsLookup, useStore } from '@mui/x-charts/internals';
import type { AxisId, SeriesId } from '@mui/x-charts/internals';
import { alpha } from '@mui/system';
import useId from '@mui/utils/useId';
import { selectorChartAxisZoomData } from '../../internals/plugins/useChartProZoom';
import { ChartsAxisZoomSliderPreviewContent } from './ChartsAxisZoomSliderPreviewContent';

const PreviewBackgroundRect = styled('rect', {
  slot: 'internal',
  shouldForwardProp: undefined,
})(({ theme }) => ({
  rx: 4,
  ry: 4,
  stroke: (theme.vars || theme).palette.grey[700],
  fill: alpha(theme.palette.grey[700], 0.4),
}));

interface ChartsAxisZoomSliderPreviewProps {
  axisId: AxisId;
  axisDirection: 'x' | 'y';
  reverse: boolean;
  x: number;
  y: number;
  height: number;
  width: number;
  /**
   * If provided, only the series with these IDs will be shown in the preview.
   */
  seriesIds?: SeriesId[];
}

export function ChartsAxisZoomSliderPreview({
  axisId,
  axisDirection,
  reverse,
  seriesIds,
  ...props
}: ChartsAxisZoomSliderPreviewProps) {
  return (
    <g {...props}>
      <PreviewRectangles
        {...props}
        axisId={axisId}
        axisDirection={axisDirection}
        reverse={reverse}
      />
      <rect {...props} fill="transparent" rx={4} ry={4} />
      <ChartsAxisZoomSliderPreviewContent axisId={axisId} seriesIds={seriesIds} {...props} />
    </g>
  );
}

function PreviewRectangles(props: {
  axisId: AxisId;
  axisDirection: 'x' | 'y';
  reverse: boolean;
  x: number;
  y: number;
  height: number;
  width: number;
}) {
  const { axisId, axisDirection, reverse } = props;
  const store = useStore();

  const zoomData = store.use(selectorChartAxisZoomData, axisId);
  const zoomOptions = store.use(selectorChartAxisZoomOptionsLookup, axisId);
  const id = useId();

  if (!zoomData) {
    return null;
  }

  const maskId = cleanId(`zoom-preview-mask-${axisId}-${id}`);

  let x;
  let y;
  let width;
  let height;

  const range = zoomOptions.maxEnd - zoomOptions.minStart;
  const startRatio = (zoomData.start - zoomOptions.minStart) / range;
  const endRatio = (zoomData.end - zoomOptions.minStart) / range;

  if (axisDirection === 'x') {
    x = props.x + (reverse ? 1 - endRatio : startRatio) * props.width;
    y = props.y;
    width = (endRatio - startRatio) * props.width;
    height = props.height;
  } else {
    x = props.x;
    y = props.y + (reverse ? startRatio : 1 - endRatio) * props.height;
    width = props.width;
    height = (endRatio - startRatio) * props.height;
  }

  return (
    <React.Fragment>
      <mask id={maskId}>
        <rect x={props.x} y={props.y} width={props.width} height={props.height} fill="white" />
        <rect x={x} y={y} width={width} height={height} fill="black" rx={4} ry={4} />
      </mask>
      <PreviewBackgroundRect
        x={props.x}
        y={props.y}
        width={props.width}
        height={props.height}
        mask={`url(#${maskId})`}
      />
    </React.Fragment>
  );
}
