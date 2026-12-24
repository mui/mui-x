'use client';
import type * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useId } from '@base-ui/utils/useId';
import { styled } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import Switch from '@mui/material/Switch';
import FormControlLabel, { formControlLabelClasses } from '@mui/material/FormControlLabel';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import { getDurationMinutes } from '@mui/x-scheduler-internals/internals';
import { useEventEditingStyledContext } from '../internals/components/event-editing/EventEditingStyledContext';
import type { EventDialogFormValues } from '../internals/components/event-dialog/utils';
import {
  computeRange,
  findInvalidRangeField,
  getDefaultTimedFields,
  getInvalidValueErrorMessage,
  getRangeErrorMessage,
  validateRange,
} from '../internals/components/event-dialog/utils';
import { EventDialogSectionFieldset } from './EventDialogSectionFieldset';
import { EventDialogSectionHeaderTitle } from './EventDialogSectionHeaderTitle';
import { useEventDialogFormContext } from '../internals/components/event-dialog/form/EventDialogFormContext';
import { useIsFormPropertyReadOnly } from '../internals/components/event-dialog/form/useIsFormPropertyReadOnly';
import { useEventDialogFormField } from './useEventDialogFormField';

const DateTimeFieldsContainer = styled('div', {
  name: 'MuiEventDialog',
  slot: 'DateTimeFieldsContainer',
})(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(3),
}));

const DateTimeFieldsRow = styled('div', {
  name: 'MuiEventDialog',
  slot: 'DateTimeFieldsRow',
})(({ theme }) => ({
  display: 'flex',
  gap: theme.spacing(1),
  '& > :first-of-type': {
    flex: '1.5 1 0%',
  },
  '& > :nth-of-type(2)': {
    flex: '1 1 0%',
  },
}));

// Editing any of the four fields invalidates the stored range errors as a whole.
const RANGE_ERROR_KEYS = ['startDate', 'startTime', 'endDate', 'endTime'];

const AllDayFormControlLabel = styled(FormControlLabel, {
  name: 'MuiEventDialog',
  slot: 'AllDayFormControlLabel',
})({
  width: '100%',
  justifyContent: 'space-between',
  [`&.${formControlLabelClasses.root}`]: {
    marginLeft: 0,
  },
});

export function EventDialogDateTimeSection() {
  // Context hooks
  const { schedulerId, classes, localeText } = useEventEditingStyledContext();
  const store = useSchedulerStoreContext();
  const formStore = useEventDialogFormContext();

  // Per-instance suffix: the same section can be rendered several times by a custom
  // General tab, and the ids must stay unique.
  const sectionId = useId();

  // Selector hooks
  const displayTimezone = useStore(store, schedulerOtherSelectors.displayTimezone);

  const createDateTimeValidator =
    (field: 'startDate' | 'startTime' | 'endDate' | 'endTime') =>
    (value: string, allValues: EventDialogFormValues): string | null => {
      const invalidField = findInvalidRangeField(allValues, displayTimezone);
      if (invalidField === field) {
        return getInvalidValueErrorMessage(field, localeText);
      }
      // While any field is invalid, its bound reads as now or `NaN`: the ordering
      // check would blame a healthy field, or throw.
      if (invalidField !== null || field === 'startDate' || field === 'startTime') {
        return null;
      }
      const { start, end } = computeRange(allValues, displayTimezone);
      if (validateRange(start, end, allValues.allDay, displayTimezone)?.field !== field) {
        return null;
      }
      return getRangeErrorMessage(field, localeText);
    };

  const startDate = useEventDialogFormField('startDate', {
    validate: createDateTimeValidator('startDate'),
  });
  const startTime = useEventDialogFormField('startTime', {
    validate: createDateTimeValidator('startTime'),
  });
  const endDate = useEventDialogFormField('endDate', {
    validate: createDateTimeValidator('endDate'),
  });
  const endTime = useEventDialogFormField('endTime', {
    validate: createDateTimeValidator('endTime'),
  });
  const allDay = useEventDialogFormField('allDay');
  const isAllDayReadOnly = useIsFormPropertyReadOnly('allDay');

  const handleAllDayChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    formStore.clearErrors(RANGE_ERROR_KEYS);
    if (event.target.checked || formStore.hasTimedValues()) {
      allDay.setValue(event.target.checked);
      return;
    }
    const { duration, durationUnit } = schedulerEventSelectors.defaultEventDuration(store.state);
    formStore.setValues({
      allDay: false,
      ...getDefaultTimedFields(
        Date.now(),
        getDurationMinutes(duration, durationUnit),
        displayTimezone,
      ),
    });
    formStore.markTimedValues();
  };

  const createHandleChangeDateOrTimeField =
    (field: { setValue: (value: string) => void }) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      // Editing any date or time field invalidates the range errors as a whole.
      formStore.clearErrors(RANGE_ERROR_KEYS);
      field.setValue(event.currentTarget.value);
    };

  return (
    <EventDialogSectionFieldset>
      <EventDialogSectionHeaderTitle>
        {localeText.dateTimeSectionLabel}
      </EventDialogSectionHeaderTitle>
      <DateTimeFieldsContainer className={classes.eventDialogDateTimeFieldsContainer}>
        <DateTimeFieldsRow className={classes.eventDialogDateTimeFieldsRow}>
          <TextField
            name="startDate"
            label={localeText.startDateLabel}
            type="date"
            value={startDate.value}
            onChange={createHandleChangeDateOrTimeField(startDate)}
            required
            slotProps={{
              inputLabel: { shrink: true },
              input: { readOnly: startDate.readOnly },
            }}
            error={!!startDate.error}
            helperText={startDate.error}
            size="small"
          />
          {!allDay.value && (
            <TextField
              name="startTime"
              label={localeText.startTimeLabel}
              type="time"
              value={startTime.value}
              onChange={createHandleChangeDateOrTimeField(startTime)}
              required
              slotProps={{
                inputLabel: { shrink: true },
                input: { readOnly: startTime.readOnly },
              }}
              error={!!startTime.error}
              helperText={startTime.error}
              size="small"
            />
          )}
        </DateTimeFieldsRow>
        <DateTimeFieldsRow className={classes.eventDialogDateTimeFieldsRow}>
          <TextField
            name="endDate"
            label={localeText.endDateLabel}
            type="date"
            value={endDate.value}
            onChange={createHandleChangeDateOrTimeField(endDate)}
            required
            slotProps={{
              inputLabel: { shrink: true },
              input: { readOnly: endDate.readOnly },
            }}
            error={!!endDate.error}
            helperText={endDate.error}
            size="small"
          />
          {!allDay.value && (
            <TextField
              name="endTime"
              label={localeText.endTimeLabel}
              type="time"
              value={endTime.value}
              onChange={createHandleChangeDateOrTimeField(endTime)}
              required
              slotProps={{
                inputLabel: { shrink: true },
                input: { readOnly: endTime.readOnly },
              }}
              error={!!endTime.error}
              helperText={endTime.error}
              size="small"
            />
          )}
        </DateTimeFieldsRow>
        <AllDayFormControlLabel
          control={
            <Switch
              id={`${schedulerId}-enable-all-day-switch-${sectionId}`}
              checked={allDay.value}
              onChange={handleAllDayChange}
              disabled={isAllDayReadOnly}
            />
          }
          label={localeText.allDayLabel}
          labelPlacement="start"
        />
      </DateTimeFieldsContainer>
    </EventDialogSectionFieldset>
  );
}
