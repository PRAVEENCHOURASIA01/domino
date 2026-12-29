import { describe, expect, it } from 'vitest';
import { sampleMap } from '../../src/data/sample';
import { ITERATIONS, openMap, sealMap } from '../../src/state/crypto';
import { readMap } from '../../src/state/validate';

describe('saved copies', () => {
  const map = sampleMap();
  it('opens with the right passphrase and gives back the same map', async () => {
    const file = await sealMap(map, 'four random words here');
    expect(file).not.toContain('Gmail');
    expect(await openMap(file, 'four random words here')).toEqual({ ok: true, map });
  });
  it('refuses a wrong passphrase and a changed file', async () => {
    const file = await sealMap(map, 'four random words here');
    expect(await openMap(file, 'four random words her')).toEqual({ ok: false, reason: 'wrong_passphrase' });
    const copy = JSON.parse(file) as { data: string };
    copy.data = (copy.data.startsWith('A') ? 'B' : 'A') + copy.data.slice(1);
    expect(await openMap(JSON.stringify(copy), 'four random words here')).toEqual({ ok: false, reason: 'wrong_passphrase' });
  });
  it('uses at least 600,000 rounds and a new salt and IV every time', async () => {
    const [a, b] = await Promise.all([sealMap(map, 'same words'), sealMap(map, 'same words')]);
    const [x, y] = [JSON.parse(a), JSON.parse(b)];
    expect(ITERATIONS).toBeGreaterThanOrEqual(600_000);
    expect(x.kdf).toMatchObject({ name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS });
    expect(x.kdf.salt).not.toBe(y.kdf.salt);
    expect(x.cipher.iv).not.toBe(y.cipher.iv);
    expect(x.data).not.toBe(y.data);
  });
  it.each(['', 'hello', '{}', '[]', 'null', '{"app":"other"}'])('says "%s" is not a copy', async (text) => {
    expect(await openMap(text, 'x')).toEqual({ ok: false, reason: 'not_a_copy' });
  });
  it('refuses a file that asks for a weak or endless key', async () => {
    const copy = JSON.parse(await sealMap(map, 'words')) as { kdf: { iterations: number } };
    for (const iterations of [1, 1e12, 'x']) {
      expect(await openMap(JSON.stringify({ ...copy, kdf: { ...copy.kdf, iterations } }), 'words')).toEqual({ ok: false, reason: 'not_a_copy' });
    }
  });
});

describe('reading a stored map', () => {
  it('accepts a real one and drops fields it does not know', () => {
    const map = sampleMap();
    expect(readMap(JSON.parse(JSON.stringify(map)))).toEqual(map);
    const extra = structuredClone(map) as unknown as { graph: { nodes: Record<string, unknown>[] }; info: Record<string, Record<string, unknown>> };
    extra.graph.nodes[0]!.password = 'x';
    extra.info.gmail!.password = 'x';
    expect(JSON.stringify(readMap(extra))).not.toContain('password":');
  });
  it.each([
    ['nothing', null],
    ['wrong version', { ...sampleMap(), version: 2 }],
    ['bad node', { ...sampleMap(), graph: { nodes: [{ id: 'x' }] } }],
    ['repeated id', { ...sampleMap(), graph: { nodes: [...sampleMap().graph.nodes, sampleMap().graph.nodes[0]] } }],
    ['reserved id', { ...sampleMap(), graph: { nodes: [{ ...sampleMap().graph.nodes[0], id: '__proto__' }] } }],
    ['missing info', { ...sampleMap(), info: {} }],
  ])('refuses %s', (_, value) => expect(readMap(value)).toBeUndefined());
});
