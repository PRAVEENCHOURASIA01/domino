import type { ImportRow } from '../model/build';
import { CsvReader } from './csv';
import { columnLabels, detect, type ColumnLabel, type Columns, type Format } from './formats';
import { toSite } from './site';

export const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TEXT = 200;

export type ParseReply =
  | { type: 'done'; format?: Pick<Format, 'name' | 'place'>; rows: ImportRow[]; skipped: number; incomplete: boolean }
  | { type: 'columns'; columns: ColumnLabel[] }
  | { type: 'error'; reason: 'empty' | 'too_big' | 'no_logins' | 'not_csv' | 'unreadable' };

/**
 * Read an export and keep only site and username. Password, note and one-time-code cells are never
 * looked at: each row is dropped as soon as its two useful cells have been read.
 */
export async function parseExport(file: Blob, chosen?: { site: number; username: number }): Promise<ParseReply> {
  if (file.size === 0) return { type: 'error', reason: 'empty' };
  if (file.size > MAX_BYTES) return { type: 'error', reason: 'too_big' };

  let columns: Columns | undefined;
  let format: Format | undefined;
  let unknown: ColumnLabel[] | undefined;
  let first = true;
  let skipped = 0;
  const rows = new Map<string, ImportRow>();

  const take = (cells: string[]): void => {
    if (!columns) return;
    if (columns.type !== undefined && !/^login$/i.test(cells[columns.type]?.trim() ?? '')) return;
    const site = toSite(cells[columns.site] ?? '');
    if (!site) {
      skipped++;
      return;
    }
    const cell = cells[columns.username]?.trim() || (columns.email === undefined ? '' : (cells[columns.email]?.trim() ?? ''));
    const username = cell.slice(0, MAX_TEXT);
    const key = `${site.service ?? site.site}\n${username.toLowerCase()}`;
    if (!rows.has(key)) rows.set(key, { ...site, username });
  };

  const reader = new CsvReader((cells) => {
    if (!first) return take(cells);
    first = false;
    if (chosen) {
      columns = chosen;
      // With no header row, the first line is already a login.
      return take(cells);
    }
    format = detect(cells);
    if (format) columns = format.columns;
    else unknown = columnLabels(cells);
  });

  let complete = true;
  try {
    // TextDecoder removes a UTF-8 byte order mark by itself.
    const decoder = new TextDecoder('utf-8');
    const chunk = 1 << 18;
    for (let at = 0; at < file.size && !unknown; at += chunk) {
      reader.write(decoder.decode(await file.slice(at, at + chunk).arrayBuffer(), { stream: true }));
    }
    if (!unknown) {
      reader.write(decoder.decode());
      complete = reader.end();
    }
  } catch {
    // The original error could quote the file, so it isn't passed on.
    return { type: 'error', reason: 'unreadable' };
  }

  if (unknown) return unknown.length < 2 ? { type: 'error', reason: 'not_csv' } : { type: 'columns', columns: unknown };
  if (first) return { type: 'error', reason: 'empty' };
  if (rows.size === 0) return { type: 'error', reason: 'no_logins' };
  return { type: 'done', format: format && { name: format.name, place: format.place }, rows: [...rows.values()], skipped, incomplete: !complete };
}
