import * as React from 'react';
import { DataGrid, gridClasses } from '@mui/x-data-grid';
import type { GridApi } from '@mui/x-data-grid';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

const columns = [{ field: 'name' }];
const secondPageRows = [
  { id: 3, name: 'Third order' },
  { id: 4, name: 'Fourth order' },
];
const pageSizeOptions = [2];

describe('<DataGrid /> - Print export', () => {
  const { render } = createRenderer();

  it('prints the loaded rows on a server-paginated page without requesting a different page', async () => {
    const apiRef = React.createRef<GridApi>();
    const onPaginationModelChange = vi.fn();
    const printedValues: string[] = [];
    const removeChild = document.body.removeChild.bind(document.body);
    const removeChildSpy = vi.spyOn(document.body, 'removeChild').mockImplementation((child) => {
      if (child instanceof HTMLIFrameElement && child.title === 'Orders') {
        printedValues.push(
          ...Array.from(
            child.contentDocument!.querySelectorAll<HTMLElement>(
              `.${gridClasses.cell}[data-field="name"]`,
            ),
            (cell) => cell.textContent ?? '',
          ),
        );
      }
      return removeChild(child);
    });
    onTestFinished(() => removeChildSpy.mockRestore());

    function Test() {
      const [paginationModel, setPaginationModel] = React.useState({ page: 1, pageSize: 2 });
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            apiRef={apiRef}
            rows={paginationModel.page === 1 ? secondPageRows : []}
            columns={columns}
            paginationMode="server"
            paginationModel={paginationModel}
            onPaginationModelChange={(model) => {
              onPaginationModelChange(model);
              setPaginationModel(model);
            }}
            rowCount={4}
            pageSizeOptions={pageSizeOptions}
          />
        </div>
      );
    }

    render(<Test />);
    expect(screen.getByText('Third order')).not.to.equal(null);

    let printPromise!: Promise<void>;
    act(() => {
      printPromise = apiRef.current!.exportDataAsPrint({ copyStyles: false, fileName: 'Orders' });
    });
    await act(() => printPromise);

    expect(printedValues).to.deep.equal(['Third order', 'Fourth order']);
    expect(onPaginationModelChange).not.toHaveBeenCalled();
    expect(screen.getByText('Third order')).not.to.equal(null);
  });
});
