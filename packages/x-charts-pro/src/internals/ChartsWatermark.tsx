'use client';
/* eslint-disable react-compiler/react-compiler -- intentional `react-hooks/exhaustive-deps` disable below */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import useEnhancedEffect from '@mui/utils/useEnhancedEffect';
import { Watermark } from '@mui/x-license/internals';
import type { CommercialPackageInfo } from '@mui/x-license/internals';
import { useChartsLayerContainerRef } from '../hooks';

interface ChartsWatermarkProps {
  packageInfo: CommercialPackageInfo;
}
export function ChartsWatermark(props: ChartsWatermarkProps) {
  const layerContainerRef = useChartsLayerContainerRef();
  const [layerContainer, setLayerContainer] = React.useState<HTMLDivElement | null>(null);

  // The ref is null during the first render, and its assignment does not cause a render.
  // No dependency array: the next render picks up a late or replaced layer container.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEnhancedEffect(() => {
    setLayerContainer(layerContainerRef.current);
  });

  if (!layerContainer) {
    return <Watermark packageInfo={props.packageInfo} />;
  }
  return ReactDOM.createPortal(<Watermark packageInfo={props.packageInfo} />, layerContainer);
}
