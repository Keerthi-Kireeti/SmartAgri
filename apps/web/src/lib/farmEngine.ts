export type SoilType = 'Sandy' | 'Loamy' | 'Clay' | 'Black' | 'Red';
export type GrowthStage = 'Seedling' | 'Vegetative' | 'Tillering' | 'Flowering' | 'Fruiting';

export interface FarmInputs {
  soilType: SoilType;
  soilPh: number;
  areaHectares: number;
  crop: string;
  growthStage: GrowthStage;
}

export interface WeatherInput {
  temperature: number;
  humidity: number;
  precipitation: number;
  windSpeed?: number;
}

export interface CropProfile {
  ph: [number, number];
  temp: [number, number];
  rainfall: [number, number];
  soil: SoilType[];
  baseYield: number;
  water: number;
  fertilizer: number;
}

export const cropProfiles: Record<string, CropProfile> = {
  Paddy: { ph: [5.5, 7.0], temp: [20, 35], rainfall: [800, 2500], soil: ['Loamy', 'Clay'], baseYield: 4.2, water: 900, fertilizer: 110 },
  Maize: { ph: [5.5, 7.5], temp: [18, 32], rainfall: [500, 1200], soil: ['Loamy', 'Black'], baseYield: 5.0, water: 650, fertilizer: 100 },
  Tomato: { ph: [5.5, 7.0], temp: [18, 30], rainfall: [400, 800], soil: ['Loamy', 'Red'], baseYield: 3.5, water: 550, fertilizer: 90 },
  Potato: { ph: [5.0, 6.5], temp: [15, 25], rainfall: [500, 750], soil: ['Loamy', 'Sandy'], baseYield: 18, water: 500, fertilizer: 80 },
  Groundnut: { ph: [5.5, 7.0], temp: [22, 30], rainfall: [500, 1000], soil: ['Sandy', 'Red'], baseYield: 2.0, water: 500, fertilizer: 65 },
  Cotton: { ph: [5.8, 8.0], temp: [21, 35], rainfall: [500, 1000], soil: ['Black', 'Loamy'], baseYield: 2.5, water: 700, fertilizer: 90 },
  Chilli: { ph: [5.5, 7.0], temp: [20, 32], rainfall: [600, 1200], soil: ['Loamy', 'Red'], baseYield: 2.2, water: 600, fertilizer: 85 },
  Soybean: { ph: [6.0, 7.5], temp: [20, 30], rainfall: [500, 900], soil: ['Loamy', 'Black'], baseYield: 2.4, water: 550, fertilizer: 70 },
};

export const supportedCrops = Object.keys(cropProfiles);

const stageFactor: Record<GrowthStage, number> = { Seedling: 0.65, Vegetative: 0.85, Tillering: 1, Flowering: 1.15, Fruiting: 1.05 };

export function recommendCrops(inputs: Omit<FarmInputs, 'crop' | 'growthStage'>, weather: WeatherInput) {
  const annualRainProxy = Math.max(0, weather.precipitation * 365 * 1.8);
  return Object.entries(cropProfiles).map(([crop, p]) => {
    const phScore = Math.max(0, 100 - Math.abs(inputs.soilPh - (p.ph[0] + p.ph[1]) / 2) * 28);
    const tempDistance = weather.temperature < p.temp[0] ? p.temp[0] - weather.temperature : weather.temperature > p.temp[1] ? weather.temperature - p.temp[1] : 0;
    const tempScore = Math.max(20, 100 - tempDistance * 8);
    const rainDistance = annualRainProxy < p.rainfall[0] ? p.rainfall[0] - annualRainProxy : annualRainProxy > p.rainfall[1] ? annualRainProxy - p.rainfall[1] : 0;
    const rainScore = Math.max(25, 100 - rainDistance / 20);
    const soilScore = p.soil.includes(inputs.soilType) ? 100 : 55;
    const confidence = Math.round(phScore * 0.3 + tempScore * 0.25 + rainScore * 0.2 + soilScore * 0.25);
    const suitability = confidence >= 85 ? 'Excellent' : confidence >= 75 ? 'Very Good' : confidence >= 65 ? 'Good' : 'Moderate';
    return { crop, confidence, suitability, season: 'Current conditions', reason: `Soil ${inputs.soilType}, pH ${inputs.soilPh}, ${weather.temperature.toFixed(1)}°C and ${weather.humidity}% humidity.` };
  }).sort((a, b) => b.confidence - a.confidence);
}

export function estimateYield(inputs: FarmInputs, weather: WeatherInput, health = 100) {
  const profile = cropProfiles[inputs.crop];
  if (!profile) return null;
  const tempOk = weather.temperature >= profile.temp[0] && weather.temperature <= profile.temp[1];
  const soilOk = inputs.soilPh >= profile.ph[0] && inputs.soilPh <= profile.ph[1];
  const stress = (tempOk ? 1 : 0.88) * (soilOk ? 1 : 0.9) * (0.75 + health / 400);
  return Number((profile.baseYield * stress * inputs.areaHectares).toFixed(2));
}

