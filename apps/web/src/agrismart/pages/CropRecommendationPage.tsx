import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { ProgressBar } from '@/components/ProgressBar';
import { Badge } from '@/components/Badge';
import { Sprout, Sliders, Lightbulb, CheckCircle2, LocateFixed, Loader2, MapPin } from 'lucide-react';
import { fetchWeatherForCity, weatherErrorMessage } from '@/lib/liveWeather';
import { recommendCrops } from '@/lib/farmEngine';
import { loadFarmState, saveFarmState } from '@/lib/farmState';
import { useFarmState } from '@/lib/useFarmState';
import { useLiveFarmWeather } from '@/lib/useLiveFarmWeather';
import { LocalizedContent } from '@/agrismart/i18n';

const suitabilityVariant: Record<string, 'success' | 'info' | 'warning'> = { Excellent: 'success', 'Very Good': 'info', Good: 'info', Moderate: 'warning' };

export function CropRecommendationPage() {
  const saved = useFarmState();
  const { refresh: refreshWeather, refreshing: loadingWeather, error: weatherRefreshError } = useLiveFarmWeather();
  const [soilType, setSoilType] = useState(saved.inputs.soilType);
  const [soilPh, setSoilPh] = useState(String(saved.inputs.soilPh));
  const [area, setArea] = useState(String(saved.inputs.areaHectares));
  const [location, setLocation] = useState(saved.profile.locationName);
  const weather = saved.weather;
  const [error, setError] = useState('');
  const [loadingLocation, setLoadingLocation] = useState(false);
  const inputsValid = Number.isFinite(Number(soilPh)) && Number(soilPh) >= 3 && Number(soilPh) <= 10 && Number.isFinite(Number(area)) && Number(area) > 0;
  const results = saved.profileConfigured && weather && inputsValid ? recommendCrops({ soilType, soilPh: Number(soilPh), areaHectares: Number(area) }, weather) : [];

  const validateInputs = () => {
    if (inputsValid) return true;
    setError('Enter a soil pH from 3 to 10 and a farm area greater than 0 hectares.');
    return false;
  };

  const loadWeatherFromDevice = async () => {
    if (!validateInputs()) return;
    setError('');
    const live = await refreshWeather(true);
    if (!live) return;
    saveFarmState({
      inputs: { ...loadFarmState().inputs, soilType, soilPh: Number(soilPh), areaHectares: Number(area) },
    });
  };

  const loadWeatherFromCity = async () => {
    if (!validateInputs()) return;
    if (!location.trim()) { setError('Enter a city, village, or district to load local weather.'); return; }
    setLoadingLocation(true);
    setError('');
    try {
      const live = await fetchWeatherForCity(location.trim());
      setLocation(live.resolvedLocation ?? location.trim());
      saveFarmState({ weather: live, profile: { ...loadFarmState().profile, locationName: live.resolvedLocation ?? location.trim(), latitude: live.latitude, longitude: live.longitude }, inputs: { ...loadFarmState().inputs, soilType, soilPh: Number(soilPh), areaHectares: Number(area) } });
    } catch (cause) {
      setError(weatherErrorMessage(cause, 'Unable to find weather for that location. Try a nearby city or district.'));
    } finally { setLoadingLocation(false); }
  };

  const calculate = () => {
    if (!weather || !validateInputs()) return;
    const current = saved;
    const inputs = { ...current.inputs, soilType, soilPh: Number(soilPh), areaHectares: Number(area) };
    saveFarmState({ profileConfigured: true, inputs });
  };

  return (
    <LocalizedContent><div className="space-y-6">
      <PageHeader title="Crop Recommendation" subtitle="Dynamic crop suitability from farmer inputs and live weather" icon={<Sprout size={22} />} />

      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4"><Sliders size={18} className="text-primary-600" /><h3 className="text-base font-semibold text-neutral-800">Field Parameters</h3><Badge variant="success">Live Engine</Badge></div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="rounded-xl bg-neutral-50 p-4"><span className="text-xs text-neutral-400">Soil pH</span><input className="mt-1 w-full bg-transparent text-lg font-bold outline-none" type="number" min="3" max="10" step="0.1" value={soilPh} onChange={e => setSoilPh(e.target.value)} aria-invalid={!inputsValid} /></label>
          <label className="rounded-xl bg-neutral-50 p-4"><span className="text-xs text-neutral-400">Soil Type</span><select className="mt-1 w-full bg-transparent text-lg font-bold outline-none" value={soilType} onChange={e => setSoilType(e.target.value as typeof soilType)}><option>Sandy</option><option>Loamy</option><option>Clay</option><option>Black</option><option>Red</option></select></label>
          <label className="rounded-xl bg-neutral-50 p-4"><span className="text-xs text-neutral-400">Farm Area</span><input className="mt-1 w-full bg-transparent text-lg font-bold outline-none" type="number" min="0.1" step="0.1" value={area} onChange={e => setArea(e.target.value)} aria-invalid={!inputsValid} /><span className="text-xs text-primary-600">hectares</span></label>
          <div className="rounded-xl bg-neutral-50 p-4"><p className="text-xs text-neutral-400">Live Weather</p><p className="text-lg font-bold text-neutral-700">{weather ? `${weather.temperature.toFixed(1)}°C` : 'Not loaded'}</p><p className="text-xs text-primary-600">{weather ? `${weather.humidity}% humidity · ${weather.condition}` : 'Use location below'}</p>{weather?.resolvedLocation && <p className="mt-1 text-[11px] text-neutral-500">{weather.resolvedLocation}</p>}{weather && <p className="mt-1 text-[10px] text-neutral-400">Observed {new Date(weather.observationTime).toLocaleString()}</p>}</div>
        </div>
        <div className="flex flex-wrap gap-3 mt-5">
          <button onClick={loadWeatherFromDevice} disabled={loadingWeather} className="btn-secondary flex items-center gap-2">{loadingWeather ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />} Use My Live Weather</button>
          <button onClick={calculate} disabled={!weather || !inputsValid} className="btn-primary flex items-center gap-2"><Lightbulb size={16} /> Calculate Recommendations</button>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label className="relative flex-1"><MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"/><input className="input-field w-full pl-9" value={location} onChange={event => setLocation(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void loadWeatherFromCity(); } }} placeholder="City, village, or district" aria-label="Farm location"/></label>
          <button onClick={loadWeatherFromCity} disabled={loadingWeather || loadingLocation} className="btn-secondary">{loadingLocation ? 'Finding location…' : loadingWeather ? 'Loading weather…' : 'Use this location'}</button>
        </div>
        {(error || weatherRefreshError) && <p role="alert" className="mt-3 rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700">{error || weatherRefreshError}</p>}
      </div>

      <div>
        <div className="flex items-center gap-2 mb-4"><Lightbulb size={18} className="text-accent-500" /><h3 className="text-base font-semibold text-neutral-800">Recommended Crops</h3><span className="text-xs text-neutral-400">Calculated from current inputs</span></div>
        {results.length === 0 ? <div className="card p-8 text-center text-sm text-neutral-500">{!saved.profileConfigured?'Save verified farm details before using these example starting inputs.':!weather?'Load live weather before calculating recommendations.':'Enter valid field parameters to calculate recommendations.'}</div> : <div className="space-y-3">{results.map((rec, i) => <div key={rec.crop} className="card card-hover p-5 animate-fade-in" style={{ animationDelay: `${i * 50}ms` }}><div className="flex flex-col sm:flex-row sm:items-center gap-4"><div className="flex items-center gap-4 flex-1"><div className="w-12 h-12 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Sprout size={24} /></div><div className="flex-1"><div className="flex items-center gap-2 flex-wrap"><h4 className="text-base font-semibold text-neutral-800">{rec.crop}</h4><Badge variant={suitabilityVariant[rec.suitability]}>{rec.suitability}</Badge></div><p className="text-sm text-neutral-400 mt-1">{rec.reason}</p></div></div><div className="sm:w-40"><div className="flex items-center justify-between mb-1.5"><span className="text-xs text-neutral-400 font-medium">Suitability</span><span className="text-sm font-bold text-neutral-700">{rec.confidence}%</span></div><ProgressBar value={rec.confidence} color={rec.confidence > 85 ? 'success' : rec.confidence > 75 ? 'primary' : 'warning'} size="sm" /></div></div></div>)}</div>}
      </div>

      {results[0] && <div className="rounded-2xl bg-primary-50 border border-primary-100 p-5 flex items-start gap-3"><CheckCircle2 size={20} className="text-primary-600 flex-shrink-0 mt-0.5" /><div><p className="text-sm font-semibold text-primary-800">Calculated Recommendation</p><p className="text-sm text-primary-700 mt-1">Current inputs produce the highest suitability score for <strong>{results[0].crop}</strong>. This is a decision-support calculation and should be combined with a local soil test and agronomic guidance.</p></div></div>}
    </div></LocalizedContent>
  );
}
