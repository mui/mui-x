import type * as Excel from '@mui/x-internal-exceljs-fork';
import type { GridExcelExportOptions } from '../gridExcelExportInterface';
import {
  addColumnGroupingHeaders,
  addSerializedRowToWorksheet,
  createValueOptionsSheetIfNeeded,
  getExcelJs,
} from './utils';
import type {
  ExcelExportConditionalFormattingEvent,
  ExcelExportFirstDataRowEvent,
  ExcelExportInitEvent,
} from './utils';

export function setupExcelExportWebWorker(
  workerOptions: Pick<GridExcelExportOptions, 'exceljsPostProcess' | 'exceljsPreProcess'> = {},
) {
  let resolveConditionalFormatting:
    ((options: Excel.ConditionalFormattingOptions[]) => void) | undefined;

  globalThis.addEventListener(
    'message',
    async (event: MessageEvent<ExcelExportInitEvent | ExcelExportConditionalFormattingEvent>) => {
      // workers share the pub-sub channel namespace. Use this property to filter out messages.
      if (event.data.namespace !== 'mui-x-data-grid-export') {
        return;
      }
      if (event.data.type === 'conditionalFormatting') {
        resolveConditionalFormatting?.(event.data.conditionalFormatting);
        return;
      }
      if (event.data.type !== 'init') {
        return;
      }

      const {
        serializedColumns,
        serializedRows,
        options,
        valueOptionsSheetName,
        valueOptionsData,
        columnGroupDetails,
        columnGroupPaths,
      } = event.data;

      const { exceljsPostProcess, exceljsPreProcess } = workerOptions;

      const excelJS = await getExcelJs();
      const workbook: Excel.Workbook = new excelJS.Workbook();
      const worksheet = workbook.addWorksheet('Sheet1');

      worksheet.columns = serializedColumns;

      if (exceljsPreProcess) {
        await exceljsPreProcess({ workbook, worksheet });
      }

      if (options.includeColumnGroupsHeaders) {
        addColumnGroupingHeaders(
          worksheet,
          serializedColumns,
          columnGroupPaths,
          columnGroupDetails,
        );
      }

      const includeHeaders = options.includeHeaders ?? true;
      if (includeHeaders) {
        worksheet.addRow(serializedColumns.map((column) => column.headerText));
      }

      // The grid computes the conditional formats once it knows where the data starts.
      const conditionalFormatting = new Promise<Excel.ConditionalFormattingOptions[]>((resolve) => {
        resolveConditionalFormatting = resolve;
      });
      const firstDataRowEvent: ExcelExportFirstDataRowEvent = {
        namespace: 'mui-x-data-grid-export',
        type: 'firstDataRow',
        firstDataRowNumber: worksheet.rowCount + 1,
      };
      postMessage(firstDataRowEvent);

      createValueOptionsSheetIfNeeded(valueOptionsData, valueOptionsSheetName, workbook);

      serializedRows.forEach((serializedRow) => {
        addSerializedRowToWorksheet(serializedRow, worksheet);
      });

      (await conditionalFormatting).forEach((formatting) =>
        worksheet.addConditionalFormatting(formatting),
      );

      if (exceljsPostProcess) {
        await exceljsPostProcess({ workbook, worksheet });
      }

      postMessage(await workbook.xlsx.writeBuffer());
    },
  );
}
