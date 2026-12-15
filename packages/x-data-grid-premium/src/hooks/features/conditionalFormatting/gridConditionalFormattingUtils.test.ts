import { describe, it, expect } from 'vitest';
import {
  getConditionalFormattingExcelOptions,
  getConditionalFormattingExcelStyle,
  getConditionalFormattingStyles,
  getContrastTextColor,
  getColorScaleColor,
  getConditionalFormattingRuleClassNames,
  getConditionalFormattingScale,
  getConditionalFormattingStatisticMatcher,
  isConditionalFormattingScaleRule,
  sanitizeConditionalFormattingStyle,
} from './gridConditionalFormattingUtils';
import type { GridConditionalFormattingScaleRule } from './gridConditionalFormattingUtils';
import type {
  GridConditionalFormattingColorScaleRule,
  GridConditionalFormattingHighlightRule,
  GridConditionalFormattingIconSetRule,
  GridConditionalFormattingModel,
  GridConditionalFormattingStatisticCondition,
} from './gridConditionalFormattingInterfaces';
import type { GridCellCondition } from '../cellCondition/gridCellConditionInterfaces';

const layout = {
  fieldToColumnLetter: new Map([
    ['name', 'A'],
    ['price', 'B'],
    ['day', 'C'],
  ]),
  fieldToColumnType: new Map([
    ['name', 'string'],
    ['price', 'number'],
    ['day', 'date'],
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
          '.MuiDataGrid-root .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-1:where(.MuiDataGrid-row:not(.Mui-selected) > :not(.Mui-selected))',
          { color: '#ffffff' },
        ],
        [
          '.MuiDataGrid-root .MuiDataGrid-row:not(.Mui-selected) > .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-1:not(.Mui-selected)',
          { backgroundColor: '#222' },
        ],
        [
          '.MuiDataGrid-root .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-0',
          { color: '#111' },
        ],
      ]);
    });
  });

  it('keeps only plain class name tokens', () => {
    expect(getConditionalFormattingRuleClassNames(' low-stock  warn_1 a{b} "x" ')).to.deep.equal([
      'low-stock',
      'warn_1',
    ]);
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
          'day',
        ),
      ).to.equal('AND(ISNUMBER(C2),C2<(DATE(2026,2,3)+TIME(4,5,6)))');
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
            { type: 'sparkline', fields: ['price'] } as any,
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

    it('writes one conditional format per exported column and run of rows, in priority order', () => {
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
          ['A2:A3', 'B2>1'],
          ['B2:B3', 'B2>1'],
          ['A5:A5', 'B5>1'],
          ['B5:B5', 'B5>1'],
        ].map(([ref, formula]) => ({
          ref,
          rules: [
            {
              type: 'expression',
              priority: 2,
              formulae: [formula],
              style: {
                font: { bold: true },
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
      const model: GridConditionalFormattingHighlightRule[] = [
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

  describe('getConditionalFormattingStatisticMatcher', () => {
    const values = [5, 1, 'x', 3, 3, null, 8, new Date(2026, 0, 1)];
    const getMatches = (condition: GridConditionalFormattingStatisticCondition) => {
      const matches = getConditionalFormattingStatisticMatcher(condition, values);
      return values.filter((value) => matches(value));
    };

    it('ranks numbers by count and percent, with ties', () => {
      expect(getMatches({ type: 'rank', operator: 'top', value: 2 })).to.deep.equal([5, 8]);
      expect(getMatches({ type: 'rank', operator: 'bottom', value: 2 })).to.deep.equal([1, 3, 3]);
      expect(getMatches({ type: 'rank', operator: 'top', value: 10 })).to.deep.equal([
        5, 1, 3, 3, 8,
      ]);
      // 5 numbers: 40% is 2 of them, 10% is at least 1.
      expect(getMatches({ type: 'rank', operator: 'top', value: 40, percent: true })).to.deep.equal(
        [5, 8],
      );
      expect(getMatches({ type: 'rank', operator: 'top', value: 10, percent: true })).to.deep.equal(
        [8],
      );
      expect(getMatches({ type: 'rank', operator: 'top', value: 0 })).to.deep.equal([]);
      expect(getMatches({ type: 'rank', operator: 'top', value: 1.5 })).to.deep.equal([]);
      // A restored `percent` that is not `true` counts items.
      expect(
        getMatches({ type: 'rank', operator: 'top', value: 2, percent: 'true' as unknown as true }),
      ).to.deep.equal([5, 8]);
    });

    it('compares numbers with their average', () => {
      // The average is 4.
      expect(getMatches({ type: 'average', operator: 'above' })).to.deep.equal([5, 8]);
      expect(getMatches({ type: 'average', operator: 'below' })).to.deep.equal([1, 3, 3]);
      expect(
        getConditionalFormattingStatisticMatcher(
          { type: 'average', operator: 'aboveOrEqual' },
          [2, 4],
        )(3),
      ).to.equal(true);
      expect(
        getConditionalFormattingStatisticMatcher(
          { type: 'average', operator: 'belowOrEqual' },
          [2, 4],
        )(3.5),
      ).to.equal(false);
    });

    it('finds duplicate and unique values, case-insensitively and without empty cells', () => {
      const texts = ['a', 'A', 'b', '', '', null, null, 1, '1', 0];
      const duplicate = getConditionalFormattingStatisticMatcher(
        { type: 'duplicate', operator: 'duplicate' },
        texts,
      );
      const unique = getConditionalFormattingStatisticMatcher(
        { type: 'duplicate', operator: 'unique' },
        texts,
      );
      expect(texts.filter((value) => duplicate(value))).to.deep.equal(['a', 'A']);
      expect(texts.filter((value) => unique(value))).to.deep.equal(['b', 1, '1', 0]);
    });
  });

  describe('getConditionalFormattingExcelOptions with statistic and date period conditions', () => {
    const style = { font: { color: { argb: 'FFFF0000' } } };
    const getOptions = (
      condition: GridConditionalFormattingHighlightRule['condition'],
      fields = ['name', 'price', 'day'],
    ) =>
      getConditionalFormattingExcelOptions(
        [{ type: 'highlight', fields, condition, style: { color: '#f00' } }],
        {
          ...layout,
          rowRuns: [
            [2, 3],
            [5, 6],
          ],
        },
        undefined,
      );

    const getRefsAndFormulas = (condition: GridConditionalFormattingStatisticCondition) =>
      getOptions(condition, ['name', 'price']).map(({ ref, rules: [rule] }) => [
        ref,
        rule.type === 'expression' ? rule.formulae?.[0] : rule.type,
      ]);
    const ranges = '$A$2:$A$3,$A$5:$A$6,$B$2:$B$3,$B$5:$B$6';

    // Google Sheets drops native `top10` and `aboveAverage` rules on import.
    it('writes rank and average expressions that read the whole range, without date columns', () => {
      const beyond = (cell: string, comparison: string) =>
        ranges
          .split(',')
          .map((range) => `SUMPRODUCT(ISNUMBER(${range})*(${range}${comparison}${cell}))`)
          .join('+');
      expect(
        getRefsAndFormulas({ type: 'rank', operator: 'bottom', value: 10, percent: true })[1],
      ).to.deep.equal([
        'A5:A6',
        `AND(ISNUMBER(A5),${beyond('A5', '<')}<MAX(1,INT(COUNT(${ranges})*10/100)))`,
      ]);
      expect(
        getRefsAndFormulas({
          type: 'rank',
          operator: 'top',
          value: 200,
          percent: 1 as unknown as true,
        }),
      ).to.deep.equal(
        [
          ['A2:A3', 'A2'],
          ['A5:A6', 'A5'],
          ['B2:B3', 'B2'],
          ['B5:B6', 'B5'],
        ].map(([ref, cell]) => [ref, `AND(ISNUMBER(${cell}),${beyond(cell, '>')}<200)`]),
      );
      expect(getRefsAndFormulas({ type: 'average', operator: 'below' })[2]).to.deep.equal([
        'B2:B3',
        `AND(ISNUMBER(B2),B2<AVERAGE(${ranges}))`,
      ]);
      expect(getOptions({ type: 'rank', operator: 'top', value: 1001 })).to.deep.equal([]);
      expect(getOptions({ type: 'average', operator: 'above' }, ['day'])).to.deep.equal([]);
      expect(getOptions({ type: 'rank', operator: 'top', value: 1 }, ['day'])).to.deep.equal([]);
    });

    it('writes duplicate and equal average expressions that read the whole range', () => {
      expect(getRefsAndFormulas({ type: 'average', operator: 'aboveOrEqual' })).to.deep.equal(
        [
          ['A2:A3', 'A2'],
          ['A5:A6', 'A5'],
          ['B2:B3', 'B2'],
          ['B5:B6', 'B5'],
        ].map(([ref, cell]) => [ref, `AND(ISNUMBER(${cell}),${cell}>=AVERAGE(${ranges}))`]),
      );
      const count = (cell: string) =>
        ranges
          .split(',')
          // Blank cells must not count as 0.
          .map((range) => `SUMPRODUCT((${range}=${cell})*(LEN(${range})>0))`)
          .join('+');
      expect(getRefsAndFormulas({ type: 'duplicate', operator: 'unique' })[1]).to.deep.equal([
        'A5:A6',
        `AND(LEN(A5)>0,${count('A5')}=1)`,
      ]);
    });

    it('skips the average expressions over more than 255 areas', () => {
      const getAreaCount = (runCount: number) =>
        getConditionalFormattingExcelOptions(
          [
            {
              type: 'highlight',
              fields: ['price'],
              condition: { type: 'average', operator: 'aboveOrEqual' },
              style: { color: '#f00' },
            },
          ],
          {
            ...layout,
            rowRuns: Array.from({ length: runCount }, (_, i): [number, number] => [
              i * 2 + 2,
              i * 2 + 2,
            ]),
          },
          undefined,
        ).length;
      expect(getAreaCount(255)).to.equal(255);
      expect(getAreaCount(256)).to.equal(0);
    });

    it('writes native time period rules on date columns', () => {
      expect(getOptions({ type: 'datePeriod', period: 'lastWeek' })).to.deep.equal([
        {
          ref: 'C2:C3',
          rules: [{ type: 'timePeriod', priority: 1, timePeriod: 'lastWeek', style }],
        },
        {
          ref: 'C5:C6',
          rules: [{ type: 'timePeriod', priority: 1, timePeriod: 'lastWeek', style }],
        },
      ]);
      expect(
        getOptions({ type: 'datePeriod', period: 'constructor' as 'today' }, ['day']),
      ).to.deep.equal([]);
    });
  });

  describe('scale rules', () => {
    const getSteps = (rule: GridConditionalFormattingScaleRule, values: unknown[]) => {
      const scale = getConditionalFormattingScale(rule, values);
      return values.map((value) => scale(value));
    };

    it('places the numbers along a color scale', () => {
      const twoColors: GridConditionalFormattingColorScaleRule = {
        type: 'colorScale',
        fields: [],
        colors: ['#000', '#fff'],
      };
      expect(getSteps(twoColors, [0, 50, 100, 'x'])).to.deep.equal([0, 20, 40, null]);
      // The default middle threshold is the median.
      expect(
        getSteps({ ...twoColors, colors: ['#000', '#888', '#fff'] }, [0, 10, 10, 55, 100]),
      ).to.deep.equal([0, 20, 20, 30, 40]);
      expect(
        getSteps(
          {
            ...twoColors,
            thresholds: [
              { type: 'number', value: 10 },
              { type: 'percent', value: 50 },
            ],
          },
          [0, 30, 100],
        ),
      ).to.deep.equal([0, 20, 40]);
    });

    it('measures data bars from the lowest number to the highest', () => {
      const dataBar: GridConditionalFormattingScaleRule = {
        type: 'dataBar',
        fields: [],
        color: '#638ec6',
      };
      expect(getSteps(dataBar, [-10, 0, 30, null])).to.deep.equal([0, 25, 100, null]);
      expect(getSteps(dataBar, [5, 5])).to.deep.equal([100, 100]);
    });

    it('picks icons by third of the range', () => {
      const iconSet: GridConditionalFormattingIconSetRule = {
        type: 'iconSet',
        fields: [],
        iconSet: '3Arrows',
      };
      expect(getSteps(iconSet, [0, 32, 33, 66, 67, 100])).to.deep.equal([0, 0, 1, 1, 2, 2]);
      expect(getSteps({ ...iconSet, reverse: true }, [0, 50, 100])).to.deep.equal([2, 1, 0]);
    });

    it('mixes the colors of the scale', () => {
      expect(getColorScaleColor(['#000000', '#ffffff'], 0.5)).to.equal('#808080');
      expect(getColorScaleColor(['#f00', '#00ff00', '#0000ff'], 0.5)).to.equal('#00ff00');
      expect(getColorScaleColor(['#f00', '#00ff00', '#0000ff'], 1)).to.equal('#0000ff');
    });

    it('ignores malformed rules', () => {
      expect(
        isConditionalFormattingScaleRule({ type: 'colorScale', fields: [], colors: ['#000'] }),
      ).to.equal(false);
      expect(
        isConditionalFormattingScaleRule({
          type: 'colorScale',
          fields: [],
          colors: ['#000', '#fff'],
          thresholds: [{ type: 'min' }, { type: 'percent', value: 120 }],
        }),
      ).to.equal(false);
      expect(
        isConditionalFormattingScaleRule({ type: 'iconSet', fields: [], iconSet: 'toString' }),
      ).to.equal(false);
      expect(() =>
        expect(
          isConditionalFormattingScaleRule({ type: 'dataBar', fields: [], color: 'red' }),
        ).to.equal(false),
      ).toWarnDev(['MUI X Data Grid: The conditional formatting color "red" is ignored']);
    });

    it('writes one class per step, keeping backgrounds off selected cells', () => {
      const styles = getConditionalFormattingStyles(
        [
          { type: 'dataBar', fields: ['a'], color: '#638ec6' },
          { type: 'iconSet', fields: ['a'], iconSet: '3Symbols', showValue: false },
          { type: 'colorScale', fields: ['a'], colors: ['#000000', '#ffffff'] },
        ],
        7,
      );
      const unselected = (className: string) =>
        `.MuiDataGrid-root .MuiDataGrid-row:not(.Mui-selected) > .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-${className}:not(.Mui-selected)`;
      expect(styles[unselected('0-37')]).to.deep.equal({
        backgroundImage: 'linear-gradient(90deg, #638ec6 37%, transparent 37%)',
      });
      expect(styles[`[dir="rtl"] ${unselected('0-37')}`]).to.deep.equal({
        backgroundImage: 'linear-gradient(270deg, #638ec6 37%, transparent 37%)',
      });
      expect(
        styles[
          '.MuiDataGrid-root .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-1-2::before'
        ],
      ).to.deep.equal({
        content: '"\u2713"',
        color: '#ffffff',
        backgroundColor: '#2e7d32',
      });
      expect(
        styles[
          '.MuiDataGrid-root .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-1.MuiDataGrid-conditionalFormatting-7-1'
        ],
      ).to.deep.equal({
        color: 'transparent',
      });
      expect(styles[unselected('2-40')]).to.deep.equal({ backgroundColor: '#ffffff' });
      expect(
        styles[
          '.MuiDataGrid-root .MuiDataGrid-cell.MuiDataGrid-conditionalFormatting-7-2-40:where(.MuiDataGrid-row:not(.Mui-selected) > :not(.Mui-selected))'
        ],
      ).to.deep.equal({ color: '#000000' });
    });

    it('exports native rules over the number columns of the rule', () => {
      expect(
        getConditionalFormattingExcelOptions(
          [
            {
              type: 'colorScale',
              fields: ['price', 'day', 'name'],
              colors: ['#f00', '#0f0'],
              thresholds: [
                { type: 'number', value: 1 },
                { type: 'percentile', value: 90 },
              ],
            },
            { type: 'dataBar', fields: ['price'], color: '#638ec6' },
            { type: 'iconSet', fields: ['price'], iconSet: '3TrafficLights1', reverse: true },
          ],
          {
            ...layout,
            rowRuns: [
              [2, 3],
              [5, 6],
            ],
          },
          undefined,
        ),
      ).to.deep.equal([
        {
          ref: 'B2:B3 B5:B6 A2:A3 A5:A6',
          rules: [
            {
              type: 'colorScale',
              priority: 1,
              cfvo: [
                { type: 'num', value: 1 },
                { type: 'percentile', value: 90 },
              ],
              color: [{ argb: 'FFFF0000' }, { argb: 'FF00FF00' }],
            },
          ],
        },
        {
          ref: 'B2:B3 B5:B6',
          rules: [
            {
              type: 'dataBar',
              priority: 2,
              cfvo: [{ type: 'min' }, { type: 'max' }],
              color: { argb: 'FF638EC6' },
              gradient: false,
              axisPosition: 'none',
            },
          ],
        },
        {
          ref: 'B2:B3 B5:B6',
          rules: [
            {
              type: 'iconSet',
              priority: 3,
              iconSet: '3TrafficLights1',
              reverse: true,
              showValue: true,
              cfvo: [
                { type: 'percent', value: 0 },
                { type: 'percent', value: 33 },
                { type: 'percent', value: 67 },
              ],
            },
          ],
        },
      ]);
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
