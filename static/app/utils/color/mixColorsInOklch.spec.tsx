import {mixColorsInOklch} from './mixColorsInOklch';

describe('mixColorsInOklch', () => {
  it('returns the base color with none of the other', () => {
    expect(mixColorsInOklch('#7553ff', '#2f2e33', 0)).toBe('#7553FF');
  });

  it('returns the other color with all of it', () => {
    expect(mixColorsInOklch('#7553ff', '#f0369a', 1)).toBe('#F0369A');
  });

  it('moves lightness and chroma by the share', () => {
    expect(mixColorsInOklch('#7553ff', '#2f2e33', 0.4)).toBe('#5549A9');
  });

  it('takes the shorter way around the hue wheel', () => {
    // Red and blue are about 125 degrees apart through magenta, and 235 the other way
    expect(mixColorsInOklch('#ff0000', '#0000ff', 0.5)).toBe('#B200B8');
  });

  it('keeps the hue when mixing in a near-gray, as browsers do', () => {
    expect(mixColorsInOklch('#ffd00e', '#2f2e33', 0.4)).toBe('#A68B34');
    expect(mixColorsInOklch('#67c800', '#e6e5e7', 0.4)).toBe('#9CD67D');
  });

  it("gives a gray the other color's hue", () => {
    expect(mixColorsInOklch('#808080', '#7553ff', 0.5)).toBe('#7771C2');
    expect(mixColorsInOklch('#ffffff', '#000000', 0.5)).toBe('#636363');
  });
});
