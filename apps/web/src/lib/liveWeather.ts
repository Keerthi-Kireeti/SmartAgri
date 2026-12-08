export interface DailyForecast {
  date: string;
  temperatureMax: number;
  temperatureMin: number;
  precipitation: number;
  precipitationProbability: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
}

export interface LiveWeather {
  latitude: number;
  longitude: number;
  resolvedLocation?: string;
  timezone: string;
  temperature: number;
  humidity: number;
  precipitation: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
  observationTime: string;
  fetchedAt: string;
  forecast: DailyForecast[];
}

const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const LOCATION_ALIASES: Record<string, string> = {
  andhrapradesh: 'Andhra Pradesh',
  madhyapradesh: 'Madhya Pradesh',
  uttarpradesh: 'Uttar Pradesh',
  himachalpradesh: 'Himachal Pradesh',
  tamilnadu: 'Tamil Nadu',
  westbengal: 'West Bengal',
  arunachalpradesh: 'Arunachal Pradesh',
};

function formatLocationPart(part: string) {
  const compact = part.toLowerCase().replace(/[\s.-]/g, '');
  return LOCATION_ALIASES[compact] ?? part;
}

export function weatherErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const code = 'code' in error ? Number(error.code) : NaN;
    if (code === 1) return 'Location permission was denied. Allow location access in your browser, or enter your farm location below.';
    if (code === 2) return 'Your location could not be determined. Check device location services, or enter your farm location below.';
    if (code === 3) return 'Location lookup timed out. Try again or enter your farm location below.';
    if ('message' in error && typeof error.message === 'string' && error.message) return error.message;
    if ('name' in error && error.name === 'GeolocationPositionError') return 'Location access failed. Allow browser location access, or enter your farm location below.';
  }
  if (String(error).includes('GeolocationPositionError')) return 'Location access failed. Allow browser location access, or enter your farm location below.';
  return fallback;
}

export function weatherCodeToText(code: number) {
  if (code === 0) return 'Clear';
  if ([1, 2, 3].includes(code)) return 'Partly cloudy';
  if ([45, 48].includes(code)) return 'Fog';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle';
  if ([61, 63, 65, 66, 67].includes(code)) return 'Rain';
  if ([71, 73, 75, 77].includes(code)) return 'Snow';
  if ([80, 81, 82].includes(code)) return 'Rain showers';
  if ([85, 86].includes(code)) return 'Snow showers';
  if ([95, 96, 99].includes(code)) return 'Thunderstorm';
  return 'Unknown';
}

export async function fetchLiveWeather(latitude: number, longitude: number): Promise<LiveWeather> {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('A valid latitude and longitude are required to load weather.');
  }

  const params = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,weather_code',
    forecast_days: '7', timezone: 'auto',
  });
  const response = await fetch(`${WEATHER_URL}?${params}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Weather request failed (${response.status})`);
  const data = await response.json();
  const current = data.current;
  const currentValues = [
    data.latitude,
    data.longitude,
    current?.temperature_2m,
    current?.relative_humidity_2m,
    current?.precipitation,
    current?.wind_speed_10m,
    current?.weather_code,
  ].map(Number);
  if (!current?.time || currentValues.some((value) => !Number.isFinite(value))) {
    throw new Error('Open-Meteo returned incomplete current weather data. Try again shortly.');
  }

  const daily: DailyForecast[] = (data.daily?.time ?? []).map((date: string, i: number) => ({
    date,
    temperatureMax: Number(data.daily.temperature_2m_max[i]),
    temperatureMin: Number(data.daily.temperature_2m_min[i]),
    precipitation: Number(data.daily.precipitation_sum[i] ?? 0),
    precipitationProbability: Number(data.daily.precipitation_probability_max[i] ?? 0),
    windSpeed: Number(data.daily.wind_speed_10m_max[i] ?? 0),
    weatherCode: Number(data.daily.weather_code[i] ?? 0),
    condition: weatherCodeToText(Number(data.daily.weather_code[i] ?? 0)),
  }));
  return {
    latitude: Number(data.latitude), longitude: Number(data.longitude), timezone: data.timezone,
    temperature: Number(data.current.temperature_2m), humidity: Number(data.current.relative_humidity_2m),
    precipitation: Number(data.current.precipitation), windSpeed: Number(data.current.wind_speed_10m),
    weatherCode: Number(data.current.weather_code), condition: weatherCodeToText(Number(data.current.weather_code)),
    observationTime: String(current.time), fetchedAt: new Date().toISOString(), forecast: daily,
  };
}

export async function fetchWeatherForCity(city: string) {
  if (!city.trim()) throw new Error('Enter a city, village, or district to load weather.');
  const parts = city.split(',').map(part => formatLocationPart(part.trim())).filter(Boolean);
  const queries = [...new Set([
    city.trim(),
    ...(parts.length > 1 ? [`${parts[0]}, ${parts.at(-1)}`, `${parts[0]}, India`] : []),
    parts[0],
  ])];
  let requestError: Error | null = null;

  for (const query of queries) {
    const params = new URLSearchParams({ name: query, count: '10', language: 'en', format: 'json' });
    try {
      const response = await fetch(`${GEO_URL}?${params}`, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`Location lookup failed (${response.status})`);
      const data = await response.json();
      const place = data.results?.[0];
      if (!place) continue;

      const weather = await fetchLiveWeather(Number(place.latitude), Number(place.longitude));
      const label = [place.name, place.admin2, place.admin1, place.country]
        .filter((value, index, values) => value && values.indexOf(value) === index)
        .join(', ');
      return { ...weather, resolvedLocation: label };
    } catch (error) {
      requestError = error instanceof Error ? error : new Error(String(error));
      if (query === queries.at(-1)) throw requestError;
    }
  }

  if (requestError) throw requestError;
  throw new Error(`Location not found: ${city}. Try the village or town name with its state, or use GPS.`);
}

export async function refreshFarmWeather(
  profile: { latitude?: number; longitude?: number; locationName: string },
  useDeviceLocation = false,
) {
  if (useDeviceLocation) {
    const position = await getBrowserLocation();
    return fetchLiveWeather(position.coords.latitude, position.coords.longitude);
  }
  if (typeof profile.latitude === 'number' && Number.isFinite(profile.latitude)
    && typeof profile.longitude === 'number' && Number.isFinite(profile.longitude)) {
    return fetchLiveWeather(profile.latitude, profile.longitude);
  }
  if (profile.locationName.trim()) return fetchWeatherForCity(profile.locationName);
  throw new Error('Set your farm location or choose Use GPS to load current weather.');
}

export function getBrowserLocation(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Location access is not available in this browser. Enter your farm location to load weather.'));
      return;
    }
    const rejectWithFriendlyMessage = (error: unknown) => reject(new Error(weatherErrorMessage(error, 'Could not access your location. Enter your farm location below.')));
    try {
      navigator.geolocation.getCurrentPosition(resolve, rejectWithFriendlyMessage, { enableHighAccuracy: false, timeout: 30000, maximumAge: 5 * 60 * 1000 });
    } catch (error) {
      rejectWithFriendlyMessage(error);
    }
  });
}
