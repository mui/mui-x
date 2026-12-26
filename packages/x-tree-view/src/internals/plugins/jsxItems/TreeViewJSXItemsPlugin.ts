import type { TreeViewItemId } from '../../../models';
import type { TreeViewItemMeta } from '../../models';
import type { SimpleTreeViewStore } from '../../SimpleTreeViewStore';
import { buildSiblingIndexes, itemsSelectors, TREE_VIEW_ROOT_PARENT_ID } from '../items';
import { selectionSelectors } from '../selection/selectors';
import { focusSelectors } from '../focus/selectors';
import { getNextNavigableItem, getPreviousNavigableItem } from '../../utils/tree';
import { jsxItemsitemWrapper, useJSXItemsItemPlugin } from './itemPlugin';

const removalViews = new WeakSet<object>();

function createRemovedItemsView<T extends Record<string, any>>(
  lookup: T,
  isRemoved: (itemId: string) => boolean,
): T {
  const view = new Proxy(lookup, {
    get: (target, key) =>
      typeof key === 'string' && isRemoved(key) ? undefined : (target as any)[key],
    has: (target, key) => !(typeof key === 'string' && isRemoved(key)) && key in target,
    getOwnPropertyDescriptor: (target, key) =>
      typeof key === 'string' && isRemoved(key)
        ? undefined
        : Object.getOwnPropertyDescriptor(target, key),
    ownKeys: (target) => Reflect.ownKeys(target).filter((key) => !isRemoved(key as string)),
  });
  removalViews.add(view);
  return view;
}

export class TreeViewJSXItemsPlugin {
  declare private store: SimpleTreeViewStore<any>;

  /**
   * Tracks which component instance owns each item id,
   * so that duplicate ids from different components can be detected.
   */
  private itemOwners = new Map<string, symbol>();

  private isRemovalScheduled = false;

  private removalBase: {
    itemMetaLookup: Record<string, TreeViewItemMeta>;
    itemModelLookup: Record<string, any>;
  } | null = null;

  private removalOrder = new Map<string, number>();

  public constructor(store: SimpleTreeViewStore<any>) {
    this.store = store;
    store.itemPluginManager.register(useJSXItemsItemPlugin, jsxItemsitemWrapper);
  }

  /**
   * Insert or update an item in the state from a Tree Item component.
   * If the item already exists and belongs to the same owner (e.g. after a deps-change re-run of the layout effect),
   * its meta is updated in place instead of removing and re-inserting.
   */
  public upsertJSXItem = (item: TreeViewItemMeta, ownerToken: symbol) => {
    const currentOwner = this.itemOwners.get(item.id);

    if (currentOwner != null && currentOwner !== ownerToken) {
      throw new Error(
        `The Tree View component requires all items to have a unique \`id\` property.
Alternatively, you can use the \`getItemId\` prop to specify a custom id for each item.
Two items were provided with the same id in the \`items\` prop: "${item.id}"`,
      );
    }

    this.itemOwners.set(item.id, ownerToken);
    const existingMeta = itemsSelectors.itemMeta(this.store.state, item.id);

    if (existingMeta != null) {
      // Update the existing item in place.
      let hasChanges = false;
      for (const key of Object.keys(item) as (keyof TreeViewItemMeta)[]) {
        if (existingMeta[key] !== item[key]) {
          hasChanges = true;
          break;
        }
      }

      if (hasChanges) {
        this.store.update({
          itemMetaLookup: {
            ...this.store.state.itemMetaLookup,
            [item.id]: { ...existingMeta, ...item },
          },
        });
      }
    } else {
      this.store.update({
        itemMetaLookup: { ...this.store.state.itemMetaLookup, [item.id]: item },
        // For Simple Tree View, we don't have a proper `item` object, so we create a very basic one.
        itemModelLookup: {
          ...this.store.state.itemModelLookup,
          [item.id]: { id: item.id, label: item.label ?? '' },
        },
      });
    }

    return () => {
      this.itemOwners.delete(item.id);

      const previousState = this.store.state;
      const focusedItemId = focusSelectors.focusedItemId(previousState);
      const shouldRestoreFocus = focusedItemId === item.id;
      const nextItemId = shouldRestoreFocus ? getNextNavigableItem(previousState, item.id) : null;

      this.hideRemovedItem(item.id);

      if (shouldRestoreFocus) {
        this.restoreFocusAfterRemoval(previousState, item.id, nextItemId);
      }

      if (!this.isRemovalScheduled) {
        this.isRemovalScheduled = true;
        queueMicrotask(this.flushPendingRemovals);
      }
    };
  };

