import type { ReactNode } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string;
  unit: string;
  trend?: string;
  trendUp?: boolean;
  icon?: ReactNode;
  color?: 'primary' | 'secondary' | 'accent' | 'success' | 'warning' | 'error';
}

const colorMap = {
  primary: { bg: 'bg-primary-50', text: 'text-primary-600', ring: 'ring-primary-100' },
  secondary: { bg: 'bg-secondary-50', text: 'text-secondary-600', ring: 'ring-secondary-100' },
  accent: { bg: 'bg-accent-50', text: 'text-accent-600', ring: 'ring-accent-100' },
  success: { bg: 'bg-success-50', text: 'text-success-600', ring: 'ring-success-100' },
  warning: { bg: 'bg-warning-50', text: 'text-warning-600', ring: 'ring-warning-100' },
  error: { bg: 'bg-error-50', text: 'text-error-600', ring: 'ring-error-100' },
};

export function StatCard({ label, value, unit, trend, trendUp = true, icon, color = 'primary' }: StatCardProps) {
  const c = colorMap[color];
  return (
    <div className="stat-card animate-fade-in">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-neutral-400 uppercase tracking-wide">{label}</p>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-neutral-800">{value}</span>
            <span className="text-sm text-neutral-400 font-medium">{unit}</span>
          </div>
        </div>
        {icon && (
          <div className={`w-10 h-10 rounded-xl ${c.bg} ${c.text} flex items-center justify-center ring-4 ${c.ring}`}>
            {icon}
          </div>
        )}
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-1.5">
          {trendUp ? (
            <TrendingUp size={14} className="text-success-600" />
          ) : (
            <TrendingDown size={14} className="text-error-600" />
          )}
          <span className={`text-xs font-semibold ${trendUp ? 'text-success-600' : 'text-error-600'}`}>{trend}</span>
          <span className="text-xs text-neutral-400">vs last month</span>
        </div>
      )}
    </div>
  );
}
