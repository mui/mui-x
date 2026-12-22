import * as React from 'react';
import useLazyRef from '@mui/utils/useLazyRef';
import { act, createRenderer } from '@mui/internal-test-utils';
import { useVirtualizer, LayoutList } from '@mui/x-virtualizer';
import type { Virtualizer } from '@mui/x-virtualizer';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';

const ROW_HEIGHT = 40;

const rows = Array.from({ length: 100 }, (_, index) => ({ id: index, model: {} }));

function List(props: {
  apiRef: React.RefObject<Virtualizer | null>;
  getRowHeight?: () => number;
  style?: React.CSSProperties;
}) {
  const refs = {
    container: React.useRef<HTMLDivElement>(null),
    scroller: React.useRef<HTMLDivElement>(null),
  };
  const layout = useLazyRef(() => new LayoutList(refs)).current;
  const virtualizer = useVirtualizer({
    layout,
    dimensions: {
      rowHeight: ROW_HEIGHT,
    },
    virtualization: {},

    rows,
    range: { firstRowIndex: 0, lastRowIndex: rows.length },
    rowCount: rows.length,
    getRowHeight: props.getRowHeight,

    renderRow: (params) => <div key={params.id} style={{ height: ROW_HEIGHT }} />,
  });

  React.useEffect(() => {
    props.apiRef.current = virtualizer;
  }, [props.apiRef, virtualizer]);

  const containerProps = virtualizer.store.use(LayoutList.selectors.containerProps);
  const contentProps = virtualizer.store.use(LayoutList.selectors.contentProps);
  const positionerProps = virtualizer.store.use(LayoutList.selectors.positionerProps);

  return (
    <div
      {...containerProps}
      style={{ ...containerProps.style, height: 400, overflowY: 'auto', ...props.style }}
    >
      <div {...contentProps} />
      <div {...positionerProps} />
      {virtualizer.api.getters.getRows()}
    </div>
  );
}

describe('rowsMeta', () => {
  const { render } = createRenderer();

  it('positions rows without per-row heights at multiples of the row height', () => {
    const apiRef = React.createRef<Virtualizer | null>();
    render(<List apiRef={apiRef} />);

    const { state } = apiRef.current!.store;
    expect(state.rowsMeta.positions).to.deep.equal(rows.map((_, index) => index * ROW_HEIGHT));
    expect(state.rowsMeta.currentPageTotalHeight).to.equal(rows.length * ROW_HEIGHT);
    // The rows all have the base height, so none of them needs a height entry.
    expect(state.rowHeights.size).to.equal(0);
  });

  it('gives every row the base height once the per-row heights are gone', () => {
    const apiRef = React.createRef<Virtualizer | null>();
    const lastRowId = rows[rows.length - 1].id;
    const { setProps } = render(<List apiRef={apiRef} getRowHeight={() => 2 * ROW_HEIGHT} />);
    expect(apiRef.current!.store.state.rowsMeta.positions[1]).to.equal(2 * ROW_HEIGHT);
    expect(apiRef.current!.api.rowsMeta.getRowHeight(lastRowId)).to.equal(2 * ROW_HEIGHT);

    setProps({ getRowHeight: undefined });

    expect(apiRef.current!.store.state.rowsMeta.positions).to.deep.equal(
      rows.map((_, index) => index * ROW_HEIGHT),
    );
    expect(apiRef.current!.api.rowsMeta.getRowHeight(lastRowId)).to.equal(ROW_HEIGHT);
  });
});

// jsdom has no layout, so every size is 0 there.
describe.skipIf(isJSDOM)('rootSize', () => {
  const { render } = createRenderer();

  const style: React.CSSProperties = {
    boxSizing: 'border-box',
    width: 300,
    height: 400,
    border: '5px solid black',
    padding: 10,
    overflow: 'hidden',
  };
  const contentBox = { width: 270, height: 370 };

  it('excludes the border and the padding of the root on mount', () => {
    const apiRef = React.createRef<Virtualizer | null>();
    render(<List apiRef={apiRef} style={style} />);

    expect(apiRef.current!.store.state.dimensions.root).to.deep.equal(contentBox);
  });

  it('excludes them when a scrollbar change measures the root again', async () => {
    const apiRef = React.createRef<Virtualizer | null>();
    const { setProps } = render(<List apiRef={apiRef} style={style} getRowHeight={() => 1} />);
    expect(apiRef.current!.store.state.dimensions.hasScrollY).to.equal(false);

    setProps({ getRowHeight: undefined });
    expect(apiRef.current!.store.state.dimensions.hasScrollY).to.equal(true);
    await act(async () => {
      // The root is measured again in the next animation frame.
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
    });

    expect(apiRef.current!.store.state.dimensions.root).to.deep.equal(contentBox);
  });
});
