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
 * Returns the center of the part of the element that is in view, in viewport coordinates:
 * the element is clipped by the viewport and by its scrollable ancestors.
 */
export function getVisibleCenter(element: Element): { top: number; left: number } {
  const doc = element.ownerDocument;
  const win = doc.defaultView;
  const rect = element.getBoundingClientRect();
  let { top, bottom, left, right } = rect;
  const clip = (box: { top: number; bottom: number; left: number; right: number }) => {
    top = Math.max(top, box.top);
    bottom = Math.min(bottom, box.bottom);
    left = Math.max(left, box.left);
    right = Math.min(right, box.right);
  };

  for (let parent = element.parentElement; parent && win; parent = parent.parentElement) {
    const { overflowX, overflowY } = win.getComputedStyle(parent);
    if (overflowX !== 'visible' || overflowY !== 'visible') {
      clip(parent.getBoundingClientRect());
    }
  }
  clip({
    top: 0,
    bottom: doc.documentElement.clientHeight,
    left: 0,
    right: doc.documentElement.clientWidth,
  });

  // Fully out of view: fall back to the closest edge.
  return {
    top: (top + Math.max(bottom, top)) / 2,
    left: (left + Math.max(right, left)) / 2,
  };
}
