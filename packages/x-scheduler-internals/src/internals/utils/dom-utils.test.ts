import { describe, it, expect, afterEach, vi } from 'vitest';
import { mockElementBounds } from 'test/utils/scheduler';
import { getVisibleCenter } from './dom-utils';

describe('getVisibleCenter', () => {
  let container: HTMLElement | null = null;

  function setup(parameters: { scrollers?: number; bodyStyle?: string } = {}) {
    const { scrollers: scrollerCount = 1, bodyStyle = '' } = parameters;
    Object.defineProperties(document.documentElement, {
      clientWidth: { value: 1000, configurable: true },
      clientHeight: { value: 800, configurable: true },
    });
    document.body.setAttribute('style', bodyStyle);

    const scrollers: HTMLElement[] = [];
    let parent: HTMLElement = document.body;
    for (let i = 0; i < scrollerCount; i += 1) {
      const scroller = document.createElement('div');
      scroller.style.overflow = 'auto';
      parent.appendChild(scroller);
      scrollers.push(scroller);
      parent = scroller;
    }
    const element = document.createElement('div');
    parent.appendChild(element);
    container = scrollers[0] ?? element;
    return { scrollers, element };
  }

  afterEach(() => {
    container?.remove();
    container = null;
    document.body.removeAttribute('style');
    Reflect.deleteProperty(document.documentElement, 'clientWidth');
    Reflect.deleteProperty(document.documentElement, 'clientHeight');
    vi.restoreAllMocks();
  });

  it('should return the center of an element that is fully in view', () => {
    const { scrollers, element } = setup();
    mockElementBounds(scrollers[0], { top: 0, left: 0, width: 1000, height: 800 });
    mockElementBounds(element, { top: 100, left: 200, width: 100, height: 50 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 125, left: 250 });
  });

  it('should clip the element by its scrollable ancestor on both axes', () => {
    const { scrollers, element } = setup();
    mockElementBounds(scrollers[0], { top: 100, left: 200, width: 400, height: 300 });
    // Taller and wider than the scroller, and scrolled.
    mockElementBounds(element, { top: -500, left: -1000, width: 5000, height: 1440 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 250, left: 400 });
  });

  it('should clip the element by every scrollable ancestor', () => {
    const { scrollers, element } = setup({ scrollers: 2 });
    mockElementBounds(scrollers[0], { top: 100, left: 0, width: 300, height: 300 });
    mockElementBounds(scrollers[1], { top: 0, left: 100, width: 600, height: 200 });
    mockElementBounds(element, { top: -500, left: -1000, width: 5000, height: 1440 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 150, left: 200 });
  });

  it('should clip the element by the viewport when no ancestor scrolls', () => {
    const { element } = setup({ scrollers: 0 });
    mockElementBounds(element, { top: 600, left: 900, width: 400, height: 400 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 700, left: 950 });
  });

  it('should not clip the element by the box of the body', () => {
    const { element } = setup({ scrollers: 0, bodyStyle: 'overflow: hidden' });
    // A body shorter than its content, with the page scrolled.
    vi.spyOn(document.body, 'getBoundingClientRect').mockReturnValue({
      top: -900,
      bottom: -100,
      left: 0,
      right: 1000,
    } as DOMRect);
    mockElementBounds(element, { top: 100, left: 200, width: 100, height: 50 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 125, left: 250 });
  });

  it('should not clip the element by an ancestor that does not clip its overflow', () => {
    const { scrollers, element } = setup();
    scrollers[0].style.overflow = 'visible';
    mockElementBounds(scrollers[0], { top: 100, left: 200, width: 50, height: 20 });
    mockElementBounds(element, { top: 100, left: 200, width: 400, height: 300 });

    expect(getVisibleCenter(element)).to.deep.equal({ top: 250, left: 400 });
  });

  it.each([
    { axis: 'x', overflowX: 'clip', overflowY: 'visible', top: 350, left: 400 },
    { axis: 'y', overflowX: 'visible', overflowY: 'clip', top: 250, left: 600 },
  ])(
    'should only clip the element on the $axis axis when its ancestor only clips that axis',
    ({ overflowX, overflowY, top, left }) => {
      const { scrollers, element } = setup();
      scrollers[0].style.overflowX = overflowX;
      scrollers[0].style.overflowY = overflowY;
      mockElementBounds(scrollers[0], { top: 100, left: 200, width: 400, height: 300 });
      // Overflows the ancestor on both axes.
      mockElementBounds(element, { top: 100, left: 200, width: 1000, height: 500 });

      expect(getVisibleCenter(element)).to.deep.equal({ top, left });
    },
  );

  it.each([
    { name: 'above', rect: { top: -300, left: 300, width: 100, height: 50 }, top: 100, left: 350 },
    { name: 'below', rect: { top: 900, left: 300, width: 100, height: 50 }, top: 400, left: 350 },
    { name: 'left of', rect: { top: 200, left: 0, width: 100, height: 50 }, top: 225, left: 200 },
    {
      name: 'right of',
      rect: { top: 200, left: 700, width: 100, height: 50 },
      top: 225,
      left: 600,
    },
  ])(
    'should return the closest point in view when the element is $name the scroller',
    ({ rect, top, left }) => {
      const { scrollers, element } = setup();
      mockElementBounds(scrollers[0], { top: 100, left: 200, width: 400, height: 300 });
      mockElementBounds(element, rect);

      expect(getVisibleCenter(element)).to.deep.equal({ top, left });
    },
  );
});
