import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import { DataGrid, DATA_GRID_PROPS_DEFAULT_VALUES } from '@mui/x-data-grid';
import { describe, it, expect, vi, onTestFinished } from 'vitest';

const isJSDOM = /jsdom/.test(window.navigator.userAgent);

describe('<DataGrid />', () => {
  const { render } = createRenderer();

  const baselineProps = {
    autoHeight: isJSDOM,
    rows: [
      {
        id: 0,
        brand: 'Nike',
      },
      {
        id: 1,
        brand: 'Adidas',
      },
      {
        id: 2,
        brand: 'Puma',
      },
    ],
  };

  it('should accept aria & data attributes props using `slotProps`', () => {
    const rootRef = React.createRef<HTMLDivElement>();
    render(
      <div style={{ width: 300, height: 500 }}>
        <DataGrid
          {...baselineProps}
          ref={rootRef}
          columns={[{ field: 'brand' }]}
          slotProps={{
            main: {
              'data-custom-id': 'grid-1',
              'aria-label': 'Grid one',
            },
            root: {
              'data-custom-id': 'root-1',
              'aria-label': 'Root one',
            },
          }}
        />
      </div>,
    );

    expect(document.querySelector('[data-custom-id="root-1"]')).to.equal(rootRef.current);
    expect(document.querySelector('[aria-label="Root one"]')).to.equal(rootRef.current);

    const mainElement = document.querySelector('[role="grid"]');
    expect(document.querySelector('[data-custom-id="grid-1"]')).to.equal(mainElement);
    expect(document.querySelector('[aria-label="Grid one"]')).to.equal(mainElement);
  });

  it('should log an error when unsupported aria attributes are passed as props', () => {
    expect(() => {
      render(
        <div style={{ width: 300, height: 500 }}>
          <DataGrid
            {...baselineProps}
            columns={[{ field: 'brand' }]}
            aria-describedby="grid-description"
          />
        </div>,
      );
    }).toErrorDev('MUI X Data Grid: The `aria-describedby` prop(s) are not forwarded to the DOM.');
    expect(document.querySelector('[aria-describedby="grid-description"]')).to.equal(null);
  });

  it('should forward `data-*` props to the root element without logging an error', () => {
    const rootRef = React.createRef<HTMLDivElement>();
    expect(() => {
      render(
        <div style={{ width: 300, height: 500 }}>
          <DataGrid
            {...baselineProps}
            ref={rootRef}
            columns={[{ field: 'brand' }]}
            data-testid="grid"
            data-sentry-component="MyGrid"
            data-custom-id="prop-1"
            slotProps={{ root: { 'data-custom-id': 'root-1' } }}
          />
        </div>,
      );
    }).not.toErrorDev();

    expect(rootRef.current).to.have.attribute('data-testid', 'grid');
    expect(rootRef.current).to.have.attribute('data-sentry-component', 'MyGrid');
    // `slotProps.root` wins on conflicts
    expect(rootRef.current).to.have.attribute('data-custom-id', 'root-1');
  });

  it('should not log an error for the supported `aria-label` and `aria-labelledby` props', () => {
    expect(() => {
      render(
        <div style={{ width: 300, height: 500 }}>
          <DataGrid
            {...baselineProps}
            columns={[{ field: 'brand' }]}
            aria-label="Brands"
            aria-labelledby="brands-title"
          />
        </div>,
      );
    }).not.toErrorDev();
  });

  it('should not fail when row have IDs match Object prototype keys (constructor, hasOwnProperty, etc)', () => {
    const rows = [
      { id: 'a', col1: 'Hello', col2: 'World' },
      { id: 'constructor', col1: 'DataGridPro', col2: 'is Awesome' },
      { id: 'hasOwnProperty', col1: 'MUI', col2: 'is Amazing' },
    ];

    const columns = [
      { field: 'col1', headerName: 'Column 1', width: 150 },
      { field: 'col2', headerName: 'Column 2', width: 150 },
    ];

    render(
      <div style={{ height: 300, width: '100%' }}>
        <DataGrid rows={rows} columns={columns} />
      </div>,
    );
  });

  it('should not cause unexpected behavior when props are explictly set to undefined', () => {
    const rows = [
      { id: 'a', col1: 'Hello', col2: 'World' },
      { id: 'constructor', col1: 'DataGridPro', col2: 'is Awesome' },
      { id: 'hasOwnProperty', col1: 'MUI', col2: 'is Amazing' },
    ];

    const columns = [
      { field: 'col1', headerName: 'Column 1', width: 150 },
      { field: 'col2', headerName: 'Column 2', width: 150 },
    ];
    expect(() => {
      render(
        <div style={{ height: 300, width: 300 }}>
          <DataGrid
            {...(
              Object.keys(DATA_GRID_PROPS_DEFAULT_VALUES) as Array<
                keyof typeof DATA_GRID_PROPS_DEFAULT_VALUES
              >
            ).reduce((acc, key) => {
              // @ts-expect-error Populate an initially empty object with undefined values for every defaulted prop.
              acc[key] = undefined;
              return acc;
            }, {})}
            rows={rows}
            columns={columns}
          />
        </div>,
      );
    }).not.toErrorDev();
  });

  it('should remove the listeners added to the document element when unmounted', () => {
    const addEventListener = vi.spyOn(document.documentElement, 'addEventListener');
    const removeEventListener = vi.spyOn(document.documentElement, 'removeEventListener');
    onTestFinished(() => {
      addEventListener.mockRestore();
      removeEventListener.mockRestore();
    });
    const getCapture = (options: unknown) =>
      typeof options === 'boolean' ? options : !!(options as EventListenerOptions)?.capture;
    const countCalls = (calls: unknown[][], [type, listener, options]: unknown[]) =>
      calls.filter(
        (call) =>
          call[0] === type && call[1] === listener && getCapture(call[2]) === getCapture(options),
      ).length;
    const getAttachedTypes = () =>
      addEventListener.mock.calls
        .filter(
          (call) =>
            countCalls(addEventListener.mock.calls, call) >
            countCalls(removeEventListener.mock.calls, call),
        )
        .map(([type]) => type);

    const { unmount } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} columns={[{ field: 'brand' }]} />
      </div>,
    );
    expect(getAttachedTypes()).to.include.members(['keydown', 'pointerdown']);

    unmount();
    expect(getAttachedTypes()).to.deep.equal([]);
  });
});
