import type * as React from 'react';
import { warnOnce } from '@mui/x-internals/warning';
import { isDeepEqual } from '@mui/x-internals/isDeepEqual';
import { EMPTY_ARRAY, EMPTY_OBJECT } from '@base-ui/utils/empty';
import type {
  SchedulerParametersToStateMapper,
  SchedulerVisibleDateChangeEventDetails,
} from '@mui/x-scheduler-internals/internals';
import {
  getDisplayedHourRange,
  getShouldEventRequireResource,
  SchedulerStore,
} from '@mui/x-scheduler-internals/internals';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { createChangeEventDetails } from '@base-ui/react/internals/createBaseUIEventDetails';
import type {
  EventTimelinePremiumPreset,
  EventTimelinePremiumPresetConfig,
  SchedulerAddDependencyResult,
  SchedulerDependenciesState,
  SchedulerDependenciesParameters,
  SchedulerDependencyCreation,
  SchedulerDependencyCreationProperties,
  SchedulerDependencyEditor,
  SchedulerDependencyId,
  SchedulerDependencyUpdatedProperties,
  SchedulerLazyLoadingParameters,
  SchedulerUpdateDependencyResult,
} from '../models';
import type {
  EventTimelinePremiumState,
  EventTimelinePremiumParameters,
  EventTimelinePremiumStoreParameters,
  EventTimelinePremiumActions,
} from './EventTimelinePremiumStore.types';
import type { EventTimelinePremiumLazyLoadingPlugin } from './plugins/EventTimelinePremiumLazyLoadingPlugin';
import type { SchedulerSchedulingPlugin } from '../internals/plugins/SchedulerSchedulingPlugin';
import {
  EVENT_TIMELINE_PREMIUM_PRESET_DEFINITIONS,
  getPresetPxPerDay,
} from '../internals/utils/preset-utils';
import type { EventTimelinePremiumDependenciesStoreFeature } from '../internals/features/eventTimelinePremiumStoreFeatures';
import { warnMissingDataSourceFeature } from '../internals/data-source/warnMissingDataSourceFeature';
import { areDependenciesFromSource } from '../internals/data-source/areDependenciesFromSource';

const EMPTY_DEPENDENCIES_STATE: SchedulerDependenciesState = {
  dependencyModelList: EMPTY_ARRAY,
  dependencyModelLookup: new Map(),
};

// Sorted by descending px/day (most zoomed-in first). Each preset's `(timeResolution,
// tickWidth)` must produce a unique px/day — otherwise the order is decided by
// `Object.keys` insertion order, which is not a stable contract.
const PRESET_ZOOM_ORDER: EventTimelinePremiumPreset[] = (
  Object.keys(EVENT_TIMELINE_PREMIUM_PRESET_DEFINITIONS) as EventTimelinePremiumPreset[]
).sort((a, b) => getPresetPxPerDay(b) - getPresetPxPerDay(a));

export const DEFAULT_PRESETS: EventTimelinePremiumPreset[] = PRESET_ZOOM_ORDER;
export const DEFAULT_PRESET: EventTimelinePremiumPreset = PRESET_ZOOM_ORDER[0];
export const DEFAULT_SHOULD_EVENT_REQUIRE_RESOURCE = true;

function sortPresetsByZoomOrder(
  presets: EventTimelinePremiumPreset[],
): EventTimelinePremiumPreset[] {
  if (process.env.NODE_ENV !== 'production') {
    if (presets.length === 0) {
      // TODO: fix mui/no-guarded-throw
      // eslint-disable-next-line mui/no-guarded-throw
      throw new Error(
        `MUI X Scheduler: EventTimelinePremium received an empty \`presets\` prop. ` +
          `This leaves the timeline without any preset to render. ` +
          `Pass at least one preset, or omit the prop to use the default set (${PRESET_ZOOM_ORDER.join(', ')}). ` +
          `See https://mui.com/x/react-scheduler/event-timeline/presets/ for more details.`,
      );
    }
    const unknown = presets.filter((preset) => !PRESET_ZOOM_ORDER.includes(preset));
    if (unknown.length > 0) {
      // TODO: fix mui/no-guarded-throw
      // eslint-disable-next-line mui/no-guarded-throw
      throw new Error(
        `MUI X Scheduler: EventTimelinePremium received unknown preset(s) in the \`presets\` prop: ${unknown.join(', ')}. ` +
          `These entries have no associated configuration, so the timeline cannot render them. ` +
          `Remove the unknown preset(s), or use one of the built-in values (${PRESET_ZOOM_ORDER.join(', ')}). ` +
          `See https://mui.com/x/react-scheduler/event-timeline/presets/ for more details.`,
      );
    }
  }
  // Iterating over `PRESET_ZOOM_ORDER` (instead of the input) yields a canonical,
  // duplicate-free output even when runtime inputs (storage, URL params, dynamic
  // registries) bypass the compile-time `EventTimelinePremiumPreset` union.
  return PRESET_ZOOM_ORDER.filter((preset) => presets.includes(preset));
}

