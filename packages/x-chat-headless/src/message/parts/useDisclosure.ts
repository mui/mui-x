'use client';
import * as React from 'react';

/**
 * Owns the open/close state of a collapsible `<details>` block (a tool card or
 * section, a reasoning block, ...).
 *
 * `desired` is applied on each of its transitions by adjusting state during render
 * (no effect, no extra paint). With `collapse: true` both edges apply, so the block
 * also closes when `desired` turns `false`; otherwise only the rising edge applies and
 * the block never auto-collapses. A manual toggle is respected until the next transition.
 *
 * Pass `disclosureRef` (a ref to the `<details>` element) to keep focus safe:
 * when the block collapses while it holds focus, focus moves to its `<summary>`
 * instead of being dropped to `<body>`.
 *
 * @ignore - internal
 */
export function useDisclosure(
  desired: boolean,
  collapse: boolean,
  disclosureRef?: React.RefObject<HTMLDetailsElement | null>,
): readonly [boolean, (next: boolean) => void] {
  const [open, setOpen] = React.useState(desired);
  const [prevDesired, setPrevDesired] = React.useState(desired);
  if (desired !== prevDesired) {
    setPrevDesired(desired);
    if (collapse || desired) {
      setOpen(desired);
    }
  }

  React.useEffect(() => {
    if (open || !disclosureRef?.current) {
      return;
    }
    const el = disclosureRef.current;
    const active = el.ownerDocument.activeElement;
    if (active && el.contains(active)) {
      const summary = el.querySelector('summary');
      if (summary && summary !== active) {
        (summary as HTMLElement).focus();
      }
    }
  }, [open, disclosureRef]);

  return [open, setOpen] as const;
}
