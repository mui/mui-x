import { getGraphemeCount } from './getGraphemeCount';
import { degToRad } from './degToRad';
import { sliceUntil } from './sliceUntil';
import type { ChartsTextAnchor, ChartsTextBaseline } from './getWordsByLines';

const ELLIPSIS = '…';

// Center of the unrotated label relative to its anchor, in fractions of its width and height.
function getHorizontalCenter(textAnchor: ChartsTextAnchor = 'middle', isRtl = false) {
  if (textAnchor === 'middle') {
    return 0;
  }

  return textAnchor === (isRtl ? 'end' : 'start') ? 0.5 : -0.5;
}

function getVerticalCenter(dominantBaseline: ChartsTextBaseline = 'central') {
  if (dominantBaseline === 'central') {
    return 0;
  }

  return dominantBaseline === 'hanging' || dominantBaseline === 'text-before-edge' ? 0.5 : -0.5;
}

export interface RotatedTextBoundsConfig {
  /** Angle, in degrees, in which the text is displayed. */
  angle: number;
  textAnchor?: ChartsTextAnchor;
  dominantBaseline?: ChartsTextBaseline;
  isRtl?: boolean;
}

export interface RotatedTextBounds {
  /** Width of the text bounding box once rotated. */
  width: number;
  /** How far the text extends above its anchor point. */
  above: number;
  /** How far the text extends below its anchor point. */
  below: number;
}

/**
 * Returns the size of a rotated text, and how far it extends on each side of its anchor point.
 *
 * Which side of the anchor the text is drawn on depends on both the text anchoring and the rotation,
 * so `above` and `below` are not necessarily equal. Either of them is negative when the whole text
 * sits on the other side of the anchor point.
 *
 * @param textSize The size of the text before rotation.
 * @param config How the text is anchored and rotated.
 */
export function getRotatedTextBounds(
  textSize: { width: number; height: number },
  config: RotatedTextBoundsConfig,
): RotatedTextBounds {
  const angle = degToRad(config.angle);
  let sin = Math.sin(angle);
  let cos = Math.cos(angle);
  // Avoid a tiny overhang at the SVG edge for exact quarter turns.
  if (config.angle % 90 === 0) {
    sin = Math.round(sin);
    cos = Math.round(cos);
  }

  // A point (x, y) projects to x * sin + y * cos along the vertical axis. The rotated box
  // extends half its projected height in each direction from its center.
  const { width, height } = textSize;
  const center =
    getHorizontalCenter(config.textAnchor, config.isRtl) * width * sin +
    getVerticalCenter(config.dominantBaseline) * height * cos;
  const halfHeight = (Math.abs(width * sin) + Math.abs(height * cos)) / 2;

  return {
    width: Math.abs(width * cos) + Math.abs(height * sin),
    above: halfHeight - center,
    below: halfHeight + center,
  };
}

/** This function finds the best place to clip the text to add an ellipsis.
 *  This function assumes that the {@link doesTextFit} never returns true for longer text after returning false for
 *  shorter text.
 *
 *  @param text Text to ellipsize if needed
 *  @param doesTextFit a function that returns whether a string fits inside a container.
 */
export function ellipsize(text: string, doesTextFit: (text: string) => boolean) {
  if (doesTextFit(text)) {
    return text;
  }

  let shortenedText = text;
  let step = 1;
  let by = 1 / 2;
  const graphemeCount = getGraphemeCount(text);
  let newLength = graphemeCount;
  let lastLength = graphemeCount;
  let longestFittingText: string | null = null;

  do {
    lastLength = newLength;
    newLength = Math.floor(graphemeCount * by);

    if (newLength === 0) {
      break;
    }

    shortenedText = sliceUntil(text, newLength).trim();
    const fits = doesTextFit(shortenedText + ELLIPSIS);
    step += 1;

    if (fits) {
      longestFittingText = shortenedText;
      by += 1 / 2 ** step;
    } else {
      by -= 1 / 2 ** step;
    }
  } while (Math.abs(newLength - lastLength) !== 1);

  return longestFittingText ? longestFittingText + ELLIPSIS : '';
}
