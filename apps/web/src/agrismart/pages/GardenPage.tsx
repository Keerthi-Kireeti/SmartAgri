import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { SpeechQuestionBox } from '@/components/SpeechQuestionBox';
import { addActivity, saveFarmState, type GardenPlant } from '@/lib/farmState';
import { useFarmState } from '@/lib/useFarmState';
import { useCurrentTime } from '@/lib/useCurrentTime';
import { daysElapsedAt, isDueAfterDays } from '@/lib/reminderSchedule';
import type { RouteKey } from '@/types';
import { Bug, CalendarClock, Droplets, Flower2, Plus, Sprout } from 'lucide-react';
import { LocalizedContent } from '@/agrismart/i18n';

export function GardenPage({ onNavigate, onAskQuestion }: {
  onNavigate: (route: RouteKey) => void;
  onAskQuestion: (question: string) => void;
}) {
  const garden = useFarmState();
  const now = useCurrentTime();
  const [name, setName] = useState('');
  const [wateringIntervalDays, setWateringIntervalDays] = useState(3);

  function addPlant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const plant: GardenPlant = {
      id: crypto.randomUUID(),
      name: cleanName,
      wateringIntervalDays,
      lastWateredAt: null,
      lastPestTreatmentAt: null,
    };
    saveFarmState({ gardenPlants: [...garden.gardenPlants, plant] });
    addActivity({ type: 'plan', title: 'Garden plant added', detail: cleanName });
    setName('');
  }

  function logActivity(plant: GardenPlant, type: 'water' | 'pest-treatment') {
    const now = new Date().toISOString();
    const updated = garden.gardenPlants.map((item) => item.id !== plant.id ? item : {
      ...item,
      ...(type === 'water' ? { lastWateredAt: now } : { lastPestTreatmentAt: now }),
    });
    saveFarmState({ gardenPlants: updated });
    addActivity({
      type: type === 'water' ? 'resource' : 'risk',
      title: type === 'water' ? 'Garden watering logged' : 'Pest treatment logged',
      detail: `${plant.name} · ${new Date(now).toLocaleDateString()}`,
    });
  }

  return <LocalizedContent><div className="space-y-6">
    <PageHeader title="My Garden" subtitle="Keep personal plants, watering schedules and treatment history together." icon={<Flower2 size={22} />} />
    <form onSubmit={addPlant} className="card p-5">
      <h2 className="font-semibold text-neutral-800">Add a plant</h2>
      <div className="mt-4 grid sm:grid-cols-[1fr_180px_auto] gap-3 items-end">
        <label className="text-sm text-neutral-600">Plant name
          <input className="input-field mt-1 w-full" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Tomato pot" required />
        </label>
        <label className="text-sm text-neutral-600">Watering interval (days)
          <input className="input-field mt-1 w-full" type="number" min="1" max="60" value={wateringIntervalDays} onChange={(event) => setWateringIntervalDays(Number(event.target.value))} required />
        </label>
        <button className="btn-primary flex items-center justify-center gap-2"><Plus size={16} /> Add plant</button>
      </div>
    </form>

    {garden.gardenPlants.length === 0
      ? <div className="card p-8 text-center"><Sprout size={34} className="mx-auto text-primary-500" /><h2 className="font-semibold mt-3">Your garden is ready to set up</h2><p className="text-sm text-neutral-500 mt-1">Add a plant to start tracking watering and care history.</p></div>
      : <div className="grid md:grid-cols-2 gap-4">{garden.gardenPlants.map((plant) => {
        const elapsedSinceTreatment = daysElapsedAt(plant.lastPestTreatmentAt, now);
        const wateringDue = isDueAfterDays(plant.lastWateredAt, plant.wateringIntervalDays, now);
        return <article className="card p-5" key={plant.id}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="font-semibold text-neutral-800">{plant.name}</h2><p className="text-xs text-neutral-400 mt-1">Water every {plant.wateringIntervalDays} days</p></div>
            <span className={`rounded-full px-2.5 py-1 text-xs ${wateringDue ? 'bg-warning-50 text-warning-700' : 'bg-success-50 text-success-700'}`}>{wateringDue ? 'Watering due' : 'On schedule'}</span>
          </div>
          <div className="mt-4 space-y-3 text-sm text-neutral-600">
            <p className="flex items-center gap-2"><CalendarClock size={16} />{plant.lastWateredAt ? `Last watered ${daysElapsedAt(plant.lastWateredAt, now)} day(s) ago` : 'No watering logged yet'}</p>
            <p className="flex items-center gap-2"><Bug size={16} />{elapsedSinceTreatment === null ? 'No pest treatment logged' : `Last pest treatment ${elapsedSinceTreatment} day(s) ago`}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => logActivity(plant, 'water')} className="btn-secondary flex items-center gap-2"><Droplets size={15} /> Log watering</button>
            <button type="button" onClick={() => logActivity(plant, 'pest-treatment')} className="btn-secondary flex items-center gap-2"><Bug size={15} /> Log treatment</button>
          </div>
        </article>;
      })}</div>}

    <SpeechQuestionBox
      title="Ask about your garden"
      description="Type or speak in English, Hindi, or Telugu about plant care, pests, watering, or symptoms. Replies are currently English-only."
      placeholder="Ask about your plants or describe what you see…"
      submitLabel="Ask Garden Advisor"
      onSubmit={onAskQuestion}
    />

    <div className="rounded-xl border border-warning-100 bg-warning-50 p-4 text-sm text-warning-800">
      Watering reminders use the interval you choose and are prompts to check the plant, not soil-moisture measurements. Pest-treatment logs only track elapsed time; they do not recommend or schedule pesticide use. Follow the product label and local guidance.
    </div>
    <div className="flex flex-wrap gap-3">
      <button onClick={() => onNavigate('alerts')} className="btn-secondary">Open reminders</button>
      <button onClick={() => onNavigate('pest-detection')} className="btn-secondary">Ask about a pest</button>
    </div>
  </div></LocalizedContent>;
}
