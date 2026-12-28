'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import clsx from 'clsx';
import { useStore } from '@base-ui/utils/store';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { isDeepEqual } from '@mui/x-internals/isDeepEqual';
import { warnOnce } from '@mui/x-internals/warning';
import { styled } from '@mui/material/styles';
import Alert from '@mui/material/Alert';
import Button, { buttonClasses } from '@mui/material/Button';
import DialogActions from '@mui/material/DialogActions';
import MuiDialogContent from '@mui/material/DialogContent';
import Divider from '@mui/material/Divider';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import type {
  SchedulerEventId,
  SchedulerEventUpdatedProperties,
  SchedulerProcessedEvent,
  RecurringEventFrequency,
  SchedulerProcessedEventRecurrenceRule,
  SchedulerRenderableEventOccurrence,
} from '@mui/x-scheduler-internals/models';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import {
  schedulerEventSelectors,
  schedulerOccurrencePlaceholderSelectors,
  schedulerOtherSelectors,
  schedulerRecurringEventSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import {
  generateUniqueId,
  getCustomEventProperties,
  getEventResourceIds,
  getOccurrenceKey,
  getOccurrenceLastDayNumber,
  getOccurrenceReactKey,
  getResourceSelectionMode,
  isBuiltInEventProperty,
  isEventOccurrence,
  plainDateFromDayNumber,
} from '@mui/x-scheduler-internals/internals';
import type { SchedulerHeldSave } from '@mui/x-scheduler-internals/internals';
import { DelayedStatus } from '../DataSourceAnnouncer';
import { useEventEditingStyledContext } from './EventEditingStyledContext';
import { useEventEditingOptionalRenderers } from './EventEditingOptionalRenderersContext';
import type { EventDialogFormValues } from '../event-dialog/utils';
import {
  computeRange,
  findInvalidRangeField,
  formatDateAndTimeFields,
  getInvalidValueErrorMessage,
  getRangeErrorMessage,
  validateRange,
  hasProp,
  BUILT_IN_FORM_KEYS,
  RANGE_FORM_KEYS,
  getErrorFormKey,
  getResentRangeBounds,
  getRulePlainDate,
  getRecurrenceRuleBound,
} from '../event-dialog/utils';
import EventDialogHeader from '../event-dialog/EventDialogHeader';
import TitleSection from '../event-dialog/TitleSection';
import { GeneralTab } from '../event-dialog/GeneralTab';
import {
  EventDialogFormProvider,
  useEventDialogFormContext,
} from '../event-dialog/form/EventDialogFormContext';
import { eventDialogFormSelectors } from '../event-dialog/form/EventDialogFormStore';
import { usePushPlaceholder } from '../event-dialog/usePushPlaceholder';
import { countInvalidDescribedBy, focusFirstInvalid } from '../scheduler-form/focusFirstInvalid';
import { deleteOccurrenceAndRestoreFocus } from '../../utils/focus-utils';
import {
  dialogContentBaseStyles,
  dialogFormBaseStyles,
  getDialogFormActionsBaseStyles,
} from '../../constants/dialogStyles';
import { getUserFacingErrorMessage } from '../../utils/user-facing-error';

const EventDialogFormActions = styled(DialogActions, {
  name: 'MuiEventDialog',
  slot: 'FormActions',
})(({ theme }) => getDialogFormActionsBaseStyles(theme));

const EventDialogContentRoot = styled(MuiDialogContent, {
  name: 'MuiEventDialog',
  slot: 'DialogContent',
})({
  ...dialogContentBaseStyles,
  minWidth: 360,
  width: 450,
});

const EventDialogForm = styled('form', {
  name: 'MuiEventDialog',
  slot: 'Form',
})(dialogFormBaseStyles);

const EventDialogTabsContainer = styled('div', {
  name: 'MuiEventDialog',
  slot: 'TabsContainer',
})(({ theme }) => ({
  borderBottom: `1px solid ${(theme.vars || theme).palette.divider}`,
}));

const EventDialogTabs = styled(Tabs, {
  name: 'MuiEventDialog',
  slot: 'Tabs',
})(({ theme }) => ({
  padding: theme.spacing(0, 3),
}));

// Fields owned by the Recurrence tab; their submit failures must surface there.
const RECURRENCE_FORM_KEYS = new Set(['recurrenceSelection', 'rruleDraft']);

// Scheduler settings read when the async validation resolves; the submit
// continuation must not use the render-time closure values.
interface ResolutionSettings {
  displayTimezone: string;
  shouldEventRequireResource: boolean;
  showRecurrence: boolean;
}

interface FormContentProps {
  occurrence: SchedulerRenderableEventOccurrence;
  onClose: () => void;
  dragHandlerRef: React.RefObject<HTMLElement | null>;
  /**
   * Whether the header acts as a drag handle. `false` for the non-draggable mobile drawer.
   * @default true
   */
  isDraggable?: boolean;
  /** The element the surface is anchored to, where focus goes back to after a delete. */
  anchor?: HTMLElement | null;
}

/**
 * The form values of the built-in properties, besides the recurrence.
 */
function getEventFormValues(event: SchedulerRenderableEventOccurrence | SchedulerProcessedEvent) {
  const startFields = formatDateAndTimeFields(event.start);
  // The form shows the last day of an all-day event, the day before its exclusive end.
  const endFields = formatDateAndTimeFields(
    event.allDay
      ? plainDateFromDayNumber(getOccurrenceLastDayNumber(event)).toPlainDateTime('23:59')
      : event.end,
  );
  return {
    title: event.title,
    description: hasProp(event, 'description') ? (event.description ?? '') : '',
    startDate: startFields.date,
    endDate: endFields.date,
    startTime: startFields.time,
    endTime: endFields.time,
    resourceIds: getEventResourceIds(event.resource),
    allDay: !!event.allDay,
    color: hasProp(event, 'color') ? (event.color ?? null) : null,
  };
}

/**
 * The form values of the custom properties. The occurrence only carries the built-in ones, so they
 * come from the raw model. When creating an event there is no model yet.
 */
function getCustomFormValues(
  store: ReturnType<typeof useSchedulerStoreContext>,
  eventId: SchedulerEventId,
): Record<string, unknown> {
  // The form keeps the id it was opened with, which the data source can replace.
  const model = schedulerEventSelectors
    .modelLookup(store.state)
    .get(schedulerEventSelectors.currentId(store.state, eventId));
  // Keys holding an explicit `undefined` (e.g. from a spread) would otherwise
  // count as seeded and shadow the field's `defaultValue`.
  return Object.fromEntries(
    Object.entries(model ? getCustomEventProperties(model) : {}).filter(
      ([, value]) => value !== undefined,
    ),
  );
}

/**
 * Whether the occurrence of the form is still the edited one. The form keeps the id it was opened
 * with, which the data source can replace.
 */
function isStillEdited(
  store: ReturnType<typeof useSchedulerStoreContext>,
  occurrence: SchedulerRenderableEventOccurrence,
) {
  const { editingOccurrence } = store.state;
  const creationIds = schedulerEventSelectors.creationIds(store.state);
  return (
    editingOccurrence !== null &&
    getOccurrenceReactKey(editingOccurrence.occurrence, creationIds) ===
      getOccurrenceReactKey(occurrence, creationIds)
  );
}

/**
 * Shows the changes another user makes on the event while its form is open.
 */
function useFollowEvent() {
  const store = useSchedulerStoreContext();
  const formStore = useEventDialogFormContext();
  const { occurrence, initialDisplayTimezone } = formStore;

  React.useEffect(() => {
    const getEvent = () => schedulerEventSelectors.processedEvent(store.state, occurrence.id);
    const getValues = (event: SchedulerProcessedEvent): Record<string, unknown> => ({
      ...getCustomFormValues(store, occurrence.id),
      ...getEventFormValues(event),
    });
    let event = getEvent();
    let values = event ? getValues(event) : null;

    return store.subscribe(() => {
      const newEvent = getEvent();
      if (!newEvent || newEvent === event) {
        return;
      }
      const newValues = getValues(newEvent);
      const isRangeFollowed =
        !newEvent.rrule &&
        schedulerOtherSelectors.displayTimezone(store.state) === initialDisplayTimezone;
      const changes = Object.fromEntries(
        Object.keys({ ...values, ...newValues })
          .filter(
            (key) =>
              values !== null &&
              !isDeepEqual(values[key], newValues[key]) &&
              // The dates of a recurring event are not the ones of the occurrence.
              (isRangeFollowed || !(RANGE_FORM_KEYS as readonly string[]).includes(key)),
          )
          .map((key) => [key, newValues[key]]),
      );
      event = newEvent;
      values = newValues;
      formStore.refreshEventValues(changes);
    });
  }, [store, formStore, occurrence.id, initialDisplayTimezone]);
}

export function FormContent(props: FormContentProps) {
  const { occurrence } = props;

  const store = useSchedulerStoreContext();
  const pushPlaceholder = usePushPlaceholder();

  // Captured once per editing session, like `initialValues` below.
  // See `getResourceSelectionMode` for the creating-vs-editing rule.
  const resourceSelectionMode = useRefWithInit(() =>
    getResourceSelectionMode(
      occurrence.resource,
      schedulerEventSelectors.canHaveMultipleResources(store.state),
      schedulerOccurrencePlaceholderSelectors.isCreating(store.state),
    ),
  ).current;

  // The display timezone the occurrence was read in, captured once per editing session.
  const initialDisplayTimezone = useRefWithInit(() =>
    schedulerOtherSelectors.displayTimezone(store.state),
  ).current;

  // Built once: the provider ignores later values anyway.
  const initialValues = useRefWithInit((): EventDialogFormValues => {
    // The rule is read and written in the event's timezone, not the display one.
    const base = isEventOccurrence(occurrence) ? occurrence.rrule : undefined;
    const customProperties = getCustomFormValues(store, occurrence.id);

    if (process.env.NODE_ENV !== 'production') {
      for (const key of Object.keys(customProperties)) {
        if (BUILT_IN_FORM_KEYS.has(key)) {
          warnOnce(
            [
              `MUI X Scheduler: The event model contains a custom property "${key}" that collides with a built-in form key.`,
              'The form seeds that key from the event dates and resource, so the custom property cannot be read or written through the form.',
              'Rename the property in the event model to avoid the collision.',
            ].join('\n'),
          );
        }
      }
    }

    return {
      ...customProperties,
      ...getEventFormValues(occurrence),
      recurrenceSelection: schedulerRecurringEventSelectors.defaultPresetKey(
        store.state,
        base,
        getRulePlainDate(
          occurrence,
          occurrence.start.epochMilliseconds,
          !!occurrence.allDay,
          initialDisplayTimezone,
        ),
      ),
      rruleDraft: {
        freq: (base?.freq ?? 'WEEKLY') as RecurringEventFrequency,
        interval: base?.interval ?? 1,
        byDay: base?.byDay ?? [],
        byMonthDay: base?.byMonthDay ?? [],
        ...(base?.count ? { count: base.count } : {}),
        ...(base?.until ? { until: base.until } : {}),
      },
    };
  }).current;

  return (
    <EventDialogFormProvider
      initialValues={initialValues}
      occurrence={occurrence}
      resourceSelectionMode={resourceSelectionMode}
      initialDisplayTimezone={initialDisplayTimezone}
      onValuesChange={pushPlaceholder}
    >
      <FormContentInner {...props} />
    </EventDialogFormProvider>
  );
}

/**
 * When and where the event is. The source can reject one of them because of the others.
 */
const SCHEDULE_KEYS = ['startDate', 'startTime', 'endDate', 'endTime', 'allDay', 'resourceIds'];

interface RejectedSchedule {
  values: Record<string, unknown>;
  errorKeys: string[];
}

function FormContentInner(props: Omit<FormContentProps, 'occurrence'>) {
  const { onClose, dragHandlerRef, isDraggable, anchor } = props;

  // Context hooks
  const { schedulerId, classes, localeText } = useEventEditingStyledContext();
  const store = useSchedulerStoreContext();
  const formStore = useEventDialogFormContext();
  const { occurrence, resourceSelectionMode, initialDisplayTimezone } = formStore;
  useFollowEvent();

  // Selector hooks — only what the render itself needs; the submit continuation
  // reads its own `ResolutionSettings` snapshot instead of subscribing here.
  const showRecurrence = useStore(store, schedulerOtherSelectors.areRecurringEventsAvailable);
  const shouldEventRequireResource = useStore(
    store,
    schedulerOtherSelectors.shouldEventRequireResource,
  );

  // Optional renderer hooks
  const { recurrenceTab: RecurrenceTabRenderer } = useEventEditingOptionalRenderers();

  // State hooks
  const [tabValue, setTabValue] = React.useState('general');

  // The reasons of a refused save, until the user edits the form.
  const refusalRef = React.useRef<string[] | null>(null);
  // The same for each save of the form, for the server to recognize the event.
  const [creationId] = React.useState(generateUniqueId);

  // Both surfaces unmount the form when the editing session stops, so the cleanup
  // marks the end of the session for submissions still awaiting async validation.
  const isSessionAliveRef = React.useRef(true);
  React.useEffect(() => {
    isSessionAliveRef.current = true;
    return () => {
      isSessionAliveRef.current = false;
    };
  }, []);

  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [rejectedSchedule, setRejectedSchedule] = React.useState<RejectedSchedule | null>(null);
  React.useEffect(() => {
    let { editsRevision } = formStore;
    return formStore.subscribe(() => {
      if (formStore.editsRevision !== editsRevision) {
        editsRevision = formStore.editsRevision;
        // Any edit can fix the reason of the message.
        setSubmitError(null);
        refusalRef.current = null;
      }
    });
  }, [formStore]);
  React.useEffect(() => {
    if (rejectedSchedule === null) {
      return undefined;
    }
    return formStore.subscribe(({ values }) => {
      if (SCHEDULE_KEYS.some((key) => values[key] !== rejectedSchedule.values[key])) {
        formStore.clearErrors(rejectedSchedule.errorKeys);
        setRejectedSchedule(null);
      }
    });
  }, [formStore, rejectedSchedule]);
  React.useEffect(
    () => () => {
      if (refusalRef.current !== null && isStillEdited(store, occurrence)) {
        // The user did not close the surface: its event left the view, for example because it was
        // loaded again.
        store.stopEditing();
        store.pushUserFacingError({
          code: 'changeRejectedError',
          params: { messages: refusalRef.current },
        });
      }
    },
    [store, occurrence],
  );
  const formRef = React.useRef<HTMLFormElement>(null);
  const heldSaveRef = React.useRef<SchedulerHeldSave | null>(null);
  React.useEffect(
    () => () => {
      heldSaveRef.current?.release();
      heldSaveRef.current = null;
    },
    [],
  );

  // Waits for the data source with the dialog open, so a rejected change keeps the draft.
  const waitForSave = async (save: SchedulerHeldSave) => {
    if (!isSessionAliveRef.current) {
      // The scope of a recurring event can be picked after the form is closed.
      save.release();
      if (isStillEdited(store, occurrence)) {
        // Not to open the dialog again when the event comes back on screen.
        store.stopEditing();
      }
      return;
    }
    heldSaveRef.current = save;
    formStore.setSubmitting(true);
    formStore.setSaving(true);
    const sessionId = store.state.editingOccurrence?.sessionId;
    const outcome = await save.settled;
    if (heldSaveRef.current !== save) {
      // The saved event left the view with its surface, which must not open again with it.
      if (sessionId !== undefined && store.state.editingOccurrence?.sessionId === sessionId) {
        store.stopEditing();
      }
      return;
    }
    heldSaveRef.current = null;
    formStore.setSaving(false);
    formStore.setSubmitting(false);
    if (outcome.status === 'saved' || outcome.status === 'discarded') {
      onClose();
      return;
    }

    const countInForm = (text: string) =>
      (formRef.current?.textContent ?? '').split(text).length - 1;
    const previousCounts = new Map<string, number>();
    const messages: string[] = [];
    const fieldErrors: string[] = [];
    const errorKeys: string[] = [];
    if (outcome.status === 'rejected') {
      const { message, fields = {} } = outcome.errors ?? {};
      if (message) {
        messages.push(message);
      }
      for (const [property, error] of Object.entries(fields)) {
        const key = getErrorFormKey(property, formStore.state.values.allDay);
        if (!error) {
          continue;
        }
        if (key !== null && formStore.hasField(key)) {
          previousCounts.set(error, previousCounts.get(error) ?? countInForm(error));
          formStore.setError(key, error);
          fieldErrors.push(error);
          errorKeys.push(key);
        } else {
          messages.push(error);
        }
      }
    }
    if (messages.length === 0 && fieldErrors.length === 0) {
      messages.push(localeText.somethingWentWrongError);
    }
    refusalRef.current = [...messages, ...fieldErrors];
    // Rendered synchronously so the failing field is on screen to take the focus.
    ReactDOM.flushSync(() => {
      if (fieldErrors.length > 0) {
        setTabValue('general');
      }
      setSubmitError(messages.length > 0 ? messages.join(' ') : null);
      setRejectedSchedule({
        values: formStore.state.values,
        errorKeys: errorKeys.filter((key) => SCHEDULE_KEYS.includes(key)),
      });
    });
    // A custom field can use the value without rendering its error.
    const missingErrors = Array.from(previousCounts)
      .filter(
        ([error, previousCount]) =>
          Math.max(
            countInForm(error) - previousCount,
            formRef.current ? countInvalidDescribedBy(formRef.current, error) : 0,
          ) < fieldErrors.filter((item) => item === error).length,
      )
      .map(([error]) => error);
    if (missingErrors.length > 0) {
      setSubmitError([...messages, ...missingErrors].join(' '));
    }
    if (formRef.current) {
      focusFirstInvalid(formRef.current);
    }
  };

  // Dev companion to the submit-level blocks: a custom General tab can omit any
  // built-in section, leaving the stored error with no visible field.
  const warnUnvalidatedField = (field: string, problem: string) => {
    if (process.env.NODE_ENV !== 'production' && !formStore.hasValidator(field)) {
      warnOnce(
        [
          `MUI X Scheduler: ${problem} but no field of the event dialog validates the "${field}" field.`,
          'Saving is still blocked, but the end user may have no visible field to fix it.',
          'Render the missing section in the General tab, or register a validator for the field.',
        ].join('\n'),
      );
    }
  };

  // Submit-level checks that hold regardless of which sections are mounted.
  // `current` is the settings snapshot taken when the validation resolved: the
  // closure values may predate an async validation.
  const runSubmitChecks = (
    values: EventDialogFormValues,
    start: number,
    end: number,
    current: ResolutionSettings,
  ): boolean => {
    const isMissingRequiredResource =
      current.shouldEventRequireResource && values.resourceIds.length === 0;
    if (
      isMissingRequiredResource &&
      eventDialogFormSelectors.error(formStore.state, 'resourceIds') === undefined
    ) {
      formStore.setError('resourceIds', localeText.requiredResourceError);
    }

    // Only custom fields can produce unparseable or empty date values.
    const invalidRangeField = findInvalidRangeField(values, current.displayTimezone);
    if (invalidRangeField) {
      warnUnvalidatedField(invalidRangeField, 'The value cannot be parsed into a date');
      if (eventDialogFormSelectors.error(formStore.state, invalidRangeField) === undefined) {
        formStore.setError(
          invalidRangeField,
          getInvalidValueErrorMessage(invalidRangeField, localeText),
        );
      }
    }

    // An invalid field already blocks. Its bound reads as now or `NaN`: the
    // ordering check would blame a healthy field, or throw.
    const rangeError = invalidRangeField
      ? null
      : validateRange(start, end, values.allDay, current.displayTimezone);
    if (rangeError) {
      warnUnvalidatedField(rangeError.field, 'The date range is invalid');
      // A validator on the same field may have stored a more specific message.
      if (eventDialogFormSelectors.error(formStore.state, rangeError.field) === undefined) {
        formStore.setError(rangeError.field, getRangeErrorMessage(rangeError.field, localeText));
      }
    }

    return !isMissingRequiredResource && !invalidRangeField && !rangeError;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;

    if (formStore.state.isSubmitting) {
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      // Checked on submit rather than on mount: the registry is only complete once
      // every section has run its effects, whatever the composition.
      if (shouldEventRequireResource && !formStore.hasValidator('resourceIds')) {
        warnOnce(
          [
            'MUI X Scheduler: `shouldEventRequireResource` is enabled but no field of the event dialog validates the resource.',
            'Saving without a resource is still blocked, but the end user has no visible field to fix it.',
            'Render the resource section in the General tab, or register a validator for the "resourceIds" field.',
          ].join('\n'),
        );
      }
    }

    setSubmitError(null);
    setRejectedSchedule(null);
    refusalRef.current = null;
    formStore.setSubmitting(true);
    let save: SchedulerHeldSave | null = null;
    try {
      let isValid: boolean;
      try {
        isValid = await formStore.validateAll();
      } catch {
        // Recover the dialog and warn, like the grid does for processRowUpdate errors.
        if (isSessionAliveRef.current) {
          setTabValue('general');
        }
        if (process.env.NODE_ENV !== 'production') {
          warnOnce(
            [
              'MUI X Scheduler: A form field validator threw or rejected during the submit.',
              'The submit was aborted and no error was stored on the form.',
              'Handle failures inside the validator and return the error message instead.',
            ].join('\n'),
          );
        }
        return;
      }

      if (!isSessionAliveRef.current) {
        return;
      }

      // The async validation may outlive the render that captured this closure and
      // already re-runs against the current rules, so the checks and the
      // serialization read one current snapshot of the scheduler settings too.
      const current: ResolutionSettings = {
        displayTimezone: schedulerOtherSelectors.displayTimezone(store.state),
        shouldEventRequireResource: schedulerOtherSelectors.shouldEventRequireResource(store.state),
        showRecurrence: schedulerOtherSelectors.areRecurringEventsAvailable(store.state),
      };

      const values = formStore.state.values;
      const range = computeRange(values, current.displayTimezone);

      // Read directly instead of subscribing: the placeholder changes on every
      // creation keystroke and would re-render the whole dialog.
      const rawPlaceholder = schedulerOccurrencePlaceholderSelectors.value(store.state);
      const isCreation = rawPlaceholder?.type === 'creation';

      const dirtyValues = formStore.getDirtyValues();
      // When editing, only the custom fields the user actually edited enter the changes payload,
      // so untouched fields keep resolving against the live model on the recurring paths.
      // A new event has no model, so it also submits the untouched defaults.
      // A custom field named after a built-in event property (`id`, `readOnly`, ...)
      // must not rewrite it; the hook already warns about these keys in dev.
      const submittedCustomValues = Object.fromEntries(
        Object.entries(
          isCreation ? { ...formStore.getDefaultSeededValues(), ...dirtyValues } : dirtyValues,
        ).filter(([key]) => !BUILT_IN_FORM_KEYS.has(key) && !isBuiltInEventProperty(key)),
      );

      // The form edits the range as display-timezone day/time strings, so resending
      // it untouched can move the event: the same day re-read in another timezone
      // is a different day. Only the keys the submitted range reads count — a time
      // left over from toggling all-day off and back on must not re-arm the resend.
      const displayTimezoneMoved = current.displayTimezone !== initialDisplayTimezone;
      const { startResent, endResent } = getResentRangeBounds(
        dirtyValues,
        values.allDay,
        displayTimezoneMoved,
      );
      // A resize updates the snapshot before the `events` prop follows: resend a
      // bound that differs while the model still holds what it did at the resize, or the update
      // rebuilds it from the stale model. A bound the host moved since is kept.
      const liveEvent = schedulerEventSelectors.processedEvent(store.state, occurrence.id);
      const modelBounds = schedulerOtherSelectors.editingModelBounds(store.state, occurrence.key);
      const boundPending = (bound: 'start' | 'end') =>
        liveEvent != null &&
        liveEvent.rrule == null &&
        !displayTimezoneMoved &&
        isEventOccurrence(occurrence) &&
        modelBounds?.[bound] === liveEvent[bound].epochMilliseconds &&
        occurrence[bound].epochMilliseconds !== liveEvent[bound].epochMilliseconds;
      const submitStart = isCreation || startResent || boundPending('start');
      const submitEnd = isCreation || endResent || boundPending('end');

      // The checks run on the range the save writes. An untouched bound keeps its stored
      // instant, which its re-read from the form can miss: a time in a repeated DST hour. On a
      // non-recurring event the store keeps the live model's bound, which the host may have
      // moved since the snapshot; the recurring update defaults it to the occurrence's own.
      const untouchedBound = (bound: 'start' | 'end') => {
        const source = liveEvent != null && liveEvent.rrule == null ? liveEvent : occurrence;
        return source[bound].epochMilliseconds;
      };
      const submittedStart = submitStart ? range.start : untouchedBound('start');
      const submittedEnd = submitEnd ? range.end : untouchedBound('end');
      if (!runSubmitChecks(values, submittedStart, submittedEnd, current) || !isValid) {
        // Show the tab owning a failing field; General wins when both tabs fail.
        const failingKeys = Object.keys(formStore.state.errors);
        const onlyRecurrenceFails =
          failingKeys.length > 0 && failingKeys.every((key) => RECURRENCE_FORM_KEYS.has(key));
        // Rendered synchronously so the failing field is on screen to take the focus.
        ReactDOM.flushSync(() => setTabValue(onlyRecurrenceFails ? 'recurrence' : 'general'));
        focusFirstInvalid(form);
        return;
      }

      const builtInValues = {
        title: values.title.trim(),
        description: values.description.trim(),
        allDay: values.allDay,
        resource: resourceSelectionMode === 'multiple' ? values.resourceIds : values.resourceIds[0],
        color: values.color === null ? undefined : values.color,
      };
      const liveModel = isCreation ? undefined : liveEvent?.modelInBuiltInFormat;
      // Another user can have changed the fields this one did not edit.
      const metaChanges = {
        ...submittedCustomValues,
        ...builtInValues,
        ...(liveModel && !('title' in dirtyValues) && { title: liveModel.title }),
        ...(liveModel &&
          !('description' in dirtyValues) && { description: liveModel.description ?? '' }),
        ...(liveModel?.resource != null &&
          !('resourceIds' in dirtyValues) && { resource: liveModel.resource }),
        // The submitted dates are written in the format of the form's `allDay`.
        ...(liveModel &&
          !('allDay' in dirtyValues) &&
          !submitStart &&
          !submitEnd && { allDay: liveModel.allDay ?? false }),
        ...(liveModel && !('color' in dirtyValues) && { color: liveModel.color }),
      };

      // A preset is built on the start the event ends up with, in the event's timezone; the
      // Recurrence tab derives its labels and drafts from the same start.
      const ruleStart = getRecurrenceRuleBound(
        occurrence,
        values,
        startResent,
        current.displayTimezone,
        'start',
      );
      const recurrencePresets = current.showRecurrence
        ? schedulerRecurringEventSelectors.presets(
            store.state,
            getRulePlainDate(occurrence, ruleStart, values.allDay, current.displayTimezone),
          )
        : null;
      let rruleToSubmit: SchedulerProcessedEventRecurrenceRule | undefined;
      if (recurrencePresets == null || values.recurrenceSelection === null) {
        rruleToSubmit = undefined;
      } else if (values.recurrenceSelection === 'custom') {
        // The validation of the Recurrence tab rejects a `null` until, which ends on a date that
        // isn't set.
        rruleToSubmit = values.rruleDraft as SchedulerProcessedEventRecurrenceRule;
      } else {
        rruleToSubmit = recurrencePresets[values.recurrenceSelection];
      }

      // The store receives the instants of the fields, read in the display timezone.
      const start = new Date(range.start);
      const end = new Date(range.end);
      if (isCreation) {
        const newEvent = { ...metaChanges, start, end, rrule: rruleToSubmit };
        // A save whose response was lost can already have created the event.
        const createdEvent = schedulerEventSelectors.processedEvent(store.state, creationId);
        ({ save } = store.saveFromSurface(() => {
          if (createdEvent == null) {
            store.createEvent(newEvent, creationId);
          } else if (current.showRecurrence && createdEvent.rrule) {
            // The form holds the whole series, so there is no scope to ask for.
            store.updateRecurringEvent({
              occurrence: { ...createdEvent, key: getOccurrenceKey(createdEvent.id) },
              changes: { ...newEvent, id: creationId },
            });
            store.selectRecurringEventScope('all');
          } else {
            store.updateEvent({ ...newEvent, id: creationId });
          }
        }));
      } else if (current.showRecurrence && isEventOccurrence(occurrence) && occurrence.rrule) {
        const recurrenceModified = !schedulerRecurringEventSelectors.isSameRRule(
          store.state,
          occurrence.rrule,
          rruleToSubmit,
        );

        // Per-bound on the recurring path: the plugin defaults a missing bound to the
        // occurrence's own, so an untouched start (re-read in the display timezone) cannot reach the
        // pattern math (where it would move DTSTART and realign BYDAY).
        const changes: SchedulerEventUpdatedProperties = {
          ...metaChanges,
          id: occurrence.id,
          ...(submitStart ? { start } : {}),
          ...(submitEnd ? { end } : {}),
          ...(recurrenceModified ? { rrule: rruleToSubmit } : {}),
        };

        await store.updateRecurringEvent({
          occurrence,
          changes,
          onSubmit: onClose,
          onSave: waitForSave,
        });

        // don't close the dialog
        return;
      } else {
        const update = store.saveFromSurface(() =>
          store.updateEvent({
            ...metaChanges,
            id: occurrence.id,
            ...(submitStart ? { start } : {}),
            ...(submitEnd ? { end } : {}),
            // Without the Recurrence tab or a rule to set, the event keeps its `rrule` untouched: an
            // invalid rule is not rendered, and must not be removed by an unrelated change.
            ...(current.showRecurrence && rruleToSubmit !== undefined
              ? { rrule: rruleToSubmit }
              : {}),
          }),
        );
        const { result } = update;
        save = update.save;
        if (!result.applied) {
          // A vetoed save keeps the dialog open; the rejection sits on the range field and
          // editing the dates clears it.
          const rejectedField = values.allDay ? 'endDate' : 'endTime';
          warnUnvalidatedField(rejectedField, 'The save was rejected');
          formStore.setError(
            rejectedField,
            getUserFacingErrorMessage(localeText, result.rejection),
          );
          ReactDOM.flushSync(() => setTabValue('general'));
          focusFirstInvalid(form);
          return;
        }
      }

      if (!save) {
        onClose();
      }
    } finally {
      // A store write is safe after unmount, unlike the React state update it
      // replaced (React 17, still supported, warns on those).
      formStore.setSubmitting(false);
    }
    if (save) {
      await waitForSave(save);
    }
  };

  const handleDelete = () => {
    // The user gives up on the refused save: its reasons must not show once the event is deleted.
    refusalRef.current = null;
    deleteOccurrenceAndRestoreFocus(store, occurrence, anchor, onClose);
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: string) => {
    setTabValue(newValue);
  };

  // The browser blocks a native submit over an invalid control and tries to focus
  // it, which fails when the control is hidden in an inactive tab; showing its
  // panel lets the next attempt reach the field. Only the first invalid control of
  // a submit attempt decides, matching the one the browser focuses.
  const invalidTabHandledRef = React.useRef(false);
  const handleFormInvalid = (event: React.FormEvent<HTMLFormElement>) => {
    if (invalidTabHandledRef.current) {
      return;
    }
    invalidTabHandledRef.current = true;
    // The invalid events of one validation run fire synchronously.
    queueMicrotask(() => {
      invalidTabHandledRef.current = false;
    });
    const panel = (event.target as HTMLElement).closest('[role="tabpanel"]');
    setTabValue(panel?.id === `${schedulerId}-recurrence-tabpanel` ? 'recurrence' : 'general');
  };

  const hasTabs = Boolean(showRecurrence && RecurrenceTabRenderer);

  return (
    <EventDialogContentRoot className={classes.eventDialogContent}>
      <EventDialogForm
        ref={formRef}
        onSubmit={handleSubmit}
        onInvalidCapture={handleFormInvalid}
        className={classes.eventDialogForm}
      >
        <EventDialogHeader
          onClose={onClose}
          dragHandlerRef={dragHandlerRef}
          isDraggable={isDraggable}
        >
          <TitleSection />
        </EventDialogHeader>
        {showRecurrence && RecurrenceTabRenderer && (
          <EventDialogTabsContainer className={classes.eventDialogTabsContainer}>
            <EventDialogTabs value={tabValue} onChange={handleTabChange}>
              <Tab
                id={`${schedulerId}-general-tab`}
                className={classes.eventDialogTab}
                label={localeText.generalTabLabel}
                value="general"
              />
              <Tab
                id={`${schedulerId}-recurrence-tab`}
                className={classes.eventDialogTab}
                label={localeText.recurrenceTabLabel}
                value="recurrence"
              />
            </EventDialogTabs>
          </EventDialogTabsContainer>
        )}
        <GeneralTab value={hasTabs ? tabValue : 'general'} hasTabs={hasTabs} />
        {showRecurrence && RecurrenceTabRenderer && (
          <RecurrenceTabRenderer occurrence={occurrence} tabValue={tabValue} />
        )}
        {submitError && (
          <Alert severity="error" sx={{ mx: 3, mb: 2 }}>
            {submitError}
          </Alert>
        )}
        <FormSavingStatus />
        <Divider className={classes.eventDialogFormDivider} />
        <FormActionButtons onDelete={handleDelete} />
      </EventDialogForm>
    </EventDialogContentRoot>
  );
}

function FormSavingStatus() {
  const { localeText } = useEventEditingStyledContext();
  const formStore = useEventDialogFormContext();
  const isSaving = useStore(formStore, eventDialogFormSelectors.isSaving);
  return <DelayedStatus isActive={isSaving} getLabel={() => localeText.savingChanges} />;
}

// Subscribes to isSubmitting and whether the event is deletable on its own so a change only re-renders the buttons.
function FormActionButtons(props: { onDelete: () => void }) {
  const { classes, localeText } = useEventEditingStyledContext();
  const store = useSchedulerStoreContext();
  const formStore = useEventDialogFormContext();
  const isSubmitting = useStore(formStore, eventDialogFormSelectors.isSubmitting);
  const isSaving = useStore(formStore, eventDialogFormSelectors.isSaving);
  const isDeletable = useStore(store, schedulerEventSelectors.isDeletable, formStore.occurrence.id);
  const isCreating = useStore(store, schedulerOccurrencePlaceholderSelectors.isCreating);

  return (
    <EventDialogFormActions className={classes.eventDialogFormActions}>
      {/* A new event has nothing to delete yet: the close button and Escape already discard the draft. */}
      {isDeletable && !isCreating && (
        <Button
          className={classes.eventDialogDeleteButton}
          color="error"
          type="button"
          onClick={props.onDelete}
          // A delete during a pending recurring submit would get its scope
          // operation overwritten by the resolving update.
          disabled={isSubmitting}
        >
          {localeText.deleteEvent}
        </Button>
      )}
      <Button
        className={clsx(classes.eventDialogSaveButton, isSubmitting && buttonClasses.disabled)}
        variant="contained"
        type="submit"
        // Not `disabled`, which would lose the focus. The form ignores the submit meanwhile.
        aria-disabled={isSubmitting || undefined}
        // A press must not reach what is behind the button.
        sx={
          isSubmitting ? { [`&.${buttonClasses.disabled}`]: { pointerEvents: 'auto' } } : undefined
        }
      >
        {isSaving ? localeText.savingChanges : localeText.saveChanges}
      </Button>
    </EventDialogFormActions>
  );
}
