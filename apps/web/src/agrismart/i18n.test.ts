import { describe, expect, it } from 'vitest';
import { translateText } from './i18n';

describe('translateText', () => {
  it('translates supported Telugu UI copy and preserves English as the default', () => {
    expect(translateText('Sign Out', 'తెలుగు')).toBe('సైన్ అవుట్');
    expect(translateText('Sign Out', 'English')).toBe('Sign Out');
  });

  it('translates dynamic greetings while preserving the user name', () => {
    expect(translateText('Welcome back, Ravi', 'తెలుగు')).toBe('తిరిగి స్వాగతం, Ravi');
  });

  it('leaves unrecognized text unchanged instead of showing an empty label', () => {
    expect(translateText('A new untranslated label', 'తెలుగు')).toBe('A new untranslated label');
  });
});
