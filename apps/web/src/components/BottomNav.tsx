import { NAV_ITEMS } from '@/navigation';
import type { AccountType, RouteKey } from '@/types';
import { Home } from 'lucide-react';

interface BottomNavProps {
  current: RouteKey;
  accountType?: AccountType;
  onNavigate: (route: RouteKey) => void;
}

export function BottomNav({ current, accountType = 'farmer', onNavigate }: BottomNavProps) {
  const items = accountType === 'gardener'
    ? [
        { key: 'garden' as RouteKey, label: 'Home', icon: Home },
        ...NAV_ITEMS.filter((item) => ['alerts', 'ai-advisor', 'pest-detection'].includes(item.key)),
      ]
    : [
        { key: 'dashboard' as RouteKey, label: 'Home', icon: Home },
        ...NAV_ITEMS.filter((item) => item.key !== 'dashboard' && item.key !== 'garden').slice(0, 3),
      ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-neutral-200/80 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-around">
        {items.map((item) => {
          const Icon = item.icon;
          const active = current === item.key;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg transition-colors ${
                active ? 'text-primary-600' : 'text-neutral-400'
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.5 : 2} />
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
