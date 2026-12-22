import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const JourneyContext = createContext(null);
const JOURNEY_STORAGE_KEY = 'evently_journey_trail';
const MAX_TRAIL_ITEMS = 7;

function readInitialTrail() {
  try {
    const raw = window.sessionStorage.getItem(JOURNEY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage issues
  }
  return [{ path: '/', label: 'Home' }];
}

export function JourneyProvider({ children }) {
  const [trail, setTrail] = useState(readInitialTrail);

  const recordStep = useCallback((path, label) => {
    if (!path || !label) return;
    setTrail((prev) => {
      const existingIdx = prev.findIndex((item) => item.path === path);
      let next;
      if (existingIdx !== -1) {
        // Trim back to the revisited step so the breadcrumb feels like a true navigation path
        next = prev.slice(0, existingIdx + 1).map((item, i) =>
          i === existingIdx ? { path, label } : item
        );
      } else {
        const base = prev.some((item) => item.path === '/')
          ? prev
          : [{ path: '/', label: 'Home' }, ...prev];
        next = [...base, { path, label }];
        if (next.length > MAX_TRAIL_ITEMS) {
          next = [next[0], ...next.slice(-(MAX_TRAIL_ITEMS - 1))];
        }
      }

      try {
        window.sessionStorage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const clearTrail = useCallback(() => {
    const reset = [{ path: '/', label: 'Home' }];
    setTrail(reset);
    try {
      window.sessionStorage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(reset));
    } catch {
      // Ignore
    }
  }, []);

  const value = useMemo(
    () => ({ trail, recordStep, clearTrail }),
    [trail, recordStep, clearTrail]
  );

  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney() {
  const ctx = useContext(JourneyContext);
  if (!ctx) throw new Error('useJourney must be used within JourneyProvider');
  return ctx;
}
