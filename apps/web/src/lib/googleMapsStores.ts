import { z } from 'zod';
import {
  distanceBetweenCoordinatesKm,
  NEARBY_STORE_SEARCH_RADIUS_METERS,
  type NearbyAgriStore,
} from './nearbyAgriStores';

const GOOGLE_PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const GOOGLE_PLACES_FIELD_MASK = 'places.id,places.displayName,places.formattedAddress,places.location';

const googlePlacesResponseSchema = z.object({
  places: z.array(z.object({
    id: z.string().min(1),
    displayName: z.object({ text: z.string().min(1) }).optional(),
    formattedAddress: z.string().optional(),
    location: z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }).optional(),
  })).optional().default([]),
});

export async function fetchGoogleMapsStores(
  latitude: number,
  longitude: number,
  apiKey: string | undefined = process.env.GOOGLE_MAPS_API_KEY,
): Promise<NearbyAgriStore[]> {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('A valid location is required to search for nearby stores.');
  }
  if (!apiKey?.trim()) {
    throw new Error('Google Maps Places API is not configured.');
  }

  const response = await fetch(GOOGLE_PLACES_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': GOOGLE_PLACES_FIELD_MASK,
    },
    body: JSON.stringify({
      textQuery: 'agricultural supply store',
      rankPreference: 'DISTANCE',
      maxResultCount: 20,
      locationBias: {
        circle: {
          center: { latitude, longitude },
          radius: NEARBY_STORE_SEARCH_RADIUS_METERS,
        },
      },
    }),
    signal: AbortSignal.timeout(8_000),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Google Maps Places returned ${response.status}.`);
  }

  const parsed = googlePlacesResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error('Google Maps Places returned an invalid store-search response.');
  }

  return parsed.data.places.flatMap((place) => {
    if (!place.location) return [];
    const distanceKm = distanceBetweenCoordinatesKm(
      latitude,
      longitude,
      place.location.latitude,
      place.location.longitude,
    );
    if (distanceKm > NEARBY_STORE_SEARCH_RADIUS_METERS / 1000) return [];

    return [{
      id: place.id,
      googlePlaceId: place.id,
      name: place.displayName?.text ?? 'Agricultural supply shop',
      category: 'Agricultural supply shop' as const,
      latitude: place.location.latitude,
      longitude: place.location.longitude,
      distanceKm,
      address: place.formattedAddress,
    }];
  }).sort((left, right) => left.distanceKm - right.distanceKm).slice(0, 5);
}
