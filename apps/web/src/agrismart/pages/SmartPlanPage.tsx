import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/Badge';
import { addActivity, saveFarmState } from '@/lib/farmState';
import { calculateHealth, makeSmartPlan, supportedCrops, type FarmInputs } from '@/lib/farmEngine';
import { ClipboardList, Download, CheckCircle2, Droplets, Bug, Wheat, CloudRain, RefreshCw, Loader2 } from 'lucide-react';
import { useFarmState } from '@/lib/useFarmState';
import { useLiveFarmWeather } from '@/lib/useLiveFarmWeather';
import { LocalizedContent } from '@/agrismart/i18n';

const growthStages: FarmInputs['growthStage'][] = ['Seedling', 'Vegetative', 'Tillering', 'Flowering', 'Fruiting'];

export function SmartPlanPage() {
  const farm = useFarmState();
  const { refresh, refreshing, error: weatherError } = useLiveFarmWeather();
  const weather = farm.profileConfigured ? farm.weather : null;
  const hasLocation = Boolean(
    (typeof farm.profile.latitude === 'number' && typeof farm.profile.longitude === 'number')
    || farm.profile.locationName.trim(),
  );
  const analysisMatchesCrop = farm.analysis?.crop.toLowerCase() === farm.inputs.crop.toLowerCase();
  const analysisIsUsable = analysisMatchesCrop && !/needs expert review|unrecognized/i.test(farm.analysis?.pestDisease ?? '');
  const health = weather
    ? calculateHealth(
      farm.inputs,
      weather,
      analysisIsUsable ? farm.analysis?.pestDisease : null,
      analysisIsUsable ? farm.analysis?.confidence ?? 0 : 0,
    )
    : null;
  const plan = weather ? makeSmartPlan(farm.inputs, weather, health ?? 90) : null;
  const [saved, setSaved] = useState(false);

  const updateInputs = (patch: Partial<FarmInputs>) => {
    saveFarmState({ inputs: { ...farm.inputs, ...patch } });
  };

  const save = () => {
    if (!plan) return;
    addActivity({
      type: 'plan',
      title: 'Smart farming plan generated',
      detail: `${farm.inputs.crop}: ${plan.actions.join(' ')}`,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  const download = () => {
    if (!weather || !plan) return;
    const text = [
      'AgriSmart AI — Crop-specific farm plan',
      `Generated: ${new Date().toLocaleString()}`,
      `Farm: ${farm.profile.farmName}`,
      `Crop: ${farm.inputs.crop}`,
      `Area: ${farm.inputs.areaHectares} ha`,
      `Stage: ${farm.inputs.growthStage}`,
      `Soil: ${farm.inputs.soilType}, pH ${farm.inputs.soilPh}`,
      `Weather: ${weather.temperature}°C, ${weather.humidity}% humidity, ${weather.precipitation} mm precipitation`,
      `Weather observed: ${new Date(weather.observationTime).toLocaleString()}`,
      `Health estimate: ${plan.health}%`,
      `Pest-risk heuristic: ${plan.risk.score}/100 (${plan.risk.level})`,
      `Estimated yield: ${plan.yieldEstimate} tonnes`,
      '',
      'Actions:',
      ...plan.actions.map((action, index) => `${index + 1}. ${action}`),
      '',
      'Decision-support note: estimates use fixed crop profiles and are not measurements. Verify fertilizer and crop-protection decisions with local agronomic guidance.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'agrismart-smart-farming-plan.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const cards = plan && weather
    ? [
      [Wheat, 'Crop', farm.inputs.crop],
      [CloudRain, 'Weather', `${weather.temperature.toFixed(1)}°C`],
      [Bug, 'Pest-risk heuristic', `${plan.risk.score}/100`],
      [Droplets, 'Water estimate', `${plan.resources.totalWaterLDay.toLocaleString()} L/day`],
    ] as const
    : [];

  return (
    <LocalizedContent><div className="space-y-6">
      <PageHeader
        title="Crop-specific Farm Plan"
        subtitle="Plan actions recalculate from the selected crop, growth stage, saved farm inputs, and current weather"
        icon={<ClipboardList size={22} />}
        action={(
          <div className="flex gap-2">
            <button onClick={() => void refresh(!hasLocation)} disabled={refreshing} className="btn-secondary flex items-center gap-2 disabled:opacity-50">
              {refreshing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
              {hasLocation ? 'Refresh weather' : 'Use GPS'}
            </button>
            <button onClick={save} disabled={!plan} className="btn-secondary flex items-center gap-2 disabled:opacity-50">
              <CheckCircle2 size={16} />{saved ? 'Saved' : 'Save plan'}
            </button>
            <button onClick={download} disabled={!plan} className="btn-primary flex items-center gap-2 disabled:opacity-50">
              <Download size={16} />Export
            </button>
          </div>
        )}
      />

      {weatherError && <p role="alert" className="rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700">{weatherError}</p>}

      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <label className="text-sm text-neutral-600">
          Crop for this plan
          <select
            className="input-field mt-1 w-full"
            value={farm.inputs.crop}
            onChange={event => updateInputs({ crop: event.currentTarget.value })}
          >
            {supportedCrops.map(crop => <option key={crop} value={crop}>{crop}</option>)}
          </select>
        </label>
        <label className="text-sm text-neutral-600">
          Growth stage
          <select
            className="input-field mt-1 w-full"
            value={farm.inputs.growthStage}
            onChange={event => updateInputs({ growthStage: event.currentTarget.value as FarmInputs['growthStage'] })}
          >
            {growthStages.map(stage => <option key={stage} value={stage}>{stage}</option>)}
          </select>
        </label>
      </div>

      {!plan || !weather ? (
        <div className="card p-8 text-center">
          <CloudRain size={32} className="mx-auto text-neutral-300" />
          <h2 className="mt-3 font-semibold">Current weather and saved farm details are required</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Save your location and field details in Farmer &amp; Farm Details, then refresh weather here or from the dashboard.
          </p>
        </div>
      ) : (
        <>
          <div className="card bg-gradient-to-br from-primary-700 to-primary-800 p-6 text-white">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <Badge variant="success">Rules-based estimate</Badge>
                <h2 className="mt-3 text-2xl font-bold">{farm.inputs.crop} — {farm.inputs.growthStage}</h2>
                <p className="mt-1 text-primary-100">{farm.profile.farmName} · {farm.inputs.areaHectares} hectares</p>
                <p className="mt-1 text-xs text-primary-100">
                  Weather observed {new Date(weather.observationTime).toLocaleString()}
                  {weather.resolvedLocation ? ` · ${weather.resolvedLocation}` : ''}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {cards.map(([Icon, label, value]) => (
                  <div key={label} className="min-w-[110px] rounded-xl bg-white/10 p-3">
                    <Icon size={18} />
                    <p className="mt-2 text-xs text-primary-100">{label}</p>
                    <p className="mt-1 font-bold">{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="card p-5 lg:col-span-2">
              <div className="flex items-center gap-2">
                <ClipboardList size={19} className="text-primary-600" />
                <h3 className="font-semibold">Actions for {farm.inputs.crop}</h3>
              </div>
              <div className="mt-4 space-y-3">
                {plan.actions.map((action, index) => (
                  <div key={action} className="flex gap-3 rounded-xl bg-neutral-50 p-4">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-700">{index + 1}</div>
                    <p className="text-sm leading-relaxed text-neutral-700">{action}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="font-semibold">Planning estimates</h3>
              <div className="mt-4 space-y-4">
                <div><p className="text-xs text-neutral-400">Yield estimate</p><p className="text-2xl font-bold">{plan.yieldEstimate} t</p></div>
                <div><p className="text-xs text-neutral-400">Health heuristic</p><p className="text-2xl font-bold">{plan.health}%</p></div>
                <div><p className="text-xs text-neutral-400">Fertilizer profile estimate</p><p className="text-2xl font-bold">{plan.resources.totalFertilizerKg} kg</p></div>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Why this plan was generated</h3>
              <RefreshCw size={18} className="text-primary-600" />
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-neutral-600">
              <li>Crop profile: {farm.inputs.crop}; growth stage: {farm.inputs.growthStage}.</li>
              <li>Current provider weather: {weather.temperature.toFixed(1)}°C, {weather.humidity}% humidity, and {weather.precipitation.toFixed(1)} mm precipitation.</li>
              <li>Soil: {farm.inputs.soilType}, pH {farm.inputs.soilPh}.</li>
              <li>Pest pressure heuristic: {plan.risk.level} ({plan.risk.score}/100), influenced by {plan.risk.factors.join(', ') || 'baseline conditions'}.</li>
              <li>{analysisIsUsable && farm.analysis ? `Latest matching crop image screening: ${farm.analysis.pestDisease} (${farm.analysis.confidence}% model score).` : 'No usable image screening for the selected crop; uncertain or different-crop results are not used in this plan.'}</li>
            </ul>
          </div>
        </>
      )}

      <p className="text-xs text-neutral-400">
        Agricultural decision support uses fixed crop profiles and current provider weather, not field sensors. Yield, water, fertilizer and pest-pressure values are estimates, not measured requirements or a pesticide recommendation. Confirm with a local agriculture professional.
      </p>
    </div></LocalizedContent>
  );
}
