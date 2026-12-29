import { describe, it, expect } from 'vitest';
import {
  getConditionalFormattingExcelOptions,
  getConditionalFormattingExcelStyle,
  getConditionalFormattingStyles,
  getContrastTextColor,
  getConditionalFormattingRuleClassNames,
  sanitizeConditionalFormattingStyle,
} from './gridConditionalFormattingUtils';
import type { GridConditionalFormattingModel } from './gridConditionalFormattingInterfaces';
import type { GridCellCondition } from '../cellCondition/gridCellConditionInterfaces';

const layout = {
  fieldToColumnLetter: new Map([
    ['name', 'A'],
    ['price', 'B'],
    ['day', 'C'],
    ['time', 'D'],
  ]),
  fieldToColumnType: new Map([
    ['name', 'string'],
    ['price', 'number'],
    ['day', 'date'],
    ['time', 'dateTime'],
  ]),
  rowRuns: [[2, 5]] as [number, number][],
};

const getFormula = (condition: GridCellCondition, field = 'price') => {
  const [options] = getConditionalFormattingExcelOptions(
    [{ type: 'highlight', fields: [field], condition, style: { color: '#f00' } }],
    layout,
    undefined,
  );
  return options?.rules[0].type === 'expression' ? options.rules[0].formulae?.[0] : undefined;
};

