import {
  distanceBetweenCoordinatesKm,
  NEARBY_STORE_SEARCH_RADIUS_METERS,
  type NearbyAgriStore,
} from './nearbyAgriStores';

const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const AGRICULTURAL_SHOP_TYPES = [
  'agrarian',
  'agricultural',
  'agricultural_supplies',
  'agriculture',
  'animal_feed',
  'seeds',
];
const TRADE_TYPES = ['agricultural_machinery', 'agricultural_supplies', 'animal_feed', 'seeds'];

interface OverpassElement {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
  remark?: string;
}

function addressFromTags(tags: Record<string, string>) {
  const address = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'],
    tags['addr:city'],
  ].filter(Boolean).join(', ');
  return address || undefined;
}

function categoryFromTags(tags: Record<string, string>): NearbyAgriStore['category'] | undefined {
  if (tags.shop === 'garden_centre') return 'Garden centre';
  if (AGRICULTURAL_SHOP_TYPES.includes(tags.shop ?? '') || TRADE_TYPES.includes(tags.trade ?? '')) {
    return 'Agricultural supply shop';
  }
  return undefined;
}

function parseStores(data: OverpassResponse, latitude: number, longitude: number): NearbyAgriStore[] {
  if (!Array.isArray(data.elements)) {
    throw new Error(data.remark || 'OpenStreetMap returned an invalid store-search response.');
  }

  return data.elements.flatMap((element) => {
    const tags = element.tags ?? {};
    const category = categoryFromTags(tags);
    if (!category) return [];
    const storeLatitude = element.lat ?? element.center?.lat;
    const storeLongitude = element.lon ?? element.center?.lon;
    if (typeof storeLatitude !== 'number' || typeof storeLongitude !== 'number'
      || !Number.isFinite(storeLatitude) || !Number.isFinite(storeLongitude)) return [];

    return [{
      id: `${element.type}/${element.id}`,
      name: tags.name || category,
      category,
      latitude: storeLatitude,
      longitude: storeLongitude,
      distanceKm: distanceBetweenCoordinatesKm(latitude, longitude, storeLatitude, storeLongitude),
      address: addressFromTags(tags),
    }];
  }).sort((left, right) => left.distanceKm - right.distanceKm).slice(0, 5);
}

export async function fetchOpenStreetMapStores(latitude: number, longitude: number): Promise<NearbyAgriStore[]> {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('A valid location is required to search for nearby stores.');
  }

  const shopTypes = [...AGRICULTURAL_SHOP_TYPES, 'garden_centre'].join('|');
  const query = `[out:json][timeout:10];(nwr(around:${NEARBY_STORE_SEARCH_RADIUS_METERS},${latitude},${longitude})["shop"~"^(${shopTypes})$"];nwr(around:${NEARBY_STORE_SEARCH_RADIUS_METERS},${latitude},${longitude})["trade"~"^(${TRADE_TYPES.join('|')})$"];);out center tags;`;
  let lastError: unknown;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
        headers: {
          Accept: '*/*',
          'User-Agent': 'FarmWiseAI/0.1.0 (nearby agricultural store lookup)',
        },
        signal: AbortSignal.timeout(12_000),
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`OpenStreetMap returned ${response.status}.`);
      return parseStores(await response.json() as OverpassResponse, latitude, longitude);
    } catch (error) {
      lastError = error;
    }
  }

  const detail = lastError instanceof Error ? lastError.message : 'Unknown provider error.';
  throw new Error(`OpenStreetMap store search is temporarily unavailable. ${detail}`);
}
