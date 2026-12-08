import { useEffect, useRef, useState } from 'react';
import type { AccountType, RouteKey } from '@/types';
import { Menu, Search, Sun, Cloud, CloudOff, RefreshCw, CircleCheck, Bell } from 'lucide-react';
import { NAV_ITEMS } from '@/navigation';
import { useFarmState } from '@/lib/useFarmState';
import { getCloudSyncStatus, subscribeCloudSyncStatus, type CloudSyncStatus } from '@/lib/cloudSyncStatus';
import { isCloudConfigured } from '@/lib/supabase';
import { useCurrentTime } from '@/lib/useCurrentTime';
import { isDueAfterDays, isDueAt } from '@/lib/reminderSchedule';
import { LanguageSelector, LocalizedContent } from '@/agrismart/i18n';

interface TopbarProps {
  accountType?: AccountType;
  onOpenMobileNav: () => void;
  onNavigate: (route: RouteKey) => void;
}

export function Topbar({ accountType = 'farmer', onOpenMobileNav, onNavigate }: TopbarProps) {
  const [query, setQuery] = useState('');
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(getCloudSyncStatus);
  const farm = useFarmState();
  const weather = farm.weather;
  const now = useCurrentTime();
  const notifiedReminderKeys = useRef(new Set<string>());
  useEffect(() => subscribeCloudSyncStatus(setSyncStatus), []);
  const navItems = NAV_ITEMS.filter((item) => accountType === 'gardener'
    ? ['garden', 'pest-detection', 'alerts', 'ai-advisor'].includes(item.key)
    : item.key !== 'garden');
  const matches = query.trim()
    ? navItems.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 5)
    : [];
  const hasDueReminder = farm.reminders.some((reminder) => !reminder.completed && isDueAt(reminder.dueAt, now))
    || farm.gardenPlants.some((plant) => isDueAfterDays(plant.lastWateredAt, plant.wateringIntervalDays, now));
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    for (const reminder of farm.reminders) {
      if (reminder.completed || !isDueAt(reminder.dueAt, now)) continue;
      const key = `reminder:${reminder.id}:${reminder.dueAt}`;
      if (notifiedReminderKeys.current.has(key)) continue;
      notifiedReminderKeys.current.add(key);
      new Notification('FarmWiseAI reminder', { body: `${reminder.title} is due. Open the app to review it.` });
    }
    for (const plant of farm.gardenPlants) {
      if (!isDueAfterDays(plant.lastWateredAt, plant.wateringIntervalDays, now)) continue;
      const key = `garden-watering:${plant.id}:${plant.lastWateredAt ?? 'not-logged'}`;
      if (notifiedReminderKeys.current.has(key)) continue;
      notifiedReminderKeys.current.add(key);
      new Notification('Garden watering check', { body: `Check whether ${plant.name} needs water.` });
    }
  }, [farm.gardenPlants, farm.reminders, now]);
  return (
    <LocalizedContent><header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-neutral-200/80">
      <div className="flex items-center justify-between px-4 sm:px-6 py-3">
        <div className="flex items-center gap-3">
          <button onClick={onOpenMobileNav} className="lg:hidden p-2 rounded-lg hover:bg-neutral-100">
            <Menu size={20} className="text-neutral-500" />
          </button>
          <div className="hidden sm:flex relative items-center gap-2 px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 w-64">
            <Search size={16} className="text-neutral-400" />
            <input
              type="text"
              aria-label="Search farm tools"
              value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Escape') setQuery('');
                if (event.key === 'Enter' && matches[0]) { onNavigate(matches[0].key); setQuery(''); }
              }}
              placeholder="Search farm tools..."
              className="bg-transparent text-sm text-neutral-700 placeholder:text-neutral-400 focus:outline-none w-full"
            />
            {query.trim() && <div className="absolute left-0 right-0 top-full z-50 mt-2 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg">
              {matches.length ? matches.map(item => {
                const Icon = item.icon;
                return <button key={item.key} type="button" onClick={() => { onNavigate(item.key); setQuery(''); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-neutral-700 hover:bg-primary-50 hover:text-primary-700"><Icon size={16}/>{item.label}</button>;
              }) : <p className="px-3 py-2 text-xs text-neutral-500">No matching farm tools</p>}
            </div>}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageSelector />
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            aria-label={hasDueReminder ? 'Open reminders, due items available' : 'Open reminders'}
            className="relative rounded-xl p-2.5 hover:bg-neutral-100"
          >
            <Bell size={19} className="text-neutral-500" />
            {hasDueReminder && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-warning-500 ring-2 ring-white" />}
          </button>
          <div
            className={`hidden md:flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
              syncStatus.writeState === 'error' || syncStatus.realtimeState === 'disconnected'
                ? 'border-error-100 bg-error-50 text-error-700'
                : syncStatus.writeState === 'syncing'
                  ? 'border-warning-100 bg-warning-50 text-warning-700'
                  : syncStatus.writeState === 'local' || !isCloudConfigured
                    ? 'border-neutral-200 bg-neutral-50 text-neutral-500'
                    : 'border-success-100 bg-success-50 text-success-700'
            }`}
            role={syncStatus.writeState === 'error' || syncStatus.realtimeState === 'disconnected' ? 'status' : undefined}
            title={[syncStatus.writeError, syncStatus.realtimeError].filter(Boolean).join(' · ') || 'Farm data is saved to Supabase and subscribed for realtime updates.'}
          >
            {syncStatus.writeState === 'error' || syncStatus.realtimeState === 'disconnected' || !isCloudConfigured
              ? <CloudOff size={14} />
              : syncStatus.writeState === 'syncing'
                ? <RefreshCw size={14} className="animate-spin" />
                : syncStatus.writeState === 'synced'
                  ? <CircleCheck size={14} />
                  : <Cloud size={14} />}
            <span>
              {syncStatus.writeState === 'error'
                ? 'Save failed'
                : syncStatus.realtimeState === 'disconnected'
                  ? 'Live updates offline'
                  : syncStatus.writeState === 'syncing'
                  ? 'Saving'
                  : syncStatus.writeState === 'synced'
                    ? 'Saved to Supabase'
                    : syncStatus.realtimeState === 'connected'
                      ? 'Realtime connected'
                      : isCloudConfigured
                        ? 'Cloud sync ready'
                        : 'Local only'}
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-accent-50 text-accent-700 border border-accent-100">
            <Sun size={16} />
            <span className="text-sm font-semibold">{weather ? `${weather.temperature.toFixed(0)}°C` : '--°C'}</span>
            <span className="text-xs text-accent-600/70">{weather?.condition ?? 'Weather unavailable'}</span>
          </div>

        </div>
      </div>
    </header></LocalizedContent>
  );
}
