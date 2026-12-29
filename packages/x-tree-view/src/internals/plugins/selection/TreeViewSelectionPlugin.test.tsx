import { act, fireEvent } from '@mui/internal-test-utils';
import { describeTreeView } from 'test/utils/tree-view/describeTreeView';
import { clearWarningsCache } from '@mui/x-internals/warning';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { TreeViewAnyStore } from '../../models';

/**
 * All tests related to keyboard navigation (e.g.: selection using "Space")
 * are located in the `useTreeViewKeyboardNavigation.test.tsx` file.
 */
describeTreeView<TreeViewAnyStore>(
  'TreeViewSelectionPlugin',
  ({ render, treeViewComponentName }) => {
    describe('model props (selectedItems, defaultSelectedItems, onSelectedItemsChange)', () => {
      beforeEach(() => {
        clearWarningsCache();
      });

      it('should not select items when no default state and no control state are defined', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
        });

        expect(view.isItemSelected('1')).to.equal(false);
      });

      it('should use the default state when defined', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        expect(view.isItemSelected('1')).to.equal(true);
      });

      it('should use the controlled state when defined', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          selectedItems: ['1'],
        });

        expect(view.isItemSelected('1')).to.equal(true);
      });

      it('should use the controlled state instead of the default state when both are defined', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          selectedItems: ['1'],
          defaultSelectedItems: ['2'],
        });

        expect(view.isItemSelected('1')).to.equal(true);
      });

      it('should react to controlled state update', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          selectedItems: [],
        });

        view.setProps({ selectedItems: ['1'] });
        expect(view.isItemSelected('1')).to.equal(true);
      });

      it('should call the onSelectedItemsChange callback when the model is updated (single selection and add selected item)', async () => {
        const onSelectedItemsChange = vi.fn();

        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          onSelectedItemsChange,
        });

        await view.user.click(view.getItemContent('1'));

        expect(onSelectedItemsChange.mock.calls.length).to.equal(1);
        expect(onSelectedItemsChange.mock.lastCall?.[1]).to.deep.equal('1');
      });

      // TODO: Re-enable this test if we have a way to un-select an item in single selection.
      it.todo(
        'should call onSelectedItemsChange callback when the model is updated (single selection and remove selected item',
        async () => {
          const onSelectedItemsChange = vi.fn();

          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            onSelectedItemsChange,
            defaultSelectedItems: ['1'],
          });

          await view.user.click(view.getItemContent('1'));

          expect(onSelectedItemsChange.mock.calls.length).to.equal(1);
          expect(onSelectedItemsChange.mock.lastCall?.[1]).to.deep.equal([]);
        },
      );

      it('should call the onSelectedItemsChange callback when the model is updated (multi selection and add selected item to empty list)', async () => {
        const onSelectedItemsChange = vi.fn();

        const view = render({
          multiSelect: true,
          items: [{ id: '1' }, { id: '2' }],
          onSelectedItemsChange,
        });

        await view.user.click(view.getItemContent('1'));

        expect(onSelectedItemsChange.mock.calls.length).to.equal(1);
        expect(onSelectedItemsChange.mock.lastCall?.[1]).to.deep.equal(['1']);
      });

      it('should call the onSelectedItemsChange callback only once when selecting a collapsed parent item', () => {
        const onSelectedItemsChange = vi.fn();

        const view = render({
          items: [{ id: '1', children: [{ id: '1.1' }] }],
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemContent('1'));

        expect(onSelectedItemsChange.mock.calls.length).to.equal(1);
        expect(onSelectedItemsChange.mock.lastCall?.[1]).to.equal('1');
      });

      it('should propagate selection to descendants when they mount after parent is selected (descendants propagation enabled)', () => {
        const onSelectedItemsChange = vi.fn();

        const view = render({
          multiSelect: true,
          selectionPropagation: { descendants: true },
          items: [{ id: '1', children: [{ id: '1.1' }] }],
          defaultSelectedItems: ['1'],
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemIconContainer('1'));

        expect(view.isItemSelected('1.1')).to.equal(true);
      });

      it('should call the onSelectedItemsChange callback only once when selecting a collapsed parent item in single-select mode with selectionPropagation.descendants', () => {
        const onSelectedItemsChange = vi.fn();

        const view = render({
          items: [{ id: '1', children: [{ id: '1.1' }] }],
          selectionPropagation: { descendants: true },
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemContent('1'));

        expect(onSelectedItemsChange.mock.calls.length).to.equal(1);
        expect(onSelectedItemsChange.mock.lastCall?.[1]).to.equal('1');
      });

      it('should call the onSelectedItemsChange callback when the model is updated (multi selection and add selected item to non-empty list)', async () => {
        const onSelectedItemsChange = vi.fn();

        const view = render({
          multiSelect: true,
          items: [{ id: '1' }, { id: '2' }],
          onSelectedItemsChange,
          defaultSelectedItems: ['1'],
        });

        await view.user.keyboard('{Control>}');
        await view.user.click(view.getItemContent('2'));
        await view.user.keyboard('{/Control}');

        expect(onSelectedItemsChange.mock.calls.length).to.equal(1);
        expect(onSelectedItemsChange.mock.lastCall?.[1]).to.deep.equal(['2', '1']);
      });

      it('should call the onSelectedItemsChange callback when the model is updated (multi selection and remove selected item)', async () => {
        const onSelectedItemsChange = vi.fn();

        const view = render({
          multiSelect: true,
          items: [{ id: '1' }, { id: '2' }],
          onSelectedItemsChange,
          defaultSelectedItems: ['1'],
        });

        await view.user.keyboard('{Control>}');
        await view.user.click(view.getItemContent('1'));
        await view.user.keyboard('{/Control}');

        expect(onSelectedItemsChange.mock.calls.length).to.equal(1);
        expect(onSelectedItemsChange.mock.lastCall?.[1]).to.deep.equal([]);
      });

      it('should warn when switching from controlled to uncontrolled', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          selectedItems: [],
        });

        expect(() => {
          view.setProps({ selectedItems: undefined });
        }).toErrorDev(
          `MUI X Tree View: A component is changing the controlled selectedItems state of ${treeViewComponentName} to be uncontrolled.`,
        );
      });

      it('should warn and not react to update when updating the default state', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        expect(() => {
          view.setProps({ defaultSelectedItems: ['2'] });
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);
        }).toErrorDev(
          `MUI X Tree View: A component is changing the default selectedItems state of an uncontrolled ${treeViewComponentName} after being initialized.`,
        );
      });
    });

    describe('item click interaction', () => {
      describe('single selection', () => {
        it('should select un-selected item when clicking on an item content', async () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
          });

          expect(view.isItemSelected('1')).to.equal(false);

          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(true);
        });

        it('should not un-select selected item when clicking on an item content', async () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: '1',
          });

          expect(view.isItemSelected('1')).to.equal(true);

          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(true);
        });

        it('should not select an item when click and disableSelection', async () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            disableSelection: true,
          });

          expect(view.isItemSelected('1')).to.equal(false);

          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should not select an item when clicking on a disabled item content', async () => {
          const view = render({
            items: [{ id: '1', disabled: true }, { id: '2' }],
          });

          expect(view.isItemSelected('1')).to.equal(false);
          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });
      });

      describe('multi selection', () => {
        it('should select un-selected item and remove other selected items when clicking on an item content', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['2'],
          });

          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);

          await view.user.click(view.getItemContent('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);
        });

        it('should not un-select selected item when clicking on an item content', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['1'],
          });

          expect(view.isItemSelected('1')).to.equal(true);

          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(true);
        });

        it('should un-select selected item when clicking on its content while holding Ctrl', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['1', '2'],
          });

          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2']);
          await view.user.keyboard('{Control>}');
          await view.user.click(view.getItemContent('1'));
          await view.user.keyboard('{/Control}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);
        });

        it('should un-select selected item when clicking on its content while holding Meta', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['1', '2'],
          });

          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2']);

          await view.user.keyboard('{Meta>}');
          await view.user.click(view.getItemContent('1'));
          await view.user.keyboard('{/Meta}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);
        });

        it('should not select an item when click and disableSelection', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }],
            disableSelection: true,
          });

          expect(view.isItemSelected('1')).to.equal(false);

          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should not select an item when clicking on a disabled item content', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1', disabled: true }, { id: '2' }],
          });

          expect(view.isItemSelected('1')).to.equal(false);
          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should select un-selected item when clicking on its content while holding Ctrl', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }, { id: '3' }],
            defaultSelectedItems: ['1'],
          });

          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

          await view.user.keyboard('{Control>}');
          await view.user.click(view.getItemContent('3'));
          await view.user.keyboard('{/Control}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '3']);
        });

        it('should do nothing when clicking on an item content on a fresh tree whil holding Shift', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
          });

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal([]);
        });

        it('should expand the selection range when clicking on an item content below the last selected item while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
          });

          await view.user.click(view.getItemContent('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['2', '2.1', '3']);
        });

        it('should expand the selection range when clicking on an item content above the last selected item while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
          });

          await view.user.click(view.getItemContent('3'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['3']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('2'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['2', '2.1', '3']);
        });

        it('should expand the selection range when clicking on an item content while holding Shift after un-selecting another item', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
          });

          await view.user.click(view.getItemContent('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

          await view.user.keyboard('{Control>}');
          await view.user.click(view.getItemContent('2'));
          await view.user.keyboard('{/Control}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2']);

          await view.user.keyboard('{Control>}');
          await view.user.click(view.getItemContent('2'));
          await view.user.keyboard('{/Control}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2', '2.1', '3']);
        });

        it('should not expand the selection range when clicking on a disabled item content then clicking on an item content while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            items: [
              { id: '1' },
              { id: '2', disabled: true },
              { id: '2.1' },
              { id: '3' },
              { id: '4' },
            ],
          });

          await view.user.click(view.getItemContent('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal([]);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal([]);
        });

        it('should not expand the selection range when clicking on an item content then clicking a disabled item content while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            items: [
              { id: '1' },
              { id: '2' },
              { id: '2.1' },
              { id: '3', disabled: true },
              { id: '4' },
            ],
          });

          await view.user.click(view.getItemContent('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);
        });

        it('should not select disabled items that are part of the selected range', async () => {
          const view = render({
            multiSelect: true,
            items: [{ id: '1' }, { id: '2', disabled: true }, { id: '3' }],
          });

          await view.user.click(view.getItemContent('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '3']);
        });

        it('should not crash when selecting multiple items in a deeply nested tree', async () => {
          const view = render({
            multiSelect: true,
            items: [
              { id: '1', children: [{ id: '1.1', children: [{ id: '1.1.1' }] }] },
              { id: '2' },
            ],
            defaultExpandedItems: ['1', '1.1'],
          });

          await view.user.click(view.getItemContent('1.1.1'));
          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemContent('2'));
          await view.user.keyboard('{/Shift}');

          expect(view.getSelectedTreeItems()).to.deep.equal(['1.1.1', '2']);
        });
      });
    });

    describe('checkbox interaction', () => {
      describe('render checkbox when needed', () => {
        it('should not render a checkbox when checkboxSelection is not defined', () => {
          const view = render({
            items: [{ id: '1' }],
          });

          expect(view.getItemCheckbox('1')).to.equal(null);
        });

        it('should not render a checkbox when checkboxSelection is false', () => {
          const view = render({
            checkboxSelection: false,
            items: [{ id: '1' }],
          });

          expect(view.getItemCheckbox('1')).to.equal(null);
        });

        it('should render a checkbox when checkboxSelection is true', () => {
          const view = render({
            checkboxSelection: true,
            items: [{ id: '1' }],
          });

          expect(view.getItemCheckbox('1')).not.to.equal(null);
        });
      });

      describe('single selection', () => {
        it('should not change selection when clicking on an item content', async () => {
          const view = render({
            checkboxSelection: true,
            items: [{ id: '1' }],
          });

          expect(view.isItemSelected('1')).to.equal(false);

          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should select un-selected item when clicking on an item checkbox', async () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            checkboxSelection: true,
          });

          expect(view.isItemSelected('1')).to.equal(false);

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.isItemSelected('1')).to.equal(true);
        });

        it('should un-select selected item when clicking on an item checkbox', async () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: '1',
            checkboxSelection: true,
          });

          expect(view.isItemSelected('1')).to.equal(true);

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should hide checkbox and not select when disableSelection is true on TreeView', async () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            disableSelection: true,
            checkboxSelection: true,
          });

          expect(view.isItemSelected('1')).to.equal(false);
          // Checkbox should be hidden when selection is disabled
          expect(view.getItemContent('1').querySelector('input[type="checkbox"]')).to.equal(null);
          // Clicking content should not select
          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should not select an item when clicking on a disabled item checkbox', async () => {
          const view = render({
            items: [{ id: '1', disabled: true }, { id: '2' }],
            checkboxSelection: true,
          });

          expect(view.isItemSelected('1')).to.equal(false);
          // fireEvent.click is used here because the disabled checkbox has pointer-events: none
          fireEvent.click(view.getItemCheckboxInput('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });
      });

      describe('multi selection', () => {
        it('should not change selection when clicking on an item content', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }],
          });

          expect(view.isItemSelected('1')).to.equal(false);

          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should select un-selected item and keep other items selected when clicking on an item checkbox', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['2'],
          });

          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2']);
        });

        it('should un-select selected item when clicking on an item checkbox', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['1'],
          });

          expect(view.isItemSelected('1')).to.equal(true);

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should hide checkbox and not select when disableSelection is true on TreeView', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2' }],
            disableSelection: true,
          });

          expect(view.isItemSelected('1')).to.equal(false);
          // Checkbox should be hidden when selection is disabled
          expect(view.getItemContent('1').querySelector('input[type="checkbox"]')).to.equal(null);
          // Clicking content should not select
          await view.user.click(view.getItemContent('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should not select an item when clicking on a disabled item content', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', disabled: true }, { id: '2' }],
          });

          expect(view.isItemSelected('1')).to.equal(false);
          // fireEvent.click is used here because the disabled checkbox has pointer-events: none
          fireEvent.click(view.getItemCheckboxInput('1'));
          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should expand the selection range when clicking on an item checkbox below the last selected item while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
          });

          await view.user.click(view.getItemCheckboxInput('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemCheckboxInput('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['2', '2.1', '3']);
        });

        it('should expand the selection range when clicking on an item checkbox above the last selected item while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
          });

          await view.user.click(view.getItemCheckboxInput('3'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['3']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemCheckboxInput('2'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['2', '2.1', '3']);
        });

        it('should expand the selection range when clicking on an item checkbox while holding Shift after un-selecting another item', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
          });

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

          await view.user.click(view.getItemCheckboxInput('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2']);

          await view.user.click(view.getItemCheckboxInput('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemCheckboxInput('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2', '2.1', '3']);
        });

        it('should not expand the selection range when clicking on a disabled item checkbox then clicking on an item checkbox while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [
              { id: '1' },
              { id: '2', disabled: true },
              { id: '2.1' },
              { id: '3' },
              { id: '4' },
            ],
          });

          // fireEvent.click is used here because the disabled checkbox has pointer-events: none
          fireEvent.click(view.getItemCheckboxInput('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal([]);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemCheckboxInput('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal([]);
        });

        it('should not expand the selection range when clicking on an item checkbox then clicking a disabled item checkbox while holding Shift', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [
              { id: '1' },
              { id: '2' },
              { id: '2.1' },
              { id: '3', disabled: true },
              { id: '4' },
            ],
          });

          await view.user.click(view.getItemCheckboxInput('2'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);

          // fireEvent.click is used here because the disabled checkbox has pointer-events: none
          fireEvent.click(view.getItemCheckboxInput('3'), { shiftKey: true });
          expect(view.getSelectedTreeItems()).to.deep.equal(['2']);
        });

        it('should not select disabled items that are part of the selected range', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2', disabled: true }, { id: '3' }],
          });

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

          await view.user.keyboard('{Shift>}');
          await view.user.click(view.getItemCheckboxInput('3'));
          await view.user.keyboard('{/Shift}');
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '3']);
        });

        it('should not select the parent when selecting all the children', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
            defaultSelectedItems: ['1.2'],
            defaultExpandedItems: ['1'],
          });

          await view.user.click(view.getItemCheckboxInput('1.1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1.1', '1.2']);
        });

        it('should set the parent checkbox as indeterminate when some children are selected but the parent is not', () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
            defaultSelectedItems: ['1.1'],
            defaultExpandedItems: ['1'],
          });

          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');
        });

        it('should set the parent checkbox indeterminate when all its children are selected but the parent is not', () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
            defaultSelectedItems: ['1.1', '1.2'],
            defaultExpandedItems: ['1'],
          });

          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');
        });

        it('should set the parent checkbox indeterminate when some of its descendants are selected but the parent is not', () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [
              { id: '1', children: [{ id: '1.1' }, { id: '1.2', children: [{ id: '1.2.1' }] }] },
            ],
            defaultSelectedItems: ['1.2.1'],
            defaultExpandedItems: ['1', '1.2'],
          });

          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');
        });

        it('should keep the parent checkbox indeterminate after collapsing it and expanding another node', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [
              { id: '1', children: [{ id: '1.1' }, { id: '1.2' }] },
              { id: '2', children: [{ id: '2.1' }] },
            ],
            defaultSelectedItems: ['1.1'],
            defaultExpandedItems: ['1'],
          });

          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');

          await view.user.click(view.getItemContent('1'));
          await view.user.click(view.getItemContent('2'));

          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');
        });

        it('should keep parent indeterminate (3 levels) after collapsing the parent and expanding a sibling node', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [
              {
                id: '1',
                children: [
                  { id: '1.1', children: [{ id: '1.1.1' }, { id: '1.1.2' }] },
                  { id: '1.2' },
                ],
              },
              { id: '2', children: [{ id: '2.1' }] },
            ],
            defaultSelectedItems: ['1.1.1'],
            defaultExpandedItems: ['1', '1.1'],
          });

          expect(view.getItemCheckboxInput('1.1').dataset.indeterminate).to.equal('true');
          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');

          await view.user.click(view.getItemContent('1'));
          await view.user.click(view.getItemContent('2'));

          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');
        });

        it('should not set the parent checkbox as indeterminate when no child is selected and the parent is not either', () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
            defaultExpandedItems: ['1'],
          });

          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('false');
        });

        it('should update the intermediate state of the parent when selecting a child', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1' }, { id: '2', children: [{ id: '2.1' }, { id: '2.2' }] }],
            defaultExpandedItems: ['2'],
          });

          expect(view.getItemCheckboxInput('2').dataset.indeterminate).to.equal('false');

          await view.user.click(view.getItemCheckboxInput('2.1'));
          expect(view.getItemCheckboxInput('2').dataset.indeterminate).to.equal('true');

          await view.user.click(view.getItemCheckboxInput('2.1'));
          expect(view.getItemCheckboxInput('2').dataset.indeterminate).to.equal('false');
        });
      });

      describe('multi selection with selectionPropagation.descendants = true', () => {
        it('should select all the children when selecting a parent', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
            defaultExpandedItems: ['1'],
            selectionPropagation: { descendants: true },
          });

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '1.1', '1.2']);
        });

        it('should deselect all the children when deselecting a parent', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
            defaultSelectedItems: ['1', '1.1', '1.2'],
            defaultExpandedItems: ['1'],
            selectionPropagation: { descendants: true },
          });

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal([]);
        });

        it('should not select the parent when selecting all the children', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
            defaultSelectedItems: ['1.2'],
            defaultExpandedItems: ['1'],
            selectionPropagation: { descendants: true },
          });

          await view.user.click(view.getItemCheckboxInput('1.1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1.1', '1.2']);
        });

        it('should not select disabled children when selecting a parent', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2', disabled: true }] }],
            defaultExpandedItems: ['1'],
            selectionPropagation: { descendants: true },
          });

          await view.user.click(view.getItemCheckboxInput('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '1.1']);
        });

        it('should not unselect the parent when unselecting a children', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
            defaultSelectedItems: ['1', '1.1', '1.2'],
            defaultExpandedItems: ['1'],
            selectionPropagation: { descendants: true },
          });

          await view.user.click(view.getItemCheckboxInput('1.1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '1.2']);
        });

        it('should select all the children when selecting a collapsed parent and then expanding', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
            selectionPropagation: { descendants: true },
          });

          await view.user.click(view.getItemCheckboxInput('1'));
          await view.user.click(view.getItemContent('1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '1.1', '1.2']);
        });
      });

      describe('multi selection with selectionPropagation.parents = true', () => {
        it('should select all the parents when selecting a child', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1', children: [{ id: '1.1.1' }] }] }],
            defaultExpandedItems: ['1', '1.1'],
            selectionPropagation: { parents: true },
          });

          await view.user.click(view.getItemCheckboxInput('1.1.1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '1.1', '1.1.1']);
        });

        it('should deselect all the parents when deselecting a child', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1', children: [{ id: '1.1.1' }] }] }],
            defaultSelectedItems: ['1', '1.1', '1.1.1'],
            defaultExpandedItems: ['1', '1.1'],
            selectionPropagation: { parents: true },
          });

          await view.user.click(view.getItemCheckboxInput('1.1.1'));
          expect(view.getSelectedTreeItems()).to.deep.equal([]);
        });

        it('should select the parent when all non-disabled children are selected', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2', disabled: true }] }],
            defaultExpandedItems: ['1'],
            selectionPropagation: { parents: true },
          });

          await view.user.click(view.getItemCheckboxInput('1.1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '1.1']);
        });

        it('should not select the parent when only some non-disabled children are selected', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [
              {
                id: '1',
                children: [{ id: '1.1' }, { id: '1.2' }, { id: '1.3', disabled: true }],
              },
            ],
            defaultExpandedItems: ['1'],
            selectionPropagation: { parents: true },
          });

          await view.user.click(view.getItemCheckboxInput('1.1'));
          expect(view.getSelectedTreeItems()).to.deep.equal(['1.1']);
        });

        it('should show the parent checkbox as checked when all non-disabled children are selected', async () => {
          const view = render({
            multiSelect: true,
            checkboxSelection: true,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2', disabled: true }] }],
            defaultExpandedItems: ['1'],
            selectionPropagation: { parents: true },
          });

          await view.user.click(view.getItemCheckboxInput('1.1'));
          expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('false');
          expect(view.getItemCheckboxInput('1').checked).to.equal(true);
        });
      });
    });

    describe('aria-multiselectable tree attribute', () => {
      it('should have the attribute `aria-multiselectable=false if using single select`', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
        });

        expect(view.getRoot()).to.have.attribute('aria-multiselectable', 'false');
      });

      it('should have the attribute `aria-multiselectable=true if using multi select`', () => {
        const view = render({ items: [{ id: '1' }, { id: '2' }], multiSelect: true });

        expect(view.getRoot()).to.have.attribute('aria-multiselectable', 'true');
      });
    });

    // The `aria-checked` and `aria-selected` attributes are used by the `view.isItemSelected` method.
    // This `describe` only tests basics scenarios, more complex scenarios are tested in this file's other `describe`.
    // https://www.w3.org/WAI/ARIA/apg/patterns/treeview/ — `aria-checked` is only used when
    // `checkboxSelection` is enabled; otherwise selection is conveyed through `aria-selected`.
    describe('aria-checked / aria-selected item attribute', () => {
      describe('without checkboxSelection', () => {
        describe('single selection', () => {
          it('should have the attribute `aria-selected=false` if not selected', () => {
            const view = render({
              items: [{ id: '1' }, { id: '2' }],
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-selected', 'false');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should have the attribute `aria-selected=true` if selected', () => {
            const view = render({
              items: [{ id: '1' }, { id: '2' }],
              defaultSelectedItems: '1',
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-selected', 'true');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should have the attribute `aria-selected=false` if partially selected', () => {
            const view = render({
              items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
              defaultSelectedItems: '1.1',
              defaultExpandedItems: ['1'],
            });
            // aria-selected has no tri-state value, so a parent with only some
            // descendants selected is reported as not selected.
            expect(view.getItemRoot('1')).to.have.attribute('aria-selected', 'false');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should follow the selection model, not the propagated status, with selectionPropagation.parents', () => {
            const view = render({
              items: [{ id: '1', children: [{ id: '1.1' }] }, { id: '2' }],
              defaultExpandedItems: ['1'],
              defaultSelectedItems: '1.1',
              selectionPropagation: { parents: true },
            });

            // Item `1` is not in the selection model, even though its status is
            // `selected` because its only child is selected.
            expect(view.getItemRoot('1')).to.have.attribute('aria-selected', 'false');
            expect(view.getRoot()).to.have.attribute('aria-multiselectable', 'false');
          });
        });

        describe('multi selection', () => {
          it('should have the attribute `aria-selected=false` if not selected', () => {
            const view = render({
              multiSelect: true,
              items: [{ id: '1' }, { id: '2' }],
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-selected', 'false');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should have the attribute `aria-selected=true` if selected', () => {
            const view = render({
              multiSelect: true,
              items: [{ id: '1' }, { id: '2' }],
              defaultSelectedItems: ['1'],
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-selected', 'true');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should not have the attribute `aria-selected` if disabledSelection is true', () => {
            const view = render({
              multiSelect: true,
              items: [{ id: '1' }, { id: '2' }],
              disableSelection: true,
            });

            expect(view.getItemRoot('1')).not.to.have.attribute('aria-selected');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should not have the attribute `aria-selected` if the item is disabled', () => {
            const view = render({
              multiSelect: true,
              items: [{ id: '1', disabled: true }, { id: '2' }],
            });

            expect(view.getItemRoot('1')).not.to.have.attribute('aria-selected');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should follow the selection model, not the propagated status, with selectionPropagation.parents', () => {
            const view = render({
              multiSelect: true,
              items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
              defaultExpandedItems: ['1'],
              defaultSelectedItems: ['1.1', '1.2'],
              selectionPropagation: { parents: true },
            });

            // Item `1` is not in the selection model, even though its status is
            // `selected` because both of its children are selected.
            expect(view.getItemRoot('1')).to.have.attribute('aria-selected', 'false');
          });
        });
      });

      describe('with checkboxSelection', () => {
        describe('single selection', () => {
          it('should have the attribute `aria-checked=false` if not selected', () => {
            const view = render({
              checkboxSelection: true,
              items: [{ id: '1' }, { id: '2' }],
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-checked', 'false');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-selected');
          });

          it('should have the attribute `aria-checked=true` if selected', () => {
            const view = render({
              checkboxSelection: true,
              items: [{ id: '1' }, { id: '2' }],
              defaultSelectedItems: '1',
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-checked', 'true');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-selected');
          });

          it('should have the attribute `aria-cheded="mixed"` if partially selected', () => {
            const view = render({
              checkboxSelection: true,
              items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
              defaultSelectedItems: '1.1',
              defaultExpandedItems: ['1'],
            });
            expect(view.getItemRoot('1')).to.have.attribute('aria-checked', 'mixed');
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-selected');
          });
        });

        describe('multi selection', () => {
          it('should have the attribute `aria-checked=false` if not selected', () => {
            const view = render({
              checkboxSelection: true,
              multiSelect: true,
              items: [{ id: '1' }, { id: '2' }],
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-checked', 'false');
          });

          it('should have the attribute `aria-checked=true` if selected', () => {
            const view = render({
              checkboxSelection: true,
              multiSelect: true,
              items: [{ id: '1' }, { id: '2' }],
              defaultSelectedItems: ['1'],
            });

            expect(view.getItemRoot('1')).to.have.attribute('aria-checked', 'true');
          });

          it('should not have the attribute `aria-checked=false` if disabledSelection is true', () => {
            const view = render({
              checkboxSelection: true,
              multiSelect: true,
              items: [{ id: '1' }, { id: '2' }],
              disableSelection: true,
            });

            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should not have the attribute `aria-checked=false` if the item is disabled', () => {
            const view = render({
              checkboxSelection: true,
              multiSelect: true,
              items: [{ id: '1', disabled: true }, { id: '2' }],
            });

            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });
        });
      });
    });

    describe('onItemSelectionToggle prop', () => {
      it('should call the onItemSelectionToggle callback when selecting an item', async () => {
        const onItemSelectionToggle = vi.fn();

        const view = render({
          multiSelect: true,
          items: [{ id: '1' }, { id: '2' }],
          onItemSelectionToggle,
        });

        await view.user.click(view.getItemContent('1'));
        expect(onItemSelectionToggle.mock.calls.length).to.equal(1);
        expect(onItemSelectionToggle.mock.lastCall?.[1]).to.equal('1');
        expect(onItemSelectionToggle.mock.lastCall?.[2]).to.equal(true);
      });

      it('should call the onItemSelectionToggle callback when un-selecting an item', async () => {
        const onItemSelectionToggle = vi.fn();

        const view = render({
          multiSelect: true,
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
          onItemSelectionToggle,
        });

        await view.user.keyboard('{Control>}');
        await view.user.click(view.getItemContent('1'));
        await view.user.keyboard('{/Control}');
        expect(onItemSelectionToggle.mock.calls.length).to.equal(1);
        expect(onItemSelectionToggle.mock.lastCall?.[1]).to.equal('1');
        expect(onItemSelectionToggle.mock.lastCall?.[2]).to.equal(false);
      });
    });

    describe('setItemSelection() api method', () => {
      describe('single selection', () => {
        it('should select un-selected item when shouldBeSelected is not defined', () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
          });

          act(() => {
            view.apiRef.current.setItemSelection({ itemId: '1', event: {} as any });
          });

          expect(view.isItemSelected('1')).to.equal(true);
        });

        it('should un-select selected item when shouldBeSelected is not defined', () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['1'],
          });

          act(() => {
            view.apiRef.current.setItemSelection({ itemId: '1', event: {} as any });
          });

          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should not select an item when disableSelection is true', () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            disableSelection: true,
          });

          act(() => {
            view.apiRef.current.setItemSelection({ itemId: '1', event: {} as any });
          });

          expect(view.isItemSelected('1')).to.equal(false);
        });

        it('should not un-select an item when disableSelection is true', () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['1'],
            disableSelection: true,
          });

          act(() => {
            view.apiRef.current.setItemSelection({ itemId: '1', event: {} as any });
          });

          expect(view.isItemSelected('1')).to.equal(true);
        });

        it('should ignore keepExistingSelection and only select the new item', () => {
          const onSelectedItemsChange = vi.fn();

          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: '1',
            onSelectedItemsChange,
          });

          act(() => {
            view.apiRef.current.setItemSelection({
              itemId: '2',
              event: {} as any,
              keepExistingSelection: true,
            });
          });

          expect(view.isItemSelected('1')).to.equal(false);
          expect(view.isItemSelected('2')).to.equal(true);
          expect(onSelectedItemsChange.mock.lastCall?.[1]).to.equal('2');
        });

        it('should keep the model as an item id when re-selecting a selected item with keepExistingSelection', () => {
          const onSelectedItemsChange = vi.fn();
          const onItemSelectionToggle = vi.fn();

          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: '1',
            onSelectedItemsChange,
            onItemSelectionToggle,
          });

          act(() => {
            view.apiRef.current.setItemSelection({
              itemId: '1',
              event: {} as any,
              keepExistingSelection: true,
              shouldBeSelected: true,
            });
          });

          expect(view.isItemSelected('1')).to.equal(true);
          expect(onSelectedItemsChange.mock.lastCall?.[1]).to.equal('1');
          expect(onItemSelectionToggle.mock.calls.length).to.equal(0);
        });
      });

      describe('multi selection', () => {
        it('should select un-selected item and remove other selected items when shouldBeSelected is not defined', () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['2'],
            multiSelect: true,
          });

          act(() => {
            view.apiRef.current.setItemSelection({ itemId: '1', event: {} as any });
          });

          expect(view.getSelectedTreeItems()).to.deep.equal(['1']);
        });

        it('should select un-selected item and keep other selected items when shouldBeSelected is not defined and keepExistingSelection is true', () => {
          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['2'],
            multiSelect: true,
          });

          act(() => {
            view.apiRef.current.setItemSelection({
              itemId: '1',
              event: {} as any,
              keepExistingSelection: true,
            });
          });

          expect(view.getSelectedTreeItems()).to.deep.equal(['1', '2']);
        });
      });

      describe('onItemSelectionToggle prop', () => {
        it('should call call onItemSelectionToggle callback when selecting an item', () => {
          const event = {} as any;
          const onItemSelectionToggle = vi.fn();

          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            onItemSelectionToggle,
          });

          act(() => {
            view.apiRef.current.setItemSelection({ itemId: '1', event });
          });

          expect(onItemSelectionToggle.mock.calls.length).to.equal(1);
          expect(onItemSelectionToggle.mock.lastCall?.[0]).to.equal(event);
          expect(onItemSelectionToggle.mock.lastCall?.[1]).to.equal('1');
          expect(onItemSelectionToggle.mock.lastCall?.[2]).to.equal(true);
        });

        it('should call call onItemSelectionToggle callback when un-selecting an item', () => {
          const event = {} as any;
          const onItemSelectionToggle = vi.fn();

          const view = render({
            items: [{ id: '1' }, { id: '2' }],
            onItemSelectionToggle,
            defaultSelectedItems: '1',
          });

          act(() => {
            view.apiRef.current.setItemSelection({ itemId: '1', event });
          });

          expect(onItemSelectionToggle.mock.calls.length).to.equal(1);
          expect(onItemSelectionToggle.mock.lastCall?.[0]).to.equal(event);
          expect(onItemSelectionToggle.mock.lastCall?.[1]).to.equal('1');
          expect(onItemSelectionToggle.mock.lastCall?.[2]).to.equal(false);
        });
      });
    });

    describe('getItemSelection() api method', () => {
      it('should return "selected" for a selected item and "unselected" for the other items', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('selected');
        expect(view.apiRef.current.getItemSelection('2')).to.equal('unselected');
      });

      it('should return "selected" for every selected item when multiSelect is true', () => {
        const view = render({
          multiSelect: true,
          items: [{ id: '1' }, { id: '2' }, { id: '3' }],
          defaultSelectedItems: ['1', '2'],
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('selected');
        expect(view.apiRef.current.getItemSelection('2')).to.equal('selected');
        expect(view.apiRef.current.getItemSelection('3')).to.equal('unselected');
      });

      it('should return "unselected" for an item that is not in the tree', () => {
        const view = render({
          items: [{ id: '1' }],
        });

        expect(view.apiRef.current.getItemSelection('not-in-the-tree')).to.equal('unselected');
      });

      it('should return "indeterminate" when only some of the descendants are selected', () => {
        const view = render({
          multiSelect: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
          defaultSelectedItems: ['1.1'],
          defaultExpandedItems: ['1'],
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('indeterminate');
        expect(view.apiRef.current.getItemSelection('2')).to.equal('unselected');
      });

      it('should return "indeterminate" when all the descendants are selected and selectionPropagation.parents is false', () => {
        const view = render({
          multiSelect: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultSelectedItems: ['1.1', '1.2'],
          defaultExpandedItems: ['1'],
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('indeterminate');
      });

      it('should return "selected" when all the descendants are selected and selectionPropagation.parents is true', () => {
        const view = render({
          multiSelect: true,
          selectionPropagation: { parents: true },
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultSelectedItems: ['1.1', '1.2'],
          defaultExpandedItems: ['1'],
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('selected');
      });

      it('should return "indeterminate" when only some of the descendants are selected in single selection', () => {
        const view = render({
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
          defaultSelectedItems: '1.1',
          defaultExpandedItems: ['1'],
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('indeterminate');
        expect(view.apiRef.current.getItemSelection('2')).to.equal('unselected');
      });

      it('should return the updated status after the selection changed', () => {
        const view = render({
          items: [{ id: '1' }, { id: '2' }],
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('unselected');

        act(() => {
          view.apiRef.current.setItemSelection({ itemId: '1', event: {} as any });
        });

        expect(view.apiRef.current.getItemSelection('1')).to.equal('selected');
      });

      it('should return the updated status when called from the onItemSelectionToggle callback', async () => {
        const statuses: string[] = [];
        const viewRef: { current: ReturnType<typeof render> | null } = { current: null };

        const view = render({
          multiSelect: true,
          items: [{ id: '1', children: [{ id: '1.1' }] }],
          defaultExpandedItems: ['1'],
          onItemSelectionToggle: (event, itemId) => {
            statuses.push(viewRef.current!.apiRef.current.getItemSelection(itemId));
          },
        });
        viewRef.current = view;

        await view.user.click(view.getItemContent('1.1'));

        expect(statuses).to.deep.equal(['selected']);
        expect(view.apiRef.current.getItemSelection('1')).to.equal('indeterminate');
      });

      it('should return the updated status when called from the onSelectedItemsChange callback', async () => {
        const statuses: string[] = [];
        const viewRef: { current: ReturnType<typeof render> | null } = { current: null };

        const view = render({
          multiSelect: true,
          items: [{ id: '1', children: [{ id: '1.1' }] }],
          defaultExpandedItems: ['1'],
          onSelectedItemsChange: () => {
            statuses.push(viewRef.current!.apiRef.current.getItemSelection('1.1'));
            statuses.push(viewRef.current!.apiRef.current.getItemSelection('1'));
          },
        });
        viewRef.current = view;

        await view.user.click(view.getItemContent('1.1'));

        expect(statuses).to.deep.equal(['selected', 'indeterminate']);
      });
    });

    describe('disableSelection item property', () => {
      it('should not select an item when clicking if disableSelection is true', async () => {
        const view = render({
          items: [{ id: '1', disableSelection: true }, { id: '2' }],
        });

        expect(view.isItemSelected('1')).to.equal(false);
        await view.user.click(view.getItemContent('1'));
        expect(view.isItemSelected('1')).to.equal(false);

        expect(view.isItemSelected('2')).to.equal(false);
        await view.user.click(view.getItemContent('2'));
        expect(view.isItemSelected('2')).to.equal(true);
      });

      it('should hide the checkbox when disableSelection is true', () => {
        const view = render({
          items: [{ id: '1', disableSelection: true }, { id: '2' }],
          checkboxSelection: true,
        });

        expect(view.getItemContent('1').querySelector('input[type="checkbox"]')).to.equal(null);
        expect(view.getItemContent('2').querySelector('input[type="checkbox"]')).not.to.equal(null);
      });

      it('should not have aria-selected attribute when disableSelection is true', () => {
        const view = render({
          items: [{ id: '1', disableSelection: true }, { id: '2' }],
        });

        expect(view.getItemRoot('1')).not.to.have.attribute('aria-selected');
        expect(view.getItemRoot('2')).to.have.attribute('aria-selected', 'false');
      });

      it('should not include items with disableSelection when selecting a range (multi selection)', async () => {
        const view = render({
          items: [{ id: '1' }, { id: '2', disableSelection: true }, { id: '3' }],
          multiSelect: true,
        });

        await view.user.click(view.getItemContent('1'));
        expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

        await view.user.keyboard('{Shift>}');
        await view.user.click(view.getItemContent('3'));
        await view.user.keyboard('{/Shift}');
        expect(view.getSelectedTreeItems()).to.deep.equal(['1', '3']);
      });
    });

    // isItemSelectionDisabled is only available on RichTreeView (requires items prop)
    describe.skipIf(treeViewComponentName === 'SimpleTreeView')(
      'isItemSelectionDisabled prop',
      () => {
        describe('isItemSelectionDisabled as a function', () => {
          it('should not select an item when clicking if isItemSelectionDisabled returns true', async () => {
            const view = render({
              items: [{ id: '1', children: [{ id: '1.1' }] }, { id: '2' }],
              isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
            });

            expect(view.isItemSelected('1')).to.equal(false);
            await view.user.click(view.getItemContent('1'));
            expect(view.isItemSelected('1')).to.equal(false);

            expect(view.isItemSelected('1.1')).to.equal(false);
            await view.user.click(view.getItemContent('1.1'));
            expect(view.isItemSelected('1.1')).to.equal(true);
          });

          it('should hide the checkbox when item is not selectable', () => {
            const view = render({
              items: [{ id: '1', children: [{ id: '1.1' }] }, { id: '2' }],
              checkboxSelection: true,
              defaultExpandedItems: ['1'],
              isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
            });

            // Parent item should not have a checkbox input
            expect(view.getItemContent('1').querySelector('input[type="checkbox"]')).to.equal(null);
            // Leaf item should have a checkbox input
            expect(view.getItemContent('1.1').querySelector('input[type="checkbox"]')).not.to.equal(
              null,
            );
          });

          it('should not have aria-selected attribute when item is not selectable', () => {
            const view = render({
              items: [{ id: '1', children: [{ id: '1.1' }] }, { id: '2' }],
              defaultExpandedItems: ['1'],
              isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
            });

            expect(view.getItemRoot('1')).not.to.have.attribute('aria-selected');
            expect(view.getItemRoot('1.1')).to.have.attribute('aria-selected', 'false');
          });
        });

        describe('with multi selection', () => {
          it('should not include non-selectable items when selecting a range', async () => {
            const view = render({
              items: [{ id: '1' }, { id: '2', children: [{ id: '2.1' }] }, { id: '3' }],
              multiSelect: true,
              isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
            });

            await view.user.click(view.getItemContent('1'));
            expect(view.getSelectedTreeItems()).to.deep.equal(['1']);

            await view.user.keyboard('{Shift>}');
            await view.user.click(view.getItemContent('3'));
            await view.user.keyboard('{/Shift}');
            expect(view.getSelectedTreeItems()).to.deep.equal(['1', '3']);
          });
        });

        describe('with selectionPropagation.parents = true', () => {
          it('should select the parent when all selectable children are selected (non-selectable sibling ignored)', async () => {
            const view = render({
              multiSelect: true,
              checkboxSelection: true,
              items: [
                {
                  id: '1',
                  children: [{ id: '1.1' }, { id: '1.2' }],
                },
              ],
              defaultExpandedItems: ['1'],
              selectionPropagation: { parents: true },
              isItemSelectionDisabled: (item: any) => item.id === '1.2',
            });

            await view.user.click(view.getItemCheckboxInput('1.1'));
            expect(view.getSelectedTreeItems()).to.deep.equal(['1', '1.1']);
          });

          it('should not select a non-selectable parent even when all its selectable children are selected', async () => {
            const view = render({
              multiSelect: true,
              checkboxSelection: true,
              items: [
                {
                  id: '1',
                  children: [{ id: '1.1' }, { id: '1.2', children: [{ id: '1.2.1' }] }],
                },
              ],
              defaultExpandedItems: ['1', '1.2'],
              selectionPropagation: { parents: true },
              isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
            });

            await view.user.click(view.getItemCheckboxInput('1.1'));
            await view.user.click(view.getItemCheckboxInput('1.2.1'));
            expect(view.getSelectedTreeItems()).to.deep.equal(['1.1', '1.2.1']);
          });
        });

        describe('disabledCheckboxVisibility prop', () => {
          const items = [
            { id: '1', children: [{ id: '1.1' }] },
            { id: '2', children: [] },
          ];
          const isItemSelectionDisabled = (item: any) => item.id !== '1.1';

          it('should render a disabled checkbox when the item is not selectable', () => {
            const view = render({
              items,
              checkboxSelection: true,
              defaultExpandedItems: ['1'],
              isItemSelectionDisabled,
              disabledCheckboxVisibility: 'visible',
            });

            expect(view.getItemCheckboxInput('1')).to.have.property('disabled', true);
            expect(view.getItemCheckboxInput('1.1')).to.have.property('disabled', false);
          });

          it('should not select the item when clicking its disabled checkbox', () => {
            const view = render({
              items,
              checkboxSelection: true,
              isItemSelectionDisabled,
              disabledCheckboxVisibility: 'visible',
            });

            fireEvent.click(view.getItemCheckboxInput('1'));
            expect(view.getSelectedTreeItems()).to.deep.equal([]);
            expect(view.getItemRoot('1')).not.to.have.attribute('aria-checked');
          });

          it('should still expand the item when clicking its content', async () => {
            const view = render({
              items,
              checkboxSelection: true,
              isItemSelectionDisabled,
              disabledCheckboxVisibility: 'visible',
            });

            await view.user.click(view.getItemContent('1'));
            expect(view.isItemExpanded('1')).to.equal(true);
            expect(view.getSelectedTreeItems()).to.deep.equal([]);
          });

          it('should show the status of the selected descendants on the disabled checkbox', () => {
            const view = render({
              items,
              checkboxSelection: true,
              multiSelect: true,
              defaultExpandedItems: ['1'],
              defaultSelectedItems: ['1.1'],
              isItemSelectionDisabled,
              disabledCheckboxVisibility: 'visible',
            });

            expect(view.getItemCheckboxInput('1').dataset.indeterminate).to.equal('true');
          });

          it('should support a function to set the visibility for each item', () => {
            const view = render({
              items,
              checkboxSelection: true,
              isItemSelectionDisabled,
              disabledCheckboxVisibility: (item: any) => (item.id === '1' ? 'visible' : 'hidden'),
            });

            expect(view.getItemCheckboxInput('1')).to.have.property('disabled', true);
            expect(view.getItemContent('2').querySelector('input[type="checkbox"]')).to.equal(null);
          });

          it('should update the checkboxes when the prop changes', () => {
            const view = render({
              items,
              checkboxSelection: true,
              isItemSelectionDisabled,
            });

            expect(view.getItemContent('1').querySelector('input[type="checkbox"]')).to.equal(null);
            view.setProps({ disabledCheckboxVisibility: 'visible' });
            expect(view.getItemCheckboxInput('1')).to.have.property('disabled', true);
          });

          it('should not render the checkbox when selection is disabled on the Tree View', () => {
            const view = render({
              items,
              checkboxSelection: true,
              disableSelection: true,
              isItemSelectionDisabled,
              disabledCheckboxVisibility: 'visible',
            });

            expect(view.getItemContent('1').querySelector('input[type="checkbox"]')).to.equal(null);
          });
        });
      },
    );
  },
);
