'use client';
import { FocusRing, getFocusRingStyle } from '@mui/x-charts/internals';
import * as React from 'react';
import { styled, useTheme } from '@mui/material/styles';
import { useFocusedItem } from '../hooks';
import { useGeoData } from '../hooks/useGeoData';
import { useGeoPath } from '../hooks/useGeoPath';
import { useGeoFeatureIndexesByName } from '../hooks/useGeoFeatureIndexesByName';
import { useMapShapeSeries } from '../hooks/useMapShapeSeries';

const FocusedMapShapeRoot = styled('path', {
  name: 'MuiMapShape',
  slot: 'Focused',
})(({ theme }) => ({
  fill: 'none',
  stroke: (theme.vars ?? theme).palette.text.primary,
  strokeWidth: 2,
  pointerEvents: 'none',
}));

/**
 * Renders an outline around the map shape currently focused through keyboard navigation.
 */
export function FocusedMapShape() {
  const theme = useTheme();
  const focusedItem = useFocusedItem();
  const geoData = useGeoData();
  const path = useGeoPath();
  const featureIndexesByName = useGeoFeatureIndexesByName();
  const series = useMapShapeSeries();

  if (focusedItem?.type !== 'mapShape' || !geoData || !path) {
    return null;
  }

  const seriesItem = series.find((item) => item.id === focusedItem.seriesId);
  if (!seriesItem || seriesItem.hidden) {
    return null;
  }

  const dataIndex = seriesItem.lookupByName.get(focusedItem.name);
  if (dataIndex === undefined) {
    return null;
  }

  const dataItem = seriesItem.data[dataIndex];
  if (!dataItem || dataItem.hidden) {
    return null;
  }

  const featureIndexes = featureIndexesByName.get(dataItem.name);
  if (featureIndexes === undefined || featureIndexes.length === 0) {
    return null;
  }

  const focusRing = getFocusRingStyle(theme);
  if (focusRing) {
    const shapePath = featureIndexes
      .map((featureIndex) => path(geoData.features[featureIndex]) ?? '')
      .join('');
    return <FocusRing ring={focusRing} aria-hidden shape={<path d={shapePath} />} />;
  }

  return (
    <g aria-hidden>
      {featureIndexes.map((featureIndex) => {
        const feature = geoData.features[featureIndex];
        const d = path(feature);
        if (!d) {
          return null;
        }
        return <FocusedMapShapeRoot key={featureIndex} d={d} />;
      })}
    </g>
  );
}
