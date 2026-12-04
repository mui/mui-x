import { describe, it, expect, afterEach } from 'vitest';
import { getVisibleCenter } from './dom-utils';

function mockRect(
  element: Element,
  rect: { top: number; left: number; width: number; height: number },
) {
  element.getBoundingClientRect = () =>
    ({
      ...rect,
      bottom: rect.top + rect.height,
      right: rect.left + rect.width,
      x: rect.left,
      y: rect.top,
      toJSON: () => {},
    }) as DOMRect;
}

describe('getVisibleCenter', () => {
  const viewport = { clientWidth: 1000, clientHeight: 800 };

  function setup(scrollerStyle = 'overflow: auto') {
    Object.defineProperties(document.documentElement, {
      clientWidth: { value: viewport.clientWidth, configurable: true },
      clientHeight: { value: viewport.clientHeight, configurable: true },
    });
    const scroller = document.createElement('div');
    scroller.setAttribute('style', scrollerStyle);
    const element = document.createElement('div');
    scroller.appendChild(element);
    document.body.appendChild(scroller);
    return { scroller, element };
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('should return the center of an element that is fully in view', () => {
    const { scroller, element } = setup();
    mockRect(scroller, { top: 0, left: 0, width: 1000, height: 800 });
    mockRect(element, { top: 100, left: 200, width: 100, height: 50 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 125, left: 250 });
  });

  it('should clip the element by its scrollable ancestors on both axes', () => {
    const { scroller, element } = setup();
    mockRect(scroller, { top: 100, left: 200, width: 400, height: 300 });
    // Taller and wider than the scroller, and scrolled.
    mockRect(element, { top: -500, left: -1000, width: 5000, height: 1440 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 250, left: 400 });
  });

  it('should clip the element by the viewport when no ancestor scrolls', () => {
    const { scroller, element } = setup('');
    mockRect(scroller, { top: 0, left: 0, width: 100, height: 100 });
    mockRect(element, { top: 600, left: 900, width: 400, height: 400 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 700, left: 950 });
  });

  it('should return the closest edge when the element is fully out of view', () => {
    const { scroller, element } = setup();
    mockRect(scroller, { top: 100, left: 200, width: 400, height: 300 });
    mockRect(element, { top: 900, left: 300, width: 100, height: 50 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 900, left: 350 });
  });
});
