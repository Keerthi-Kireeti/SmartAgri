import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveFarmState } from './farmState';
import { refreshFarmWeather, weatherErrorMessage, type LiveWeather } from './liveWeather';
import { useFarmState } from './useFarmState';

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

function isStale(weather: LiveWeather | null) {
  if (!weather) return true;
  const fetchedAt = Date.parse(weather.fetchedAt);
  return !Number.isFinite(fetchedAt) || Date.now() - fetchedAt >= REFRESH_INTERVAL_MS;
}

export function useLiveFarmWeather() {
  const farm = useFarmState();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const weatherRef = useRef(farm.weather);
  const { farmerName, farmName, locationName, areaHectares, latitude, longitude } = farm.profile;
  const profile = useMemo(
    () => ({ farmerName, farmName, locationName, areaHectares, latitude, longitude }),
    [farmerName, farmName, locationName, areaHectares, latitude, longitude],
  );

  useEffect(() => {
    weatherRef.current = farm.weather;
  }, [farm.weather]);

  const refresh = useCallback(async (useDeviceLocation = false) => {
    setRefreshing(true);
    setError('');
    try {
      const weather = await refreshFarmWeather(profile, useDeviceLocation);
      saveFarmState({
        weather,
        ...(useDeviceLocation ? {
          profile: { ...profile, latitude: weather.latitude, longitude: weather.longitude },
        } : {}),
      });
      return weather;
    } catch (cause) {
      setError(weatherErrorMessage(cause, 'Unable to refresh current weather.'));
      return null;
    } finally {
      setRefreshing(false);
    }
  }, [profile]);

  useEffect(() => {
    const hasSavedLocation = Boolean(
      (typeof latitude === 'number' && typeof longitude === 'number')
      || locationName.trim(),
    );
    if (!farm.profileConfigured || !hasSavedLocation) return;

    const refreshIfStale = () => {
      if (document.visibilityState === 'visible' && isStale(weatherRef.current)) void refresh();
    };
    refreshIfStale();
    const interval = window.setInterval(refreshIfStale, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshIfStale);
    };
  }, [farm.profileConfigured, latitude, longitude, locationName, refresh]);

  return { error, refresh, refreshing };
}
