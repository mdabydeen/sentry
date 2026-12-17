// eslint-disable-next-line no-restricted-imports
import color from 'color';

import {fromOklchInGamut, toOklch, type Oklch} from './oklch';

/**
 * Mixes `share` of `otherColor` into `baseColor` in OKLCH, like CSS
 * `color-mix(in oklch, baseColor, otherColor share)`, and returns a hex. Hue
 * takes the shorter way around the wheel. A gray has no hue of its own, so it
 * takes the other color's
 */
export function mixColorsInOklch(
  baseColor: string,
  otherColor: string,
  share: number
): string {
  const base = toOklch(color(baseColor));
  const other = toOklch(color(otherColor));
  const mix = (from: number, to: number) => from + (to - from) * share;

  const [baseHue, otherHue] = [
    isGray(base) ? other[2] : base[2],
    isGray(other) ? base[2] : other[2],
  ];
  // The difference in hue the shorter way, from -180 to 180 degrees
  const hueDifference = ((((otherHue - baseHue) % 360) + 540) % 360) - 180;

  return fromOklchInGamut([
    mix(base[0], other[0]),
    mix(base[1], other[1]),
    (baseHue + hueDifference * share + 360) % 360,
  ]).hex();
}

/**
 * Below this chroma, in `color`'s units (0.02 in CSS units), a color counts as
 * a gray. Browsers treat near-grays like the theme's text colors this way in
 * `color-mix`, so mixing them in darkens or lightens a color without turning
 * it toward their faint hue
 */
const GRAY_CHROMA = 2;

function isGray([, chroma]: Oklch): boolean {
  return chroma < GRAY_CHROMA;
}
