import { describe, expect, it } from 'vitest';
import { advice, catalog, CATEGORIES, serviceForHost, SLOTS } from '../../src/catalog';

describe('catalog rules', () => {
  it('has unique ids and domains', () => {
    const ids = catalog.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const domains = catalog.flatMap((s) => s.domains);
    expect(new Set(domains).size).toBe(domains.length);
  });

  describe.each(catalog.map((s) => [s.id, s] as const))('%s', (id, s) => {
    it('has an official https source and a check date', () => {
      expect(s.sources.length).toBeGreaterThan(0);
      for (const source of s.sources) expect(new URL(source.url).protocol).toBe('https:');
      expect(s.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(CATEGORIES).toContain(s.category);
    });
    it('only calls a path sure when it is verified on a page that was read', () => {
      for (const path of s.paths) {
        if (path.certainty !== 'sure') continue;
        expect(path.status).toBe('verified');
        expect(s.status).toBe('verified');
        expect(s.sources.some((x) => x.read === 'page')).toBe(true);
      }
      if (s.status === 'verified') expect(s.paths.some((p) => p.certainty === 'sure')).toBe(true);
    });
    it('refers only to things that exist', () => {
      expect(s.paths.length).toBeGreaterThan(0);
      const ids = new Set(catalog.map((x) => x.id));
      const things = new Set<string>(['password', 'sim', 'phone', 'email', 'authenticator', 'codes', 'pin', 'bank_card', 'aadhaar', 'pan', 'secret_key']);
      const used = [
        ...s.paths.flatMap((p) => p.needs),
        ...s.possibleFixes.flatMap((f) => f.ops.flatMap((op) => (op.op === 'hold' ? [op.slot] : op.needs))),
      ];
      for (const slot of used) {
        expect(SLOTS).toContain(slot);
        expect(things.has(slot) || ids.has(slot)).toBe(true);
        expect(slot).not.toBe(id);
      }
      for (const path of s.paths) expect(path.needs.length).toBeGreaterThan(0);
    });
    it('gives steps for every fix', () => {
      for (const fix of s.possibleFixes) {
        expect(fix.steps.length).toBeGreaterThan(0);
        expect(fix.minutes).toBeGreaterThan(0);
      }
    });
  });

  it('never lets a SIM alone open an Indian bank or UPI app', () => {
    const upi = catalog.filter((s) => ['gpay', 'phonepe', 'paytm', 'bhim', 'indianbank'].includes(s.id));
    expect(upi).toHaveLength(5);
    for (const s of upi) for (const p of s.paths) expect(p.needs.filter((n) => n !== 'sim').length).toBeGreaterThan(0);
  });

  it('never opens an account with a SIM alone when the official page also asks for a PAN', () => {
    for (const id of ['zerodha', 'incometax']) {
      const resets = catalog.find((s) => s.id === id)!.paths.filter((p) => p.needs.includes('sim'));
      expect(resets.length).toBeGreaterThan(0);
      for (const p of resets) expect(p.needs).toContain('pan');
    }
  });

  it('gives every piece of advice an official source', () => {
    for (const a of advice) expect(a.source.url).toMatch(/^https:/);
  });

  it('matches the most specific domain first', () => {
    expect(serviceForHost('accounts.google.com', 'google.com')?.id).toBe('google');
    expect(serviceForHost('pay.google.com', 'google.com')?.id).toBe('gpay');
    expect(serviceForHost('console.aws.amazon.com', 'amazon.com')?.id).toBe('aws');
    expect(serviceForHost('www.amazon.in', 'amazon.in')?.id).toBe('amazon');
    expect(serviceForHost('example.org', 'example.org')).toBeUndefined();
    expect(serviceForHost('notgoogle.com', 'notgoogle.com')).toBeUndefined();
  });
});
