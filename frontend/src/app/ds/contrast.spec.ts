import { colourProblems, contrast, tint } from './contrast';
import { EXAMPLE_BANK, GOTANDEM } from './theme.service';

describe('theme colour rules', () => {
  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });

  it('accepts the GoTandem and Example Bank themes', () => {
    expect(colourProblems(GOTANDEM.colors)).toEqual([]);
    expect(colourProblems(EXAMPLE_BANK.colors)).toEqual([]);
  });

  it('refuses a pale primary and a primary that looks like status green', () => {
    expect(colourProblems({ ...GOTANDEM.colors, primary: '#7CC4CB' })[0]).toContain('White text on the primary colour');
    expect(colourProblems({ ...GOTANDEM.colors, primary: '#2F7A35' }).join(' ')).toContain('green');
  });

  it('makes a pale tint', () => {
    expect(tint('#000000', 0.5)).toBe('#808080');
  });
});
