import { describe, expect, it } from 'vitest';
import { translateText } from './i18n';

describe('translateText', () => {
  it('translates supported Telugu UI copy and preserves English as the default', () => {
    expect(translateText('Sign Out', 'తెలుగు')).toBe('సైన్ అవుట్');
    expect(translateText('Sign Out', 'English')).toBe('Sign Out');
    expect(translateText('How much water should I use?', 'తెలుగు')).toBe('ఎంత నీరు ఉపయోగించాలి?');
    expect(translateText('Seedling', 'తెలుగు')).toBe('మొలక దశ');
    expect(translateText('Email address', 'తెలుగు')).toBe('ఇమెయిల్ చిరునామా');
  });

  it('translates dynamic greetings while preserving the user name', () => {
    expect(translateText('Welcome back, Ravi', 'తెలుగు')).toBe('తిరిగి స్వాగతం, Ravi');
  });

  it('leaves unrecognized text unchanged instead of showing an empty label', () => {
    expect(translateText('A new untranslated label', 'తెలుగు')).toBe('A new untranslated label');
  });

  it('localizes dynamic advisor counts while keeping their values intact', () => {
    expect(translateText('3 tracked', 'తెలుగు')).toBe('3 నమోదు చేసినవి');
    expect(translateText('2 logged', 'తెలుగు')).toBe('2 నమోదు చేశారు');
  });

  it('translates resource-page labels and dynamic pest-risk details', () => {
    expect(translateText('Area', 'తెలుగు')).toBe('విస్తీర్ణం');
    expect(translateText('Save plan', 'తెలుగు')).toBe('ప్రణాళికను భద్రపరచండి');
    expect(translateText('High', 'తెలుగు')).toBe('అధికం');
    expect(translateText('Your current Paddy crop', 'తెలుగు')).toBe('Your current వరి crop');
    expect(translateText('tillering stage increases scouting importance', 'తెలుగు'))
      .toBe('పిలకలు వేసే దశలో పరిశీలనకు ప్రాధాన్యత పెరుగుతుంది');
  });

  it('translates nearby agricultural shop guidance and error states', () => {
    expect(translateText('Nearby pesticide and agricultural supply shops', 'తెలుగు'))
      .toBe('సమీపంలోని పురుగుమందులు, వ్యవసాయ సరఫరా దుకాణాలు');
    expect(translateText('Nearby store listings are temporarily unavailable. Please try again shortly.', 'తెలుగు'))
      .toBe('సమీప దుకాణాల జాబితాలు తాత్కాలికంగా అందుబాటులో లేవు. కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.');
    expect(translateText('Explore this area on Google Maps', 'తెలుగు'))
      .toBe('ఈ ప్రాంతాన్ని Google Maps‌లో చూడండి');
    expect(translateText('Explore this area on OpenStreetMap', 'తెలుగు'))
      .toBe('ఈ ప్రాంతాన్ని OpenStreetMapలో చూడండి');
    expect(translateText('Agricultural supply shop', 'తెలుగు')).toBe('వ్యవసాయ సరఫరా దుకాణం');
    expect(translateText('1.2 km away', 'తెలుగు')).toBe('1.2 కి.మీ. దూరంలో');
    expect(translateText('Search around Vijayawada.', 'తెలుగు'))
      .toBe('Vijayawada ప్రాంతం చుట్టూ శోధించండి.');
    expect(translateText('Nearby store search failed (502).', 'తెలుగు'))
      .toBe('సమీప దుకాణాల శోధన విఫలమైంది (502). మళ్లీ ప్రయత్నించండి.');
    expect(translateText('Partly cloudy', 'తెలుగు')).toBe('కొంత మేఘావృతం');
  });

  it('translates every farm profile and reminder select option', () => {
    const options = [
      'Seedling', 'Vegetative', 'Tillering', 'Flowering', 'Fruiting',
      'Sandy', 'Loamy', 'Clay', 'Black', 'Red',
      'Paddy', 'Maize', 'Tomato', 'Potato', 'Groundnut', 'Cotton', 'Chilli', 'Soybean',
      'Watering / inspection', 'Pest-treatment follow-up',
    ];

    for (const option of options) {
      expect(translateText(option, 'తెలుగు'), option).not.toBe(option);
    }
  });
});
