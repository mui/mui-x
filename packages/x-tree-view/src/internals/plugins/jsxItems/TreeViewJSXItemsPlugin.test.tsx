import * as React from 'react';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { SimpleTreeView } from '@mui/x-tree-view/SimpleTreeView';
import type { SimpleTreeViewApiRef } from '@mui/x-tree-view/SimpleTreeView';
import { TreeItem } from '@mui/x-tree-view/TreeItem';
import { describe, it, expect, vi } from 'vitest';
import { useTreeViewContext } from '../../TreeViewProvider';

function Items({ items }: { items: string[] }) {
  return items.map((itemId) => (
    <TreeItem key={itemId} itemId={itemId} label={itemId} data-testid={itemId} />
  ));
}

describe('TreeViewJSXItemsPlugin', () => {
  const { render } = createRenderer();

  it('should batch the store notifications when several items are removed in the same commit', async () => {
    let notifications = 0;

    function NotificationCounter() {
      const { store } = useTreeViewContext();
      React.useEffect(
        () =>
          store.subscribe(() => {
            notifications += 1;
          }),
        [store],
      );
      return null;
    }

    function App({ count }: { count: number }) {
      return (
        <SimpleTreeView>
          <NotificationCounter />
          <Items items={Array.from({ length: count }, (_, index) => `item-${index}`)} />
        </SimpleTreeView>
      );
    }

    const { rerender } = render(<App count={20} />);
    await act(() => Promise.resolve());
    notifications = 0;
    rerender(<App count={5} />);
    await act(() => Promise.resolve());

    expect(notifications).to.be.within(1, 2);
  });

  it('should remove the item and move focus before passive effects run when a child-local update removes the focused item', () => {
    const apiRef: SimpleTreeViewApiRef = { current: undefined };
    const setShowRef = { current: (_show: boolean) => {} };
    const duringPassiveEffect: { item?: unknown; focused?: Element | null } = {};

    function Middle() {
      const [show, setShow] = React.useState(true);
      React.useEffect(() => {
        setShowRef.current = setShow;
      }, []);
      React.useEffect(() => {
        if (!show) {
          duringPassiveEffect.item = apiRef.current!.getItem!('b');
          duringPassiveEffect.focused = document.activeElement;
        }
      });
      return show ? <TreeItem itemId="b" label="b" data-testid="b" /> : null;
    }

    render(
      <SimpleTreeView apiRef={apiRef}>
        <TreeItem itemId="a" label="a" data-testid="a" />
        <Middle />
        <TreeItem itemId="c" label="c" data-testid="c" />
      </SimpleTreeView>,
    );

    act(() => {
      screen.getByTestId('b').focus();
    });
    act(() => {
      setShowRef.current(false);
    });

    expect(duringPassiveEffect).to.deep.equal({
      item: undefined,
      focused: screen.getByTestId('c'),
    });
  });

  it('should focus the default focusable item when the tree is focused between two removals', async () => {
    const onItemFocus = vi.fn();
    const treeRef = React.createRef<HTMLUListElement>();
    const setItemsRef = { current: (_items: string[]) => {} };

    function Children() {
      const [items, setItems] = React.useState(['a', 'b', 'c', 'd']);
      React.useEffect(() => {
        setItemsRef.current = setItems;
      }, []);
      React.useLayoutEffect(() => {
        if (items.length === 3) {
          setItems(['c', 'd']);
        } else if (items.length === 2) {
          treeRef.current!.focus();
        }
      }, [items]);
      return <Items items={items} />;
    }

    render(
      <SimpleTreeView
        ref={treeRef}
        tabIndex={-1}
        multiSelect
        defaultSelectedItems={['b', 'd']}
        onItemFocus={onItemFocus}
      >
        <Children />
      </SimpleTreeView>,
    );

    act(() => {
      setItemsRef.current(['b', 'c', 'd']);
    });
    await act(() => Promise.resolve());

    expect(document.activeElement).to.equal(screen.getByTestId('d'));
    expect(onItemFocus.mock.calls.map((call) => call[1])).not.to.include('b');
  });

  it('should not move focus back into the tree when the focused item is replaced and focus moved outside the tree', async () => {
    function App({ first }: { first: string }) {
      const inputRef = React.useRef<HTMLInputElement>(null);
      React.useLayoutEffect(() => {
        if (first === 'b') {
          inputRef.current!.focus();
        }
      });
      return (
        <div>
          <input ref={inputRef} data-testid="input" />
          <SimpleTreeView disabledItemsFocusable>
            <TreeItem key={first} itemId={first} label={first} data-testid={first} />
          </SimpleTreeView>
        </div>
      );
    }

    const { rerender } = render(<App first="a" />);
    act(() => {
      screen.getByTestId('a').focus();
    });
    rerender(<App first="b" />);
    await act(() => Promise.resolve());

    expect(document.activeElement).to.equal(screen.getByTestId('input'));
  });
});
