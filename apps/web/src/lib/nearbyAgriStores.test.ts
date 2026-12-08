import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOpenStreetMapStores } from './openStreetMapStores';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('nearby agricultural supply stores', () => {
  it('returns the five closest mapped shops and supports way center coordinates', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      elements: [
        { id: 2, type: 'way', center: { lat: 16.31, lon: 80.4 }, tags: { shop: 'agrarian', name: 'Farm Supply', 'addr:city': 'Guntur' } },
        { id: 1, type: 'node', lat: 16.3, lon: 80.4, tags: { shop: 'garden_centre' } },
        ...Array.from({ length: 5 }, (_, index) => ({
          id: index + 10,
          type: 'node',
          lat: 16.32 + index * 0.01,
          lon: 80.4,
          tags: { shop: 'agrarian' },
        })),
        { id: 99, type: 'node', lat: 16.3, lon: 80.4, tags: { shop: 'supermarket' } },
      ],
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const stores = await fetchOpenStreetMapStores(16.3, 80.4);

    expect(stores).toHaveLength(5);
    expect(stores[0]).toMatchObject({
      id: 'node/1',
      category: 'Garden centre',
      name: 'Garden centre',
      distanceKm: 0,
    });
    expect(stores[1]).toMatchObject({ id: 'way/2', name: 'Farm Supply', address: 'Guntur' });
    expect(stores[0].distanceKm).toBeLessThan(stores[1].distanceKm);
  });

  it('includes alternate agricultural supplier and feed-shop tags', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      elements: [
        { id: 3, type: 'node', lat: 16.305, lon: 80.4, tags: { trade: 'agricultural_supplies', name: 'Agri Mart' } },
        { id: 4, type: 'node', lat: 16.306, lon: 80.4, tags: { shop: 'animal_feed', name: 'Feed Store' } },
        { id: 5, type: 'node', lat: 16.307, lon: 80.4, tags: { shop: 'supermarket', name: 'Unrelated shop' } },
      ],
    }), { status: 200 })));

    await expect(fetchOpenStreetMapStores(16.3, 80.4)).resolves.toEqual([
      expect.objectContaining({ id: 'node/3', name: 'Agri Mart', category: 'Agricultural supply shop' }),
      expect.objectContaining({ id: 'node/4', name: 'Feed Store', category: 'Agricultural supply shop' }),
    ]);
  });

  it('rejects invalid coordinates before contacting OpenStreetMap', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchOpenStreetMapStores(91, 80)).rejects.toThrow('valid location');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tries the backup Overpass host when the primary is at capacity', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('busy', { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ elements: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchOpenStreetMapStores(16.3, 80.4)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('overpass.private.coffee');
    expect(String(fetchMock.mock.calls[1][0])).toContain('overpass-api.de');
  });

  it('surfaces provider outages instead of returning an empty success state', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('busy', { status: 429 })));

    await expect(fetchOpenStreetMapStores(16.3, 80.4)).rejects.toThrow('OpenStreetMap store search is temporarily unavailable');
  });
});
