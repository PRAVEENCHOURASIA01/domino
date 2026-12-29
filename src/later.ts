import type { ComponentType, ComponentProps } from 'react';
import type SetupScreen from './screens/Setup';

type Setup = ComponentType<ComponentProps<typeof SetupScreen>>;
let loaded: Setup | undefined;

/** The import and setup screens aren't needed for the first paint, so they come right after it. */
export async function loadSetup(): Promise<{ default: Setup }> {
  const module = await import('./screens/Setup');
  loaded = module.default;
  return module;
}

/** The screen itself once it has arrived, which avoids a flash of "Loading". */
export const setupNow = (): Setup | undefined => loaded;