/**
 * Validates every entry of `presetConfig`, not just the active preset's: the selector
 * only resolves the rendered preset, so a typo in another preset's range would stay
 * silent until an end user switches to it. Configuring a known preset that `presets`
 * currently leaves out is not reported: a wrapper can configure it once while a screen
 * or a responsive mode narrows `presets`, the same way the Event Calendar accepts
 * `viewConfig` entries for views it does not render.
 */
function validatePresetConfig(presetConfig: EventTimelinePremiumPresetConfig) {
  if (process.env.NODE_ENV !== 'production') {
    for (const preset of Object.keys(presetConfig) as (keyof EventTimelinePremiumPresetConfig)[]) {
      const hourConfig = presetConfig[preset];
      if (hourConfig) {
        if (!PRESET_ZOOM_ORDER.includes(preset)) {
          warnOnce(
            [
              `MUI X Scheduler: \`presetConfig.${preset}\` is not a known preset, so the configuration is ignored.`,
              `Use one of the built-in presets (${PRESET_ZOOM_ORDER.join(', ')}), or remove the entry from \`presetConfig\`.`,
              'See https://mui.com/x/react-scheduler/event-timeline/presets/ for more details.',
            ].join('\n'),
          );
        }
        getDisplayedHourRange(hourConfig.startTime, hourConfig.endTime, `presetConfig.${preset}`);
      }
    }
  }
}

const deriveStateFromParameters = <TEvent extends object, TResource extends object>(
  parameters: EventTimelinePremiumParameters<TEvent, TResource>,
) => {
  const presets = sortPresetsByZoomOrder(parameters.presets ?? DEFAULT_PRESETS);
  if (parameters.presetConfig) {
    validatePresetConfig(parameters.presetConfig);
  }
  return {
    presets,
    presetConfig: parameters.presetConfig ?? EMPTY_OBJECT,
  };
};

// `dependencies` is fully controlled (there is no `defaultDependencies`), so a lone
// `onDependenciesChange` could only enable a UI whose creations never display: the
// feature requires the value, and the lone handler gets the symmetric dev warning to
// the one `updateDependencies` emits for a value without a handler.
const deriveAreDependenciesEnabled = (
  dependenciesFeature: EventTimelinePremiumDependenciesStoreFeature | null,
  parameters: SchedulerDependenciesParameters &
    SchedulerLazyLoadingParameters<any> & { storeFeatures?: { dataSource?: object } },
) => {
  if (process.env.NODE_ENV !== 'production') {
    const hasSourceDependencies = areDependenciesFromSource(parameters);
    if (
      dependenciesFeature === null &&
      (parameters.dependencies !== undefined || hasSourceDependencies)
    ) {
      warnOnce(
        [
          parameters.dependencies !== undefined
            ? 'MUI X Scheduler: A `dependencies` value was provided, but the dependencies feature is missing.'
            : 'MUI X Scheduler: The `dataSource` has `capabilities.dependencies`, but the dependencies feature is missing.',
          'Without it, the dependencies are ignored: no arrows render and events do not move with their predecessors.',
          'Pass `dependenciesFeature` from `@mui/x-scheduler-premium/dependencies` to the `features` prop.',
        ].join('\n'),
      );
    }
  }
  if (
    parameters.dependencies === undefined &&
    parameters.onDependenciesChange !== undefined &&
    !areDependenciesFromSource(parameters)
  ) {
    warnOnce(
      [
        'MUI X Scheduler: An `onDependenciesChange` handler was provided without a `dependencies` value.',
        'The `dependencies` prop is fully controlled, so without it the handler could never display anything and the dependencies feature stays disabled.',
        'Pass a `dependencies` array next to the handler — an empty one enables the feature.',
      ].join('\n'),
    );
  }
  return (
    dependenciesFeature !== null &&
    (parameters.dependencies !== undefined || areDependenciesFromSource(parameters))
  );
};

const buildDependenciesState = (
  dependenciesFeature: EventTimelinePremiumDependenciesStoreFeature | null,
  parameters: SchedulerDependenciesParameters,
) => dependenciesFeature?.buildState(parameters.dependencies) ?? EMPTY_DEPENDENCIES_STATE;

