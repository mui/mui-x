const ELEMENT_NODE = 1;

/**
 * Checks if an event target is an `Element`.
 * Uses `nodeType` instead of `instanceof` so elements from another realm (iframe) pass.
 */
export function isElement(target: EventTarget | null | undefined): target is Element {
  return (target as Node | null | undefined)?.nodeType === ELEMENT_NODE;
}
