import type { DominoMap } from '../model/types';
import { readMap } from './validate';

/** OWASP's minimum for PBKDF2 with SHA-256. */
export const ITERATIONS = 600_000;
const MAX_ITERATIONS = 5_000_000;
const MAX_FILE = 5 * 1024 * 1024;

interface Copy {
  app: 'domino';
  version: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  data: string;
}

export type OpenResult = { ok: true; map: DominoMap } | { ok: false; reason: 'not_a_copy' | 'wrong_passphrase' };

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const secret = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, secret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Encrypt a map. A new salt and IV every time, so the same map never gives the same file twice. */
export async function sealMap(map: DominoMap, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(map)));
  const copy: Copy = {
    app: 'domino',
    version: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(new Uint8Array(data)),
  };
  return JSON.stringify(copy);
}

export async function openMap(text: string, passphrase: string): Promise<OpenResult> {
  let copy: Copy;
  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let data: Uint8Array<ArrayBuffer>;
  try {
    if (text.length > MAX_FILE) throw new Error('too big');
    copy = JSON.parse(text) as Copy;
    if (copy.app !== 'domino' || copy.version !== 1) throw new Error('other file');
    const { iterations } = copy.kdf;
    if (!Number.isInteger(iterations) || iterations < ITERATIONS || iterations > MAX_ITERATIONS) throw new Error('iterations');
    salt = fromBase64(copy.kdf.salt);
    iv = fromBase64(copy.cipher.iv);
    data = fromBase64(copy.data);
    if (salt.length < 16 || iv.length !== 12) throw new Error('sizes');
  } catch {
    return { ok: false, reason: 'not_a_copy' };
  }
  try {
    const key = await deriveKey(passphrase, salt, copy.kdf.iterations);
    // AES-GCM checks a tag, so a wrong passphrase or a changed file fails here instead of giving nonsense.
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    const map = readMap(JSON.parse(new TextDecoder().decode(plain)));
    return map ? { ok: true, map } : { ok: false, reason: 'not_a_copy' };
  } catch {
    return { ok: false, reason: 'wrong_passphrase' };
  }
}
