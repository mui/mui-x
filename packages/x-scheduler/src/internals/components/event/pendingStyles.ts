import { keyframes } from '@mui/material/styles';

const appear = keyframes({ to: { opacity: 1 } });

/**
 * Stripes over an event that is saving. Delayed, so a fast save doesn't flash. The text keeps its
 * contrast, which a lower opacity of the event would reduce.
 */
export const pendingEventStyles = {
  '&[data-pending]::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    borderRadius: 'inherit',
    pointerEvents: 'none',
    backgroundImage:
      'repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, currentColor 12%, transparent) 6px 12px)',
    opacity: 0,
    animation: `${appear} 150ms 300ms forwards`,
  },
} as const;
