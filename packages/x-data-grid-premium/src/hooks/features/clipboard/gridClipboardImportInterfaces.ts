/**
 * The clipboard paste API interface that is available in the grid [[apiRef]].
 */
export interface GridClipboardImportApi {
  /**
   * Pastes the given text into the grid, the same way as the paste keyboard shortcut does with the text of the clipboard.
   * The paste targets the selected cells, the selected rows, or starts from the focused cell.
   * It does nothing if the `disableClipboardPaste` prop is `true`, or if the focused cell is in edit mode.
   * @param {string} text The text to paste, with the same format as the text that the grid copies to the clipboard.
   * @returns {Promise<void>} A promise that resolves when the paste is done.
   */
  pasteText: (text: string) => Promise<void>;
}
