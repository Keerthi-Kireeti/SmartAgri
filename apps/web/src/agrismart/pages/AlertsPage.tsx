import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/Badge';
import { saveFarmState, addActivity, type FarmReminder } from '@/lib/farmState';
import { calculatePestRisk, optimizeResources } from '@/lib/farmEngine';
import { AlertTriangle, Bell, Bug, CalendarClock, CloudRain, Droplets, CheckCircle2, X, RefreshCw } from 'lucide-react';
import { useFarmState } from '@/lib/useFarmState';
import { useCurrentTime } from '@/lib/useCurrentTime';
import { daysElapsedAt, isDueAfterDays, isDueAt } from '@/lib/reminderSchedule';
import { LocalizedContent } from '@/agrismart/i18n';

type Priority = 'critical' | 'warning' | 'info';
type AlertItem = { id: string; priority: Priority; title: string; detail: string; action: string; category: 'weather' | 'pest' | 'water' | 'crop' };

function localDateTimeValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function AlertsPage() {
  const farm = useFarmState();
  const now = useCurrentTime();
  const [formError, setFormError] = useState('');
  const [notificationMessage, setNotificationMessage] = useState('');
  const [reminderKind, setReminderKind] = useState<FarmReminder['kind']>('watering');
  const weather = farm.weather;
  const pest = farm.profileConfigured && weather ? calculatePestRisk(farm.inputs.crop, farm.inputs.growthStage, weather) : null;
  const resources = farm.profileConfigured && weather && pest ? optimizeResources(farm.inputs, weather, pest.score) : null;
  const alerts: AlertItem[] = [];
  if (pest?.score && pest.score >= 70) alerts.push({ id: `pest-high-${pest.score}`, priority: 'critical', category: 'pest', title: `High ${pest.pest} pressure`, detail: `Current calculated pest-risk score is ${pest.score}/100. ${pest.factors.join(', ')}.`, action: 'Scout affected crop areas and use integrated pest management.' });
  else if (pest && pest.score >= 45) alerts.push({ id: `pest-moderate-${pest.score}`, priority: 'warning', category: 'pest', title: 'Moderate pest pressure', detail: `Current pest-risk score is ${pest.score}/100.`, action: 'Increase field scouting frequency.' });
  if (weather && weather.precipitation >= 10) alerts.push({ id: `rain-${weather.precipitation.toFixed(1)}`, priority: 'warning', category: 'weather', title: 'Rainfall detected', detail: `Latest weather reports ${weather.precipitation.toFixed(1)} mm precipitation.`, action: 'Review irrigation before watering.' });
  if (weather && weather.humidity >= 85) alerts.push({ id: `humidity-${Math.round(weather.humidity)}`, priority: 'warning', category: 'weather', title: 'Very high humidity', detail: `Humidity is ${weather.humidity}%.`, action: 'Scout leaves for fungal symptoms and improve airflow where practical.' });
  if (resources && resources.totalWaterLDay > 0) alerts.push({ id: `water-plan-${farm.inputs.crop}-${farm.inputs.areaHectares}`, priority: 'info', category: 'water', title: 'Irrigation estimate ready', detail: `Calculated requirement is about ${resources.totalWaterLDay.toLocaleString()} L/day for the current area.`, action: 'Review the calculation before watering.' });
  if (farm.analysis && !/healthy|no disease/i.test(farm.analysis.pestDisease ?? '')) alerts.push({ id: `disease-${farm.analysis.confidence}-${farm.analysis.crop}`, priority: 'critical', category: 'crop', title: 'Image analysis requires follow-up', detail: `Latest image model result: ${farm.analysis.pestDisease} (${farm.analysis.confidence}% confidence).`, action: 'Inspect nearby plants and confirm the diagnosis locally.' });
  const visible = alerts.filter((alert) => !farm.dismissedAlerts.includes(alert.id));
  const activeReminders = farm.reminders.filter((reminder) => !reminder.completed);
  const dueReminders = activeReminders.filter((reminder) => isDueAt(reminder.dueAt, now));
  const dueGardenPlants = farm.gardenPlants.filter((plant) => isDueAfterDays(plant.lastWateredAt, plant.wateringIntervalDays, now));
  const latestTreatmentAt = [
    ...farm.reminders.filter((item) => item.kind === 'pest-treatment').map((item) => item.lastCompletedAt),
    ...farm.gardenPlants.map((plant) => plant.lastPestTreatmentAt),
  ].filter((timestamp): timestamp is string => Boolean(timestamp)).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

  function addReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    const dueTimestamp = Date.parse(String(form.get('dueAt') ?? ''));
    const repeatInput = String(form.get('repeatEveryDays') ?? '');
    const repeatEveryDays = reminderKind === 'watering' && repeatInput ? Number(repeatInput) : null;
    if (!title || !Number.isFinite(dueTimestamp) || (repeatEveryDays !== null && (!Number.isInteger(repeatEveryDays) || repeatEveryDays < 1))) {
      setFormError('Enter a reminder name, valid due date, and an optional repeat interval of at least one day.');
      return;
    }
    const reminder: FarmReminder = {
      id: crypto.randomUUID(),
      kind: reminderKind,
      title,
      dueAt: new Date(dueTimestamp).toISOString(),
      repeatEveryDays,
      lastCompletedAt: null,
      completed: false,
    };
    saveFarmState({ reminders: [reminder, ...farm.reminders] });
    addActivity({ type: reminder.kind === 'watering' ? 'resource' : 'risk', title: 'Care reminder added', detail: title });
    setFormError('');
    event.currentTarget.reset();
  }

  function completeReminder(reminder: FarmReminder) {
    const completedAt = new Date().toISOString();
    const completed = reminder.repeatEveryDays === null;
    const dueAt = completed ? reminder.dueAt : new Date(Date.parse(completedAt) + reminder.repeatEveryDays! * 86_400_000).toISOString();
    const reminders = farm.reminders.map((item) => item.id === reminder.id
      ? { ...item, dueAt, lastCompletedAt: completedAt, completed }
      : item);
    saveFarmState({ reminders });
    addActivity({ type: reminder.kind === 'watering' ? 'resource' : 'risk', title: 'Reminder completed', detail: `${reminder.title} · ${new Date(completedAt).toLocaleDateString()}` });
  }

  async function enableBrowserNotifications() {
    if (!('Notification' in window)) {
      setNotificationMessage('Browser notifications are not supported here. In-app reminders will still be available.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationMessage(permission === 'granted'
        ? 'Browser notifications are enabled while FarmWiseAI is open.'
        : 'Browser notification permission was not granted. In-app reminders remain available.');
    } catch (error) {
      console.error('Browser notification permission request failed:', error);
      setNotificationMessage('Could not request browser notification permission. In-app reminders remain available.');
    }
  }

  const markRead = (alert: AlertItem) => {
    addActivity({ type: alert.category === 'pest' ? 'risk' : alert.category === 'weather' ? 'weather' : 'resource', title: `Alert reviewed: ${alert.title}`, detail: alert.detail });
    saveFarmState({ dismissedAlerts: [...new Set([...farm.dismissedAlerts, alert.id])].slice(-100) });
  };

  return <LocalizedContent><div className="space-y-6">
    <PageHeader title="Reminders & Alerts" subtitle="Track watering, record treatments and review risk alerts based on your saved information." icon={<Bell size={22} />} action={<div className="flex flex-wrap gap-2"><button onClick={() => void enableBrowserNotifications()} className="btn-secondary flex items-center gap-2"><Bell size={16} /> Enable browser alerts</button><button onClick={() => window.location.reload()} className="btn-secondary flex items-center gap-2"><RefreshCw size={16} /> Refresh</button></div>} />
    {notificationMessage && <p role="status" className="text-sm text-neutral-600">{notificationMessage}</p>}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div className="card p-4"><p className="text-xs text-neutral-400">Active alerts</p><p className="text-2xl font-bold mt-1">{visible.length}</p></div>
      <div className="card p-4"><p className="text-xs text-neutral-400">Due reminders</p><p className="text-2xl font-bold text-warning-600 mt-1">{dueReminders.length + dueGardenPlants.length}</p></div>
      <div className="card p-4"><p className="text-xs text-neutral-400">Days since last pest treatment</p><p className="text-2xl font-bold mt-1">{daysElapsedAt(latestTreatmentAt, now) ?? '—'}</p></div>
      <div className="card p-4"><p className="text-xs text-neutral-400">Weather</p><p className="text-2xl font-bold mt-1">{weather ? `${weather.temperature.toFixed(0)}°C` : '—'}</p></div>
    </div>

    <form onSubmit={addReminder} className="card p-5">
      <h2 className="font-semibold text-neutral-800">Schedule a care reminder</h2>
      <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <label className="text-sm text-neutral-600">Reminder
          <input name="title" className="input-field mt-1 w-full" placeholder="e.g. Check field moisture" required />
        </label>
        <label className="text-sm text-neutral-600">Type
          <select name="kind" className="input-field mt-1 w-full" value={reminderKind} onChange={(event) => setReminderKind(event.target.value as FarmReminder['kind'])}><option value="watering">Watering / inspection</option><option value="pest-treatment">Pest-treatment follow-up</option></select>
        </label>
        <label className="text-sm text-neutral-600">Due date and time
          <input name="dueAt" type="datetime-local" defaultValue={localDateTimeValue(new Date())} className="input-field mt-1 w-full" required />
        </label>
        <label className="text-sm text-neutral-600">Repeat every (days) · watering only
          <input name="repeatEveryDays" type="number" min="1" className="input-field mt-1 w-full" placeholder={reminderKind === 'watering' ? 'No repeat' : 'One-time reminder'} disabled={reminderKind === 'pest-treatment'} />
        </label>
      </div>
      {formError && <p role="alert" className="mt-3 text-sm text-error-700">{formError}</p>}
      <button className="btn-primary mt-4 flex items-center gap-2"><CalendarClock size={16} /> Save reminder</button>
    </form>

    <section className="card p-5">
      <h2 className="font-semibold text-neutral-800">Your scheduled reminders</h2>
      {activeReminders.length === 0 && farm.gardenPlants.length === 0
        ? <p className="text-sm text-neutral-500 mt-3">No reminders yet. Add one above or add plants in the gardener portal to track watering.</p>
        : <div className="mt-4 space-y-3">
          {activeReminders.map((reminder) => {
            const due = isDueAt(reminder.dueAt, now);
            return <div key={reminder.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl bg-neutral-50 p-4">
              <span className={`w-9 h-9 rounded-lg flex items-center justify-center ${due ? 'bg-warning-50 text-warning-700' : 'bg-primary-50 text-primary-700'}`}>{reminder.kind === 'watering' ? <Droplets size={18} /> : <Bug size={18} />}</span>
              <div className="flex-1"><b className="text-sm">{reminder.title}</b><p className="text-xs text-neutral-500 mt-1">{due ? 'Due now' : `Due ${new Date(reminder.dueAt).toLocaleString()}`}{reminder.lastCompletedAt ? ` · Last done ${daysElapsedAt(reminder.lastCompletedAt, now)} day(s) ago` : ''}</p></div>
              <button onClick={() => completeReminder(reminder)} className="btn-secondary flex items-center gap-2"><CheckCircle2 size={15} /> {reminder.kind === 'pest-treatment' ? 'Log application' : 'Mark done'}</button>
            </div>;
          })}
          {farm.gardenPlants.map((plant) => {
            const lastWatered = plant.lastWateredAt ? new Date(plant.lastWateredAt).toLocaleDateString() : 'not logged';
            const due = dueGardenPlants.some((item) => item.id === plant.id);
            return <div key={plant.id} className="flex items-center gap-3 rounded-xl bg-neutral-50 p-4">
              <span className={`w-9 h-9 rounded-lg flex items-center justify-center ${due ? 'bg-warning-50 text-warning-700' : 'bg-primary-50 text-primary-700'}`}><Droplets size={18} /></span>
              <div><b className="text-sm">{plant.name} · watering</b><p className="text-xs text-neutral-500 mt-1">{due ? 'Watering check due' : `Last watered ${lastWatered}`} · every {plant.wateringIntervalDays} day(s)</p></div>
            </div>;
          })}
        </div>}
    </section>

    {!weather && <div className="rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700">Weather is unavailable, so weather-based alerts are not calculated. Add a location and refresh weather from the dashboard.</div>}
    <div className="space-y-3">{visible.length === 0 ? <div className="card p-8 text-center"><CheckCircle2 size={36} className="mx-auto text-success-500" /><h3 className="font-semibold mt-3">No active risk alerts</h3><p className="text-sm text-neutral-400 mt-1">No configured rules are currently triggered by available data.</p></div> : visible.map((alert) => <div key={alert.id} className={`card p-5 border-l-4 ${alert.priority === 'critical' ? 'border-l-error-500' : alert.priority === 'warning' ? 'border-l-warning-500' : 'border-l-primary-500'}`}><div className="flex items-start gap-4"><div className={`w-10 h-10 rounded-xl flex items-center justify-center ${alert.priority === 'critical' ? 'bg-error-50 text-error-600' : alert.priority === 'warning' ? 'bg-warning-50 text-warning-600' : 'bg-primary-50 text-primary-600'}`}>{alert.category === 'pest' ? <Bug size={20} /> : alert.category === 'water' ? <Droplets size={20} /> : alert.category === 'weather' ? <CloudRain size={20} /> : <AlertTriangle size={20} />}</div><div className="flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-neutral-800">{alert.title}</h3><Badge variant={alert.priority === 'critical' ? 'error' : alert.priority === 'warning' ? 'warning' : 'info'}>{alert.priority}</Badge></div><p className="text-sm text-neutral-500 mt-1">{alert.detail}</p><p className="text-sm font-medium text-neutral-700 mt-3">Recommended action: {alert.action}</p></div><button onClick={() => markRead(alert)} className="p-2 rounded-lg hover:bg-neutral-100" title="Dismiss"><X size={18} /></button></div></div>)}</div>
    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-500">Reminders are shown in the app when it is open; this version does not send push notifications while the browser is closed. Watering prompts are not sensor readings. Treatment reminders are user-scheduled and are not pesticide recommendations; follow product labels and local integrated pest-management guidance.</div>
  </div></LocalizedContent>;
}