export function calculatePestRisk(crop: string, stage: GrowthStage, weather: WeatherInput) {
  const cropLower = crop.toLowerCase();
  let score = 18;
  const factors: string[] = [];
  if (weather.humidity >= 80) { score += 28; factors.push('very high humidity'); }
  else if (weather.humidity >= 70) { score += 18; factors.push('high humidity'); }
  else if (weather.humidity >= 60) { score += 8; factors.push('moderate humidity'); }
  if (weather.temperature >= 24 && weather.temperature <= 32) { score += 18; factors.push('favorable temperature'); }
  if (weather.precipitation >= 5) { score += 15; factors.push('recent rainfall'); }
  if ((weather.windSpeed ?? 0) >= 25) { score -= 8; factors.push('strong wind can suppress some flying pests'); }
  if (['Tillering', 'Flowering', 'Fruiting'].includes(stage)) { score += 10; factors.push(`${stage.toLowerCase()} stage increases scouting importance`); }
  if (cropLower.includes('paddy')) { factors.push('paddy pest profile applied'); }
  score = Math.max(5, Math.min(98, score));
  const level = score >= 70 ? 'High' : score >= 45 ? 'Moderate' : 'Low';
  const pest = cropLower.includes('paddy') ? 'Brown Planthopper' : cropLower.includes('tomato') ? 'Whitefly / Aphid complex' : cropLower.includes('cotton') ? 'Bollworm / whitefly pressure' : 'Crop-specific insect pressure';
  return { score, level, pest, factors };
}

export function calculateHealth(inputs: FarmInputs, weather: WeatherInput, disease?: string | null, diseaseConfidence = 0) {
  const profile = cropProfiles[inputs.crop];
  if (!profile) return null;
  let score = 92;
  if (inputs.soilPh < profile.ph[0] || inputs.soilPh > profile.ph[1]) score -= 8;
  if (weather.humidity > 85) score -= 4;
  if (weather.temperature < profile.temp[0] || weather.temperature > profile.temp[1]) score -= 6;
  if (weather.precipitation > 30) score -= 4;
  if (disease && !/healthy|no disease/i.test(disease)) score -= Math.round(Math.min(28, diseaseConfidence * 0.28));
  return Math.max(35, Math.min(98, score));
}

export function optimizeResources(inputs: FarmInputs, weather: WeatherInput, pestScore: number) {
  const profile = cropProfiles[inputs.crop];
  if (!profile) return null;
  const rainfallReduction = Math.min(0.45, weather.precipitation / 40);
  const waterPerHa = Math.max(220, Math.round(profile.water * stageFactor[inputs.growthStage] * (1 - rainfallReduction)));
  const phPenalty = inputs.soilPh < profile.ph[0] || inputs.soilPh > profile.ph[1] ? 1.08 : 1;
  const fertilizer = Math.round(profile.fertilizer * stageFactor[inputs.growthStage] * phPenalty);
  const pesticide = Number(Math.max(0.3, 2.5 * (pestScore / 100)).toFixed(1));
  return {
    waterLPerHaDay: waterPerHa,
    fertilizerKgPerHa: fertilizer,
    pesticideLPerHa: pesticide,
    totalWaterLDay: Math.round(waterPerHa * inputs.areaHectares),
    totalFertilizerKg: Math.round(fertilizer * inputs.areaHectares),
    totalPesticideL: Number((pesticide * inputs.areaHectares).toFixed(1)),
  };
}

export function makeSmartPlan(inputs: FarmInputs, weather: WeatherInput, health = 90) {
  if (!cropProfiles[inputs.crop]) return null;
  const risk = calculatePestRisk(inputs.crop, inputs.growthStage, weather);
  const resources = optimizeResources(inputs, weather, risk.score);
  if (!resources) return null;
  const yieldEstimate = estimateYield(inputs, weather, health);
  if (yieldEstimate === null) return null;
  const actions = [
    weather.precipitation >= 5 ? 'Delay or reduce irrigation after measurable rainfall.' : `Schedule approximately ${resources.totalWaterLDay.toLocaleString()} L/day across the farm.`,
    `Apply approximately ${resources.totalFertilizerKg} kg fertilizer for the selected area and growth stage, following local soil-test guidance.`,
    risk.score >= 70 ? `Scout the crop closely for ${risk.pest}; use integrated pest management before any chemical intervention.` : 'Continue weekly scouting and use threshold-based pest management.',
    health < 70 ? 'Prioritize affected plants and capture follow-up photos to track recovery.' : 'Maintain routine crop monitoring and photograph representative plants weekly.',
  ];
  return { risk, resources, yieldEstimate, health, actions, steps: actions };
}
