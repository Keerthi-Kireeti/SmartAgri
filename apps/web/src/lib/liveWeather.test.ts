import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLiveWeather, fetchWeatherForCity } from './liveWeather';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('live Open-Meteo weather', () => {
  it('uses the provider current reading and its observation time', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      latitude: 16.3,
      longitude: 80.4,
      timezone: 'Asia/Kolkata',
      current: {
        time: '2026-11-17T11:30',
        temperature_2m: 29.3,
        relative_humidity_2m: 55,
        precipitation: 0,
        wind_speed_10m: 8.4,
        weather_code: 1,
      },
      daily: { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [], precipitation_probability_max: [], wind_speed_10m_max: [], weather_code: [] },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchLiveWeather(16.3, 80.4);

    expect(result.temperature).toBe(29.3);
    expect(result.humidity).toBe(55);
    expect(result.observationTime).toBe('2026-11-17T11:30');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('resolves a typed place name before fetching its weather', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [{ name: 'Guntur', latitude: 16.3, longitude: 80.4 }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        latitude: 16.3,
        longitude: 80.4,
        timezone: 'Asia/Kolkata',
        current: {
          time: '2026-11-17T11:30',
          temperature_2m: 29.3,
          relative_humidity_2m: 55,
          precipitation: 0,
          wind_speed_10m: 8.4,
          weather_code: 1,
        },
        daily: { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [], precipitation_probability_max: [], wind_speed_10m_max: [], weather_code: [] },
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchWeatherForCity('Guntur');

    expect(result.latitude).toBe(16.3);
    expect(result.temperature).toBe(29.3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('falls back to the village and state when a comma-separated address is not geocoded', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [{
        name: 'Addanki',
        admin1: 'Andhra Pradesh',
        admin2: 'Bapatla',
        country: 'India',
        latitude: 15.81,
        longitude: 79.97,
      }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        latitude: 15.81,
        longitude: 79.97,
        timezone: 'Asia/Kolkata',
        current: {
          time: '2026-11-17T11:30',
          temperature_2m: 29.3,
          relative_humidity_2m: 55,
          precipitation: 0,
          wind_speed_10m: 8.4,
          weather_code: 1,
        },
        daily: { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [], precipitation_probability_max: [], wind_speed_10m_max: [], weather_code: [] },
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchWeatherForCity('Addanki,Ongole,AndhraPradesh');
    const fallbackUrl = new URL(fetchMock.mock.calls[1][0]);

    expect(fallbackUrl.searchParams.get('name')).toBe('Addanki, Andhra Pradesh');
    expect(result.resolvedLocation).toBe('Addanki, Bapatla, Andhra Pradesh, India');
    expect(result.latitude).toBe(15.81);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('rejects invalid coordinates before calling the provider', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLiveWeather(91, 80)).rejects.toThrow('valid latitude and longitude');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
