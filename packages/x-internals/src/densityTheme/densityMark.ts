import { errorOnce } from '../warning';

const enhancedProducts = new WeakMap<object, Set<string>>();

export function markDensityEnhanced<T extends object>(
  input: object,
  enhanced: T,
  product: string,
): T {
  enhancedProducts.set(enhanced, new Set([...(enhancedProducts.get(input) ?? []), product]));
  return enhanced;
}

export function warnIfDensityEnhanced(theme: object, product: string): boolean {
  if (!enhancedProducts.get(theme)?.has(product)) {
    return false;
  }
  errorOnce(
    `MUI X: The ${product} \`unstable_enhanceDensity\` was called on a theme that is already enhanced for the ${product}.\n` +
      'Apply one enhancer per product, from the package of your plan. The theme is returned unchanged.\n' +
      'See https://mui.com/x/common-concepts/density/#apply-density.',
  );
  return true;
}
