import type { DominoMap } from '../model/types';
import { readMap } from './validate';

const KEY = 'domino';

export interface Session {
  map: DominoMap;
  fixesOn: string[];
  scenarioId?: string;
}

/** Survives a refresh, and is gone when the tab closes. Storage can be blocked, so every call is guarded. */
export function loadSession(): Session | undefined {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Session> | null;
    const map = readMap(raw?.map);
    if (!map) return undefined;
    return {
      map,
      fixesOn: Array.isArray(raw?.fixesOn) ? raw.fixesOn.filter((x): x is string => typeof x === 'string') : [],
      scenarioId: typeof raw?.scenarioId === 'string' ? raw.scenarioId : undefined,
    };
  } catch {
    return undefined;
  }
}

export function saveSession(session: Session | undefined): void {
  try {
    if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private windows and full storage: the app still works, it just won't survive a refresh.
  }
}