  private hideRemovedItem = (itemId: TreeViewItemId) => {
    const { itemMetaLookup, itemModelLookup } = this.store.state;
    const isMetaView = this.removalBase != null && removalViews.has(itemMetaLookup);
    const isModelView = this.removalBase != null && removalViews.has(itemModelLookup);
    if (!isMetaView && !isModelView) {
      this.removalOrder = new Map();
    }
    this.removalBase = {
      itemMetaLookup: isMetaView ? this.removalBase!.itemMetaLookup : itemMetaLookup,
      itemModelLookup: isModelView ? this.removalBase!.itemModelLookup : itemModelLookup,
    };
    this.removalOrder.set(itemId, this.removalOrder.size);

    const removedBefore = this.removalOrder.size;
    const removalOrder = this.removalOrder;
    const isRemoved = (id: string) => {
      const order = removalOrder.get(id);
      return order !== undefined && order < removedBefore;
    };
    this.store.state = {
      ...this.store.state,
      itemMetaLookup: createRemovedItemsView(this.removalBase.itemMetaLookup, isRemoved),
      itemModelLookup: createRemovedItemsView(this.removalBase.itemModelLookup, isRemoved),
    };
  };

  private flushPendingRemovals = () => {
    this.isRemovalScheduled = false;
    if (this.removalBase == null) {
      return;
    }
    this.removalBase = null;

    this.store.state = {
      ...this.store.state,
      itemMetaLookup: { ...this.store.state.itemMetaLookup },
      itemModelLookup: { ...this.store.state.itemModelLookup },
    };
    this.removalOrder = new Map();
    this.store.notifyAll();
  };

  private restoreFocusAfterRemoval = (
    previousState: SimpleTreeViewStore<any>['state'],
    itemId: TreeViewItemId,
    nextItemId: TreeViewItemId | null,
  ) => {
    const newState = this.store.state;
    const checkItemInNewTree = (candidate: TreeViewItemId | null) =>
      candidate == null || !itemsSelectors.itemMeta(newState, candidate) ? null : candidate;

    const itemToFocusId =
      checkItemInNewTree(nextItemId) ??
      checkItemInNewTree(getPreviousNavigableItem(previousState, itemId)) ??
      itemsSelectors
        .itemOrderedChildrenIds(newState, null)
        .find(
          (rootItemId) =>
            itemsSelectors.itemMeta(newState, rootItemId) != null &&
            itemsSelectors.canItemBeFocused(newState, rootItemId),
        ) ??
      null;

    if (itemToFocusId == null) {
      this.store.state = { ...this.store.state, focusedItemId: null };
    } else {
      if (newState.focusedItemId !== itemToFocusId) {
        this.store.state = { ...this.store.state, focusedItemId: itemToFocusId };
      }
      this.store.items.getItemDOMElement(itemToFocusId)?.focus();
      this.store.parameters.onItemFocus?.(null, itemToFocusId);
    }
  };

  /**
   * Updates the `labelMap` to register the first character of the given item's label.
   * This map is used to navigate the tree using type-ahead search.
   * @param {TreeViewItemId} itemId The id of the item to map the label of.
   * @param {string} label The item's label.
   * @returns {() => void} A function to remove the item from the `labelMap`.
   */
  public mapLabelFromJSX = (itemId: TreeViewItemId, label: string) => {
    this.store.keyboardNavigation.updateLabelMap((labelMap) => {
      labelMap[itemId] = label;
      return labelMap;
    });

    return () => {
      this.store.keyboardNavigation.updateLabelMap((labelMap) => {
        const newMap = { ...labelMap };
        delete newMap[itemId];
        return newMap;
      });
    };
  };

  /**
   * Store the ids of a given item's children in the state.
   * Those ids must be passed in the order they should be rendered.
   * @param {TreeViewItemId | null} parentId The id of the item to store the children of.
   * @param {TreeViewItemId[]} orderedChildrenIds The ids of the item's children.
   */
  public setJSXItemsOrderedChildrenIds = (
    parentId: TreeViewItemId | null,
    orderedChildrenIds: TreeViewItemId[],
  ) => {
    const parentIdWithDefault = parentId ?? TREE_VIEW_ROOT_PARENT_ID;

    this.store.update({
      itemOrderedChildrenIdsLookup: {
        ...this.store.state.itemOrderedChildrenIdsLookup,
        [parentIdWithDefault]: orderedChildrenIds,
      },
      itemChildrenIndexesLookup: {
        ...this.store.state.itemChildrenIndexesLookup,
        [parentIdWithDefault]: buildSiblingIndexes(orderedChildrenIds),
      },
    });

    // If a parent was selected while its children were unmounted (collapsed with unmountOnExit),
    // re-run selection propagation now that the children are registered.
    // The multiSelect guard matches the documented contract: selectionPropagation only works with multiSelect.
    if (
      parentId !== null &&
      selectionSelectors.isMultiSelectEnabled(this.store.state) &&
      selectionSelectors.propagationRules(this.store.state).descendants &&
      selectionSelectors.isItemSelected(this.store.state, parentId)
    ) {
      this.store.selection.setItemSelection({
        itemId: parentId,
        shouldBeSelected: true,
        keepExistingSelection: true,
      });
    }
  };
}
