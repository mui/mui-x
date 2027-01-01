import * as React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputBase from '@mui/material/InputBase';
import Paper from '@mui/material/Paper';
import ToggleButton from '@mui/material/ToggleButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import {
  gridClasses,
  gridExpandedSortedRowIndexLookupSelector,
  gridPaginationRowRangeSelector,
  gridRowTreeSelector,
  gridRowsMetaSelector,
} from '@mui/x-data-grid-premium';
import type { GridEvents, GridRowId } from '@mui/x-data-grid-premium';
import { GRID_FIND_CLASSES, GRID_FIND_HIGHLIGHTS } from './useGridFind';
import type { GridFind } from './useGridFind';

// Literal colors: the canvas of the markers cannot read the CSS variables of the theme,
// and `::highlight()` only accepts a few properties (colors and text decorations).
// A black text on these backgrounds is readable in the light and in the dark mode.
const COLORS = {
  cell: 'rgba(255, 213, 0, 0.14)',
  match: '#ffe066',
  active: '#ff9632',
  tick: '#f9a825',
  activeTick: '#e65100',
};

const FindRoot = styled('div')({
  position: 'relative',
  [`& .${GRID_FIND_CLASSES.match}`]: { backgroundColor: COLORS.cell },
  [`& .${GRID_FIND_CLASSES.active}`]: {
    outline: `2px solid ${COLORS.active}`,
    outlineOffset: -2,
  },
  [`& ::highlight(${GRID_FIND_HIGHLIGHTS.match})`]: {
    backgroundColor: COLORS.match,
    color: '#000',
  },
  [`& ::highlight(${GRID_FIND_HIGHLIGHTS.active})`]: {
    backgroundColor: COLORS.active,
    color: '#000',
  },
});

export interface GridFindContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The return value of `useGridFind()`. */
  find: GridFind;
  /** Set to `false` to remove the ticks on the vertical scrollbar. */
  markers?: boolean;
}

/**
 * Wraps the Data Grid: catches Ctrl+F (⌘F on macOS) while the focus is inside,
 * and renders the find bar and the scrollbar markers over the grid.
 */
export function GridFindContainer(props: GridFindContainerProps) {
  // @focus-start @padding 1
  const { find, markers = true, children, ...other } = props;

  const handleKeyDownCapture = (event: React.KeyboardEvent) => {
    const key = event.key.toLowerCase();
    const hasModifier = (event.ctrlKey || event.metaKey) && !event.altKey;
    if (hasModifier && key === 'f') {
      // A second Ctrl+F from the find input is left to the find of the browser
      if (find.isOpen && event.target === find.inputRef.current) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      find.open();
    } else if (find.isOpen && (key === 'f3' || (hasModifier && key === 'g'))) {
      event.preventDefault();
      if (event.shiftKey) {
        find.previous();
      } else {
        find.next();
      }
    }
  };

  return (
    <FindRoot {...other} onKeyDownCapture={handleKeyDownCapture}>
      {children}
      {find.isOpen && <GridFindBar find={find} />}
      {find.isOpen && markers && <GridFindMarkers find={find} />}
    </FindRoot>
  );
  // @focus-end
}

const OPTIONS = [
  { option: 'matchCase', label: 'Aa', title: 'Match case' },
  { option: 'wholeCell', label: '[ab]', title: 'Match the whole cell' },
  { option: 'regex', label: '.*', title: 'Regular expression' },
] as const;

// The rows of the bar wrap when the grid is narrow
const barRowSx = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 0.5,
  '& > button': { flexShrink: 0, whiteSpace: 'nowrap' },
};
const barInputSx = { flexGrow: 1, width: 180, fontSize: 14, px: 0.5 };
const toggleSx = {
  px: 0.75,
  py: 0,
  height: 26,
  minWidth: 28,
  fontSize: 12,
  textTransform: 'none',
} as const;

