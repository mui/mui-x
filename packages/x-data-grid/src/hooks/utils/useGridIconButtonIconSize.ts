'use client';
import { useGridRootProps } from './useGridRootProps';

export const useGridIconButtonIconSize = () =>
  useGridRootProps().slotProps?.baseIconButton?.size ?? 'small';
