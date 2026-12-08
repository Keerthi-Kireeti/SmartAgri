import type { NearbyAgriStoreSearch } from './nearbyAgriStores';
import { fetchGoogleMapsStores } from './googleMapsStores';
import { fetchOpenStreetMapStores } from './openStreetMapStores';

export async function searchNearbyAgriStores(
  latitude: number,
  longitude: number,
  googleMapsApiKey: string | undefined = process.env.GOOGLE_MAPS_API_KEY,
): Promise<NearbyAgriStoreSearch> {
  const searchedProviders: NearbyAgriStoreSearch['searchedProviders'] = [];
  if (googleMapsApiKey?.trim()) {
    searchedProviders.push('google_maps');
    try {
      const stores = await fetchGoogleMapsStores(latitude, longitude, googleMapsApiKey);
      if (stores.length > 0) return { provider: 'google_maps', searchedProviders, stores };
    } catch (error) {
      console.warn('google_places_lookup_error', error instanceof Error ? error.message : 'unknown provider error');
    }
  }

  searchedProviders.push('openstreetmap');
  return {
    provider: 'openstreetmap',
    searchedProviders,
    stores: await fetchOpenStreetMapStores(latitude, longitude),
  };
}
