import { useState } from 'react';
import { LocateFixed, Loader2, MapPin, Navigation, Store } from 'lucide-react';
import { useLanguage } from '@/agrismart/i18n';
import { fetchNearbyAgriStores, type NearbyAgriStore } from '@/lib/nearbyAgriStores';

interface Props {
  latitude?: number;
  longitude?: number;
  locationLabel?: string;
}

function getCurrentCoordinates(): Promise<{ latitude: number; longitude: number }> {
  if (!navigator.geolocation) {
    return Promise.reject(new Error('Location is not available in this browser. Add farm coordinates or allow browser location access.'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) => reject(new Error(
        error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location access or add coordinates to your farm profile.'
          : 'Your location could not be determined. Try again or add coordinates to your farm profile.',
      )),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

function mapUrl(latitude: number, longitude: number) {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`;
}

function googleMapsUrl(latitude: number, longitude: number) {
  const query = new URLSearchParams({ api: '1', query: `${latitude},${longitude}` });
  return `https://www.google.com/maps/search/?${query}`;
}

function directionsUrl(from: { latitude: number; longitude: number }, to: NearbyAgriStore) {
  const route = `${from.latitude},${from.longitude};${to.latitude},${to.longitude}`;
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(route)}`;
}

function googleDirectionsUrl(from: { latitude: number; longitude: number }, to: NearbyAgriStore) {
  const query = new URLSearchParams({
    api: '1',
    origin: `${from.latitude},${from.longitude}`,
    destination: to.name,
  });
  if (to.googlePlaceId) query.set('destination_place_id', to.googlePlaceId);
  return `https://www.google.com/maps/dir/?${query}`;
}

export function NearbyAgriStores({ latitude, longitude, locationLabel }: Props) {
  const { t } = useLanguage();
  const [stores, setStores] = useState<NearbyAgriStore[] | null>(null);
  const [provider, setProvider] = useState<'google_maps' | 'openstreetmap' | null>(null);
  const [searchedProviders, setSearchedProviders] = useState<Array<'google_maps' | 'openstreetmap'>>([]);
  const [searchedLocation, setSearchedLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const hasSavedLocation = typeof latitude === 'number' && Number.isFinite(latitude)
    && typeof longitude === 'number' && Number.isFinite(longitude);

  async function searchNearby() {
    setError('');
    setLoading(true);
    try {
      const location = hasSavedLocation
        ? { latitude, longitude }
        : await getCurrentCoordinates();
      setSearchedLocation(location);
      const result = await fetchNearbyAgriStores(location.latitude, location.longitude);
      setStores(result.stores);
      setProvider(result.provider);
      setSearchedProviders(result.searchedProviders);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Nearby store search failed. Please try again.');
      setStores(null);
      setProvider(null);
      setSearchedProviders([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card space-y-4 p-5" aria-labelledby="nearby-stores-heading">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary-50 p-2 text-primary-700"><Store size={20} /></div>
        <div className="min-w-0 flex-1">
          <h2 id="nearby-stores-heading" className="font-semibold text-neutral-800">{t('Nearby pesticide and agricultural supply shops')}</h2>
          <p className="mt-1 text-sm text-neutral-500">
            {locationLabel ? `${t(`Search around ${locationLabel}.`)} ` : ''}
            {t('Find agricultural supply shops using Google Maps when configured, with OpenStreetMap as a fallback. Confirm by phone that a store has a product approved for your crop and pest.')}
          </p>
        </div>
      </div>

      <p className="text-xs text-neutral-400">
        {t('Your coordinates are sent to Google Maps when a server-side API key is configured; if Google returns no matches or is unavailable, OpenStreetMap is queried. Without a Google key, only OpenStreetMap is used. Results are limited to 20 km; distances are straight-line and listings do not confirm pesticide stock or approval.')}
      </p>

      <button type="button" onClick={() => void searchNearby()} disabled={loading} className="btn-secondary inline-flex items-center gap-2 disabled:cursor-wait disabled:opacity-60">
        {loading ? <Loader2 size={16} className="animate-spin" /> : hasSavedLocation ? <MapPin size={16} /> : <LocateFixed size={16} />}
        {loading ? t('Searching nearby…') : hasSavedLocation ? t('Find shops near my farm') : t('Use my location to find shops')}
      </button>

      {error && (
        <div role="alert" className="rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700">
          <p>{t(error)}</p>
          {searchedLocation && (
            <a href={googleMapsUrl(searchedLocation.latitude, searchedLocation.longitude)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-medium">
              {t('Explore this area on Google Maps')} <Navigation size={14} />
            </a>
          )}
        </div>
      )}

      {stores && searchedLocation && stores.length === 0 && (
        <div role="status" className="space-y-2 rounded-xl bg-neutral-50 p-3 text-sm text-neutral-600">
          <p>{t(`No matching shops were found within 20 km using ${searchedProviders.map((item) => item === 'google_maps' ? 'Google Maps' : 'OpenStreetMap').join(' and ')}. This does not mean there are no stores nearby.`)}</p>
          <a href={provider === 'google_maps'
            ? googleMapsUrl(searchedLocation.latitude, searchedLocation.longitude)
            : mapUrl(searchedLocation.latitude, searchedLocation.longitude)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary-700">
            {t(`Explore this area on ${provider === 'google_maps' ? 'Google Maps' : 'OpenStreetMap'}`)} <Navigation size={14} />
          </a>
          {provider === 'openstreetmap' && <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="block text-xs underline">{t('© OpenStreetMap contributors')}</a>}
        </div>
      )}

      {stores && searchedLocation && stores.length > 0 && (
        <ul className="space-y-3">
          {stores.map((store) => (
            <li key={store.id} className="rounded-xl border border-neutral-200 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-neutral-800">{store.name}</p>
                  <p className="text-xs text-neutral-500">{t(store.category)} · {t(store.distanceKm < 1 ? `${Math.round(store.distanceKm * 1000)} m away` : `${store.distanceKm.toFixed(1)} km away`)}</p>
                  {store.address && <p className="mt-1 text-xs text-neutral-500">{store.address}</p>}
                  {provider === 'google_maps'
                    ? <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(store.name)}&query_place_id=${encodeURIComponent(store.googlePlaceId ?? store.id)}`} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-neutral-500 underline">Google Maps</a>
                    : <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-neutral-500 underline">{t('© OpenStreetMap contributors')}</a>}
                </div>
                <a href={provider === 'google_maps'
                  ? googleDirectionsUrl(searchedLocation, store)
                  : directionsUrl(searchedLocation, store)} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary-700">
                  {t('Directions')} <Navigation size={14} />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
