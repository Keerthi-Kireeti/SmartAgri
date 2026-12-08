interface BadgeProps {
  variant?: 'success' | 'warning' | 'error' | 'info' | 'neutral';
  children: React.ReactNode;
}

const variantMap = {
  success: 'bg-success-50 text-success-700',
  warning: 'bg-warning-50 text-warning-700',
  error: 'bg-error-50 text-error-700',
  info: 'bg-primary-50 text-primary-700',
  neutral: 'bg-neutral-100 text-neutral-600',
};

export function Badge({ variant = 'neutral', children }: BadgeProps) {
  return <span className={`badge ${variantMap[variant]}`}>{children}</span>;
}
