interface ProgressBarProps {
  value: number;
  max?: number;
  color?: 'primary' | 'secondary' | 'accent' | 'success' | 'warning' | 'error';
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  label?: string;
  className?: string;
}

const colorMap = {
  primary: 'bg-primary-500',
  secondary: 'bg-secondary-500',
  accent: 'bg-accent-500',
  success: 'bg-success-500',
  warning: 'bg-warning-500',
  error: 'bg-error-500',
};

const sizeMap = { sm: 'h-1.5', md: 'h-2.5', lg: 'h-3' };

export function ProgressBar({ value, max = 100, color = 'primary', size = 'md', showLabel = false, label, className = '' }: ProgressBarProps) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className={`w-full ${className}`}>
      {(showLabel || label) && (
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-neutral-500">{label || ''}</span>
          <span className="text-xs font-semibold text-neutral-700">{pct}%</span>
        </div>
      )}
      <div className={`w-full ${sizeMap[size]} bg-neutral-100 rounded-full overflow-hidden`}>
        <div
          className={`${sizeMap[size]} ${colorMap[color]} rounded-full transition-all duration-500 ease-out`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
