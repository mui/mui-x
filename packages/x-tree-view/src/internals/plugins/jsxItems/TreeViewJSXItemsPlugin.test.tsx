import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import { SimpleTreeView } from '@mui/x-tree-view/SimpleTreeView';
import type { SimpleTreeViewApiRef } from '@mui/x-tree-view/SimpleTreeView';
import { TreeItem } from '@mui/x-tree-view/TreeItem';
import { describe, it, expect } from 'vitest';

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
  describe.each([true, false])('item removal (strict: %s)', (strict) => {
    const { render } = createRenderer({ strict });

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

    it('should keep an item that is removed and re-added with the same itemId in consecutive commits', async () => {
      const apiRef: SimpleTreeViewApiRef = { current: undefined };

      function App({ items }: { items: string[] }) {
        return (
          <SimpleTreeView apiRef={apiRef}>
            <Items items={items} />
          </SimpleTreeView>
        );
      }

      const { rerender } = render(<App items={['a', 'b', 'c']} />);

      ReactDOM.flushSync(() => {
        rerender(<App items={['a', 'c']} />);
      });
      expect(apiRef.current!.getItem!('b')).to.equal(undefined);
      ReactDOM.flushSync(() => {
        rerender(<App items={['a', 'b', 'c']} />);
      });
      await act(() => Promise.resolve());

      expect(apiRef.current!.getItem!('b')).not.to.equal(undefined);
      expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal(['a', 'b', 'c']);

      pressSpace('b');
      expect(screen.getByTestId('b')).to.have.attribute('aria-selected', 'true');
    });

    it('should remove an item that is not re-added', () => {
      const apiRef: SimpleTreeViewApiRef = { current: undefined };

      function App({ items }: { items: string[] }) {
        return (
          <SimpleTreeView apiRef={apiRef}>
            <Items items={items} />
          </SimpleTreeView>
        );
      }

      const { rerender } = render(<App items={['a', 'b', 'c']} />);
      rerender(<App items={['a', 'c']} />);

      expect(screen.queryByTestId('b')).to.equal(null);
      expect(apiRef.current!.getItem!('b')).to.equal(undefined);
      expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal(['a', 'c']);
    });

    it('should move focus to the next item when the focused item is replaced by a new element with the same itemId', async () => {
      function App({ version }: { version: string }) {
        return (
          <SimpleTreeView>
            <TreeItem itemId="a" label="a" data-testid="a" />
            <TreeItem key={version} itemId="b" label="b" data-testid={`b-${version}`} />
            <TreeItem itemId="c" label="c" data-testid="c" />
          </SimpleTreeView>
        );
      }

      const { rerender } = render(<App version="1" />);
      act(() => {
        screen.getByTestId('b-1').focus();
      });
      rerender(<App version="2" />);

      expect(document.activeElement).to.equal(screen.getByTestId('c'));
      await act(() => Promise.resolve());
      expect(document.activeElement).to.equal(screen.getByTestId('c'));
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
  });

  describe('removing several items', () => {
    const { render } = createRenderer();

    it('should drop the removed items and keep the remaining ones usable', () => {
      const apiRef: SimpleTreeViewApiRef = { current: undefined };

      function App({ count }: { count: number }) {
        return (
          <SimpleTreeView apiRef={apiRef}>
            <Items items={Array.from({ length: count }, (_, index) => `item-${index}`)} />
          </SimpleTreeView>
        );
      }

      const { rerender } = render(<App count={20} />);
      rerender(<App count={5} />);

      expect(apiRef.current!.getItem!('item-5')).to.equal(undefined);
      expect(apiRef.current!.getItem!('item-19')).to.equal(undefined);
      expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal([
        'item-0',
        'item-1',
        'item-2',
        'item-3',
        'item-4',
      ]);

      pressSpace('item-4');
      expect(screen.getByTestId('item-4')).to.have.attribute('aria-selected', 'true');
    });

    it('should drop every item when all of them are removed', () => {
      const apiRef: SimpleTreeViewApiRef = { current: undefined };

      function App({ count }: { count: number }) {
        return (
          <SimpleTreeView apiRef={apiRef}>
            <Items items={Array.from({ length: count }, (_, index) => `item-${index}`)} />
          </SimpleTreeView>
        );
      }

      const { rerender } = render(<App count={20} />);
      rerender(<App count={0} />);

      expect(screen.queryAllByRole('treeitem')).to.have.length(0);
      expect(apiRef.current!.getItem!('item-0')).to.equal(undefined);
      expect(apiRef.current!.getItem!('item-19')).to.equal(undefined);
      expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal([]);

      rerender(<App count={3} />);
      expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal([
        'item-0',
        'item-1',
        'item-2',
      ]);
    });

    it('should move focus to the next remaining item when the focused item and its next sibling are removed', () => {
      function App({ items }: { items: string[] }) {
        return (
          <SimpleTreeView>
            <Items items={items} />
          </SimpleTreeView>
        );
      }

      const { rerender } = render(<App items={['a', 'b', 'c', 'd']} />);
      act(() => {
        screen.getByTestId('b').focus();
      });
      rerender(<App items={['a', 'd']} />);

      expect(document.activeElement).to.equal(screen.getByTestId('d'));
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

    it('should keep the remaining items and their children order after removing the last child of several parents in consecutive commits', async () => {
      const apiRef: SimpleTreeViewApiRef = { current: undefined };
      const parents = ['p0', 'p1', 'p2', 'p3'];

      function App({ removed }: { removed: number }) {
        return (
          <SimpleTreeView apiRef={apiRef} defaultExpandedItems={parents}>
            {parents.map((parentId, index) => (
              <TreeItem
                key={parentId}
                itemId={parentId}
                label={parentId}
                disabled={index === parents.length - 1 && removed % 2 === 1}
              >
                {index >= removed && (
                  <TreeItem itemId={`${parentId}-child`} label={`${parentId}-child`} />
                )}
              </TreeItem>
            ))}
          </SimpleTreeView>
        );
      }

      const { rerender } = render(<App removed={0} />);
      for (let removed = 1; removed < parents.length; removed += 1) {
        ReactDOM.flushSync(() => {
          rerender(<App removed={removed} />);
        });
      }
      await act(() => Promise.resolve());

      expect(apiRef.current!.getItem!('p0-child')).to.equal(undefined);
      expect(apiRef.current!.getItem!('p2-child')).to.equal(undefined);
      expect(apiRef.current!.getItem!('p3-child')).not.to.equal(undefined);
      expect(apiRef.current!.getItemOrderedChildrenIds!(null)).to.deep.equal(parents);
      expect(apiRef.current!.getItemOrderedChildrenIds!('p0')).to.deep.equal([]);
      expect(apiRef.current!.getItemOrderedChildrenIds!('p3')).to.deep.equal(['p3-child']);
      expect(screen.getByText('p3').closest('[role="treeitem"]')).to.have.attribute(
        'aria-disabled',
        'true',
      );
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
});
