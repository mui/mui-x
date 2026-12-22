'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Watermark } from '@mui/x-license/internals';
import type { CommercialPackageInfo } from '@mui/x-license/internals';
import { useChartsLayerContainerRef } from '../hooks';

interface ChartsWatermarkProps {
  packageInfo: CommercialPackageInfo;
}
export function ChartsWatermark(props: ChartsWatermarkProps) {
  const layerContainerRef = useChartsLayerContainerRef();
  // Keep the container in state: the ref is attached after this component renders, and attaching
  // it doesn't render again. Reading `layerContainerRef.current` during render leaves the
  // watermark outside the chart until something else happens to re-render this component.
  const [layerContainer, setLayerContainer] = React.useState<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setLayerContainer(layerContainerRef.current);
  }, [layerContainerRef]);

  if (!layerContainer) {
    return <Watermark packageInfo={props.packageInfo} />;
  }
  return ReactDOM.createPortal(<Watermark packageInfo={props.packageInfo} />, layerContainer);
}
