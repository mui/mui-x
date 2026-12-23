import {
  SchedulerLazyLoadingPlugin,
  getDateRangeKey,
} from '../../internals/plugins/SchedulerLazyLoadingPlugin';
import type {
  EventTimelinePremiumState,
  EventTimelinePremiumParameters,
} from '../EventTimelinePremiumStore.types';
import type { SchedulerDependency, SchedulerDependencyId } from '../../models';
import type { EventTimelinePremiumStore } from '../EventTimelinePremiumStore';
import { eventTimelinePremiumPresetSelectors } from '../../event-timeline-premium-selectors';
import type { DateRange } from '../../internals/plugins/SchedulerLazyLoadingPlugin';

/**
 * The first fetch is gated on `state.hasInitialized`: without it, the selector
 * would return the same key at construction and at mount (defaults are enough
 * to compute it), so `registerStoreEffect` would never fire its first transition
 * and the initial fetch would never trigger.
 */
export class EventTimelinePremiumLazyLoadingPlugin<
  TEvent extends object,
> extends SchedulerLazyLoadingPlugin<
  TEvent,
  EventTimelinePremiumState,
  EventTimelinePremiumParameters<TEvent, any>
> {
  constructor(store: EventTimelinePremiumStore<TEvent, any>) {
    super(store);

    if (store.parameters.dataSource) {
      this.showInitialEvents(getRangeToFetch(store.state));
    }

    this.disposables.defer(
      store.registerStoreEffect(
        (state) => {
          if (!state.hasInitialized) {
            return null;
          }
          return getDateRangeKey(getRangeToFetch(state));
        },

        (previousKey, nextKey) => {
          if (previousKey === nextKey || !store.parameters.dataSource) {
            return;
          }

          this.scheduleFetch(() => getRangeToFetch(store.state), previousKey === null);
        },
      ),
    );
  }

  protected getVisibleRange() {
    return getRangeToFetch(this.store.state);
  }

  protected canShowDependencies() {
    return this.store.state.dependenciesFeature !== null;
  }

  protected getDependenciesState(dependencies: readonly SchedulerDependency[] | undefined) {
    return this.store.state.dependenciesFeature?.buildState(dependencies) ?? null;
  }

  protected getReplacedDependencyIdsState(ids: Map<SchedulerDependencyId, SchedulerDependencyId>) {
    const { selection, dependencyEditor } = this.store.state;
    const selectedId = selection?.type === 'dependency' ? ids.get(selection.id) : undefined;
    const editedId = dependencyEditor ? ids.get(dependencyEditor.dependencyId) : undefined;
    return {
      selection:
        selectedId === undefined ? selection : { type: 'dependency' as const, id: selectedId },
      dependencyEditor:
        dependencyEditor === null || editedId === undefined
          ? dependencyEditor
          : { ...dependencyEditor, dependencyId: editedId },
    };
  }
}

/**
 * Returns the days of the visible range of the preset.
 */
function getRangeToFetch(state: EventTimelinePremiumState): DateRange {
  const config = eventTimelinePremiumPresetSelectors.config(state);
  return { start: config.start, end: config.end };
}
