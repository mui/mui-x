import type { SchedulerSaveOutcome } from '@mui/x-scheduler-internals/internals';
import { isDeepEqual } from '@mui/x-internals/isDeepEqual';
import type { SchedulerDependency } from '../../models';
import type { ResolvedChanges } from './changes';

type Id = string | number;

export interface PendingUpdate<T extends object> {
  id: Id;
  /**
   * The model the user changed.
   */
  before: T;
  /**
   * The model with the change.
   */
  after: T;
  /**
   * The properties the user changed, once the update is rebased: `before` can then have their
   * new values, for example when the change it was made on is undone.
   */
  changedKeys?: ReadonlySet<string>;
}

export interface PendingListChanges<T extends object> {
  created: T[];
  updated: PendingUpdate<T>[];
  deleted: T[];
}

/**
 * A change on screen that the data source did not confirm yet.
 */
export interface PendingWrite<TEvent extends object> {
  events: PendingListChanges<TEvent>;
  dependencies: PendingListChanges<SchedulerDependency>;
  /**
   * Whether a surface is saving the change, which is not on screen until it is accepted.
   */
  isHeld: boolean;
  /**
   * What the surface runs once the change is on screen.
   */
  onSaved?: () => void;
  /**
   * The held writes that were not on screen when the user made this change.
   */
  unseenWrites: PendingWrite<TEvent>[];
  settled: Promise<SchedulerSaveOutcome>;
}

/**
 * Completes a rebased model with the properties that cannot be taken one by one.
 */
export type MergeModel<T extends object> = (model: T, base: T, update: PendingUpdate<T>) => T;

const rebasedModels = new WeakMap<object, { base: object; model: object }>();

function getChangedKeys<T extends object>({ before, after, changedKeys }: PendingUpdate<T>) {
  const from = before as Record<string, unknown>;
  const to = after as Record<string, unknown>;
  const keys = new Set(changedKeys);
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    if (!isDeepEqual(from[key], to[key])) {
      keys.add(key);
    }
  }
  return keys;
}

/**
 * Applies what changed between `before` and `after` on `base`, so a change keeps the properties
 * that the server or another user changed meanwhile. Returns the same model for the same `base`.
 */
export function rebaseModel<T extends object>(
  base: T,
  update: PendingUpdate<T>,
  merge?: MergeModel<T>,
): T {
  const { before, after } = update;
  if (base === before) {
    return after;
  }
  const known = rebasedModels.get(after);
  if (known?.base === base) {
    return known.model as T;
  }
  const model = { ...base } as Record<string, unknown>;
  const to = after as Record<string, unknown>;
  for (const key of getChangedKeys(update)) {
    if (key in to) {
      model[key] = to[key];
    } else {
      delete model[key];
    }
  }
  const merged = merge ? merge(model as T, base, update) : (model as T);
  rebasedModels.set(after, { base, model: merged });
  return merged;
}

/**
 * Updates a model copied from `before` once it becomes `after`. The properties that no longer have
 * the copied value are kept.
 */
export function rebaseCopy<T extends object>(copy: T, before: T, after: T): T {
  const model = { ...copy } as Record<string, unknown>;
  const from = before as Record<string, unknown>;
  const to = after as Record<string, unknown>;
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    if (isDeepEqual(from[key], to[key]) || !isDeepEqual(model[key], from[key])) {
      continue;
    }
    if (key in to) {
      model[key] = to[key];
    } else {
      delete model[key];
    }
  }
  return model as T;
}

function resolveListChanges<T extends object>(
  changes: PendingListChanges<T>,
  list: readonly T[] | undefined,
  getId: (item: T) => Id,
  merge?: MergeModel<T>,
) {
  const { created, updated, deleted } = changes;
  if (updated.length === 0 && deleted.length === 0) {
    return { created, updated: [], deleted };
  }
  const ids = new Set([...updated.map(({ id }) => id), ...deleted.map(getId)]);
  const current = new Map<Id, T>();
  list?.forEach((item) => {
    const id = getId(item);
    if (ids.has(id)) {
      current.set(id, item);
    }
  });
  return {
    created,
    updated: updated.map((update) => {
      const previousModel = current.get(update.id) ?? update.before;
      return { model: rebaseModel(previousModel, update, merge), previousModel };
    }),
    deleted: deleted.map((item) => current.get(getId(item)) ?? item),
  };
}

/**
 * The models of a pending write, applied on what is loaded now.
 */
export function resolveWrite<TEvent extends object>(
  write: PendingWrite<TEvent>,
  current: { events: readonly TEvent[]; dependencies?: readonly SchedulerDependency[] },
  getEventId: (event: TEvent) => Id,
  mergeEvent: MergeModel<TEvent>,
): ResolvedChanges<TEvent> {
  return {
    events: resolveListChanges(write.events, current.events, getEventId, mergeEvent),
    dependencies: resolveListChanges(write.dependencies, current.dependencies, ({ id }) => id),
  };
}

/**
 * Rebases the updates of a waiting write on `bases`, the models it is now made on top of.
 */
export function rebaseUpdates<T extends object>(
  updates: PendingUpdate<T>[],
  bases: ReadonlyMap<Id, T>,
  merge?: MergeModel<T>,
): PendingUpdate<T>[] {
  return updates.map((update) => {
    const base = bases.get(update.id);
    return base === undefined
      ? update
      : {
          ...update,
          before: base,
          after: rebaseModel(base, update, merge),
          changedKeys: getChangedKeys(update),
        };
  });
}
