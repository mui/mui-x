import { errorOnce } from '../warning';

const enhancedProducts = new WeakMap<object, Set<string>>();

export function markDensityEnhanced<T extends object>(theme: T, product: string): T {
  const products = enhancedProducts.get(theme) ?? new Set<string>();
  products.add(product);
  enhancedProducts.set(theme, products);
  return theme;
}

export function warnIfDensityEnhanced(theme: object, product: string): boolean {
  if (!enhancedProducts.get(theme)?.has(product)) {
    return false;
  }
  errorOnce(
    `MUI X: The ${product} \`unstable_enhanceDensity\` was called on a theme that is already enhanced for the ${product}.\n` +
      'Apply one enhancer per product, from the package of your plan. The theme is returned unchanged.',
  );
  return true;
}
