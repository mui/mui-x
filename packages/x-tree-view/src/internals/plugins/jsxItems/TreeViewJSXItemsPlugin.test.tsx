import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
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

function pressSpace(testId: string) {
  act(() => {
    screen.getByTestId(testId).focus();
  });
  fireEvent.keyDown(screen.getByTestId(testId), { key: ' ' });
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

  it('should not expose an item removed by a child-local update to passive effects', () => {
    const apiRef: SimpleTreeViewApiRef = { current: undefined };
    const setShowRef = { current: (_show: boolean) => {} };
    let itemDuringPassiveEffect: unknown = 'not observed';

    function Middle() {
      const [show, setShow] = React.useState(true);
      React.useEffect(() => {
        setShowRef.current = setShow;
      }, []);
      React.useEffect(() => {
        if (!show) {
          itemDuringPassiveEffect = apiRef.current!.getItem!('b');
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
      setShowRef.current(false);
    });

    expect(itemDuringPassiveEffect).to.equal(undefined);
    expect(apiRef.current!.getItem!('b')).to.equal(undefined);
  });

  it('should keep an item that is removed and re-added with the same itemId in the same commit', async () => {
    const apiRef: SimpleTreeViewApiRef = { current: undefined };

    function App({ swapped }: { swapped: boolean }) {
      return (
        <SimpleTreeView apiRef={apiRef}>
          <TreeItem itemId="a" label="a" data-testid="a" />
          <TreeItem
            key={swapped ? 'next' : 'prev'}
            itemId="b"
            label={swapped ? 'b2' : 'b1'}
            data-testid="b"
          />
          <TreeItem itemId="c" label="c" data-testid="c" />
        </SimpleTreeView>
      );
    }

    const { rerender } = render(<App swapped={false} />);
    rerender(<App swapped />);
    await act(() => Promise.resolve());

    expect(screen.getByTestId('b')).to.have.text('b2');
    expect(apiRef.current!.getItem!('b')).not.to.equal(undefined);
    expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal(['a', 'b', 'c']);

    pressSpace('b');
    expect(screen.getByTestId('b')).to.have.attribute('aria-selected', 'true');
  });

  it('should restore an item that suspends after it mounted once it resolves', async () => {
    let resolvePromise: () => void = () => {};
    let isPending = true;
    const promise = new Promise<void>((resolve) => {
      resolvePromise = () => {
        isPending = false;
        resolve();
      };
    });
    const apiRef: SimpleTreeViewApiRef = { current: undefined };
    const suspendRef = { current: () => {} };

    function Child() {
      const [shouldSuspend, setShouldSuspend] = React.useState(false);
      React.useEffect(() => {
        suspendRef.current = () => setShouldSuspend(true);
      }, []);

      if (shouldSuspend && isPending) {
        throw promise;
      }

      return <TreeItem itemId="child" label="child" data-testid="child" />;
    }

    render(
      <SimpleTreeView apiRef={apiRef}>
        <TreeItem itemId="before" label="before" data-testid="before" />
        <React.Suspense fallback={<span>loading</span>}>
          <Child />
        </React.Suspense>
        <TreeItem itemId="after" label="after" data-testid="after" />
      </SimpleTreeView>,
    );

    act(() => {
      suspendRef.current();
    });
    expect(screen.queryByText('loading')).not.to.equal(null);
    expect(apiRef.current!.getItem!('child')).to.equal(undefined);

    await act(async () => {
      resolvePromise();
      await promise;
    });

    expect(screen.getByTestId('child')).not.to.equal(null);
    expect(apiRef.current!.getItem!('child')).not.to.equal(undefined);
    expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal([
      'before',
      'child',
      'after',
    ]);

    act(() => {
      screen.getByTestId('before').focus();
    });
    fireEvent.keyDown(screen.getByTestId('before'), { key: 'ArrowDown' });
    expect(document.activeElement).to.equal(screen.getByTestId('child'));
  });

  it('should move focus to the next item before passive effects run when a child-local update removes the focused item', () => {
    const setShowRef = { current: (_show: boolean) => {} };
    let focusedDuringPassiveEffect: Element | null = null;

    function Middle() {
      const [show, setShow] = React.useState(true);
      React.useEffect(() => {
        setShowRef.current = setShow;
      }, []);
      React.useEffect(() => {
        if (!show) {
          focusedDuringPassiveEffect = document.activeElement;
        }
      });
      return show ? <TreeItem itemId="b" label="b" data-testid="b" /> : null;
    }

    render(
      <SimpleTreeView>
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

    expect(focusedDuringPassiveEffect).to.equal(screen.getByTestId('c'));
    expect(document.activeElement).to.equal(screen.getByTestId('c'));
  });

  it('should restore focus when the focused item is removed in a commit right after another removal', async () => {
    function App({ items }: { items: string[] }) {
      return (
        <SimpleTreeView>
          <Items items={items} />
        </SimpleTreeView>
      );
    }

    const { rerender } = render(<App items={['a', 'b', 'c', 'd']} />);
    act(() => {
      screen.getByTestId('c').focus();
    });
    ReactDOM.flushSync(() => {
      rerender(<App items={['a', 'c', 'd']} />);
    });
    ReactDOM.flushSync(() => {
      rerender(<App items={['a', 'd']} />);
    });

    expect(document.activeElement).to.equal(screen.getByTestId('d'));
    await act(() => Promise.resolve());
    expect(document.activeElement).to.equal(screen.getByTestId('d'));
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
});