describe('gridConditionalFormattingUtils', () => {
  describe('sanitizeConditionalFormattingStyle', () => {
    it('drops invalid values', () => {
      let style;
      expect(() => {
        style = sanitizeConditionalFormattingStyle({
          color: 'red; } body { display: none',
          backgroundColor: '#00ff00',
          fontWeight: 'lighter' as 'bold',
        });
      }).toWarnDev(['MUI X Data Grid: The conditional formatting color']);
      expect(style).to.deep.equal({ backgroundColor: '#00ff00' });
    });
  });

  describe('getConditionalFormattingStyles', () => {
    it('writes the first rule last and keeps the background off selected cells', () => {
      const model: GridConditionalFormattingModel = [
        {
          type: 'highlight',
          fields: ['a'],
          condition: { type: 'text', operator: 'isEmpty' },
          style: { color: '#111' },
        },
        {
          type: 'highlight',
          fields: ['a'],
          condition: { type: 'text', operator: 'isEmpty' },
          style: { backgroundColor: '#222' },
        },
      ];
      expect(Object.entries(getConditionalFormattingStyles(model, 7))).to.deep.equal([
        [
          ':where(.MuiDataGrid-root .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-1:not(.MuiDataGrid-cell--editing)):where(.MuiDataGrid-row:not(.Mui-selected) > :not(.Mui-selected))',
          { color: '#ffffff' },
        ],
        [
          '.MuiDataGrid-root .MuiDataGrid-row:not(.Mui-selected) > .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-1:not(.MuiDataGrid-cell--editing):not(.Mui-selected)',
          { backgroundColor: '#222' },
        ],
        [
          '.MuiDataGrid-root .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-0:not(.MuiDataGrid-cell--editing)',
          { color: '#111' },
        ],
      ]);
    });
  });

  it('splits the class names, and keeps utility classes', () => {
    expect(
      getConditionalFormattingRuleClassNames(' bg-red-500/20  dark:text-white !font-bold '),
    ).to.deep.equal(['bg-red-500/20', 'dark:text-white', '!font-bold']);
    expect(getConditionalFormattingRuleClassNames(undefined)).to.deep.equal([]);
    expect(getConditionalFormattingRuleClassNames({})).to.deep.equal([]);
  });

  it('picks the text color that reads better on a background', () => {
    expect(getContrastTextColor('#c8e6c9')).to.equal('#000000');
    expect(getContrastTextColor('#fff')).to.equal('#000000');
    expect(getContrastTextColor('#1565c0')).to.equal('#ffffff');
    expect(getContrastTextColor('#222')).to.equal('#ffffff');
  });

  describe('getConditionalFormattingExcelOptions', () => {
    it('writes guarded comparisons for the top-left cell', () => {
      expect(getFormula({ type: 'cell', operator: 'greaterThan', value: 10 })).to.equal(
        'AND(ISNUMBER(B2),B2>10)',
      );
      expect(getFormula({ type: 'cell', operator: 'notBetween', value: 1, valueTo: 3 })).to.equal(
        'NOT(AND(ISNUMBER(B2),B2>=1,B2<=3))',
      );
      expect(getFormula({ type: 'cell', operator: 'equal', value: 'a"b' }, 'name')).to.equal(
        'AND(ISTEXT(A2),A2="a""b")',
      );
      expect(
        getFormula(
          { type: 'cell', operator: 'lessThan', value: new Date(2026, 1, 3, 4, 5, 6) },
          'time',
        ),
      ).to.equal('AND(ISNUMBER(D2),D2<(DATE(2026,2,3)+TIME(4,5,6)))');
    });

    it('only reads ISO strings as dates', () => {
      const getTimeFormula = (value: string) =>
        getFormula({ type: 'cell', operator: 'greaterThan', value }, 'time');
      expect(getTimeFormula('Item 5')).to.equal('AND(ISTEXT(D2),D2>"Item 5")');

      const local = new Date(2026, 1, 3, 4, 5);
      const expected = 'AND(ISNUMBER(D2),D2>(DATE(2026,2,3)+TIME(4,5,0)))';
      const iso = local.toISOString();
      [
        iso,
        iso.replace('.000Z', 'Z'),
        iso.replace('.000Z', '+00:00'),
        '2026-02-03T04:05',
        '2026-02-03T04:05:00',
      ].forEach((value) => expect(getTimeFormula(value), value).to.equal(expected));
    });

    it('exports the automatic text color, after the rules when a later one sets a color', () => {
      const getColors = (model: GridConditionalFormattingModel) =>
        getConditionalFormattingExcelOptions(model, layout, undefined).map(
          ({ ref, rules: [rule] }) => [
            ref[0],
            rule.priority,
            rule.style?.font?.color?.argb,
            rule.style?.fill !== undefined,
          ],
        );
      const rule = (
        field: string,
        style: GridConditionalFormattingModel[number]['style'],
      ): GridConditionalFormattingModel[number] => ({
        type: 'highlight',
        fields: [field],
        condition: { type: 'text', operator: 'isEmpty' },
        style,
      });
      const background = rule('price', { backgroundColor: '#1b5e20' });
      expect(getColors([background, rule('name', { color: '#ff0000' })])).to.deep.equal([
        ['B', 1, 'FFFFFFFF', true],
        ['A', 2, 'FFFF0000', false],
      ]);
      expect(getColors([rule('price', { color: '#ff0000' }), background])).to.deep.equal([
        ['B', 1, 'FFFF0000', false],
        ['B', 2, 'FFFFFFFF', true],
      ]);
      // Every automatic color of the column moves, so the first one still wins.
      const light = rule('price', { backgroundColor: '#ffff00' });
      expect(getColors([background, rule('price', { color: '#ff0000' }), light])).to.deep.equal([
        ['B', 1, undefined, true],
        ['B', 2, 'FFFF0000', false],
        ['B', 3, undefined, true],
        ['B', 4, 'FFFFFFFF', false],
        ['B', 6, 'FF000000', false],
      ]);
    });

    it('starts a new conditional format when there are more ranges than Office documents', () => {
      const options = getConditionalFormattingExcelOptions(
        [
          {
            type: 'highlight',
            fields: ['price'],
            condition: { type: 'cell', operator: 'greaterThan', value: 1 },
            style: { color: '#ff0000' },
          },
        ],
        {
          ...layout,
          rowRuns: Array.from({ length: 8193 }, (_, i): [number, number] => [i * 2 + 2, i * 2 + 2]),
        },
        undefined,
      );
      expect(options.map(({ ref }) => ref.split(' ').length)).to.deep.equal([8192, 1]);
      expect(options[1].ref).to.equal('B16386:B16386');
      expect(options[1].rules[0]).to.deep.include({
        priority: 1,
        formulae: ['AND(ISNUMBER(B16386),B16386>1)'],
      });
    });

    it('keeps number rules off date columns and date rules off number columns', () => {
      expect(getFormula({ type: 'cell', operator: 'greaterThan', value: 1 }, 'day')).to.equal(
        undefined,
      );
      expect(
        getFormula({ type: 'cell', operator: 'greaterThan', value: new Date(2026, 0, 1) }),
      ).to.equal(undefined);
    });

    it('skips unknown operators and malformed rules', () => {
      expect(getFormula({ type: 'cell', operator: 'toString' as 'equal', value: 1 })).to.equal(
        undefined,
      );
      expect(
        getConditionalFormattingExcelOptions(
          [
            { type: 'highlight', fields: 'price' } as any,
            null as any,
            // A rule type from a newer version.
            { type: 'colorScale', fields: ['price'] } as any,
          ],
          layout,
          undefined,
        ),
      ).to.deep.equal([]);
    });

    it('escapes the wildcards of text conditions', () => {
      expect(getFormula({ type: 'text', operator: 'contains', value: '5*?~' })).to.equal(
        'ISNUMBER(SEARCH("5~*~?~~",B2))',
      );
      expect(getFormula({ type: 'text', operator: 'startsWith', value: 'ab' })).to.equal(
        'LEFT(B2,2)="ab"',
      );
      expect(getFormula({ type: 'text', operator: 'isNotEmpty' })).to.equal('LEN(TRIM(B2))>0');
    });

    it('writes one conditional format per exported column, over every run of rows', () => {
      expect(
        getConditionalFormattingExcelOptions(
          [
            {
              type: 'highlight',
              fields: ['name', 'missing'],
              condition: { type: 'text', operator: 'isEmpty' },
              style: {},
            },
            {
              type: 'highlight',
              fields: ['name', 'price', 'missing'],
              condition: { type: 'formula', formula: '=price > 1' },
              style: { backgroundColor: '#abc', fontWeight: 'bold' },
            },
          ],
          {
            ...layout,
            rowRuns: [
              [2, 3],
              [5, 5],
            ],
          },
          (formula, letters, rowNumber) => `${letters.get('price')}${rowNumber}>1`,
        ),
      ).to.deep.equal(
        [
          ['A2:A3 A5:A5', 'B2>1'],
          ['B2:B3 B5:B5', 'B2>1'],
        ].map(([ref, formula]) => ({
          ref,
          rules: [
            {
              type: 'expression',
              priority: 2,
              formulae: [formula],
              style: {
                font: { color: { argb: 'FF000000' }, bold: true },
                fill: {
                  type: 'pattern',
                  pattern: 'solid',
                  fgColor: { argb: 'FFAABBCC' },
                  bgColor: { argb: 'FFAABBCC' },
                },
              },
            },
          ],
        })),
      );
    });

    it('skips formula conditions without the formula feature and empty exports', () => {
      const model: GridConditionalFormattingModel = [
        {
          type: 'highlight',
          fields: ['price'],
          condition: { type: 'formula', formula: '=price > 1' },
          style: { color: '#000' },
        },
      ];
      expect(getConditionalFormattingExcelOptions(model, layout, undefined)).to.deep.equal([]);
      expect(
        getConditionalFormattingExcelOptions(
          [{ ...model[0], condition: { type: 'text', operator: 'isEmpty' } }],
          { ...layout, rowRuns: [] },
          undefined,
        ),
      ).to.deep.equal([]);
    });
  });

  it('maps the style to an Excel style', () => {
    expect(
      getConditionalFormattingExcelStyle({
        color: '#123456',
        fontStyle: 'italic',
        textDecoration: 'line-through',
      }),
    ).to.deep.equal({ font: { color: { argb: 'FF123456' }, italic: true, strike: true } });
  });
});
