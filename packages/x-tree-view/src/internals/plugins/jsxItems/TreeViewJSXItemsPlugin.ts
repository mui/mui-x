import type { TreeViewItemId } from '../../../models';
import type { TreeViewItemMeta } from '../../models';
import type { SimpleTreeViewStore } from '../../SimpleTreeViewStore';
import { buildSiblingIndexes, itemsSelectors, TREE_VIEW_ROOT_PARENT_ID } from '../items';
import { selectionSelectors } from '../selection/selectors';
import { focusSelectors } from '../focus/selectors';
import { getNextNavigableItem, getPreviousNavigableItem } from '../../utils/tree';
import { jsxItemsitemWrapper, useJSXItemsItemPlugin } from './itemPlugin';

export class TreeViewJSXItemsPlugin {
  declare private store: SimpleTreeViewStore<any>;

  /**
   * Tracks which component instance owns each item id,
   * so that duplicate ids from different components can be detected.
   */
  private itemOwners = new Map<string, symbol>();

  private removalState: SimpleTreeViewStore<any>['state'] | null = null;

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
      this.removeJSXItem(item.id);
    };
  };

  private removeJSXItem = (itemId: TreeViewItemId) => {
    if (this.removalState == null) {
      queueMicrotask(this.flushPendingRemovals);
    }

    const state = this.store.state;
    const focusedItemId =
      focusSelectors.focusedItemId(state) === itemId
        ? this.getItemToFocusAfterRemoval(state, itemId)
        : state.focusedItemId;

    const isBatchState = state === this.removalState;
    const itemMetaLookup = isBatchState ? state.itemMetaLookup : { ...state.itemMetaLookup };
    const itemModelLookup = isBatchState ? state.itemModelLookup : { ...state.itemModelLookup };
    delete itemMetaLookup[itemId];
    delete itemModelLookup[itemId];

    this.removalState = {
      ...state,
      itemMetaLookup,
      itemModelLookup,
      itemMetaLookupRevision: state.itemMetaLookupRevision + 1,
      focusedItemId,
    };
    this.store.state = this.removalState;

    if (focusedItemId != null && focusedItemId !== state.focusedItemId) {
      this.store.items.getItemDOMElement(focusedItemId)?.focus();
      this.store.parameters.onItemFocus?.(null, focusedItemId);
    }
  };

  private getItemToFocusAfterRemoval = (
    state: SimpleTreeViewStore<any>['state'],
    itemId: TreeViewItemId,
  ) => {
    const isRemaining = (candidate: TreeViewItemId | null): candidate is TreeViewItemId =>
      candidate != null &&
      candidate !== itemId &&
      itemsSelectors.itemMeta(state, candidate) != null;

    const nextItemId = getNextNavigableItem(state, itemId);
    if (isRemaining(nextItemId)) {
      return nextItemId;
    }
    const previousItemId = getPreviousNavigableItem(state, itemId);
    if (isRemaining(previousItemId)) {
      return previousItemId;
    }
    return (
      itemsSelectors
        .itemOrderedChildrenIds(state, null)
        .find(
          (rootItemId) =>
            isRemaining(rootItemId) && itemsSelectors.canItemBeFocused(state, rootItemId),
        ) ?? null
    );
  };

  private flushPendingRemovals = () => {
    this.removalState = null;
    this.store.notifyAll();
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
        delete labelMap[itemId];
        return labelMap;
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
