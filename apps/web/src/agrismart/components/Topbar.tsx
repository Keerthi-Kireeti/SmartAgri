import { useEffect, useState } from 'react';
import type { RouteKey } from '@/types';
import { Menu, Search, Bell, Sun } from 'lucide-react';
import { fetchLiveWeather, getBrowserLocation, type LiveWeather } from '@/lib/liveWeather';
import { loadFarmState } from '@/lib/farmState';
import { calculatePestRisk } from '@/lib/farmEngine';
import { LanguageSelector, useLanguage } from '@/agrismart/i18n';

interface TopbarProps {
  onOpenMobileNav: () => void;
  onNavigate: (route: RouteKey) => void;
}

export function Topbar({ onOpenMobileNav, onNavigate }: TopbarProps) {
  const { t } = useLanguage();
  const [weather, setWeather] = useState<LiveWeather | null>(loadFarmState().weather);
  const farm = loadFarmState();
  useEffect(() => {
    getBrowserLocation().then(pos => fetchLiveWeather(pos.coords.latitude, pos.coords.longitude)).then(setWeather).catch(() => {});
  }, []);
  return (
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-neutral-200/80">
      <div className="flex items-center justify-between px-4 sm:px-6 py-3">
        <div className="flex items-center gap-3">
          <button onClick={onOpenMobileNav} className="lg:hidden p-2 rounded-lg hover:bg-neutral-100">
            <Menu size={20} className="text-neutral-500" />
          </button>
          <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 w-64">
            <Search size={16} className="text-neutral-400" />
            <input
              type="text"
              placeholder={t('Search fields, crops...')}
              className="bg-transparent text-sm text-neutral-700 placeholder:text-neutral-400 focus:outline-none w-full"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageSelector />
          <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-accent-50 text-accent-700 border border-accent-100">
            <Sun size={16} />
            <span className="text-sm font-semibold">{weather ? `${weather.temperature.toFixed(0)}°C` : '--°C'}</span>
            <span className="text-xs text-accent-600/70">{t(weather?.condition ?? 'Live weather')}</span>
          </div>

          <button
            onClick={() => onNavigate('alerts')}
            className="relative p-2.5 rounded-xl hover:bg-neutral-100 transition-colors"
            aria-label={t('Open alerts')}
          >
            <Bell size={20} className="text-neutral-500" />
            {weather && calculatePestRisk(farm.inputs.crop, farm.inputs.growthStage, weather).score >= 70 && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-error-500 rounded-full ring-2 ring-white" />}
          </button>

          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-sm font-semibold">
            {farm.profile.farmerName.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase() || 'FR'}
          </div>
        </div>
      </div>
    </header>
  );
}
