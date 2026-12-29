import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      const media = matchMedia(query);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}

/** True once the measured element is too narrow for the wide diagram. */
export function useNarrow(limit: number): [(element: HTMLElement | null) => void, boolean] {
  const [narrow, setNarrow] = useState(() => innerWidth < limit);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback(
    (element: HTMLElement | null) => {
      observer.current?.disconnect();
      if (!element) return;
      observer.current = new ResizeObserver(([entry]) => {
        if (entry && entry.contentRect.width > 0) setNarrow(entry.contentRect.width < limit);
      });
      observer.current.observe(element);
    },
    [limit],
  );
  return [ref, narrow];
}

const WAVE_MS = 450;

export interface Playback {
  step: number;
  runId: number;
  playing: boolean;
  replay: () => void;
  back: () => void;
  next: () => void;
}

/** Plays waves one by one. `key` names the result; a new key starts from the beginning. */
export function usePlayback(key: string | undefined, waves: number): Playback {
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const [state, setState] = useState({ key: undefined as string | undefined, step: 0, runId: 0, playing: false });

  // Reset while rendering, so the old result never flashes up with the new scenario's name.
  if (state.key !== key) setState((s) => ({ key, step: still ? waves : 0, runId: s.runId + 1, playing: key !== undefined && !still }));

  const { step, playing } = state;
  useEffect(() => {
    if (!playing) return;
    if (step >= waves) {
      const done = setTimeout(() => setState((s) => ({ ...s, playing: false })), WAVE_MS);
      return () => clearTimeout(done);
    }
    const timer = setTimeout(() => setState((s) => ({ ...s, step: s.step + 1 })), step === 0 ? 260 : WAVE_MS);
    return () => clearTimeout(timer);
  }, [playing, step, waves]);

  return {
    step: Math.min(step, waves),
    runId: state.runId,
    playing,
    replay: () => setState((s) => ({ ...s, step: still ? waves : 0, runId: s.runId + 1, playing: !still })),
    back: () => setState((s) => ({ ...s, step: Math.max(0, s.step - 1), playing: false })),
    next: () => setState((s) => ({ ...s, step: Math.min(waves, s.step + 1), playing: false })),
  };
}
