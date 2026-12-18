import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { useGridApiMethod, useGridLogger, useGridEventPriority } from '@mui/x-data-grid';
import type { GridExportDisplayOptions } from '@mui/x-data-grid';
import {
  useGridRegisterPipeProcessor,
  exportAs,
  getColumnsToExport,
  defaultGetRowsToExport,
} from '@mui/x-data-grid/internals';
import type { GridPipeProcessor } from '@mui/x-data-grid/internals';
import type { GridPrivateApiPremium } from '../../../models/gridApiPremium';
import type { DataGridPremiumProps } from '../../../models/dataGridPremiumProps';
import type {
  GridExcelExportApi,
  GridExportExtension,
  GridExcelExportOptions,
} from './gridExcelExportInterface';
import {
  buildExcel,
  getDataForValueOptionsSheet,
  serializeColumns,
  serializeRowUnsafe,
} from './serializer/excelSerializer';
import type {
  ExcelExportConditionalFormattingEvent,
  ExcelExportFirstDataRowEvent,
  ExcelExportInitEvent,
} from './serializer/excelSerializer';
import { GridExcelExportMenuItem } from '../../../components';
import type { SerializedRow } from './serializer/utils';
import { getConditionalFormattingExcelExport } from '../conditionalFormatting/gridConditionalFormattingUtils';

/**
 * @requires useGridColumns (state)
 * @requires useGridFilter (state)
 * @requires useGridSorting (state)
 * @requires useGridSelection (state)
 * @requires useGridParamsApi (method)
 */
