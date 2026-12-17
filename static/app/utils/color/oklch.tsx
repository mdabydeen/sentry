// eslint-disable-next-line no-restricted-imports
import color, {type ColorInstance} from 'color';

import {bisectBoundary} from 'sentry/utils/number/bisectBoundary';

/**
 * A color in `color`'s OKLCH units: lightness from 0 to 100, chroma from 0 to
 * about 40, and hue in degrees
 */
export type Oklch = [lightness: number, chroma: number, hue: number];

export function toOklch(instance: ColorInstance): Oklch {
  const [lightness = 0, chroma = 0, hue = 0] = withOk(instance).oklch().array();
  return [lightness, chroma, hue];
}

/**
 * The OKLCH color with as much of `chroma` as sRGB can show. Converting to sRGB
 * clips each channel separately, which shifts the hue, so this lowers the chroma
 * until the color fits instead
 */
export function fromOklchInGamut([lightness, chroma, hue]: Oklch): ColorInstance {
  const fromOklch = (candidate: number) =>
    color([lightness, candidate, hue], OKLCH_MODEL);

  const fits = (candidate: number) => {
    const oklch = fromOklch(candidate);
    const [l1 = 0, a1 = 0, b1 = 0] = withOk(oklch).oklab().array();
    const [l2 = 0, a2 = 0, b2 = 0] = withOk(oklch.rgb()).oklab().array();
    return Math.hypot(l1 - l2, a1 - a2, b1 - b2) < GAMUT_TOLERANCE;
  };

  return fromOklch(fits(chroma) ? chroma : bisectBoundary(0, chroma, fits, 'low'));
}

/**
 * How far clipping to sRGB can move a color before it counts as out of gamut,
 * in `color`'s OKLab units, where lightness runs from 0 to 100
 */
const GAMUT_TOLERANCE = 0.05;

// `color` supports OKLab and OKLCH, but its types don't list them
const OKLCH_MODEL = 'oklch' as Parameters<typeof color>[1];
type OkColorInstance = ColorInstance & {oklab(): ColorInstance; oklch(): ColorInstance};
function withOk(instance: ColorInstance): OkColorInstance {
  return instance as OkColorInstance;
}
