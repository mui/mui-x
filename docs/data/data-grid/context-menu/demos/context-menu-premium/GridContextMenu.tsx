import * as React from 'react';
import { ContextMenu } from '@base-ui/react/context-menu';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { styled, useTheme } from '@mui/material/styles';
import { useRtl } from '@mui/system/RtlProvider';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type {
  GridContextMenuProps,
  GridContextMenuResolvedEntry,
  GridContextMenuResolvedItem,
} from './useGridContextMenu';

const MenuPopup = styled(Paper)(({ theme }) => ({
  boxSizing: 'border-box',
  minWidth: 248,
  maxWidth: 320,
  maxHeight: 'var(--available-height)',
  overflowY: 'auto',
  padding: theme.spacing(1, 0),
  outline: 0,
  transformOrigin: 'var(--transform-origin)',
  transition: 'opacity 120ms, transform 120ms',
  '&[data-starting-style], &[data-ending-style]': {
    opacity: 0,
    transform: 'scale(0.96)',
  },
  '&[data-ending-style]': {
    transitionDuration: '80ms',
  },
  '@media (prefers-reduced-motion: reduce)': {
    transition: 'none',
  },
}));

// Same metrics as the Material UI `MenuItem`, which cannot be used outside of a `MenuList`.
const MenuItem = styled('div')(({ theme }) => ({
  ...theme.typography.body1,
  display: 'flex',
  alignItems: 'center',
  boxSizing: 'border-box',
  minHeight: 36,
  padding: '6px 16px',
  cursor: 'pointer',
  outline: 0,
  userSelect: 'none',
  '& .MuiListItemIcon-root': {
    minWidth: 36,
  },
  '& .MuiListItemText-root': {
    margin: 0,
  },
  '&[data-highlighted]': {
    backgroundColor: (theme.vars || theme).palette.action.hover,
  },
  '&[data-popup-open]': {
    backgroundColor: (theme.vars || theme).palette.action.selected,
  },
  '&[data-disabled]': {
    opacity: (theme.vars || theme).palette.action.disabledOpacity,
    cursor: 'default',
  },
  '&[data-color="error"]': {
    color: (theme.vars || theme).palette.error.main,
    '& .MuiListItemIcon-root': {
      color: 'inherit',
    },
  },
}));

const Shortcut = styled(Typography)(({ theme }) => ({
  marginInlineStart: theme.spacing(4),
  color: (theme.vars || theme).palette.text.secondary,
}));

const SubmenuIcon = styled('span')(({ theme }) => ({
  display: 'flex',
  marginInlineStart: theme.spacing(2),
  marginInlineEnd: theme.spacing(-1),
  color: (theme.vars || theme).palette.text.secondary,
}));

function getShortcut(key: string) {
  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
  return isMac
    ? { label: `⌘${key}`, ariaKeyShortcuts: `Meta+${key}` }
    : { label: `Ctrl+${key}`, ariaKeyShortcuts: `Control+${key}` };
}

interface MenuItemContentProps {
  item: GridContextMenuResolvedItem;
  hasIconColumn: boolean;
}

function MenuItemContent(props: MenuItemContentProps) {
  const { item, hasIconColumn } = props;
  return (
    <React.Fragment>
      {hasIconColumn && <ListItemIcon>{item.icon}</ListItemIcon>}
      <ListItemText>{item.label}</ListItemText>
    </React.Fragment>
  );
}

interface MenuEntriesProps {
  entries: GridContextMenuResolvedEntry[];
  submenuFinalFocus: GridContextMenuProps['finalFocus'];
}

function MenuEntries(props: MenuEntriesProps) {
  const { entries, submenuFinalFocus } = props;
  const theme = useTheme();
  const isRtl = useRtl();
  // The icon column is reserved for every item of the menu, so the labels line up.
  const hasIconColumn = entries.some(
    (entry) => entry !== 'divider' && entry.icon != null,
  );

  return entries.map((entry, index) => {
    if (entry === 'divider') {
      return (
        <ContextMenu.Separator key={index} render={<Divider sx={{ my: 0.5 }} />} />
      );
    }

    if (entry.children) {
      return (
        <ContextMenu.SubmenuRoot key={entry.key} disabled={entry.disabled}>
          <ContextMenu.SubmenuTrigger render={<MenuItem />}>
            <MenuItemContent item={entry} hasIconColumn={hasIconColumn} />
            <SubmenuIcon>
              {isRtl ? (
                <ChevronLeftIcon fontSize="small" />
              ) : (
                <ChevronRightIcon fontSize="small" />
              )}
            </SubmenuIcon>
          </ContextMenu.SubmenuTrigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner
              sideOffset={0}
              alignOffset={-8}
              collisionPadding={8}
              dir={isRtl ? 'rtl' : 'ltr'}
              style={{ zIndex: theme.zIndex.modal }}
            >
              <ContextMenu.Popup
                render={<MenuPopup elevation={8} />}
                finalFocus={submenuFinalFocus}
              >
                <MenuEntries
                  entries={entry.children}
                  submenuFinalFocus={submenuFinalFocus}
                />
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.SubmenuRoot>
      );
    }

    const shortcut = entry.shortcut ? getShortcut(entry.shortcut) : null;
    return (
      <ContextMenu.Item
        key={entry.key}
        render={<MenuItem data-color={entry.color} />}
        disabled={entry.disabled}
        onClick={entry.onClick}
        aria-keyshortcuts={shortcut?.ariaKeyShortcuts}
      >
        <MenuItemContent item={entry} hasIconColumn={hasIconColumn} />
        {shortcut && (
          <Shortcut variant="body2" aria-hidden dir="ltr">
            {shortcut.label}
          </Shortcut>
        )}
      </ContextMenu.Item>
    );
  });
}

export function GridContextMenu(props: GridContextMenuProps) {
  // @focus-start @padding 1
  const { open, onClose, anchor, via, entries, finalFocus, popupRef } = props;
  const theme = useTheme();
  const isRtl = useRtl();

  const openRef = React.useRef(open);
  React.useEffect(() => {
    openRef.current = open;
  }, [open]);

  // A submenu that closes on its own returns the focus to its parent item. When the whole
  // menu closes, the submenu must not pick another element to focus than the menu does.
  const submenuFinalFocus = React.useCallback(
    () => (openRef.current ? true : finalFocus()),
    [finalFocus],
  );

  return (
    // The menu is rendered in a portal, so it needs its own direction and z-index.
    <DirectionProvider direction={isRtl ? 'rtl' : 'ltr'}>
      <ContextMenu.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            openRef.current = false;
            onClose();
          }
        }}
      >
        <ContextMenu.Portal>
          <ContextMenu.Positioner
            anchor={anchor}
            // A menu opened with the keyboard sits right below its cell.
            // A menu opened with the mouse keeps the default offsets from the cursor.
            {...(via === 'keyboard' && {
              side: 'bottom',
              align: 'start',
              sideOffset: 0,
            })}
            collisionPadding={8}
            dir={isRtl ? 'rtl' : 'ltr'}
            style={{ zIndex: theme.zIndex.modal }}
          >
            <ContextMenu.Popup
              ref={popupRef}
              render={<MenuPopup elevation={8} />}
              finalFocus={finalFocus}
            >
              <MenuEntries entries={entries} submenuFinalFocus={submenuFinalFocus} />
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </DirectionProvider>
  );
  // @focus-end
}
