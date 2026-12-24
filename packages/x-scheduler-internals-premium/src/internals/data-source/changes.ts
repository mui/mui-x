import { warnOnce } from '@mui/x-internals/warning';
import type { SchedulerEventId } from '@mui/x-scheduler-internals/models';
import type {
  SchedulerDataSourceChanges,
  SchedulerDataSourcePersistResult,
  SchedulerDataSourceUpdate,
  SchedulerDependency,
} from '../../models';

export type GetEventId<TEvent extends object> = (event: TEvent) => SchedulerEventId;

type Id = string | number;

/**
 * A change with complete models, as the component holds them.
 */
export interface ModelChanges<TEvent extends object> {
  events: { created: TEvent[]; updated: TEvent[]; deleted: TEvent[] };
  dependencies: {
    created: SchedulerDependency[];
    updated: SchedulerDependency[];
    deleted: SchedulerDependency[];
  };
}

/**
 * Same as `SchedulerDataSourceChanges`, with complete models.
 */
export interface ResolvedChanges<TEvent extends object> {
  events: {
    created: TEvent[];
    updated: SchedulerDataSourceUpdate<TEvent>[];
    deleted: TEvent[];
  };
  dependencies: SchedulerDataSourceChanges<TEvent>['dependencies'];
}

/**
 * What the source returned for a range. `dependencies` is only set when they come from the source.
 */
export interface LoadedData<TEvent extends object> {
  events: readonly TEvent[];
  dependencies?: readonly SchedulerDependency[];
}

/**
 * A saved change, with the models the server returned.
 */
export interface SettledChanges<TEvent extends object> {
  changes: ModelChanges<TEvent>;
  /**
   * The ids the server gave to the created models, by temporary id.
   */
  eventIds: Map<Id, SchedulerEventId>;
  dependencyIds: Map<Id, Id>;
  /**
   * Whether the server returned created models that cannot be matched with the ones sent.
   */
  hasTemporaryIds: boolean;
}

export const getDependencyId = (dependency: SchedulerDependency) => dependency.id;

/**
 * Applies the changes on a list. Applying them twice gives the same list.
 */
export function applyListChanges<T extends object>(
  list: readonly T[],
  changes: { created: readonly T[]; updated: readonly T[]; deleted: readonly T[] },
  getId: (item: T) => Id,
): readonly T[] {
  const { created, updated, deleted } = changes;
  if (created.length === 0 && updated.length === 0 && deleted.length === 0) {
    return list;
  }
  const deletedIds = new Set(deleted.map(getId));
  const written = new Map<Id, T>();
  const listedIds = new Set<Id>();
  for (const item of created) {
    written.set(getId(item), item);
  }
  for (const item of updated) {
    written.set(getId(item), item);
  }
  const result: T[] = [];
  for (const item of list) {
    const id = getId(item);
    if (deletedIds.has(id)) {
      continue;
    }
    listedIds.add(id);
    result.push(written.get(id) ?? item);
  }
  for (const [id, item] of written) {
    if (!listedIds.has(id) && !deletedIds.has(id)) {
      result.push(item);
    }
  }
  return result;
}

export function applyChanges<TEvent extends object>(
  result: LoadedData<TEvent>,
  changes: ModelChanges<TEvent>,
  getEventId: GetEventId<TEvent>,
): LoadedData<TEvent> {
  return {
    events: applyListChanges(result.events, changes.events, getEventId),
    dependencies:
      result.dependencies &&
      applyListChanges(result.dependencies, changes.dependencies, getDependencyId),
  };
}

function matchCreated<T extends object>(
  name: string,
  sent: readonly T[],
  returned: readonly T[] | null | undefined,
  getId: (item: T) => Id,
  ids: Map<Id, Id>,
  onMissingId: () => void,
): T[] {
  if (returned == null) {
    return [...sent];
  }
  if (returned.length !== sent.length) {
    onMissingId();
    if (process.env.NODE_ENV !== 'production') {
      warnOnce(
        [
          `MUI X Scheduler: \`dataSource.capabilities.editing.persist\` returned ${returned.length} items in \`${name}.created\` for the ${sent.length} it received.`,
          'The items are matched by position, so the temporary ids cannot be replaced with the ones of the server.',
          `Return one item for each item of the request, in the same order, or leave \`${name}.created\` out.`,
        ].join('\n'),
      );
    }
    return [...sent];
  }
  return returned.map((item, index) => {
    const temporaryId = getId(sent[index]);
    const id = getId(item);
    if (id == null) {
      onMissingId();
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            `MUI X Scheduler: \`dataSource.capabilities.editing.persist\` returned an item without an id in \`${name}.created\`.`,
            'It could not be displayed, so the item that was sent is kept with its temporary id.',
            `Return the complete items in \`${name}.created\`, or leave it out.`,
          ].join('\n'),
        );
      }
      return sent[index];
    }
    // The temporary id cannot be read when the id of the model has no setter.
    if (temporaryId != null && id !== temporaryId) {
      ids.set(temporaryId, id);
    }
    return item;
  });
}