function GridFindBar({ find }: { find: GridFind }) {
  const [showReplace, setShowReplace] = React.useState(false);
  const [replacement, setReplacement] = React.useState('');

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // The keys typed in the bar must not reach an ancestor, like a dialog that closes on Escape
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      find.close();
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      if (event.target !== find.inputRef.current) {
        find.replace(replacement);
      } else if (event.shiftKey) {
        find.previous();
      } else {
        find.next();
      }
    }
  };

  // "No results" only once a search has found nothing, not while the first one is pending
  const noResults = find.query !== '' && find.count === 0 && !find.pending;
  const message = find.saving ? 'Saving…' : find.message;
  let status = '';
  if (find.invalidQuery) {
    status = 'Invalid';
  } else if (noResults) {
    status = 'No results';
  } else if (find.query && find.count > 0) {
    status = `${(find.activeIndex + 1).toLocaleString()} of ${find.count.toLocaleString()}`;
  }

  return (
    <Paper
      ref={find.barRef}
      elevation={6}
      role="search"
      onKeyDown={handleKeyDown}
      sx={{
        position: 'absolute',
        top: 8,
        right: 24,
        zIndex: 10,
        p: 0.75,
        maxWidth: 'calc(100% - 48px)',
      }}
    >
      <Box sx={barRowSx}>
        <IconButton
          size="small"
          onClick={() => setShowReplace(!showReplace)}
          aria-label="Toggle replace"
          aria-expanded={showReplace}
        >
          {showReplace ? (
            <ExpandMoreIcon fontSize="small" />
          ) : (
            <ChevronRightIcon fontSize="small" />
          )}
        </IconButton>
        <InputBase
          inputRef={find.inputRef}
          autoFocus
          placeholder="Find in grid"
          value={find.query}
          onChange={(event) => find.setQuery(event.target.value)}
          inputProps={{ 'aria-label': 'Find in grid' }}
          sx={barInputSx}
        />
        <Typography
          variant="caption"
          role="status"
          color={find.invalidQuery || noResults ? 'error' : 'text.secondary'}
          sx={{ minWidth: 92, textAlign: 'right', opacity: find.pending ? 0.5 : 1 }}
        >
          {status}
        </Typography>
        <Box sx={{ ...barRowSx, flexWrap: 'nowrap' }}>
          {OPTIONS.map(({ option, label, title }) => (
            <Tooltip key={option} title={title}>
              <ToggleButton
                value={option}
                size="small"
                selected={find.options[option]}
                onChange={() =>
                  find.setOptions({
                    ...find.options,
                    [option]: !find.options[option],
                  })
                }
                sx={toggleSx}
              >
                {label}
              </ToggleButton>
            </Tooltip>
          ))}
          <Divider orientation="vertical" flexItem />
          <IconButton
            size="small"
            onClick={find.previous}
            aria-label="Previous match"
          >
            <KeyboardArrowUpIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" onClick={find.next} aria-label="Next match">
            <KeyboardArrowDownIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" onClick={find.close} aria-label="Close find">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>
      {showReplace && (
        <Box sx={{ ...barRowSx, mt: 0.5, pl: 4 }}>
          <InputBase
            placeholder="Replace with"
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            inputProps={{ 'aria-label': 'Replace with' }}
            sx={{ ...barInputSx, width: 120 }}
          />
          <Button
            size="small"
            disabled={find.count === 0}
            onClick={() => find.replace(replacement)}
          >
            Replace
          </Button>
          <Button
            size="small"
            disabled={find.count === 0}
            onClick={() => find.replaceAll(replacement)}
          >
            Replace all
          </Button>
        </Box>
      )}
      {/* Always rendered: a live region must exist before its text changes */}
      <Typography
        variant="caption"
        role="status"
        color="text.secondary"
        sx={{ display: 'block', px: 0.5, mt: message ? 0.5 : 0 }}
      >
        {message}
      </Typography>
    </Paper>
  );
}

/** The events after which the rows have another position on the scrollbar. */
const MARKER_EVENTS: GridEvents[] = [
  'rowExpansionChange',
  'paginationModelChange',
  'viewportInnerSizeChange',
  'virtualScrollerContentSizeChange',
];

/** Ticks over the vertical scrollbar that show where the matches are in the whole dataset. */
function GridFindMarkers({ find }: { find: GridFind }) {
  const { apiRef, count, activeIndex, getMatchRowId } = find;
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const api = apiRef.current;
    const canvas = canvasRef.current;
    if (!api || !canvas) {
      return undefined;
    }

    const draw = () => {
      const scrollbar = api.rootElementRef.current?.querySelector(
        `.${gridClasses['scrollbar--vertical']}`,
      );
      // Not `canvas.offsetParent`, which is `null` while the canvas is hidden
      const host = canvas.parentElement;
      if (!scrollbar || !host || count === 0) {
        canvas.style.display = 'none';
        return;
      }
      const rect = scrollbar.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.style.display = 'block';
      canvas.style.left = `${rect.left - hostRect.left}px`;
      canvas.style.top = `${rect.top - hostRect.top}px`;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      canvas.width = rect.width * ratio;
      canvas.height = rect.height * ratio;

      const rowIndexLookup = gridExpandedSortedRowIndexLookupSelector(apiRef);
      const rowsMeta = gridRowsMetaSelector(apiRef);
      const rowTree = gridRowTreeSelector(apiRef);
      // With pagination, only the matches of the current page are drawn
      const firstRowIndex =
        gridPaginationRowRangeSelector(apiRef)?.firstRowIndex ?? 0;
      const totalHeight = rowsMeta.currentPageTotalHeight || 1;

      const getY = (rowId: GridRowId) => {
        // A match in a collapsed group is drawn on its closest visible ancestor
        let id: GridRowId | null = rowId;
        while (id != null && rowIndexLookup[id] === undefined) {
          id = rowTree[id]?.parent ?? null;
        }
        const top =
          id == null
            ? undefined
            : rowsMeta.positions[rowIndexLookup[id] - firstRowIndex];
        return top === undefined
          ? -1
          : Math.round((top / totalHeight) * rect.height);
      };

      const context = canvas.getContext('2d')!;
      context.scale(ratio, ratio);
      context.fillStyle = COLORS.tick;
      let lastRowId: GridRowId | null = null;
      let lastY = -1;
      for (let matchIndex = 0; matchIndex < count; matchIndex += 1) {
        const rowId = getMatchRowId(matchIndex);
        if (rowId !== lastRowId) {
          lastRowId = rowId;
          const y = getY(rowId);
          if (y >= 0 && y !== lastY) {
            lastY = y;
            context.fillRect(2, y, rect.width - 4, 2);
          }
        }
      }
      if (activeIndex >= 0) {
        const y = getY(getMatchRowId(activeIndex));
        if (y >= 0) {
          context.fillStyle = COLORS.activeTick;
          context.fillRect(0, y - 1, rect.width, 4);
        }
      }
    };

    // On the next frame: the grid has then rendered its scrollbar with the new size
    let frame = requestAnimationFrame(draw);
    const cleanups = MARKER_EVENTS.map((eventName) =>
      api.subscribeEvent(eventName, () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(draw);
      }),
    );
    return () => {
      cancelAnimationFrame(frame);
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [apiRef, count, activeIndex, getMatchRowId]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      style={{
        position: 'absolute',
        display: 'none',
        pointerEvents: 'none',
        zIndex: 7,
      }}
    />
  );
}
