// Material UI marks an invalid `Select` on both its combobox and its hidden native input,
// which is `aria-hidden` and must not take the focus.
const INVALID_CONTROL_SELECTOR = '[aria-invalid="true"]:not([aria-hidden="true"]):not(:disabled)';

/**
 * Focuses the first visible invalid control in `container` and selects its text when it
 * is an input. Call it once the errors are rendered.
 */
export function focusFirstInvalid(container: Element): void {
  const controls = container.querySelectorAll<HTMLElement>(INVALID_CONTROL_SELECTOR);
  // A control in a hidden tab panel cannot take the focus.
  const control = Array.from(controls).find((element) => element.closest('[hidden]') === null);
  if (control === undefined) {
    return;
  }
  control.focus();
  if (control instanceof HTMLInputElement) {
    control.select();
  }
}

/**
 * Counts the invalid controls in `container` whose description or error message contains `text`.
 */
export function countInvalidDescribedBy(container: Element, text: string): number {
  const root = container.getRootNode() as Document | ShadowRoot;
  const controls = container.querySelectorAll<HTMLElement>(INVALID_CONTROL_SELECTOR);
  return Array.from(controls).filter((control) =>
    ['aria-describedby', 'aria-errormessage']
      .flatMap((attribute) => control.getAttribute(attribute)?.split(/\s+/) ?? [])
      .some((id) => root.getElementById(id)?.textContent?.includes(text)),
  ).length;
}
