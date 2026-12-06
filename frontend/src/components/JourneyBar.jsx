import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Compass } from 'lucide-react';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';

/**
 * JourneyBar
 * ----------
 * 1) Fixed 3px gradient scroll-progress bar at the very top of every page.
 * 2) Clickable session breadcrumb trail under the navbar (persisted in sessionStorage).
 */
export function ScrollProgressLine() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const updateScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, []);

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 h-[3px] bg-white/5 pointer-events-none"
      aria-hidden="true"
    >
      <div
        className="h-full bg-gradient-to-r from-brand-indigo via-brand-violet to-brand-magenta transition-[width] duration-75"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

export function JourneyBreadcrumb({ transparent = false }) {
  const { trail } = useJourney();
  const location = useLocation();
  const { playClick } = useSound();

  if (!trail || trail.length === 0) return null;

  return (
    <nav
      aria-label="Session journey trail"
      className={`transition-colors duration-300 ${
        transparent
          ? 'border-b border-white/5 bg-black/20 backdrop-blur-[2px]'
          : 'border-b border-white/10 bg-surface-900/75 backdrop-blur-xl'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex items-center gap-2 overflow-x-auto no-scrollbar text-xs sm:text-sm">
        <span className="inline-flex items-center gap-1.5 text-brand-violet font-medium shrink-0">
          <Compass className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Journey:</span>
        </span>
        <ol className="flex items-center gap-1 shrink-0">
          {trail.map((step, index) => {
            const isCurrent =
              step.path === `${location.pathname}${location.search}` ||
              (step.path === location.pathname && index === trail.length - 1);

            return (
              <li key={`${step.path}-${index}`} className="flex items-center gap-1">
                {index > 0 && (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                )}
                {isCurrent ? (
                  <span
                    className="px-2.5 py-0.5 rounded-full bg-brand-violet/25 border border-brand-violet/45 text-white font-medium whitespace-nowrap"
                    aria-current="page"
                  >
                    {step.label}
                  </span>
                ) : (
                  <Link
                    to={step.path}
                    onClick={playClick}
                    className="px-2 py-0.5 rounded-full text-slate-200 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    {step.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
