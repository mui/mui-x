import { describe, it, expect } from 'vitest';
import { cleanId } from './cleanId';

describe('cleanId', () => {
  it('should replace every whitespace', () => {
    expect(cleanId('chart-Total sales 2024')).to.equal('chart-Total_sales_2024');
    expect(cleanId('a\tb\nc')).to.equal('a_b_c');
  });

  it('should keep ids without whitespace unchanged', () => {
    expect(cleanId('chart-sales')).to.equal('chart-sales');
  });
});