const mapper: SchedulerParametersToStateMapper<
  EventTimelinePremiumState,
  EventTimelinePremiumStoreParameters<any, any>
> = {
  getInitialState: (schedulerInitialState, parameters) => {
    const shouldEventRequireResource = getShouldEventRequireResource(
      parameters,
      DEFAULT_SHOULD_EVENT_REQUIRE_RESOURCE,
    );
    const dependenciesFeature = parameters.storeFeatures?.dependencies ?? null;
    return {
      ...schedulerInitialState,
      ...deriveStateFromParameters(parameters),
      ...buildDependenciesState(dependenciesFeature, parameters),
      dependenciesFeature,
      areDependenciesEnabled: deriveAreDependenciesEnabled(dependenciesFeature, parameters),
      dependencyCreation: null,
      dependencyEditor: null,
      preset: parameters.preset ?? parameters.defaultPreset ?? DEFAULT_PRESET,
      preferences: parameters.preferences ?? parameters.defaultPreferences ?? EMPTY_OBJECT,
      shouldEventRequireResource,
      hasInitialized: false,
    };
  },
  updateStateFromParameters: (newSchedulerState, parameters, updateModel, currentState) => {
    const shouldEventRequireResource = getShouldEventRequireResource(
      parameters,
      DEFAULT_SHOULD_EVENT_REQUIRE_RESOURCE,
    );
    // The feature is frozen at construction: later `storeFeatures` values are ignored.
    const { dependenciesFeature } = currentState;
    const areDependenciesEnabled = deriveAreDependenciesEnabled(dependenciesFeature, parameters);
    const newState: Partial<EventTimelinePremiumState> = {
      ...newSchedulerState,
      ...deriveStateFromParameters(parameters),
      // The dependencies of the data source stay in the state.
      ...(areDependenciesFromSource(parameters)
        ? null
        : buildDependenciesState(dependenciesFeature, parameters)),
      areDependenciesEnabled,
      // Disabling the feature discards its in-flight gesture and dialog: kept in the raw
      // state they would come back on screen if the feature is re-enabled. The selection
      // is cleared by the store effect, which can check the selected type.
      ...(areDependenciesEnabled ? null : { dependencyCreation: null, dependencyEditor: null }),
      shouldEventRequireResource,
      hasInitialized: true,
    };

    updateModel(newState, 'preset', 'defaultPreset');
    updateModel(newState, 'preferences', 'defaultPreferences');

    return newState;
  },
};

export class EventTimelinePremiumStore<
  TEvent extends object,
  TResource extends object,
> extends SchedulerStore<
  TEvent,
  TResource,
  EventTimelinePremiumState,
  EventTimelinePremiumStoreParameters<TEvent, TResource>
