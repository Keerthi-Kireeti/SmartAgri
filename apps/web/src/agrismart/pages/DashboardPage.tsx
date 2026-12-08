import { useCallback, useEffect, useState } from 'react';
import type { RouteKey } from '@/types';
import { Badge } from '@/components/Badge';
import { ProgressBar } from '@/components/ProgressBar';
import { loadFarmState, saveFarmState, addActivity } from '@/lib/farmState';
import { calculateHealth, calculatePestRisk, optimizeResources, estimateYield } from '@/lib/farmEngine';
import { fetchLiveWeather, fetchWeatherForCity, getBrowserLocation, weatherErrorMessage } from '@/lib/liveWeather';
import { isCloudConfigured } from '@/lib/supabase';
import { useFarmState } from '@/lib/useFarmState';
import { LocalizedContent } from '@/agrismart/i18n';
import { Sprout, Thermometer, CloudRain, Droplets, Wheat, HeartPulse, Bug, ScanSearch, ArrowRight, RefreshCw, MapPin, Wind, BarChart3 } from 'lucide-react';

interface Props { onNavigate: (route: RouteKey) => void; }

export function DashboardPage({ onNavigate }: Props) {
  const farm = useFarmState();
  const weather = farm.weather;
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const refreshWeather = useCallback(async (useDeviceLocation = false, recordActivity = false) => {
    setLoading(true); setMessage('');
    try {
      const current = loadFarmState();
      let latitude = current.profile.latitude;
      let longitude = current.profile.longitude;
      if (useDeviceLocation) {
        const position = await getBrowserLocation();
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
      }

      const live = Number.isFinite(latitude) && Number.isFinite(longitude)
        ? await fetchLiveWeather(latitude!, longitude!)
        : current.profile.locationName.trim()
          ? await fetchWeatherForCity(current.profile.locationName)
          : null;
      if (!live) throw new Error('No farm location is saved. Use my GPS or enter your farm location in Farmer & Farm Details.');
      saveFarmState({
        weather: live,
        profile: { ...current.profile, latitude: live.latitude, longitude: live.longitude },
      });
      if (recordActivity) {
        addActivity({ type: 'weather', title: 'Weather refreshed', detail: `${live.temperature.toFixed(1)}°C, ${live.humidity}% humidity, ${live.condition}` });
      }
    } catch (error) {
      setMessage(weatherErrorMessage(error, 'Unable to refresh weather. Check your location permission and internet connection.'));
    }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const hasSavedLocation = () => {
      const { latitude, longitude, locationName } = loadFarmState().profile;
      return (Number.isFinite(latitude) && Number.isFinite(longitude)) || Boolean(locationName.trim());
    };
    const initialRefresh = window.setTimeout(() => {
      if (hasSavedLocation()) void refreshWeather();
      else setMessage('No farm location is saved. Use my GPS or enter your farm location in Farmer & Farm Details.');
    }, 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && hasSavedLocation()) void refreshWeather();
    }, 5 * 60 * 1000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
    };
  }, [refreshWeather]);

  const health = farm.profileConfigured && weather ? calculateHealth(farm.inputs, weather, farm.analysis?.pestDisease, farm.analysis?.confidence ?? 0) : null;
  const pest = farm.profileConfigured && weather ? calculatePestRisk(farm.inputs.crop, farm.inputs.growthStage, weather) : null;
  const resources = pest && weather ? optimizeResources(farm.inputs, weather, pest.score) : null;
  const yieldEstimate = health !== null && weather ? estimateYield(farm.inputs, weather, health) : null;
  const cards = [
    ['Temperature', weather ? `${weather.temperature.toFixed(1)}°` : '—', 'C', Thermometer],
    ['Humidity', weather ? `${Math.round(weather.humidity)}` : '—', '%', CloudRain],
    ['Rainfall', weather ? weather.precipitation.toFixed(1) : '—', 'mm', Droplets],
    ['Wind', weather ? weather.windSpeed.toFixed(1) : '—', 'km/h', Wind],
    ['Current Crop', farm.profileConfigured ? farm.inputs.crop : 'Not set', '', Wheat],
    ['Farm Health', health === null ? '—' : `${health}`, '%', HeartPulse],
  ] as const;
  const hasCoordinates = Number.isFinite(farm.profile.latitude) && Number.isFinite(farm.profile.longitude);
  const locationLabel = farm.profile.locationName || (hasCoordinates ? 'GPS location' : 'Location not set');

  return <LocalizedContent><div className="space-y-6">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center"><Sprout size={24} className="text-white" /></div>
        <div><h1 className="text-xl sm:text-2xl font-bold text-neutral-800">Welcome back, {farm.profile.farmerName.split(' ')[0]}</h1><p className="text-sm text-neutral-400 mt-0.5 flex items-center gap-1"><MapPin size={13}/>{farm.profile.farmName} • {locationLabel}{hasCoordinates && ` · GPS ${farm.profile.latitude!.toFixed(4)}, ${farm.profile.longitude!.toFixed(4)}`}</p></div>
      </div>
      <div className="flex flex-wrap gap-2 items-center"><span className={`text-xs px-2.5 py-1.5 rounded-full border ${isCloudConfigured?'bg-success-50 border-success-100 text-success-700':'bg-warning-50 border-warning-100 text-warning-700'}`}>{isCloudConfigured?'Cloud configured':'Local mode'}</span><button onClick={() => void refreshWeather(true, true)} disabled={loading} className="btn-secondary flex items-center gap-2"><MapPin size={16}/> {loading ? 'Finding location…' : 'Use my GPS'}</button><button onClick={() => void refreshWeather(false, true)} disabled={loading} className="btn-secondary flex items-center gap-2"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/> {loading ? 'Updating' : 'Refresh weather'}</button></div>
    </div>

    {message && <div className="p-3 rounded-xl bg-warning-50 border border-warning-100 text-sm text-warning-700">{message}</div>}

    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map(([label,value,unit,Icon])=><div key={label} className="card p-4"><div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center mb-3"><Icon size={18}/></div><p className="text-xs font-medium text-neutral-400 uppercase tracking-wide">{label}</p><div className="mt-1 flex items-baseline gap-1"><span className="text-xl font-bold text-neutral-800">{value}</span><span className="text-sm text-neutral-400">{unit}</span></div></div>)}
    </div>

    <div className="grid lg:grid-cols-3 gap-5">
      <div className="card p-5 lg:col-span-2"><div className="flex justify-between items-center mb-4"><div><h2 className="font-semibold text-neutral-800">Farm Intelligence</h2><p className="text-xs text-neutral-400">Rule-based estimates from saved inputs and current weather</p></div>{pest && <Badge variant={pest.level==='High'?'error':pest.level==='Moderate'?'warning':'success'}><Bug size={12}/> Pest {pest.level}</Badge>}</div>
        {weather && farm.profileConfigured && pest && health !== null && yieldEstimate !== null ? <div className="grid sm:grid-cols-3 gap-4"><div className="rounded-xl bg-neutral-50 p-4"><p className="text-xs text-neutral-400">Crop health estimate</p><p className="text-2xl font-bold mt-1">{health}%</p><ProgressBar value={health} className="mt-3"/></div><div className="rounded-xl bg-neutral-50 p-4"><p className="text-xs text-neutral-400">Pest-risk estimate</p><p className="text-2xl font-bold mt-1">{pest.score}/100</p><ProgressBar value={pest.score} className="mt-3"/></div><div className="rounded-xl bg-neutral-50 p-4"><p className="text-xs text-neutral-400">Yield estimate</p><p className="text-2xl font-bold mt-1">{yieldEstimate}</p><p className="text-xs text-neutral-400">tonnes · heuristic only</p></div></div> : <p className="text-sm text-neutral-500">{farm.profileConfigured?'Add your farm location and refresh weather before viewing estimates.':'Save your farm details before viewing farm estimates.'}</p>}
      </div>
      <div className="card p-5"><h2 className="font-semibold text-neutral-800">Today&apos;s resources</h2>{resources ? <div className="space-y-4 mt-4"><div><div className="flex justify-between text-sm"><span>Water estimate</span><b>{resources.totalWaterLDay.toLocaleString()} L/day</b></div><ProgressBar value={Math.min(100,resources.waterLPerHaDay/12)} className="mt-2"/></div><div><div className="flex justify-between text-sm"><span>Fertilizer estimate</span><b>{resources.totalFertilizerKg} kg</b></div><ProgressBar value={Math.min(100,resources.fertilizerKgPerHa)} className="mt-2"/></div><div><div className="flex justify-between text-sm"><span>Pest-control planning</span><b>{resources.totalPesticideL} L</b></div><ProgressBar value={Math.min(100,resources.pesticideLPerHa*20)} className="mt-2"/></div></div> : <p className="text-sm text-neutral-500 mt-4">Load weather to calculate resource estimates.</p>}</div>
    </div>

    <div><div className="flex items-center justify-between mb-3"><h2 className="font-semibold text-neutral-800">Quick actions</h2><button onClick={()=>onNavigate('analytics')} className="text-sm text-primary-600 flex items-center gap-1">Analytics <ArrowRight size={14}/></button></div><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{[
      ['Crop Recommendation','Use soil + weather to rank crops','crop-recommendation',Sprout],['Crop Image Analysis','Analyze a fresh field photo','crop-image-analysis',ScanSearch],['Pest Detection','Calculate current pest pressure','pest-detection',Bug],['Smart Plan','Generate today’s farm plan','smart-plan',BarChart3]
    ].map(([title,desc,route,Icon])=>{const I=Icon as typeof Sprout; return <button key={title as string} onClick={()=>onNavigate(route as RouteKey)} className="card card-hover p-5 text-left"><I size={24} className="text-primary-600"/><h3 className="font-semibold mt-4">{title as string}</h3><p className="text-sm text-neutral-400 mt-1">{desc as string}</p><span className="text-sm text-primary-600 font-medium mt-4 inline-flex items-center gap-1">Open <ArrowRight size={14}/></span></button>})}</div></div>

    <div className="card p-5"><div className="flex items-center justify-between"><div><h2 className="font-semibold text-neutral-800">Weather forecast</h2><p className="text-xs text-neutral-400">Open-Meteo · checked every five minutes while this page is open</p></div><Badge variant={weather ? 'success' : 'warning'}>{weather ? 'Weather loaded' : 'Unavailable'}</Badge></div>{weather?.forecast?.length ? <><p className="mt-2 text-xs text-neutral-500">Provider observation: {weather.observationTime.replace('T', ' ')} ({weather.timezone}) · fetched {new Date(weather.fetchedAt).toLocaleTimeString()}</p><div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mt-4">{weather.forecast.map(d=><div key={d.date} className="rounded-xl bg-neutral-50 p-3 text-center"><p className="text-[11px] text-neutral-400">{new Date(d.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})}</p><p className="font-bold mt-1">{Math.round(d.temperatureMax)}° / {Math.round(d.temperatureMin)}°</p><p className="text-[11px] text-secondary-600 mt-1">{d.precipitation} mm</p><p className="text-[10px] text-neutral-400 mt-1">{d.condition}</p></div>)}</div></> : <p className="text-sm text-neutral-400 mt-4">Use GPS or save a farm location to load the forecast.</p>}</div>
  </div></LocalizedContent>;
}
