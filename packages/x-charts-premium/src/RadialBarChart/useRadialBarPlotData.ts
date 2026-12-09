import * as React from 'react';
import { useRadiusAxes, useRotationAxes } from '@mui/x-charts/hooks';
import { useAllSeriesOfType } from '@mui/x-charts/internals';
import type {
  AxisId,
  ChartSeriesDefaultized,
  ComputedAxis,
  ScaleName,
  SeriesProcessorResult,
  StackingGroupsType,
  ChartsRotationAxisProps,
  ChartsRadiusAxisProps,
} from '@mui/x-charts/internals';
import type { SeriesId } from '@mui/x-charts/models';
import getColor from './seriesConfig/getColor';
import { getRadialBarGeometry } from './getRadialBarGeometry';

interface ProcessedRadialBarData {
  seriesId: SeriesId;
  dataIndex: number;
  color: string;
  value: number | null;
  hidden: boolean;
  startAngle: number;
  endAngle: number;
  innerRadius: number;
  outerRadius: number;
}

interface ProcessedRadialBarSeriesData {
  seriesId: SeriesId;
  data: ProcessedRadialBarData[];
  layout: 'vertical' | 'horizontal';
  rotationOrigin: number;
  radiusOrigin: number;
}

export function useRadialBarPlotData(): {
  completedData: ProcessedRadialBarSeriesData[];
} {
  const seriesData =
    useAllSeriesOfType('radialBar') ??
    ({ series: {}, stackingGroups: [], seriesOrder: [] } as SeriesProcessorResult<'radialBar'>);

  const { rotationAxis: rotationAxes, rotationAxisIds } = useRotationAxes();
  const { radiusAxis: radiusAxes, radiusAxisIds } = useRadiusAxes();

  const defaultRotationAxisId = rotationAxisIds[0];
  const defaultRadiusAxisId = radiusAxisIds[0];

  return React.useMemo(
    () =>
      processRadialBarDataForPlot(
        seriesData.stackingGroups,
        seriesData.series,
        rotationAxes,
        radiusAxes,
        defaultRotationAxisId,
        defaultRadiusAxisId,
      ),
    [
      seriesData.stackingGroups,
      seriesData.series,
      rotationAxes,
      radiusAxes,
      defaultRotationAxisId,
      defaultRadiusAxisId,
    ],
  );
}

function processRadialBarDataForPlot(
  stackingGroups: StackingGroupsType,
  series: SeriesProcessorResult<'radialBar'>['series'],
  rotationAxes: Record<AxisId, ComputedAxis<ScaleName, any, ChartsRotationAxisProps>>,
  radiusAxes: Record<AxisId, ComputedAxis<ScaleName, any, ChartsRadiusAxisProps>>,
  defaultRotationAxisId: AxisId,
  defaultRadiusAxisId: AxisId,
) {
  const data: ProcessedRadialBarSeriesData[] = stackingGroups.flatMap(
    ({ ids: seriesIds }, groupIndex) => {
      return seriesIds.map((seriesId) => {
        const seriesItem = series[seriesId] as ChartSeriesDefaultized<'radialBar'>;
        const rotationAxisId = seriesItem.rotationAxisId ?? defaultRotationAxisId;
        const radiusAxisId = seriesItem.radiusAxisId ?? defaultRadiusAxisId;
        const layout = seriesItem.layout;
        const verticalLayout = layout === 'vertical';

        const rotationAxisConfig = rotationAxes[rotationAxisId];
        const radiusAxisConfig = radiusAxes[radiusAxisId];

        const rotationOrigin = rotationAxisConfig.scale(0) ?? 0;
        const radiusOrigin = radiusAxisConfig.scale(0) ?? 0;

        const colorGetter = getColor(seriesItem, rotationAxisConfig, radiusAxisConfig);

        const baseAxisConfig = verticalLayout ? rotationAxisConfig : radiusAxisConfig;
        const seriesDataPoints: ProcessedRadialBarData[] = [];

        for (let dataIndex = 0; dataIndex < baseAxisConfig.data!.length; dataIndex += 1) {
          const geometry = getRadialBarGeometry(
            seriesItem,
            dataIndex,
            { index: groupIndex, count: stackingGroups.length },
            rotationAxisConfig,
            radiusAxisConfig,
          );

          if (geometry === null) {
            continue;
          }

          seriesDataPoints.push({
            seriesId,
            dataIndex,
            hidden: seriesItem.hidden,
            color: colorGetter(dataIndex),
            value: seriesItem.data[dataIndex],
            ...geometry,
          });
        }

        return {
          seriesId,
          data: seriesDataPoints,
          layout,
          rotationOrigin,
          radiusOrigin,
        };
      });
    },
  );

  return {
    completedData: data,
  };
}
