import { describe, it, expect } from 'vitest';
import { createFormulaError } from './formulaErrors';
import { evaluateFormula } from './formulaEvaluator';
import { parseFormula } from './formulaParser';
import type { FormulaResult, FormulaScalar } from './formulaTypes';
import { createTestContext } from './testUtils';
import type { CreateTestContextOptions, TestRow } from './testUtils';

const ROWS: TestRow[] = [
  { id: 'r1', price: 50, quantity: 4, name: 'Chair', inStock: true, note: null },
  { id: 'r2', price: 200, quantity: 1, name: 'Desk', inStock: false, note: 'fragile' },
];

function evaluate(
  expression: string,
  rows: TestRow[] = ROWS,
  options: CreateTestContextOptions = {},
): FormulaResult {
  const { ast, error } = parseFormula(expression);
  if (ast === null) {
    throw new Error(`Test expression did not parse: ${error?.message}`);
  }
  return evaluateFormula(ast, createTestContext(rows, undefined, options));
}

const expectValue = (expression: string, value: FormulaScalar) => {
  expect(evaluate(expression)).to.deep.equal({ type: 'value', value });
};

const expectErrorCode = (expression: string, code: string) => {
  const result = evaluate(expression);
  expect(result.type).to.equal('error');
  expect((result as { code: string }).code).to.equal(code);
};

