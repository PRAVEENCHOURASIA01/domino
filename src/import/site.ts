import { getDomain, parse } from 'tldts';
import { serviceForHost } from '../catalog';

export interface Site {
  site: string;
  service?: string;
}

/** Turn a saved address into a site name. Local and unreadable addresses give nothing. */
export function toSite(raw: string): Site | undefined {
  // Some managers put several addresses in one cell.
  const first = raw.split(/[\n,]/)[0]!.trim();
  if (!first) return undefined;

  // Android apps look like android://signature@com.netflix.mediaclient/ or androidapp://com.x.y
  const app = /^android(?:app)?:\/\/(?:[^@/]*@)?([a-z0-9_.]+)/i.exec(first);
  if (app) {
    const [tld, name] = app[1]!.toLowerCase().split('.');
    const domain = tld && name ? getDomain(`${name}.${tld}`) : null;
    return domain && parse(domain).isIcann ? { site: domain, service: serviceForHost(domain, domain)?.id } : undefined;
  }

  const { hostname, domain, isIcann, isIp } = parse(first);
  if (!hostname || !domain || isIp || !isIcann) return undefined;
  return { site: domain, service: serviceForHost(hostname, domain)?.id };
}
