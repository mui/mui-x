'use client';
import type * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import FileCopyRounded from '@mui/icons-material/FileCopyRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import ContentCutRounded from '@mui/icons-material/ContentCutRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteRounded from '@mui/icons-material/DeleteRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import type {
  SchedulerRenderableEventOccurrence,
  SchedulerResourceId,
} from '@mui/x-scheduler-internals/models';
import { getPrimaryResourceId, replaceOccurrenceKeyId } from '@mui/x-scheduler-internals/internals';
import {
  schedulerEventSelectors,
  schedulerResourceSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { useEventEditingContext, useEventEditingStyledContext } from '../event-editing';
import { deleteOccurrenceAndRestoreFocus } from '../../utils/focus-utils';

interface UseEventContextMenuItemsParameters {
  occurrence: SchedulerRenderableEventOccurrence;
  anchorEl: HTMLElement;
  onRequestClose: () => void;
  /** Forwarded to `startEditing` for Edit — see `EventEditingTriggerProps`. */
  onEditingCanceled?: () => void;
  /** Forwarded to `startEditing` for Edit — see `EventEditingTriggerProps`. */
  stableAnchor?: HTMLElement | null;
  sourceResourceId?: SchedulerResourceId;
}

/**
 * Builds the menu items for the selected occurrence. Copy and Duplicate create a new event.
 * Cut moves the original, so it can be available even when creation is disabled.
 */
export function useEventContextMenuItems(
  params: UseEventContextMenuItemsParameters,
): React.ReactNode[] {
  const { occurrence, anchorEl, onRequestClose, onEditingCanceled, stableAnchor } = params;

  const store = useSchedulerStoreContext();
  const { classes, localeText } = useEventEditingStyledContext();
  const { startEditing } = useEventEditingContext();

  const isReadOnly = useStore(store, schedulerEventSelectors.isReadOnly, occurrence.id);
  const isDeletable = useStore(store, schedulerEventSelectors.isDeletable, occurrence.id);
  const creationConfig = useStore(store, schedulerEventSelectors.creationConfig);
  const canWriteId = useStore(store, schedulerEventSelectors.canWriteEventProperty, 'id');
  const canWriteRule = useStore(store, schedulerEventSelectors.canWriteEventProperty, 'rrule');
  const canMove = useStore(store, schedulerEventSelectors.canMoveDates, occurrence.id);
  const source = useStore(store, schedulerEventSelectors.processedEvent, occurrence.id);
  const isResourceReadOnly = useStore(
    store,
    schedulerResourceSelectors.isResourceReadOnly,
    getPrimaryResourceId(source?.resource),
  );

  // A copy or duplicate needs its own ID. A cut keeps the original ID.
  const canCopy = creationConfig !== false && canWriteId && source != null;

  const handleEdit = (event: React.MouseEvent) => {
    onRequestClose();
    // The data source can have replaced the id of the event since the menu opened.
    const id = schedulerEventSelectors.currentId(store.state, occurrence.id);
    const started = startEditing(
      { current: anchorEl },
      { ...occurrence, id, key: replaceOccurrenceKeyId(occurrence, id) },
      event.nativeEvent,
      stableAnchor,
    );
    if (!started) {
      onEditingCanceled?.();
    }
  };

  const handleDelete = () => {
    onRequestClose();
    deleteOccurrenceAndRestoreFocus(store, occurrence, anchorEl);
  };

  const EditIcon = isReadOnly ? SearchRounded : EditRounded;
  const items: React.ReactNode[] = [
    <MenuItem
      className={
        isReadOnly ? classes.eventContextMenuShowDetailsItem : classes.eventContextMenuEditItem
      }
      key={isReadOnly ? 'show-details' : 'edit'}
      onClick={handleEdit}
    >
      <ListItemIcon>
        <EditIcon fontSize="small" />
      </ListItemIcon>
      <ListItemText>{isReadOnly ? localeText.showEventDetails : localeText.editEvent}</ListItemText>
    </MenuItem>,
  ];

  // Duplicating an occurrence must clear the recurrence rule on the new event.
  if (canCopy && !isResourceReadOnly && (source.rrule == null || canWriteRule)) {
    items.push(
      <MenuItem
        className={classes.eventContextMenuDuplicateItem}
        key="duplicate"
        onClick={() => {
          onRequestClose();
          store.duplicateEventOccurrence(
            occurrence.id,
            new Date(occurrence.start.epochMilliseconds),
            new Date(occurrence.end.epochMilliseconds),
          );
        }}
      >
        <ListItemIcon>
          <FileCopyRounded fontSize="small" />
        </ListItemIcon>
        <ListItemText>{localeText.duplicateEvent}</ListItemText>
      </MenuItem>,
    );
  }

  if (canCopy) {
    items.push(
      <MenuItem
        className={classes.eventContextMenuCopyItem}
        key="copy"
        onClick={() => {
          onRequestClose();
          store.copyEvent(occurrence.id, params.sourceResourceId);
        }}
      >
        <ListItemIcon>
          <ContentCopyRounded fontSize="small" />
        </ListItemIcon>
        <ListItemText>{localeText.copyEvent}</ListItemText>
      </MenuItem>,
    );
  }

  if (source && canMove) {
    items.push(
      <MenuItem
        className={classes.eventContextMenuCutItem}
        key="cut"
        onClick={() => {
          onRequestClose();
          store.cutEvent(occurrence.id, params.sourceResourceId);
        }}
      >
        <ListItemIcon>
          <ContentCutRounded fontSize="small" />
        </ListItemIcon>
        <ListItemText>{localeText.cutEvent}</ListItemText>
      </MenuItem>,
    );
  }

  if (isDeletable) {
    items.push(
      <MenuItem className={classes.eventContextMenuDeleteItem} key="delete" onClick={handleDelete}>
        <ListItemIcon>
          <DeleteRounded fontSize="small" />
        </ListItemIcon>
        <ListItemText>{localeText.deleteEvent}</ListItemText>
      </MenuItem>,
    );
  }

  return items;
}
