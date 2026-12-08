export interface NearbyAgriStore {
  id: string;
  name: string;
  category: 'Agricultural supply shop' | 'Garden centre';
  latitude: number;
  longitude: number;
  distanceKm: number;
  address?: string;
  googlePlaceId?: string;
}

export type NearbyStoreProvider = 'google_maps' | 'openstreetmap';

export interface NearbyAgriStoreSearch {
  provider: NearbyStoreProvider;
  searchedProviders: NearbyStoreProvider[];
  stores: NearbyAgriStore[];
}

export const NEARBY_STORE_SEARCH_RADIUS_METERS = 20_000;

export function distanceBetweenCoordinatesKm(fromLat: number, fromLon: number, toLat: number, toLon: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = radians(toLat - fromLat);
  const longitudeDelta = radians(toLon - fromLon);
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(fromLat)) * Math.cos(radians(toLat)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function isNearbyAgriStore(value: unknown): value is NearbyAgriStore {
  if (typeof value !== 'object' || value === null) return false;
  const store = value as Record<string, unknown>;
  return typeof store.id === 'string'
    && typeof store.name === 'string'
    && (store.category === 'Agricultural supply shop' || store.category === 'Garden centre')
    && typeof store.latitude === 'number' && Number.isFinite(store.latitude)
    && typeof store.longitude === 'number' && Number.isFinite(store.longitude)
    && typeof store.distanceKm === 'number' && Number.isFinite(store.distanceKm)
    && (store.address === undefined || typeof store.address === 'string')
    && (store.googlePlaceId === undefined || typeof store.googlePlaceId === 'string');
}

export async function fetchNearbyAgriStores(latitude: number, longitude: number): Promise<NearbyAgriStoreSearch> {
  const response = await fetch('/api/nearby-stores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude, longitude }),
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    const message = typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
      ? data.error
      : `Nearby store search failed (${response.status}).`;
    throw new Error(message);
  }
  if (typeof data !== 'object' || data === null || !('stores' in data) || !('provider' in data)
    || !('searchedProviders' in data)
    || (data.provider !== 'google_maps' && data.provider !== 'openstreetmap')
    || !Array.isArray(data.searchedProviders)
    || data.searchedProviders.length === 0
    || !data.searchedProviders.every((provider) => provider === 'google_maps' || provider === 'openstreetmap')
    || !Array.isArray(data.stores) || !data.stores.every(isNearbyAgriStore)) {
    throw new Error('The nearby-store service returned an invalid response.');
  }
  return { provider: data.provider, searchedProviders: data.searchedProviders, stores: data.stores };
}
