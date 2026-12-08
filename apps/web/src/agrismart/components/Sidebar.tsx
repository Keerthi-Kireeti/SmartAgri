import { NAV_ITEMS } from '@/navigation';
import type { RouteKey } from '@/types';
import { Logo } from '@/components/Logo';
import { LogOut, Sprout, X } from 'lucide-react';
import { loadFarmState } from '@/lib/farmState';
import { useLanguage } from '@/agrismart/i18n';

interface SidebarProps {
  current: RouteKey;
  onNavigate: (route: RouteKey) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ current, onNavigate, onLogout, mobileOpen, onCloseMobile }: SidebarProps) {
  const farm = loadFarmState();
  const { t } = useLanguage();
  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm z-40 lg:hidden" onClick={onCloseMobile} />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 lg:z-30 h-screen w-64 bg-white border-r border-neutral-200/80 flex flex-col transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-neutral-100">
          <Logo size="md" />
          <button onClick={onCloseMobile} className="lg:hidden p-1.5 rounded-lg hover:bg-neutral-100">
            <X size={18} className="text-neutral-400" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          <p className="px-3 pb-2 text-[10px] font-semibold text-neutral-300 uppercase tracking-wider">{t('Menu')}</p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = current === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  onNavigate(item.key);
                  onCloseMobile();
                }}
                className={`nav-item w-full text-left ${active ? 'nav-item-active' : 'nav-item-inactive'}`}
              >
                <Icon size={18} strokeWidth={active ? 2.5 : 2} />
                <span>{t(item.label)}</span>
                {active && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-primary-500" />}
              </button>
            );
          })}
        </nav>

        <div className="px-3 py-4 border-t border-neutral-100 space-y-3">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-primary-50/60">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center">
              <Sprout size={18} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-neutral-700 truncate">{farm.profile.farmerName}</p>
              <p className="text-xs text-neutral-400 truncate">{farm.profile.farmName}</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="nav-item w-full text-left text-neutral-400 hover:bg-error-50 hover:text-error-600"
          >
            <LogOut size={18} />
            <span>{t('Sign Out')}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
