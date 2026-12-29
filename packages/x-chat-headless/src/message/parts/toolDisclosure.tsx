'use client';
import * as React from 'react';
import type { ToolPartOwnerState, ToolPartSectionOwnerState } from './ToolPart';
import { useDisclosure } from './useDisclosure';

/**
 * Resolves the default expanded state of a tool disclosure (the card root or one
 * of its `input`/`output` sections).
 *
 * Return `true`/`false` to control the disclosure (applied on every state
 * transition — return `false` to collapse a card when its tool ends), or
 * `undefined` to defer to the built-in default for that disclosure.
 *
 * `ownerState.section` is `'input'` or `'output'` for a section, and `undefined`
 * for the card root — branch on it to scope a policy to the card or its sections.
 * @param {ToolPartOwnerState & { section?: 'input' | 'output' }} ownerState The disclosure's owner state.
 * @returns {boolean | undefined} `true`/`false` to control the disclosure, or `undefined` to use the built-in default.
 */
export type ChatToolGetExpanded = (
  ownerState: ToolPartOwnerState & { section?: 'input' | 'output' },
) => boolean | undefined;

/**
 * A per-tool default-expansion policy: a static `boolean` (applied to the card
 * and its sections) or a {@link ChatToolGetExpanded} resolver for finer control.
 */
export type ChatToolExpand = boolean | ChatToolGetExpanded;

/**
 * Carries the tool's resolved expansion policy (already bound to a single tool
 * name) from the headless `ToolPart` down to the disclosure slots. `undefined`
 * means "no policy — use the built-in default".
 * @ignore - internal
 */
export const ToolDisclosureContext = React.createContext<ChatToolGetExpanded | undefined>(
  undefined,
);

if (process.env.NODE_ENV !== 'production') {
  ToolDisclosureContext.displayName = 'ToolDisclosureContext';
}

/**
 * Owns the open/close state of a single tool disclosure (the card root or a
 * section) shared by `@mui/x-chat` and any custom `<details>`-based slot.
 *
 * - When the bound policy returns a `boolean` (authoritative), it is applied on
 *   every transition — both edges — so a consumer can expand while a tool runs
 *   and collapse it when the tool ends.
 * - When the policy returns `undefined` (or there is no policy), `builtInOpen`
 *   drives the state with rising-edge-only semantics: it forces the disclosure
 *   open when it becomes `true`, and never auto-collapses (the package default).
 *
 * See `useDisclosure` for manual-toggle and focus-safety behavior.
 *
 * @ignore - internal
 */
export function useToolDisclosure(
  ownerState: ToolPartOwnerState | ToolPartSectionOwnerState,
  builtInOpen: boolean,
  disclosureRef?: React.RefObject<HTMLDetailsElement | null>,
): readonly [boolean, (next: boolean) => void] {
  const getExpanded = React.useContext(ToolDisclosureContext);
  const resolved = getExpanded?.(ownerState);
  const authoritative = resolved !== undefined;
  return useDisclosure(authoritative ? resolved : builtInOpen, authoritative, disclosureRef);
}
