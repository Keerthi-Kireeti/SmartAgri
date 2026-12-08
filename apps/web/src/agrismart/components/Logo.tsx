import { Leaf } from 'lucide-react';

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims = { sm: 'w-8 h-8', md: 'w-10 h-10', lg: 'w-14 h-14' };
  const iconSize = { sm: 18, md: 22, lg: 30 };
  const textSize = { sm: 'text-base', md: 'text-lg', lg: 'text-2xl' };

  return (
    <div className="flex items-center gap-2.5">
      <div className={`${dims[size]} rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-sm`}>
        <Leaf size={iconSize[size]} className="text-white" strokeWidth={2.5} />
      </div>
      <div className="flex flex-col leading-none">
        <span className={`${textSize[size]} font-bold text-neutral-800 tracking-tight`}>
          AgriSmart<span className="text-primary-600"> AI</span>
        </span>
        {size !== 'sm' && (
          <span className="text-[10px] text-neutral-400 font-medium tracking-wide uppercase mt-0.5">
            Precision Agriculture
          </span>
        )}
      </div>
    </div>
  );
}