/**
 * Points a dependency at the server ids of its events. Returns it as is when nothing changes.
 */
export function renameDependencyEvents(
  dependency: SchedulerDependency,
  eventIds: Map<Id, SchedulerEventId>,
): SchedulerDependency {
  const source = eventIds.get(dependency.source) ?? dependency.source;
  const target = eventIds.get(dependency.target) ?? dependency.target;
  return source === dependency.source && target === dependency.target
    ? dependency
    : { ...dependency, source, target };
}

const getModels = <T extends object>(updates: readonly SchedulerDataSourceUpdate<T>[]) =>
  updates.map(({ model }) => model);

/**
 * The changes with only the new models of the updates.
 */
export function toModelChanges<TEvent extends object>({
  events,
  dependencies,
}: ResolvedChanges<TEvent>): ModelChanges<TEvent> {
  return {
    events: { ...events, updated: getModels(events.updated) },
    dependencies: { ...dependencies, updated: getModels(dependencies.updated) },
  };
}

const copyLists = <T extends object>(lists: {
  created: T[];
  updated: SchedulerDataSourceUpdate<T>[];
  deleted: T[];
}) => {
  const copy = (list: T[]) => list.map((item) => ({ ...item }));
  return {
    created: copy(lists.created),
    updated: lists.updated.map(({ model, previousModel }) => ({
      model: { ...model },
      previousModel: { ...previousModel },
    })),
    deleted: copy(lists.deleted),
  };
};

/**
 * What `persist` receives. It can write on the models, for example the ids of the server.
 */
export function copyChanges<TEvent extends object>({
  events,
  dependencies,
}: ResolvedChanges<TEvent>): SchedulerDataSourceChanges<TEvent> {
  return { events: copyLists(events), dependencies: copyLists(dependencies) };
}

/**
 * Reads the result of `persist`: the change to keep, or `null` when it is rejected or discarded.
 */
export function settleChanges<TEvent extends object>(
  changes: ModelChanges<TEvent>,
  result: SchedulerDataSourcePersistResult<TEvent> | void,
  getEventId: GetEventId<TEvent>,
): SettledChanges<TEvent> | null {
  if (result?.action === 'discard' || result?.action === 'reject') {
    return null;
  }
  if (result && result.action !== 'accept') {
    // Handled like a failed save. For example the JSON of a server that refused the change.
    throw /* minify-error-disabled */ new Error(
      'MUI X Scheduler: The `action` returned by `dataSource.capabilities.editing.persist` should be `accept`, `reject` or `discard`. ' +
        'Without a known action, the change could be displayed as saved when it is not. ' +
        'Return one of them, or nothing to accept the change.',
    );
  }
  const saved = result || undefined;
  const eventIds = new Map<Id, SchedulerEventId>();
  const dependencyIds = new Map<Id, Id>();
  const rename = (dependency: SchedulerDependency) => renameDependencyEvents(dependency, eventIds);
  let hasTemporaryIds = false;
  const handleMissingId = () => {
    hasTemporaryIds = true;
  };

  const settledChanges: ModelChanges<TEvent> = {
    events: {
      created: matchCreated(
        'events',
        changes.events.created,
        saved?.events?.created,
        getEventId,
        eventIds as Map<Id, Id>,
        handleMissingId,
      ),
      updated: [
        ...applyListChanges(
          changes.events.updated,
          { created: [], updated: saved?.events?.updated ?? [], deleted: [] },
          getEventId,
        ),
      ],
      deleted: changes.events.deleted,
    },
    dependencies: {
      created: matchCreated(
        'dependencies',
        changes.dependencies.created,
        saved?.dependencies?.created,
        getDependencyId,
        dependencyIds,
        handleMissingId,
      ).map(rename),
      updated: applyListChanges(
        changes.dependencies.updated,
        { created: [], updated: saved?.dependencies?.updated ?? [], deleted: [] },
        getDependencyId,
      ) as SchedulerDependency[],
      deleted: changes.dependencies.deleted,
    },
  };
  return { changes: settledChanges, eventIds, dependencyIds, hasTemporaryIds };
}
