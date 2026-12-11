export interface PestTreatmentGuidance {
  activeIngredient: string | null;
  guidance: string;
  registryUrl?: string;
}

const INDIA_PESTICIDE_REGISTRY =
  'https://ppqs.gov.in/divisions/cib-rc/registered-products';

const beneficialDetections = new Set(['bees', 'wasps', 'earthworms']);

export function getPestTreatmentGuidance(label: string): PestTreatmentGuidance {
  const pest = label.trim().toLowerCase();

  if (pest === 'caterpillars') {
    return {
      activeIngredient: 'Bacillus thuringiensis var. kurstaki (Bt)',
      guidance:
        'A biological insecticide candidate for susceptible caterpillar larvae. The image label does not identify the caterpillar species or prove this crop is on a product label; verify both before use. No dose is provided.',
      registryUrl: INDIA_PESTICIDE_REGISTRY,
    };
  }

  if (beneficialDetections.has(pest)) {
    return {
      activeIngredient: null,
      guidance:
        'This detector class can include beneficial organisms. Do not apply pesticide to treat this detection; verify the identification and protect pollinators and soil life.',
    };
  }

  if (pest === 'moths') {
    return {
      activeIngredient: null,
      guidance:
        'An adult moth detection does not identify a damaging caterpillar species. Check for larvae and crop damage first; an active ingredient cannot be selected from this image label alone.',
    };
  }

  return {
    activeIngredient: null,
    guidance:
      'This broad detector class is not a confirmed pest species. Check the crop and visible damage, then verify an active ingredient whose Indian product label lists both that crop and pest before treating.',
  };
}
