import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';

export const SoundContext = createContext(null);

const MUTE_KEY = 'evently_sound_muted';

export function SoundProvider({ children }) {
  const [muted, setMuted] = useState(() => {
    try {
      return window.localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const audioCtxRef = useRef(null);
  const unlockedRef = useRef(false);
  const lastHoverAtRef = useRef(0);

  // Lazily create and unlock AudioContext on the first real user gesture
  const ensureContext = useCallback(() => {
    if (muted) return null;
    if (typeof window === 'undefined') return null;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }

    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    return audioCtxRef.current;
  }, [muted]);

  useEffect(() => {
    const unlock = () => {
      unlockedRef.current = true;
      if (!muted) {
        ensureContext();
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [ensureContext, muted]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MUTE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  /**
   * Internal helper to play a single soft tone with smooth attack/decay
   * so there are never any harsh audio clicks.
   */
  const playTone = useCallback(
    ({ freq = 440, endFreq, duration = 0.08, volume = 0.025, type = 'sine', delay = 0 }) => {
      if (muted || !unlockedRef.current) return;
      const ctx = ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }

      // Smooth fade-in and exponential fade-out
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.01);
    },
    [ensureContext, muted]
  );

  // Soft tactile click for buttons, cards, and tabs
  const playClick = useCallback(() => {
    playTone({ freq: 520, endFreq: 380, duration: 0.055, volume: 0.022, type: 'sine' });
  }, [playTone]);

  // Very faint throttled hover whisper
  const playHover = useCallback(() => {
    const now = Date.now();
    if (now - lastHoverAtRef.current < 140) return;
    lastHoverAtRef.current = now;
    playTone({ freq: 660, endFreq: 700, duration: 0.035, volume: 0.007, type: 'sine' });
  }, [playTone]);

  // Gentle pop on seat select (rising) or deselect (falling)
  const playSeatSelect = useCallback(
    (isSelecting = true) => {
      if (isSelecting) {
        playTone({ freq: 440, endFreq: 660, duration: 0.09, volume: 0.026, type: 'triangle' });
      } else {
        playTone({ freq: 540, endFreq: 340, duration: 0.08, volume: 0.02, type: 'sine' });
      }
    },
    [playTone]
  );

  // Calm two-note chime on booking success
  const playSuccess = useCallback(() => {
    playTone({ freq: 523.25, duration: 0.22, volume: 0.032, type: 'sine', delay: 0 });
    playTone({ freq: 659.25, duration: 0.34, volume: 0.032, type: 'sine', delay: 0.11 });
  }, [playTone]);

  // Soft low tone on validation/network errors
  const playError = useCallback(() => {
    playTone({ freq: 210, endFreq: 165, duration: 0.18, volume: 0.03, type: 'triangle' });
  }, [playTone]);

  const value = useMemo(
    () => ({
      muted,
      toggleMute,
      playClick,
      playHover,
      playSeatSelect,
      playSuccess,
      playError,
    }),
    [muted, toggleMute, playClick, playHover, playSeatSelect, playSuccess, playError]
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}
