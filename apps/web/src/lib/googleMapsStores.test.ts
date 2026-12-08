import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchGoogleMapsStores } from './googleMapsStores';
import { searchNearbyAgriStores } from './nearbyStoreSearch';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Google Maps nearby agricultural stores', () => {
  it('searches by proximity and excludes places beyond the supported radius', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      places: [
        { id: 'near', displayName: { text: 'Near Farm Supply' }, location: { latitude: 16.3, longitude: 80.4 } },
        { id: 'far', displayName: { text: 'Far Farm Supply' }, location: { latitude: 16.5, longitude: 80.4 } },
        { id: 'nearer', displayName: { text: 'Nearby Agri Store' }, formattedAddress: 'Guntur', location: { latitude: 16.301, longitude: 80.4 } },
      ],
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const stores = await fetchGoogleMapsStores(16.3, 80.4, 'test-api-key');

    expect(stores).toHaveLength(2);
    expect(stores[0]).toMatchObject({
      id: 'near',
      googlePlaceId: 'near',
      name: 'Near Farm Supply',
      distanceKm: 0,
    });
    expect(stores[1]).toMatchObject({ id: 'nearer', address: 'Guntur' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://places.googleapis.com/v1/places:searchText');
    expect(new Headers(init?.headers).get('X-Goog-Api-Key')).toBe('test-api-key');
    expect(new Headers(init?.headers).get('X-Goog-FieldMask')).toBe(
      'places.id,places.displayName,places.formattedAddress,places.location',
    );
    expect(JSON.parse(String(init?.body))).toMatchObject({
      textQuery: 'agricultural supply store',
      rankPreference: 'DISTANCE',
      locationBias: { circle: { radius: 20_000, center: { latitude: 16.3, longitude: 80.4 } } },
    });
  });

  it('falls back to OpenStreetMap when Google has no matching places', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ places: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        elements: [{
          id: 8,
          type: 'node',
          lat: 16.3,
          lon: 80.4,
          tags: { shop: 'agrarian', name: 'Mapped Farm Supply' },
        }],
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchNearbyAgriStores(16.3, 80.4, 'test-api-key');

    expect(result).toMatchObject({
      provider: 'openstreetmap',
      searchedProviders: ['google_maps', 'openstreetmap'],
      stores: [{ name: 'Mapped Farm Supply' }],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('falls back to OpenStreetMap when Google Places is unavailable', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ elements: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchNearbyAgriStores(16.3, 80.4, 'test-api-key');

    expect(result).toMatchObject({
      provider: 'openstreetmap',
      searchedProviders: ['google_maps', 'openstreetmap'],
      stores: [],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uses OpenStreetMap directly when no Google API key is configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ elements: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchNearbyAgriStores(16.3, 80.4, undefined);

    expect(result).toEqual({ provider: 'openstreetmap', searchedProviders: ['openstreetmap'], stores: [] });
    expect(String(fetchMock.mock.calls[0][0])).toContain('overpass.private.coffee');
  });

  it('rejects invalid coordinates and missing keys before calling Google', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchGoogleMapsStores(91, 80, 'test-api-key')).rejects.toThrow('valid location');
    await expect(fetchGoogleMapsStores(16.3, 80.4, undefined)).rejects.toThrow('not configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
