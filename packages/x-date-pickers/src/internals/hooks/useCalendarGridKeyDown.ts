import type * as React from 'react';
import { useRtl } from '@mui/system/RtlProvider';
import useEventCallback from '@mui/utils/useEventCallback';

export function useCalendarGridKeyDown(
  verticalStep: number,
  onFocus: (event: React.KeyboardEvent, value: number) => void,
  onSelect: (event: React.KeyboardEvent, value: number) => void,
) {
  // Moving down a row follows the calendar's order. RTL only flips the columns.
  const step = verticalStep < 0 ? -1 : 1;
  const horizontalStep = useRtl() ? -step : step;

  return useEventCallback((event: React.KeyboardEvent, value: number) => {
    switch (event.key) {
      case 'ArrowUp':
        onFocus(event, value - verticalStep);
        break;
      case 'ArrowDown':
        onFocus(event, value + verticalStep);
        break;
      case 'ArrowLeft':
        onFocus(event, value - horizontalStep);
        break;
      case 'ArrowRight':
        onFocus(event, value + horizontalStep);
        break;
      case 'Enter':
      case ' ':
        onSelect(event, value);
        break;
      default:
        return;
    }

    event.preventDefault();
  });
}
