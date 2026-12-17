// eslint-disable-next-line no-restricted-imports
import color from 'color';

import {bisectBoundary} from 'sentry/utils/number/bisectBoundary';

import {fromOklchInGamut, toOklch} from './oklch';

type Options = {
  /**
   * Multiplies the color's chroma. Shades of a color look grayer than the color
   * itself, so a small boost keeps them reading as the same color
   */
  chromaScale?: number;
};

/**
 * A shade of `baseColor` with at least `minContrast` WCAG contrast against it. The
 * shade keeps the color's OKLCH hue, and only its lightness changes. It's the
 * lightest darker shade that reaches the contrast, or the darkest lighter shade
 * when no darker shade does. OKLCH rather than HSL, because HSL visibly shifts
 * some hues as lightness changes
 */
export function findContrastingColorInHue(
  baseColor: string,
  minContrast: number,
  {chromaScale = 1}: Options = {}
): string {
  const base = color(baseColor);
  const [baseLightness, baseChroma, hue] = toOklch(base);
  const chroma = baseChroma * chromaScale;
  // The shade is returned as a hex, so the contrast is measured on the rounded
  // hex. Rounding can otherwise drop it just under `minContrast`
  const shadeHex = (lightness: number) =>
    fromOklchInGamut([lightness, chroma, hue]).hex();
  const meetsContrast = (lightness: number) =>
    base.contrast(color(shadeHex(lightness))) >= minContrast;

  // There's no formula for the lightness that gives a contrast. Contrast comes
  // from sRGB luminance, and the path from OKLCH lightness to luminance runs
  // through a matrix, a cube, a gamma curve, and the gamut fit in
  // `fromOklchInGamut`. The contrast does grow steadily as the shade moves away
  // from the base color's lightness, though, so a binary search over lightness
  // finds the shade that just reaches it

  const darkerLightness = bisectBoundary(0, baseLightness, meetsContrast, 'low');
  if (meetsContrast(darkerLightness)) {
    return shadeHex(darkerLightness);
  }

  return shadeHex(bisectBoundary(baseLightness, 100, meetsContrast, 'high'));
}
