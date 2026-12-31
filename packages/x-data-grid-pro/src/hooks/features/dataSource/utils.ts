import type { RefObject } from '@mui/x-internals/types';
import { GRID_ROOT_GROUP_ID } from '@mui/x-data-grid';
import type { GridGroupNode, GridKeyValue, GridRowId, GridRowTreeConfig } from '@mui/x-data-grid';
import { gridGetRowsParamsSelector } from '@mui/x-data-grid/internals';
import type { GridDataSourceFetchRowsParams } from '@mui/x-data-grid/internals';
import type { GridPrivateApiPro } from '../../../models';
import type { GridGetRowsParamsPro } from './models';

const MAX_CONCURRENT_REQUESTS = Infinity;

/**
 * Fetches row children from the server with option to limit the number of concurrent requests
 * Queues requests by `GridRowId`; `getGeneration()` tells the responses of aborted requests apart
 */
export class NestedDataManager {
  private pendingRequests: Set<GridRowId> = new Set();

  private queuedRequests: Set<GridRowId> = new Set();

  // The requests of each row that are queued or pending, by request key.
  private activeRequestKeys: Map<GridRowId, Set<string>> = new Map();

  // Bumped by `clear()`, so the responses of the aborted requests can be told apart.
  private generation = 0;

  // Bumped when a request replaces the one in flight for the same row and range.
  private requestTokens: Map<GridRowId, Map<string, number>> = new Map();

  private fetchParams: Map<GridRowId, GridDataSourceFetchRowsParams<GridGetRowsParamsPro>> =
    new Map();

  declare private api: GridPrivateApiPro;

  declare private apiRef: RefObject<GridPrivateApiPro>;

  declare private maxConcurrentRequests: number;

  constructor(
    privateApiRef: RefObject<GridPrivateApiPro>,
    maxConcurrentRequests = MAX_CONCURRENT_REQUESTS,
  ) {
    this.api = privateApiRef.current;
    this.apiRef = privateApiRef;
    this.maxConcurrentRequests = maxConcurrentRequests;
  }

  private processQueue = async () => {
    if (this.queuedRequests.size === 0 || this.pendingRequests.size >= this.maxConcurrentRequests) {
      return;
    }
    const loopLength = Math.min(
      this.maxConcurrentRequests - this.pendingRequests.size,
      this.queuedRequests.size,
    );
    if (loopLength === 0) {
      return;
    }
    const fetchQueue = Array.from(this.queuedRequests);

    for (let i = 0; i < loopLength; i += 1) {
      const id = fetchQueue[i];
      this.queuedRequests.delete(id);
      this.pendingRequests.add(id);
      this.api.fetchRowChildren(id, this.fetchParams.get(id));
    }
  };

  /**
   * Two requests for the same row are the same request when they ask for the same range.
   * A request without a range asks for the default one.
   */
  public getRequestKey = (
    fetchParams: GridDataSourceFetchRowsParams<GridGetRowsParamsPro> | undefined,
  ) => {
    const { start, end } =
      fetchParams?.start === undefined ? gridGetRowsParamsSelector(this.apiRef) : fetchParams;
    return `${start}-${end}`;
  };

  /**
   * @param {GridRowId[]} ids The rows to fetch the children of.
   * @param {GridDataSourceFetchRowsParams<GridGetRowsParamsPro>[]} fetchParams The params of each request, by index.
   * @param {boolean} showChildrenLoading If `true`, the rows are marked as loading.
   * @param {boolean} replace If `true`, a request already in flight for the same row and range
   * is replaced: its response is ignored. Otherwise the new request is the one skipped.
   */
  public queue = async (
    ids: GridRowId[],
    fetchParams: GridDataSourceFetchRowsParams<GridGetRowsParamsPro>[],
    showChildrenLoading = true,
    replace = false,
  ) => {
    const loadingIds: Record<GridRowId, boolean> = {};
    ids.forEach((id, index) => {
      if (showChildrenLoading) {
        loadingIds[id] = true;
      }
      const requestKey = this.getRequestKey(fetchParams?.[index]);
      const activeKeys = this.activeRequestKeys.get(id) ?? new Set();
      if (activeKeys.has(requestKey)) {
        if (!replace) {
          // The same request is already on its way, its response serves this one too.
          return;
        }
        const tokens = this.requestTokens.get(id) ?? new Map<string, number>();
        tokens.set(requestKey, (tokens.get(requestKey) ?? 0) + 1);
        this.requestTokens.set(id, tokens);
      }
      if (this.queuedRequests.has(id)) {
        // Only the latest params of a queued row are sent.
        activeKeys.delete(this.getRequestKey(this.fetchParams.get(id)));
      }
      activeKeys.add(requestKey);
      this.activeRequestKeys.set(id, activeKeys);
      this.queuedRequests.add(id);
      if (fetchParams?.[index]) {
        this.fetchParams.set(id, fetchParams[index]);
      } else {
        this.fetchParams.delete(id);
      }
    });
    if (showChildrenLoading) {
      this.api.setState((state) => ({
        ...state,
        dataSource: {
          ...state.dataSource,
          loading: {
            ...state.dataSource.loading,
            ...loadingIds,
          },
        },
      }));
    }
    this.processQueue();
  };

  public setRequestSettled = (id: GridRowId, requestKey?: string) => {
    const activeKeys = this.activeRequestKeys.get(id);
    if (requestKey !== undefined) {
      activeKeys?.delete(requestKey);
    }
    // Another range of the same row can still be pending.
    if (!activeKeys || activeKeys.size === 0) {
      this.activeRequestKeys.delete(id);
      this.pendingRequests.delete(id);
    }
    this.processQueue();
  };

  public clear = () => {
    this.generation += 1;
    this.queuedRequests.clear();
    this.activeRequestKeys.clear();
    // The generation already tells the requests in flight apart.
    this.requestTokens.clear();
    Array.from(this.pendingRequests).forEach((id) => this.clearPendingRequest(id));
  };

  public clearPendingRequest = (id: GridRowId, requestKey?: string) => {
    this.api.dataSource.setChildrenLoading(id, false);
    this.setRequestSettled(id, requestKey);
  };

  public getGeneration = () => this.generation;

  public getRequestToken = (id: GridRowId, requestKey: string) =>
    this.requestTokens.get(id)?.get(requestKey) ?? 0;

  public getActiveRequestsCount = () => this.pendingRequests.size + this.queuedRequests.size;
}

export const getGroupKeys = (tree: GridRowTreeConfig, rowId: GridRowId) => {
  const rowNode = tree[rowId];
  let currentNodeId = rowNode.parent;
  const groupKeys: GridKeyValue[] = [];
  while (currentNodeId != null && currentNodeId !== GRID_ROOT_GROUP_ID) {
    const currentNode = tree[currentNodeId] as GridGroupNode;
    groupKeys.push(currentNode.groupingKey ?? '');
    currentNodeId = currentNode.parent;
  }
  return groupKeys.reverse();
};
