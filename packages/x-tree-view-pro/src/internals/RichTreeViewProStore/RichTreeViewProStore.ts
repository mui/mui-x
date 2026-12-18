import { ExtendableRichTreeViewStore } from '@mui/x-tree-view/internals';
import type { TreeViewValidItem } from '@mui/x-tree-view/models';
import type {
  RichTreeViewProStoreParameters,
  RichTreeViewProState,
} from './RichTreeViewProStore.types';
import { TreeViewLazyLoadingPlugin } from '../plugins/lazyLoading';
import { TreeViewItemsReorderingPlugin } from '../plugins/itemsReordering';
import { parametersToStateMapper } from './RichTreeViewProStore.utils';

export class RichTreeViewProStore<
  R extends TreeViewValidItem<R>,
  Multiple extends boolean | undefined,
> extends ExtendableRichTreeViewStore<
  R,
  Multiple,
  RichTreeViewProState<R, Multiple>,
  RichTreeViewProStoreParameters<R, Multiple>
> {
  declare public lazyLoading: TreeViewLazyLoadingPlugin<R>;

  public itemsReordering = new TreeViewItemsReorderingPlugin(this);

  public mountEffect = () => {
    this.lazyLoading.initEffect();
  };

  public constructor(parameters: RichTreeViewProStoreParameters<R, Multiple>) {
    super(parameters, 'RichTreeViewPro', parametersToStateMapper);

    this.lazyLoading = new TreeViewLazyLoadingPlugin(this);
  }

  public buildPublicAPI(): ReturnType<
    ExtendableRichTreeViewStore<
      R,
      Multiple,
      RichTreeViewProState<R, Multiple>,
      RichTreeViewProStoreParameters<R, Multiple>
    >['buildPublicAPI']
  > &
    ReturnType<TreeViewLazyLoadingPlugin<R>['buildPublicAPI']> {
    return {
      ...super.buildPublicAPI(),
      ...this.lazyLoading.buildPublicAPI(),
    };
  }
}