export const useGridExcelExport = (
  apiRef: RefObject<GridPrivateApiPremium>,
  props: DataGridPremiumProps,
): void => {
  const logger = useGridLogger(apiRef, 'useGridExcelExport');

  const getDataAsExcel = React.useCallback<GridExcelExportApi['getDataAsExcel']>(
    (options = {}) => {
      logger.debug(`Get data as excel`);

      const getRowsToExport = options.getRowsToExport ?? defaultGetRowsToExport;
      const exportedRowIds = getRowsToExport({ apiRef });

      const exportedColumns = getColumnsToExport({ apiRef, options });

      return buildExcel(
        {
          columns: exportedColumns,
          rowIds: exportedRowIds,
          includeHeaders: options.includeHeaders ?? true,
          includeColumnGroupsHeaders: options.includeColumnGroupsHeaders ?? true,
          valueOptionsSheetName: options?.valueOptionsSheetName || 'Options',
          columnsStyles: options?.columnsStyles,
          exceljsPreProcess: options?.exceljsPreProcess,
          exceljsPostProcess: options?.exceljsPostProcess,
          escapeFormulas: options.escapeFormulas ?? true,
        },
        apiRef,
      );
    },
    [logger, apiRef],
  );

  const exportDataAsExcel = React.useCallback<GridExcelExportApi['exportDataAsExcel']>(
    async (options = {}) => {
      const {
        worker: workerFn,
        exceljsPostProcess,
        exceljsPreProcess,
        columnsStyles,
        includeHeaders,
        getRowsToExport = defaultGetRowsToExport,
        valueOptionsSheetName = 'Options',
        ...cloneableOptions
      } = options;

      const sendExcelToUser = (buffer: any) => {
        const blob = new Blob([buffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        exportAs<GridExportExtension>(blob, 'xlsx', options?.fileName);
      };

      if (!workerFn) {
        apiRef.current.publishEvent('excelExportStateChange', 'pending');

        const workbook = await getDataAsExcel(options);
        if (workbook === null) {
          return;
        }

        const content = await workbook.xlsx.writeBuffer();
        apiRef.current.publishEvent('excelExportStateChange', 'finished');
        sendExcelToUser(content);
        return;
      }

      if (process.env.NODE_ENV !== 'production') {
        if (exceljsPostProcess) {
          console.warn(
            [
              `MUI X: The exceljsPostProcess option is not supported when a web worker is used.`,
              'As alternative, pass the callback to the same option in setupExcelExportWebWorker.',
            ].join('\n'),
          );
        }
        if (exceljsPreProcess) {
          console.warn(
            [
              `MUI X: The exceljsPreProcess option is not supported when a web worker is used.`,
              'As alternative, pass the callback to the same option in setupExcelExportWebWorker.',
            ].join('\n'),
          );
        }
      }

      const worker = workerFn();

      apiRef.current.publishEvent('excelExportStateChange', 'pending');

      const exportedRowIds = getRowsToExport({ apiRef });
      const exportedColumns = getColumnsToExport({ apiRef, options });
      const valueOptionsData = await getDataForValueOptionsSheet(
        exportedColumns,
        valueOptionsSheetName,
        apiRef.current,
      );

      const serializedColumns = serializeColumns(exportedColumns, options.columnsStyles || {});

      // Mirror the worker's own header logic so the formula A1 row numbers line
      // up with the sheet it builds: the worker always writes the column-header
      // row (`includeHeaders` is not forwarded and defaults to `true` there) and
      // writes group headers only when `includeColumnGroupsHeaders` is truthy.
      const formulaExport =
        (options.escapeFormulas ?? true)
          ? null
          : (apiRef.current.createFormulaExcelExportLayout?.(exportedColumns, exportedRowIds, {
              includeHeaders: true,
              includeColumnGroupsHeaders: Boolean(options.includeColumnGroupsHeaders),
            }) ?? null);

      apiRef.current.resetColSpan();
      const serializedRows: SerializedRow[] = [];
      for (let i = 0; i < exportedRowIds.length; i += 1) {
        const id = exportedRowIds[i];
        const serializedRow = serializeRowUnsafe(
          id,
          exportedColumns,
          apiRef,
          valueOptionsData,
          { escapeFormulas: options.escapeFormulas ?? true },
          formulaExport,
        );
        serializedRows.push(serializedRow);
      }
      apiRef.current.resetColSpan();

      const columnGroupPaths = exportedColumns.reduce<Record<string, string[]>>((acc, column) => {
        acc[column.field] = apiRef.current.getColumnGroupPath(column.field);
        return acc;
      }, {});

      const getConditionalFormatting = getConditionalFormattingExcelExport(
        apiRef,
        exportedColumns,
        exportedRowIds,
      );

      worker.onmessage = async (event) => {
        // The worker's `exceljsPreProcess` can add rows: it tells where the data starts.
        const data: ExcelExportFirstDataRowEvent | undefined = event.data;
        if (data?.namespace === 'mui-x-data-grid-export' && data.type === 'firstDataRow') {
          const message: ExcelExportConditionalFormattingEvent = {
            namespace: 'mui-x-data-grid-export',
            type: 'conditionalFormatting',
            conditionalFormatting: [],
          };
          try {
            message.conditionalFormatting = getConditionalFormatting(data.firstDataRowNumber);
          } finally {
            // The worker waits for an answer: the export finishes, without formats, on error.
            worker.postMessage(message);
          }
          return;
        }
        sendExcelToUser(event.data);
        apiRef.current.publishEvent('excelExportStateChange', 'finished');
        worker.terminate();
      };

      const message: ExcelExportInitEvent = {
        // workers share the pub-sub channel namespace. Use this property to filter out messages.
        namespace: 'mui-x-data-grid-export',
        type: 'init',
        serializedColumns,
        serializedRows,
        valueOptionsData,
        columnGroupPaths,
        columnGroupDetails: apiRef.current.getAllGroupDetails(),
        options: cloneableOptions,
        valueOptionsSheetName,
      };

      worker.postMessage(message);
    },
    [apiRef, getDataAsExcel],
  );

  const excelExportApi: GridExcelExportApi = {
    getDataAsExcel,
    exportDataAsExcel,
  };

  useGridApiMethod(apiRef, excelExportApi, 'public');

  /**
   * PRE-PROCESSING
   */
  const addExportMenuButtons = React.useCallback<GridPipeProcessor<'exportMenu'>>(
    (
      initialValue,
      options: { excelOptions: GridExcelExportOptions & GridExportDisplayOptions },
    ) => {
      if (options.excelOptions?.disableToolbarButton) {
        return initialValue;
      }
      return [
        ...initialValue,
        {
          component: <GridExcelExportMenuItem options={options.excelOptions} />,
          componentName: 'excelExport',
        },
      ];
    },
    [],
  );

  useGridRegisterPipeProcessor(apiRef, 'exportMenu', addExportMenuButtons);

  useGridEventPriority(apiRef, 'excelExportStateChange', props.onExcelExportStateChange);
};
