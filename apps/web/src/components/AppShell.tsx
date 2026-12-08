import type { ReactNode } from 'react';
import type { AccountType, RouteKey } from '@/types';
import { Sidebar } from '@/components/Sidebar';
import { Topbar } from '@/components/Topbar';
import { BottomNav } from '@/components/BottomNav';
import { useState } from 'react';

interface AppShellProps {
  current: RouteKey;
  accountType: AccountType;
  onNavigate: (route: RouteKey) => void;
  onLogout: () => void;
  children: ReactNode;
}

export function AppShell({ current, accountType, onNavigate, onLogout, children }: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      <Sidebar
        current={current}
        accountType={accountType}
        onNavigate={onNavigate}
        onLogout={onLogout}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar accountType={accountType} onOpenMobileNav={() => setMobileNavOpen(true)} onNavigate={onNavigate} />
        <main className="flex-1 px-4 sm:px-6 py-6 pb-24 lg:pb-8 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>

      <BottomNav current={current} accountType={accountType} onNavigate={onNavigate} />
    </div>
  );
}
