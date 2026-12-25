/**
 * Node checks by `nodeType` rather than `instanceof`: listeners following an
 * element's `ownerDocument` receive targets from that document, and a scheduler
 * rendered into another one (an iframe portal) hands them constructors that are not
 * the ambient realm's. An `instanceof` guard rejects them all, so whatever the guard
 * protects — a keystroke reaching the right handler, an element resolving its
 * ancestors — silently stops working in that document.
 */
const ELEMENT_NODE = 1;

export function isElement(target: EventTarget | null): target is Element {
  return (target as Node | null)?.nodeType === ELEMENT_NODE;
}

export function isNode(target: EventTarget | null): target is Node {
  return typeof (target as Node | null)?.nodeType === 'number';
}

/** Shift+F10 or the Menu key, the keyboard shortcuts for a context menu. */
export function isContextMenuKey(event: { key: string; shiftKey: boolean }): boolean {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
}

/**
 * Whether the key press is Delete or Backspace, without a modifier and not held down.
 */
export function isDeleteKey(
  event: Pick<KeyboardEvent, 'key' | 'repeat' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): boolean {
  return (
    (event.key === 'Delete' || event.key === 'Backspace') &&
    !event.repeat &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.shiftKey
  );
}

/**
 * Returns the center of the part of the element that is in view, in viewport coordinates:
 * the element is clipped by the viewport and by its scrollable ancestors.
 * When no part of it is in view, returns the closest point that is.
 */
export function getVisibleCenter(element: Element): { top: number; left: number } {
  const doc = element.ownerDocument;
  const win = doc.defaultView;
  const root = doc.documentElement;
  const view = { top: 0, bottom: root.clientHeight, left: 0, right: root.clientWidth };

  // The overflow of the body and the root applies to the viewport, not to their own box.
  for (
    let parent = element.parentElement;
    win && parent && parent !== doc.body && parent !== root;
    parent = parent.parentElement
  ) {
    const { overflowX, overflowY } = win.getComputedStyle(parent);
    if (overflowX !== 'visible' || overflowY !== 'visible') {
      const box = parent.getBoundingClientRect();
      // `clip` is the only value that leaves the other axis `visible`.
      if (overflowY !== 'visible') {
        view.top = Math.max(view.top, box.top);
        view.bottom = Math.min(view.bottom, box.bottom);
      }
      if (overflowX !== 'visible') {
        view.left = Math.max(view.left, box.left);
        view.right = Math.min(view.right, box.right);
      }
    }
  }

  const rect = element.getBoundingClientRect();
  const getCenter = (start: number, end: number, viewStart: number, viewEnd: number) => {
    const center = (Math.max(start, viewStart) + Math.min(end, viewEnd)) / 2;
    return Math.max(viewStart, Math.min(center, viewEnd));
  };

  return {
    top: getCenter(rect.top, rect.bottom, view.top, view.bottom),
    left: getCenter(rect.left, rect.right, view.left, view.right),
  };
}
