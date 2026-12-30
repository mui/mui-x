import { useTheme } from '@mui/material/styles';
import { FocusRing, getFocusRingStyle, getVisibleRect } from '@mui/x-charts/internals';
import { useDrawingArea, useFocusedItem, useXScale, useYScale } from '../hooks';

export function FocusedHeatmapCell(props: React.SVGAttributes<SVGRectElement>) {
  const focusedItem = useFocusedItem();
  const theme = useTheme();
  const xScale = useXScale<'band'>();
  const yScale = useYScale<'band'>();
  const drawingArea = useDrawingArea();

  if (!focusedItem || focusedItem.type !== 'heatmap') {
    return null;
  }

  const xDomain = xScale.domain();
  const yDomain = yScale.domain();
  const { xIndex, yIndex } = focusedItem;
  const focusRing = getFocusRingStyle(theme);
  if (focusRing) {
    const visible = getVisibleRect(
      {
        x: xScale(xDomain[xIndex])!,
        y: yScale(yDomain[yIndex])!,
        width: xScale.bandwidth(),
        height: yScale.bandwidth(),
      },
      drawingArea,
    );
    if (!visible) {
      return null;
    }
    return <FocusRing ring={focusRing} shape={<rect {...visible} />} ringProps={props} />;
  }
  return (
    <rect
      x={xScale(xDomain[xIndex])}
      y={yScale(yDomain[yIndex])}
      width={xScale.bandwidth()}
      height={yScale.bandwidth()}
      fill="none"
      stroke={(theme.vars ?? theme).palette.text.primary}
      strokeWidth={2}
      pointerEvents="none"
      {...props}
    />
  );
}
