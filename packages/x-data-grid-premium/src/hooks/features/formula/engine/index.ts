/**
 * Pure formula engine: tokenize, parse, serialize, extract dependencies,
 * evaluate, and order recomputation. No React, no grid imports — files in
 * this folder may only import from this folder.
 *
 * The engine surface is internal to the package; it is deliberately not
 * re-exported from the public barrel.
 */
export type {
  FormulaCellKey,
  FormulaCellRef,
  FormulaPositionContext,
  FormulaRangeValue,
  FormulaResult,
  FormulaRowId,
  FormulaScalar,
  FormulaSourceSpan,
  FormulaValidationIssue,
  FormulaValidationResult,
} from './formulaTypes';
export {
  createFormulaCellKey,
  getFormulaCellKey,
  parseFormulaCellKey,
  isFormulaSource,
  isEscapedFormulaSource,
  unescapeLiteralSource,
  getFormulaExpression,
  isFormulaRangeValue,
} from './formulaTypes';

export type { FormulaErrorCode, FormulaErrorValue } from './formulaErrors';
export { FORMULA_ERROR_CODES, createFormulaError, isFormulaErrorValue } from './formulaErrors';

export type {
  FormulaAstNode,
  FormulaBinaryExpressionNode,
  FormulaBinaryOperator,
  FormulaBooleanLiteralNode,
  FormulaCellRefNode,
  FormulaColumnSelector,
  FormulaColumnValuesNode,
  FormulaFieldRefNode,
  FormulaFunctionCallNode,
  FormulaNumberLiteralNode,
  FormulaRangeAxis,
  FormulaRangeRefNode,
  FormulaRowSelector,
  FormulaStringLiteralNode,
  FormulaUnaryExpressionNode,
} from './formulaAst';
export { FORMULA_RESERVED_NAMES } from './formulaAst';

export {
  toFormulaNumber,
  toFormulaText,
  toFormulaBoolean,
  isEmptyFormulaValue,
  compareFormulaScalars,
} from './formulaValues';

export type {
  FormulaToken,
  FormulaTokenType,
  FormulaTokenizeError,
  FormulaTokenizeResult,
  TokenizeFormulaOptions,
} from './formulaTokenizer';
export { tokenizeFormula } from './formulaTokenizer';

export type { FormulaParseError, FormulaParseResult, FormulaParser } from './formulaParser';
export { parseFormula, createFormulaParser } from './formulaParser';

export { FORMULA_ARGUMENT_SEPARATOR, serializeFormulaAst } from './formulaSerializer';

export { offsetFormulaReferences } from './formulaOffset';

export type {
  ExcelFormulaErrorCode,
  FormulaExcelSerializeContext,
  FormulaExcelSerializeResult,
} from './formulaExcel';
export { serializeFormulaAstToExcel, mapFormulaErrorCodeToExcel } from './formulaExcel';

export type {
  FormulaBoundDependencies,
  FormulaColumnIntervalDependency,
  FormulaRangeAnchor,
  FormulaRangeRectangle,
  FormulaStaticDependencies,
  FormulaWholeColumnDependency,
} from './formulaDependencies';
export {
  extractFormulaDependencies,
  bindFormulaDependencies,
  getFormulaRangeAnchor,
  resolveFormulaRangeRectangle,
} from './formulaDependencies';

export type { FormulaRawReference, FormulaReferenceNode } from './formulaReferences';
export {
  buildFormulaReferences,
  collectCanonicalReferences,
  scanA1References,
} from './formulaReferences';

export type {
  FormulaFunctionArg,
  FormulaFunctionCoercionHelpers,
  FormulaFunctionContext,
  FormulaFunctionDefinition,
  FormulaFunctionEagerArg,
  FormulaFunctionRegistry,
} from './formulaFunctions';
export { FORMULA_BUILT_IN_FUNCTIONS, createFormulaFunctionRegistry } from './formulaFunctions';

export type { FormulaEvaluationContext } from './formulaEvaluator';
export { evaluateFormula } from './formulaEvaluator';

export type { ValidateFormulaExpressionOptions } from './formulaValidation';
export { collectFunctionCallIssues, validateFormulaExpression } from './formulaValidation';

export type { FormulaRecomputeOrder } from './formulaGraph';
export { collectAffectedCells, orderForRecompute } from './formulaGraph';

export type {
  FormulaCompletionContext,
  FormulaCompletionContextOptions,
  FormulaCompletionKind,
  FormulaCompletionToken,
  RankFormulaCompletionsOptions,
} from './formulaCompletion';
export {
  getFormulaCompletionContext,
  getFormulaCompletionTokens,
  rankFormulaCompletions,
} from './formulaCompletion';

export type {
  FormulaPendingPick,
  FormulaPickAction,
  FormulaPickActionOptions,
  FormulaPickMode,
  FormulaPickSelection,
} from './formulaPick';
export {
  getFormulaPickAction,
  isFormulaPendingPickValid,
  isFormulaSingleCellPickAt,
} from './formulaPick';

export type { A1TransformContext, A1TransformResult, ToCanonicalOptions } from './formulaA1';
export {
  buildRangeRefNode,
  columnIndexToLetters,
  columnLettersToIndex,
  getRangeFreezeAnchor,
  isA1AmbiguousFieldName,
  toCanonicalFormula,
  toDisplayFormula,
} from './formulaA1';

export { scanStringLiteral } from './formulaA1Tokens';
