import { useContext } from 'react';
import { SoundContext } from '../context/SoundContext';

/**
 * useSound
 * --------
 * Single hook exposing all soothing Web Audio API sound effects + mute state.
 */
export function useSound() {
  const ctx = useContext(SoundContext);
  if (!ctx) {
    return {
      muted: false,
      toggleMute: () => {},
      playClick: () => {},
      playHover: () => {},
      playSeatSelect: () => {},
      playSuccess: () => {},
      playError: () => {},
    };
  }
  return ctx;
}
