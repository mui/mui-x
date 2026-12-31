// Adapted from `@mui/material`'s `enhanceDensity`, which keeps it private (9.6.0).
// A single override stays a plain object instead of `[overrides]`: `@mui/system`
// processes every array slot of a component name on each styled render.
// Typed structurally because `@mui/x-internals` has no `@mui/material` dependency.
export type ThemeComponentsLike = Record<string, any>;

type StyleOverridesOf<Components extends ThemeComponentsLike, Name extends keyof Components> =
  NonNullable<Components[Name]> extends { styleOverrides?: infer Overrides | undefined }
    ? NonNullable<Overrides>
    : never;

export type ThemeComponentSlot<
  Components extends ThemeComponentsLike,
  Name extends keyof Components,
> = Extract<keyof StyleOverridesOf<Components, Name>, string>;

export function addStyleOverride<
  Components extends ThemeComponentsLike,
  Name extends Extract<keyof Components, string>,
  Slot extends ThemeComponentSlot<Components, Name>,
>(
  components: Components,
  name: Name,
  slot: Slot,
  overrides: NonNullable<StyleOverridesOf<Components, Name>[Slot]>,
): void {
  const component = components[name] as Record<string, any> | undefined;
  const existing = component?.styleOverrides?.[slot];
  (components as Record<string, any>)[name] = {
    ...component,
    styleOverrides: {
      ...component?.styleOverrides,
      [slot]: existing === undefined ? overrides : [overrides, existing],
    },
  };
}
