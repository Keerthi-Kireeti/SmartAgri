import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from '@/agrismart/i18n';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, icon, action }: PageHeaderProps) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 animate-slide-up">
      <div className="flex items-center gap-3">
        {icon && (
          <div className="w-11 h-11 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center ring-4 ring-primary-100">
            {icon}
          </div>
        )}
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-800">{t(title)}</h1>
          {subtitle && <p className="text-sm text-neutral-400 mt-0.5">{t(subtitle)}</p>}
        </div>
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function Breadcrumb({ items }: { items: string[] }) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-neutral-400 mb-4">
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span className={i === items.length - 1 ? 'text-neutral-600 font-medium' : ''}>{item}</span>
          {i < items.length - 1 && <ChevronRight size={12} className="text-neutral-300" />}
        </span>
      ))}
    </div>
  );
}
