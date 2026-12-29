import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CsvReader } from '../../src/import/csv';
import { MAX_BYTES, parseExport, type ParseReply } from '../../src/import/parse';
import { toSite } from '../../src/import/site';

const CANARY = 'CANARY_9f3a';
const load = (name: string, prefix = '') => new Blob([prefix, readFileSync(`tests/fixtures/${name}.csv`)]);
const rows = (reply: ParseReply) => (reply.type === 'done' ? reply.rows : []);
const read = (text: string) => {
  const out: string[][] = [];
  const reader = new CsvReader((r) => out.push(r));
  // One character at a time is the hardest way to split a file.
  for (const c of text) reader.write(c);
  return { rows: out, complete: reader.end() };
};

describe('CSV reader', () => {
  it('handles quotes, commas, line breaks and every line ending', () => {
    expect(read('a,"b,c","d ""e"""\r\n"x\ny",,z\rlast,1,2').rows).toEqual([['a', 'b,c', 'd "e"'], ['x\ny', '', 'z'], ['last', '1', '2']]);
  });
  it('skips empty rows and notices a file that stops inside a quote', () => {
    expect(read('a,b\n\n,,\n  ,\nc,d\n')).toEqual({ rows: [['a', 'b'], ['c', 'd']], complete: true });
    expect(read('a,"never closed').complete).toBe(false);
  });
});

describe('export formats', () => {
  const github = { site: 'github.com', service: 'github' };
  it.each([
    ['edge', 'Chrome or Edge', 'google', 'asha'],
    ['firefox', 'Firefox', undefined, 'asha'],
    ['safari', 'Apple Passwords', 'apple', 'asha'],
    ['bitwarden', 'Bitwarden', 'bitwarden', 'asha'],
    ['onepassword', '1Password', 'onepassword', 'asha'],
    ['lastpass', 'LastPass', undefined, 'asha'],
    ['protonpass', 'Proton Pass', 'proton', 'asha@proton.me'],
  ])('reads %s', async (file, name, place, username) => {
    const reply = await parseExport(load(file));
    expect(reply).toMatchObject({ type: 'done', format: { name, place: place ? { service: place } : {} }, rows: [{ ...github, username }] });
    expect(rows(reply)).toHaveLength(1);
  });

  it('reads Chrome, merges duplicates and skips local addresses', async () => {
    expect(await parseExport(load('chrome'))).toEqual({
      type: 'done',
      format: { name: 'Chrome or Edge', place: { service: 'google', name: 'Google' } },
      rows: [
        { site: 'google.com', service: 'google', username: 'asha@gmail.com' },
        { site: 'amazon.co.in', service: 'amazon', username: 'asha@gmail.com' },
        { site: 'netflix.com', service: 'netflix', username: 'asha@gmail.com' },
        { site: 'example.co.uk', service: undefined, username: 'asha' },
      ],
      skipped: 2,
      incomplete: false,
    });
  });

  it('ignores header case, column order and a byte order mark', async () => {
    const file = new Blob(['\uFEFF', 'NOTE,Password,USERNAME,Url,Name\n,x,asha,https://github.com,GitHub\n']);
    expect(rows(await parseExport(file))).toEqual([{ ...github, username: 'asha' }]);
  });

  it('lets the person choose columns, without repeating private cells', async () => {
    const asked = await parseExport(load('unknown'));
    expect(asked).toEqual({
      type: 'columns',
      columns: [
        { index: 0, label: 'Website', allowed: true },
        { index: 1, label: 'Login', allowed: true },
        { index: 2, label: 'Column 3 (looks private)', allowed: false },
      ],
    });
    expect(rows(await parseExport(load('unknown'), { site: 0, username: 1 }))).toHaveLength(2);

    const bare = await parseExport(load('noheader'));
    expect(bare).toMatchObject({ columns: [{ label: 'Column 1' }, { label: 'Column 2' }, { label: 'Column 3' }] });
    expect(JSON.stringify(bare)).not.toContain(CANARY);
    expect(JSON.stringify(bare)).not.toContain('asha');
    expect(rows(await parseExport(load('noheader'), { site: 0, username: 1 }))).toHaveLength(2);
  });

  it('explains files it cannot use', async () => {
    expect(await parseExport(new Blob([]))).toEqual({ type: 'error', reason: 'empty' });
    expect(await parseExport(new Blob(['\n\n']))).toEqual({ type: 'error', reason: 'empty' });
    expect(await parseExport(new Blob(['just some words']))).toEqual({ type: 'error', reason: 'not_csv' });
    expect(await parseExport(new Blob(['name,url,username,password\n']))).toEqual({ type: 'error', reason: 'no_logins' });
    expect(await parseExport(new Blob([new Uint8Array(MAX_BYTES + 1)]))).toEqual({ type: 'error', reason: 'too_big' });
    expect(await parseExport(new Blob(['name,url,username,password\nG,https://github.com,a,"cut off']))).toMatchObject({ type: 'done', incomplete: true });
  });

  it('reads a file close to 10 MB', async () => {
    const line = `Shop,https://shop.com/,asha,${'x'.repeat(200)},\n`;
    const file = new Blob(['name,url,username,password,note\n', line.repeat(Math.floor((MAX_BYTES - 100) / line.length))]);
    expect(rows(await parseExport(file))).toEqual([{ site: 'shop.com', service: undefined, username: 'asha' }]);
  });
});

describe('privacy: secrets never leave the parser', () => {
  it.each(['chrome', 'edge', 'firefox', 'safari', 'bitwarden', 'onepassword', 'lastpass', 'protonpass', 'unknown', 'noheader'])('%s', async (file) => {
    expect(await load(file).text()).toContain(CANARY);
    expect(JSON.stringify(await parseExport(load(file)))).not.toContain(CANARY);
  });
  it('keeps nothing but site, service and username', async () => {
    for (const row of rows(await parseExport(load('chrome')))) expect(Object.keys(row).sort()).toEqual(['service', 'site', 'username']);
  });
});

describe('sites', () => {
  it.each([
    ['https://accounts.google.com/x', 'google.com', 'google'],
    ['pay.google.com', 'google.com', 'gpay'],
    ['https://www.onlinesbi.sbi/', 'onlinesbi.sbi', 'indianbank'],
    ['https://retail.sbi.bank.in/', 'sbi.bank.in', 'indianbank'],
    ['androidapp://com.instagram.android', 'instagram.com', 'instagram'],
  ])('%s', (raw, site, service) => expect(toSite(raw)).toEqual({ site, service }));
  it.each(['', 'localhost', 'http://10.0.0.1', 'http://printer.local', 'http://[::1]/', 'about:blank', 'not a site'])('skips "%s"', (raw) => expect(toSite(raw)).toBeUndefined());
});
