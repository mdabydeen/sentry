import type {Theme} from '@sentry/scraps/theme';

import {mixColorsInOklch} from 'sentry/utils/color/mixColorsInOklch';

/**
 * How much of the theme's text color goes into a low confidence stretch of a
 * line. The text color is dark in a light theme and light in a dark one, so
 * the stretch is darker or lighter than the line, whichever stands out
 */
const TEXT_COLOR_SHARE = 0.4;

/**
 * The color of a low confidence stretch of a line: the line's color, mixed in
 * OKLCH with some of the theme's text color
 */
export function lowConfidenceLineColor(lineColor: string, theme: Theme): string {
  return mixColorsInOklch(lineColor, theme.tokens.content.primary, TEXT_COLOR_SHARE);
}