describe('formulaEvaluator', () => {
  describe('literals and operators', () => {
    it('evaluates arithmetic with precedence', () => {
      expectValue('1 + 2 * 3', 7);
      expectValue('(1 + 2) * 3', 9);
      expectValue('10 / 4', 2.5);
    });

    it('evaluates the Excel precedence quirks', () => {
      expectValue('-2 ^ 2', 4);
      expectValue('2 ^ -2', 0.25);
      expectValue('2 ^ 3 ^ 2', 64);
    });

    it('evaluates string concatenation', () => {
      expectValue('"a" & "b" & 1', 'ab1');
      expectValue('1 & 2', '12');
      expectValue('TRUE & "x"', 'TRUEx');
    });

    it('evaluates comparisons', () => {
      expectValue('1 < 2', true);
      expectValue('"a" = "A"', true);
      expectValue('1 <> 1', false);
      expectValue('2 >= 3', false);
    });

    it('coerces operands numerically', () => {
      expectValue('"5" + 1', 6);
      expectValue('TRUE + 1', 2);
    });

    it('returns #DIV/0! for division by zero', () => {
      expectErrorCode('1 / 0', '#DIV/0!');
      // Empty coerces to 0 in numeric context.
      expectErrorCode('1 / note', '#DIV/0!');
    });

    it('returns #VALUE! for failed coercion', () => {
      expectErrorCode('"abc" + 1', '#VALUE!');
      expectErrorCode('1 < "a"', '#VALUE!');
    });

    it('returns #VALUE! for non-finite results', () => {
      expectErrorCode('2 ^ 10000', '#VALUE!');
    });

    it('treats unary + as an identity operation (Excel behavior, no coercion)', () => {
      expectValue('+"abc"', 'abc');
      expectValue('+TRUE', true);
      expectValue('+"5"', '5');
      // Unary minus does coerce.
      expectValue('-"5"', -5);
    });
  });

  describe('references', () => {
    it('resolves same-row field refs against the current cell row', () => {
      expectValue('price * quantity', 200);
    });

    it('resolves field refs for a different current cell', () => {
      const result = evaluate('price * quantity', ROWS, {
        currentCell: { id: 'r2', field: 'total' },
      });
      expect(result).to.deep.equal({ type: 'value', value: 200 });
    });

    it('resolves FIELD("...") like a bare field ref', () => {
      expectValue('FIELD("price") * 2', 100);
    });

    it('returns #REF! for an unknown field', () => {
      const result = evaluate('missing + 1');
      expect(result).to.deep.equal({
        type: 'error',
        code: '#REF!',
        message: 'The field "missing" does not exist.',
      });
    });

    it('resolves stable cell refs through the resolver', () => {
      expectValue('REF(COLUMN("price"), ROW("r2")) - REF(COLUMN("price"), ROW("r1"))', 150);
    });

    it('returns #REF! for a missing row id', () => {
      const result = evaluate('REF(COLUMN("price"), ROW("missing"))');
      expect(result).to.deep.equal({
        type: 'error',
        code: '#REF!',
        message: 'The row with id "missing" does not exist.',
      });
    });

    it('returns #REF! for a missing field in a cell ref', () => {
      expectErrorCode('REF(COLUMN("missing"), ROW("r1"))', '#REF!');
    });

    it('treats empty cells as null (0 in numeric context)', () => {
      expectValue('note + 5', 5);
    });

    it('resolves positional refs against the position context', () => {
      // Default row order is the fixture order: r1 at position 1, r2 at 2.
      expectValue('REF(COLUMN("price"), ROW_POSITION(1))', 50);
      expectValue('REF(COLUMN("price"), ROW_POSITION(2))', 200);
      // Default field order: price=1, quantity=2.
      expectValue('REF(COLUMN_POSITION(1), ROW("r2"))', 200);
      expectValue('REF(COLUMN_POSITION(2), ROW_POSITION(2))', 1);
    });

    it('resolves positional row refs in the supplied row order', () => {
      const result = evaluate('REF(COLUMN("price"), ROW_POSITION(1))', ROWS, {
        rowOrder: ['r2', 'r1'],
      });
      expect(result).to.deep.equal({ type: 'value', value: 200 });
    });

    it('returns #REF! for out-of-bounds positions', () => {
      const result = evaluate('REF(COLUMN("price"), ROW_POSITION(3))');
      expect(result).to.deep.equal({
        type: 'error',
        code: '#REF!',
        message: 'There is no row at position 3.',
      });
      expectErrorCode('REF(COLUMN_POSITION(99), ROW("r1"))', '#REF!');
    });
  });

  describe('ranges', () => {
    // Column positions in the default fixture context: price=1, quantity=2,
    // name=3, inStock=4, note=5. Row positions: r1=1, r2=2.
    it('materializes single-column ranges', () => {
      expectValue('SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(1), ROW_TO(2)))', 250);
    });

    it('materializes rectangles across columns', () => {
      expectValue('SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(2), ROW_TO(2)))', 255);
    });

    it('normalizes reversed anchors', () => {
      expectValue('SUM(RANGE_REF(COLUMN_FROM(2), ROW_FROM(2), COLUMN_TO(1), ROW_TO(1)))', 255);
    });

    it('accepts fixed axes', () => {
      expectValue(
        'SUM(RANGE_REF(FIXED(COLUMN_FROM(1)), FIXED(ROW_FROM(1)), FIXED(COLUMN_TO(2)), FIXED(ROW_TO(2))))',
        255,
      );
    });

    it('materializes rectangles row-major (left to right, then top to bottom)', () => {
      expectValue(
        'CONCAT(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(2), ROW_TO(2)))',
        '5042001',
      );
    });

    it('clips the window to the rows available in the current view', () => {
      // Only r1 is in view: the second row of the window clips away instead of
      // erroring, and the range covers whatever is left.
      const clipped = evaluate(
        'SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(1), ROW_TO(2)))',
        ROWS,
        { rowOrder: ['r1'] },
      );
      expect(clipped).to.deep.equal({ type: 'value', value: 50 });

      // The same window recovers its full extent once both rows are back in view.
      expectValue('SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(1), ROW_TO(2)))', 250);
    });

    it('clips the window to the visible columns', () => {
      const rows: TestRow[] = [{ id: 'r1', price: 50, quantity: 4 }];
      const result = evaluate(
        'SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(9), ROW_TO(9)))',
        rows,
      );
      expect(result).to.deep.equal({ type: 'value', value: 54 });
    });

    it('materializes an entirely out-of-view window as an empty range', () => {
      // Rows 5..6 sit past the end of the view: the window clips to nothing.
      expectValue('SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(5), COLUMN_TO(1), ROW_TO(6)))', 0);
      expectValue('COUNT(RANGE_REF(COLUMN_FROM(1), ROW_FROM(5), COLUMN_TO(1), ROW_TO(6)))', 0);
      expectValue('COUNTA(RANGE_REF(COLUMN_FROM(1), ROW_FROM(5), COLUMN_TO(1), ROW_TO(6)))', 0);
    });

    it('materializes ANCHOR windows relative to the current cell', () => {
      // Default current cell: r1/price = row position 1, column position 1.
      expectValue(
        'SUM(RANGE_REF(COLUMN_FROM(ANCHOR(0)), ROW_FROM(ANCHOR(0)), COLUMN_TO(ANCHOR(0)), ROW_TO(ANCHOR(1))))',
        250,
      );
      expectValue(
        'SUM(RANGE_REF(COLUMN_FROM(ANCHOR(0)), ROW_FROM(ANCHOR(0)), COLUMN_TO(ANCHOR(1)), ROW_TO(ANCHOR(1))))',
        255,
      );
    });

    it('resolves the same ANCHOR window differently for a different current cell', () => {
      // "The column left of me, from the row above me through my row."
      const window =
        'SUM(RANGE_REF(COLUMN_FROM(ANCHOR(-1)), ROW_FROM(ANCHOR(-1)), COLUMN_TO(ANCHOR(-1)), ROW_TO(ANCHOR(0))))';
      const result = evaluate(window, ROWS, {
        currentCell: { id: 'r2', field: 'quantity' },
      });
      expect(result).to.deep.equal({ type: 'value', value: 250 });
    });

    it('keeps an ANCHOR window on its own row wherever sorting moves it', () => {
      // "My own price cell": position-independent by construction.
      const ownPrice =
        'SUM(RANGE_REF(COLUMN_FROM(ANCHOR(0)), ROW_FROM(ANCHOR(0)), COLUMN_TO(ANCHOR(0)), ROW_TO(ANCHOR(0))))';
      expectValue(ownPrice, 50);
      const reversed = evaluate(ownPrice, ROWS, { rowOrder: ['r2', 'r1'] });
      expect(reversed).to.deep.equal({ type: 'value', value: 50 });
    });

    it('returns #REF! for an ANCHOR window whose current cell has no position', () => {
      const result = evaluate(
        'SUM(RANGE_REF(COLUMN_FROM(ANCHOR(0)), ROW_FROM(ANCHOR(0)), COLUMN_TO(ANCHOR(0)), ROW_TO(ANCHOR(0))))',
        ROWS,
        { rowOrder: ['r2'] },
      );
      expect(result.type).to.equal('error');
      expect((result as { message?: string }).message).to.contain(
        "The formula's row has no position",
      );
    });

    it('returns #REF! for an ANCHOR endpoint outside the data band', () => {
      // r1 is the first row: "the row above me" does not exist.
      expectErrorCode(
        'SUM(RANGE_REF(COLUMN_FROM(ANCHOR(0)), ROW_FROM(ANCHOR(-1)), COLUMN_TO(ANCHOR(0)), ROW_TO(ANCHOR(0))))',
        '#REF!',
      );
      // "Two rows below me" overshoots the 2-row view.
      expectErrorCode(
        'SUM(RANGE_REF(COLUMN_FROM(ANCHOR(0)), ROW_FROM(ANCHOR(0)), COLUMN_TO(ANCHOR(0)), ROW_TO(ANCHOR(2))))',
        '#REF!',
      );
    });

    it('materializes COLUMN_VALUES over the position-context rows in view order', () => {
      expectValue('SUM(COLUMN_VALUES("price"))', 250);
      expectValue('CONCAT(COLUMN_VALUES("name"))', 'ChairDesk');
    });

    it('materializes COLUMN_VALUES over only the rows in the view', () => {
      const result = evaluate('SUM(COLUMN_VALUES("price"))', ROWS, { rowOrder: ['r1'] });
      expect(result).to.deep.equal({ type: 'value', value: 50 });
    });

    it('returns #REF! for COLUMN_VALUES of an unknown field', () => {
      const result = evaluate('SUM(COLUMN_VALUES("missing"))');
      expect(result).to.deep.equal({
        type: 'error',
        code: '#REF!',
        message: 'The field "missing" does not exist.',
      });
    });

    it('skips empty cells in aggregating functions', () => {
      // `note` is null on r1 — COUNTA only sees the non-empty cell.
      expectValue('COUNTA(COLUMN_VALUES("note"))', 1);
      expectValue('COUNT(COLUMN_VALUES("price"))', 2);
    });

    it('propagates the first error value inside a range', () => {
      const rows: TestRow[] = [
        { id: 'r1', price: 50 },
        { id: 'r2', price: createFormulaError('#DIV/0!') },
      ];
      const result = evaluate('SUM(COLUMN_VALUES("price"))', rows);
      expect((result as { code: string }).code).to.equal('#DIV/0!');
    });

    it('returns #VALUE! for a range in scalar position', () => {
      expectErrorCode('1 + COLUMN_VALUES("price")', '#VALUE!');
      expectErrorCode('ABS(COLUMN_VALUES("price"))', '#VALUE!');
    });

    it('rejects ranges in lazy scalar positions', () => {
      // The range gate applies at thunk resolution time for lazy functions.
      expectErrorCode('IF(TRUE, COLUMN_VALUES("price"), 0)', '#VALUE!');
      // IFERROR catches the gate error produced by its own lazy argument.
      expectValue('IFERROR(COLUMN_VALUES("price"), "fallback")', 'fallback');
    });

    it('returns #VALUE! for a range as the formula result', () => {
      const result = evaluate('COLUMN_VALUES("price")');
      expect(result).to.deep.equal({
        type: 'error',
        code: '#VALUE!',
        message: 'A range cannot be the result of a formula.',
      });
    });
  });

  describe('error propagation', () => {
    it('propagates the first error left-to-right', () => {
      // Left operand fails with #REF!, right would fail with #DIV/0!.
      const result = evaluate('missing + 1 / 0');
      expect((result as { code: string }).code).to.equal('#REF!');
    });

    it('propagates dependency errors through eager function arguments', () => {
      expectErrorCode('SUM(1, missing)', '#REF!');
    });

    it('propagates errors through unary operators', () => {
      expectErrorCode('-missing', '#REF!');
    });
  });

  describe('functions', () => {
    it('evaluates aggregates over scalar arguments', () => {
      expectValue('SUM(1, 2, 3)', 6);
      expectValue('AVERAGE(2, 4)', 3);
      expectValue('MIN(3, 1, 2)', 1);
      expectValue('MAX(3, 1, 2)', 3);
      expectValue('COUNT(1, "a", 2)', 2);
      expectValue('COUNTA(1, "a", note)', 2);
    });

    it('skips empty cells in aggregates', () => {
      expectValue('SUM(1, note, 2)', 3);
      expectValue('AVERAGE(4, note)', 4);
    });

    it('evaluates math functions', () => {
      expectValue('ROUND(2.345, 2)', 2.35);
      expectValue('ROUND(2.5)', 3);
      expectValue('ROUND(-2.5)', -3);
      expectValue('ABS(-3)', 3);
      expectValue('MOD(-3, 2)', 1);
      expectValue('POWER(2, 10)', 1024);
    });

    it('rounds typed halves and negative digits like Excel', () => {
      // 1.005 * 100 is 100.49999999999999 in binary.
      expectValue('ROUND(1.005, 2)', 1.01);
      expectValue('ROUND(0.285, 2)', 0.29);
      expectValue('ROUND(-1.005, 2)', -1.01);
      // 10 ** -5 is not exact in binary.
      expectValue('ROUND(3732353.66, -5)', 3700000);
    });

    it('keeps digits past the 15th for large numbers', () => {
      expectValue('ROUND(1234567890123456, 0)', 1234567890123456);
      expectValue('ROUND(12345678901234.56, 2)', 12345678901234.56);
    });

    it('evaluates logical functions', () => {
      // The default current cell is row r1 (price 50).
      expectValue('IF(price > 100, "expensive", "cheap")', 'cheap');
      expectValue('IF(price > 40, "expensive", "cheap")', 'expensive');
      expectValue('AND(TRUE, 1, "true")', true);
      expectValue('AND(TRUE, FALSE)', false);
      expectValue('OR(FALSE, 0)', false);
      expectValue('OR(FALSE, 1)', true);
      expectValue('NOT(FALSE)', true);
    });

    it('returns FALSE for IF without an else branch', () => {
      expectValue('IF(FALSE, 1)', false);
    });

    it('does not evaluate the untaken IF branch (laziness)', () => {
      const reads: string[] = [];
      const result = evaluate('IF(TRUE, price, missing + 1 / 0)', ROWS, {
        onGetCellValue: (ref) => reads.push(ref.field),
      });
      expect(result).to.deep.equal({ type: 'value', value: 50 });
      expect(reads).to.deep.equal(['price']);
    });

    it('short-circuits AND/OR', () => {
      const reads: string[] = [];
      evaluate('OR(TRUE, price)', ROWS, { onGetCellValue: (ref) => reads.push(ref.field) });
      expect(reads).to.deep.equal([]);
    });

    it('lets IFERROR swallow errors', () => {
      expectValue('IFERROR(1 / 0, "fallback")', 'fallback');
      expectValue('IFERROR(5, "fallback")', 5);
      expectValue('IFERROR(missing, 0)', 0);
    });

    it('lets ISBLANK observe errors as non-blank', () => {
      expectValue('ISBLANK(note)', true);
      expectValue('ISBLANK(price)', false);
      expectValue('ISBLANK(1 / 0)', false);
    });

    it('evaluates text functions', () => {
      expectValue('CONCAT("a", 1, TRUE)', 'a1TRUE');
      expectValue('CONCATENATE("a", "b")', 'ab');
      expectValue('LEN("abc")', 3);
      expectValue('UPPER("abc")', 'ABC');
      expectValue('LOWER("ABC")', 'abc');
      expectValue('TRIM("  a   b  ")', 'a b');
      expectValue('LEFT("abcdef", 2)', 'ab');
      expectValue('LEFT("abcdef")', 'a');
      expectValue('RIGHT("abcdef", 2)', 'ef');
      expectValue('RIGHT("abcdef", 0)', '');
    });

    it('returns #NAME? for unknown functions', () => {
      const result = evaluate('NOPE(1)');
      expect(result).to.deep.equal({
        type: 'error',
        code: '#NAME?',
        message: 'Unknown function "NOPE".',
      });
    });

    it('returns #VALUE! for arity violations', () => {
      expectErrorCode('ABS()', '#VALUE!');
      expectErrorCode('ABS(1, 2)', '#VALUE!');
      expectErrorCode('IF(TRUE)', '#VALUE!');
    });

    it('rejects negative character counts in LEFT/RIGHT', () => {
      expectErrorCode('LEFT("abc", -1)', '#VALUE!');
    });

    it('supports custom functions', () => {
      const result = evaluate('DOUBLE(price)', ROWS, {
        customFunctions: [
          {
            name: 'DOUBLE',
            minArgs: 1,
            maxArgs: 1,
            apply: (args, context) => {
              const value = context.coerce.toNumber(args[0] as never);
              return typeof value === 'number' ? value * 2 : value;
            },
          },
        ],
      });
      expect(result).to.deep.equal({ type: 'value', value: 100 });
    });

    it('returns #VALUE! when a function result overflows to a non-finite number', () => {
      const sumOverflow = evaluate('SUM(1e308, 1e308)');
      expect(sumOverflow).to.deep.equal({
        type: 'error',
        code: '#VALUE!',
        message: 'SUM() produced a non-finite number.',
      });
      expectErrorCode('POWER(2, 10000)', '#VALUE!');
      // The non-finite gate also covers consumption by other operators.
      expectErrorCode('SUM(1e308, 1e308) & "x"', '#VALUE!');
    });

    it('returns #VALUE! when a custom function returns a non-finite number', () => {
      const result = evaluate('INF()', ROWS, {
        customFunctions: [{ name: 'INF', minArgs: 0, maxArgs: 0, apply: () => Infinity }],
      });
      expect(result).to.deep.equal({
        type: 'error',
        code: '#VALUE!',
        message: 'INF() produced a non-finite number.',
      });
    });

    it('wraps exceptions thrown by functions as #ERROR!', () => {
      const result = evaluate('BOOM()', ROWS, {
        customFunctions: [
          {
            name: 'BOOM',
            minArgs: 0,
            maxArgs: 0,
            apply: () => {
              throw new Error('exploded');
            },
          },
        ],
      });
      expect(result).to.deep.equal({ type: 'error', code: '#ERROR!', message: 'exploded' });
    });

    it('normalizes an undefined function result to null', () => {
      const result = evaluate('NOTHING()', ROWS, {
        customFunctions: [
          {
            name: 'NOTHING',
            minArgs: 0,
            maxArgs: 0,
            apply: () => undefined as never,
          },
        ],
      });
      expect(result).to.deep.equal({ type: 'value', value: null });
    });
  });

  describe('FORMATTED()', () => {
    const STATUS_ROWS: TestRow[] = [
      { id: 'r1', status: 'd', price: 5 },
      { id: 'r2', status: 'a', price: createFormulaError('#DIV/0!') },
    ];
    const LABELS: Record<string, string> = { d: 'Discontinued', a: 'Active' };

    const evaluateFormatted = (expression: string, canFormat = true) => {
      const { ast } = parseFormula(expression);
      if (ast === null) {
        throw new Error(`Test expression did not parse: ${expression}`);
      }
      const context = createTestContext(STATUS_ROWS);
      if (canFormat) {
        context.formatCellValue = (ref, value) =>
          ref.field === 'status' ? LABELS[String(value)] : `USD ${value}`;
      }
      return evaluateFormula(ast, context);
    };

    it('reads the formatted value of a same-row reference', () => {
      expect(evaluateFormatted('FORMATTED(status)')).to.deep.equal({
        type: 'value',
        value: 'Discontinued',
      });
      expect(evaluateFormatted('FORMATTED(FIELD("price")) & "!"')).to.deep.equal({
        type: 'value',
        value: 'USD 5!',
      });
    });

    it('keeps bare references raw', () => {
      expect(evaluateFormatted('status = "d"')).to.deep.equal({ type: 'value', value: true });
      expect(evaluateFormatted('FORMATTED(status) = "d"')).to.deep.equal({
        type: 'value',
        value: false,
      });
    });

    it('reads the formatted value of a cell reference', () => {
      expect(evaluateFormatted('FORMATTED(REF(COLUMN("status"), ROW("r2")))')).to.deep.equal({
        type: 'value',
        value: 'Active',
      });
    });

    it('propagates errors without formatting them', () => {
      expect(evaluateFormatted('FORMATTED(REF(COLUMN("price"), ROW("r2")))')).to.deep.include({
        code: '#DIV/0!',
      });
      expect(evaluateFormatted('FORMATTED(missing)')).to.deep.include({ code: '#REF!' });
    });

    it('turns a throwing formatter into a catchable #ERROR!', () => {
      const { ast } = parseFormula('IFERROR(FORMATTED(status), "fallback")');
      if (ast === null) {
        throw new Error('Test expression did not parse.');
      }
      const context = createTestContext(STATUS_ROWS);
      context.formatCellValue = () => {
        throw new Error('Boom');
      };
      expect(evaluateFormula(ast, context)).to.deep.equal({ type: 'value', value: 'fallback' });
      const { ast: bare } = parseFormula('FORMATTED(status)');
      if (bare === null) {
        throw new Error('Test expression did not parse.');
      }
      expect(evaluateFormula(bare, context)).to.deep.equal({
        type: 'error',
        code: '#ERROR!',
        message: 'Boom',
      });
    });

    it('is #VALUE! when the context cannot format', () => {
      expect(evaluateFormatted('FORMATTED(status)', false)).to.deep.equal({
        type: 'error',
        code: '#VALUE!',
        message: 'FORMATTED() is not supported here.',
      });
    });
  });

  describe('empty cell semantics', () => {
    it('empty equals empty, not zero or the empty string', () => {
      expectValue('note = note', true);
      expectValue('note = 0', false);
      expectValue('note = ""', false);
    });
  });
});
