import { AlertTriangle, RefreshCw, Sparkles } from 'lucide-react';
import { useSound } from '../hooks/useSound';

export function EventCardSkeleton() {
  return (
    <div className="glass-card overflow-hidden animate-pulse">
      <div className="aspect-[16/10] bg-white/10" />
      <div className="p-4 space-y-3">
        <div className="h-4 w-24 rounded-full bg-white/10" />
        <div className="h-5 w-4/5 rounded bg-white/15" />
        <div className="h-4 w-1/2 rounded bg-white/10" />
        <div className="pt-2 flex items-center justify-between">
          <div className="h-5 w-20 rounded bg-white/15" />
          <div className="h-9 w-24 rounded-xl bg-white/10" />
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton({ cards = 6 }) {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-10 w-64 rounded-xl bg-white/10" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: cards }).map((_, idx) => (
          <EventCardSkeleton key={idx} />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon = Sparkles,
  title = 'Nothing found',
  description = 'Try adjusting your filters or check back soon.',
  actionLabel,
  onAction,
}) {
  const { playClick } = useSound();

  return (
    <div className="glass-card p-8 sm:p-12 text-center max-w-lg mx-auto">
      <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-brand-violet/15 border border-brand-violet/30 flex items-center justify-center text-brand-violet">
        <Icon className="w-7 h-7" />
      </div>
      <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
      <p className="text-sm text-slate-300 mb-6">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={() => {
            playClick();
            onAction();
          }}
          className="btn-primary"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'We could not load this data right now.',
  onRetry,
}) {
  const { playClick } = useSound();

  return (
    <div
      role="alert"
      className="glass-card border-rose-500/30 bg-rose-950/20 p-6 sm:p-8 text-center max-w-lg mx-auto"
    >
      <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <h3 className="text-lg font-bold text-white mb-1">{title}</h3>
      <p className="text-sm text-rose-200/80 mb-5">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={() => {
            playClick();
            onRetry();
          }}
          className="btn-secondary"
        >
          <RefreshCw className="w-4 h-4" />
          Try again
        </button>
      )}
    </div>
  );
}