> {
  declare public lazyLoading: EventTimelinePremiumLazyLoadingPlugin<TEvent> | null;

  declare public scheduling: SchedulerSchedulingPlugin<
    TEvent,
    EventTimelinePremiumState,
    EventTimelinePremiumStoreParameters<TEvent, TResource>
  > | null;

  public constructor(parameters: EventTimelinePremiumStoreParameters<TEvent, TResource>) {
    super(
      parameters,
      'EventTimelinePremiumStore',
      mapper,
      parameters.storeFeatures?.recurringEvents ?? null,
    );

    if (process.env.NODE_ENV !== 'production') {
      // Assert the initial state validity; `subscribe` only fires on subsequent state changes.
      this.assertPresetValidity(this.state.preset);
      this.disposables.defer(
        this.subscribe((state) => {
          this.assertPresetValidity(state.preset);
          return null;
        }),
      );
    }

    const { dependenciesFeature } = this.state;
    this.scheduling =
      dependenciesFeature === null
        ? null
        : this.disposables.use(
            dependenciesFeature.createSchedulingPlugin(this, (updated) => {
              this.updateEvents({ updated }, { skipScheduling: true });
            }),
          );
    this.schedulingPlugin = this.scheduling;
    const dataSourceFeature = parameters.storeFeatures?.dataSource;
    if (dataSourceFeature) {
      this.lazyLoading = this.disposables.use(dataSourceFeature.createTimelinePlugin(this));
      this.holdSave = this.lazyLoading.holdSave;
      if (this.scheduling) {
        this.scheduling.persistDependencies = this.lazyLoading.handleDependenciesUpdated;
      }
    } else {
      this.lazyLoading = null;
      warnMissingDataSourceFeature(parameters.dataSource);
    }

    // The feature is frozen at construction: without it, no dependency is ever selected or edited.
    if (dependenciesFeature === null) {
      return;
    }

    // Clear (not just mask) the selection and the dialog of a removed or deactivated
    // dependency: with masking alone, a dependency coming back (a re-added id, an endpoint
    // event re-fetched or no longer recurring) would bring them back.
    const clearInactiveDependencyState = () => {
      const { selection, dependencyEditor } = this.state;
      if (selection?.type === 'dependency' && this.isDependencyInactive(selection.id)) {
        this.setSelection(null);
      }
      if (dependencyEditor !== null && this.isDependencyInactive(dependencyEditor.dependencyId)) {
        this.closeDependencyEditor();
      }
    };
    this.disposables.defer(
      this.registerStoreEffect(
        (state) => state.dependencyModelLookup,
        clearInactiveDependencyState,
      ),
    );
    this.disposables.defer(
      this.registerStoreEffect((state) => state.processedEventLookup, clearInactiveDependencyState),
    );

    // The dialog anchor no longer matches the arrow after a date or preset change.
    this.disposables.defer(
      this.registerStoreEffect(
        schedulerOtherSelectors.visibleTimestamp,
        this.closeDependencyEditor,
      ),
    );
    this.disposables.defer(
      this.registerStoreEffect((state) => state.preset, this.closeDependencyEditor),
    );
    // The dialog switches between the form and the details, which would drop the draft.
    this.disposables.defer(
      this.registerStoreEffect((state) => state.readOnly, this.closeDependencyEditor),
    );

    this.disposables.defer(
      this.registerStoreEffect(
        (state) => state.editingOccurrence,
        (previous, next) => {
          if (previous === null && next !== null) {
            this.closeDependencyEditor();
          }
        },
      ),
    );

    // Disabling the feature also discards its selection — only its own: the slice is
    // shared with the other selectable types.
    this.disposables.defer(
      this.registerStoreEffect(
        (state) => state.areDependenciesEnabled,
        (previous, next) => {
          if (previous && !next && this.state.selection?.type === 'dependency') {
            this.setSelection(null);
          }
        },
      ),
    );
  }

  protected onParametersUpdated() {
    if (this.lazyLoading) {
      this.lazyLoading.handleParametersUpdated();
    } else {
      warnMissingDataSourceFeature(this.parameters.dataSource);
    }
  }

  private assertPresetValidity(preset: EventTimelinePremiumPreset) {
    const presets = this.state.presets;
    if (!presets.includes(preset)) {
      throw new Error(
        `Scheduler: EventTimelinePremium received the preset "${preset}", which is not part of the \`presets\` prop (received: ${presets.join(', ')}). ` +
          `This leaves the timeline in an inconsistent state where the current preset is not one of the allowed options. ` +
          `Add "${preset}" to the \`presets\` prop, or pass a preset that is already included. ` +
          `See https://mui.com/x/react-scheduler/event-timeline/presets/ for more details.`,
      );
    }
  }

  public buildActions(): EventTimelinePremiumActions {
    return {
      ...super.buildActions(),
      goToNextVisibleDate: () => this.setSiblingVisibleDate(1, { reason: 'imperative-action' }),
      goToPreviousVisibleDate: () =>
        this.setSiblingVisibleDate(-1, { reason: 'imperative-action' }),
    };
  }

  private setSiblingVisibleDate = (
    delta: 1 | -1,
    parameters: {
      event?: React.UIEvent;
      reason?: SchedulerVisibleDateChangeEventDetails['reason'];
    },
  ) => {
    const { preset, displayTimezone, visibleDate } = this.state;
    const { unitCount, navigate } = EVENT_TIMELINE_PREMIUM_PRESET_DEFINITIONS[preset];
    // Moves the days of the display timezone, the ones the preset config reads. Days added in
    // another timezone can skip a day of the display timezone across a DST transition.
    this.setVisibleDate({
      visibleDate: navigate(visibleDate, delta * unitCount, displayTimezone),
      ...parameters,
    });
  };

  /**
   * Goes to the next visible date span based on the current preset.
   */
  public goToNextVisibleDate = (event: React.UIEvent) => this.setSiblingVisibleDate(1, { event });

  /**
   * Goes to the previous visible date span based on the current preset.
   */
  public goToPreviousVisibleDate = (event: React.UIEvent) =>
    this.setSiblingVisibleDate(-1, { event });

  /**
   * Sets the preset of the timeline.
   */
  public setPreset = (preset: EventTimelinePremiumPreset, event: Event) => {
    const { preset: presetProp, onPresetChange } = this.parameters;
    if (process.env.NODE_ENV !== 'production' && presetProp !== undefined && !onPresetChange) {
      warnOnce(
        'MUI X Scheduler: EventTimelinePremium is controlled (received a `preset` prop) but `onPresetChange` is not provided. Preset changes will be silently ignored.',
      );
    }
    if (preset !== this.state.preset) {
      this.assertPresetValidity(preset);
      const eventDetails = createChangeEventDetails('none', event);
      onPresetChange?.(preset, eventDetails);

      if (!eventDetails.isCanceled && presetProp === undefined) {
        this.set('preset', preset);
      }
    }
  };

  /**
   * Adds a dependency between two events.
   * Rejects every dependency while the scheduler is read-only, and dependencies
   * referencing an unknown or recurring event, duplicates, cycles, and dependencies
   * needing a read-only event to move or changing a date `eventModelStructure` can't write
   * back — see the returned `SchedulerAddDependencyResult`.
   * A dependency the event dates break moves its successor.
   * The guards read the controlled `dependencies` value, so two adds in the same
   * tick are not validated against each other: wait for the updated `dependencies`
   * value before making another validated add.
   * Without the dependencies feature, every add is rejected as `featureDisabled`.
   */
  public addDependency = (
    properties: SchedulerDependencyCreationProperties,
  ): SchedulerAddDependencyResult =>
    this.scheduling?.addDependency(properties) ?? { status: 'rejected', reason: 'featureDisabled' };

  /**
   * Changes the type or lag of a dependency — see `SchedulerUpdateDependencyResult` for
   * the rejections. Events only move when the change makes the dependency stricter.
   */
  public updateDependency = (
    dependencyId: SchedulerDependencyId,
    changes: SchedulerDependencyUpdatedProperties,
  ): SchedulerUpdateDependencyResult =>
    this.scheduling?.updateDependency(dependencyId, changes) ?? {
      status: 'rejected',
      reason: 'featureDisabled',
    };

  /**
   * Deletes a dependency. Returns `false` when the deletion was refused: the id is
   * unknown, the scheduler is read-only, or the dependencies feature is missing.
   */
  public deleteDependency = (dependencyId: SchedulerDependencyId): boolean =>
    this.scheduling?.deleteDependency(dependencyId) ?? false;

  /**
   * Sets the pending create-dependency drag gesture. The gesture only holds ids —
   * the cursor never enters the state, the provisional arrow follows it through the
   * DOM — so it changes a handful of times per gesture, not per frame.
   */
  public setDependencyCreation = (creation: SchedulerDependencyCreation | null) => {
    // Value comparison: drag frames rebuild an identical gesture object, and only
    // real transitions (start, snap, un-snap, end) may write.
    if (isDeepEqual(this.state.dependencyCreation, creation)) {
      return;
    }
    this.set('dependencyCreation', creation);
  };

  /**
   * Selects a dependency, or clears the selection when called with `null`.
   */
  public setSelectedDependencyId = (dependencyId: SchedulerDependencyId | null) => {
    this.setSelection(dependencyId === null ? null : { type: 'dependency', id: dependencyId });
  };

  private isDependencyInactive(dependencyId: SchedulerDependencyId): boolean {
    const { dependenciesFeature, dependencyModelLookup, processedEventLookup } = this.state;
    const dependency = dependencyModelLookup.get(dependencyId);
    return (
      dependenciesFeature === null ||
      dependency === undefined ||
      !dependenciesFeature.isDependencyActive(processedEventLookup, dependency)
    );
  }

  /**
   * Opens the dependency dialog, closing the event dialog if open.
   */
  public openDependencyEditor = (
    dependencyId: SchedulerDependencyId,
    anchor: SchedulerDependencyEditor['anchor'],
    resourceIds?: Pick<SchedulerDependencyEditor, 'sourceResourceId' | 'targetResourceId'>,
  ) => {
    // A menu left open on a removed dependency must not open the dialog later.
    if (this.isDependencyInactive(dependencyId)) {
      return;
    }
    if (this.state.editingOccurrence !== null) {
      this.stopEditing();
    }
    this.set('dependencyEditor', { dependencyId, anchor, ...resourceIds });
  };

  /**
   * Closes the dependency dialog.
   */
  public closeDependencyEditor = () => {
    if (this.state.dependencyEditor !== null) {
      this.set('dependencyEditor', null);
    }
  };

  /**
   * Deletes the selected dependency and clears the selection, so the pairing cannot
   * drift apart across the affordances triggering it (delete button, keyboard).
   */
  public deleteSelectedDependency = () => {
    const { selection } = this.state;
    if (selection?.type !== 'dependency') {
      return;
    }
    // A refused deletion (read-only scheduler) keeps the selection: silently
    // deselecting would read as a broken delete.
    if (!this.deleteDependency(selection.id)) {
      return;
    }
    this.setSelection(null);
  };
}
