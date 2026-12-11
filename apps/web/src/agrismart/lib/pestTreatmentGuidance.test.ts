import { describe, expect, it } from 'vitest';
import { getPestTreatmentGuidance } from './pestTreatmentGuidance';

describe('getPestTreatmentGuidance', () => {
  it('offers a label-verification candidate for caterpillar detections without inventing a dose', () => {
    const guidance = getPestTreatmentGuidance('Caterpillars');

    expect(guidance.activeIngredient).toBe('Bacillus thuringiensis var. kurstaki (Bt)');
    expect(guidance.guidance).toContain('verify both before use');
    expect(guidance.guidance).not.toMatch(/\d+\s*(ml|g|kg|l)\b/i);
    expect(guidance.registryUrl).toContain('ppqs.gov.in');
  });

  it.each(['Bees', 'Wasps', 'Earthworms'])('does not recommend pesticide for beneficial %s detections', label => {
    const guidance = getPestTreatmentGuidance(label);

    expect(guidance.activeIngredient).toBeNull();
    expect(guidance.guidance).toContain('Do not apply pesticide');
  });

  it('does not treat a broad beetle label as a confirmed pest species', () => {
    const guidance = getPestTreatmentGuidance('Beetles');

    expect(guidance.activeIngredient).toBeNull();
    expect(guidance.guidance).toContain('not a confirmed pest species');
  });
});
