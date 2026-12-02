import { cn } from '../../lib/cn.js';
import { Cover, hue, initials } from '../../cover.jsx';

const SPINE_DIMS = {
  sm: 'h-11 w-8 text-[10px] rounded-sm',
  md: 'h-20 w-14 text-sm rounded-md',
  lg: 'h-32 w-24 text-xl rounded-md',
};

/**
 * Book thumbnail: renders uploaded cover art when available, or a deterministic
 * civic-archive spine with a genre-derived left accent stripe.
 */
export function SpineCover({ title, genre, src, size = 'md', className }) {
  if (src) {
    return <Cover title={title} size={size} src={src} className={className} />;
  }

  const h = hue(genre || title);
  const dims = SPINE_DIMS[size] || SPINE_DIMS.md;
  const stripeWidth = size === 'lg' ? 'w-2' : 'w-1.5';

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none overflow-hidden border border-line shadow-xs',
        dims,
        className
      )}
      style={{
        backgroundColor: `hsl(${h} 42% 28%)`,
        color: `hsl(${h} 60% 94%)`,
      }}
    >
      <span
        className={cn('shrink-0', stripeWidth)}
        style={{ backgroundColor: `hsl(${h} 65% 48%)` }}
      />
      <span className="flex flex-1 items-center justify-center font-display font-semibold tracking-tight">
        {initials(title)}
      </span>
    </span>
  );
}
