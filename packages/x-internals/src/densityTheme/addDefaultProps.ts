import deepmerge from '@mui/utils/deepmerge';
import type { ThemeComponentsLike } from './addStyleOverride';

// Copied from `@mui/material`'s `enhanceDensity`, which keeps it private (9.6.0).
type DefaultPropsOf<Components extends ThemeComponentsLike, Name extends keyof Components> =
  NonNullable<Components[Name]> extends { defaultProps?: infer Props | undefined }
    ? NonNullable<Props>
    : never;

export function addDefaultProps<
  Components extends ThemeComponentsLike,
  Name extends Extract<keyof Components, string>,
>(components: Components, name: Name, defaults: DefaultPropsOf<Components, Name>): void {
  const component = components[name] as Record<string, any> | undefined;
  (components as Record<string, any>)[name] = {
    ...component,
    defaultProps: deepmerge(defaults, component?.defaultProps ?? {}),
  };
}
