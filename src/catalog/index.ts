import { globalServices } from './global';
import { indiaServices } from './india';
import type { Service } from './types';

export * from './types';
export { advice, type Advice } from './advice';

export const catalog: Service[] = [...globalServices, ...indiaServices];

const byKey = new Map(catalog.map((s) => [s.id, s]));
export const service = (id: string | undefined): Service | undefined => (id ? byKey.get(id) : undefined);

const byDomain = new Map(catalog.flatMap((s) => s.domains.map((d) => [d, s] as const)));

/**
 * Find a service by host name, most specific first, so pay.google.com is Google Pay and
 * accounts.google.com is Google. `registrable` is the domain worked out by the public suffix list.
 */
export function serviceForHost(host: string, registrable: string): Service | undefined {
  let name = host.toLowerCase();
  while (name.length >= registrable.length) {
    const found = byDomain.get(name);
    if (found) return found;
    const dot = name.indexOf('.');
    if (dot < 0) break;
    name = name.slice(dot + 1);
  }
  return byDomain.get(registrable.toLowerCase());
}
