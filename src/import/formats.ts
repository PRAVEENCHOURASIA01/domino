export interface Columns {
  site: number;
  username: number;
  /** Used when the username cell is empty, as in Proton Pass. */
  email?: number;
  /** Bitwarden and Proton Pass also export notes and cards. Only logins matter. */
  type?: number;
}

export interface Format {
  name: string;
  /** The account that now holds these passwords. */
  place: { service?: string; name: string };
  columns: Columns;
}

const clean = (header: string): string => header.trim().toLowerCase().replace(/[\s-]+/g, '_');

const KNOWN: { name: string; place: Format['place']; marks: string[]; site: string; username: string; email?: string; type?: string }[] = [
  { name: 'Bitwarden', place: { service: 'bitwarden', name: 'Bitwarden' }, marks: ['login_uri', 'login_username'], site: 'login_uri', username: 'login_username', type: 'type' },
  { name: 'Firefox', place: { name: 'Firefox account' }, marks: ['url', 'username', 'httprealm', 'formactionorigin'], site: 'url', username: 'username' },
  { name: 'LastPass', place: { name: 'LastPass' }, marks: ['url', 'username', 'extra', 'grouping'], site: 'url', username: 'username' },
  { name: 'Proton Pass', place: { service: 'proton', name: 'Proton' }, marks: ['type', 'url', 'username', 'vault'], site: 'url', username: 'username', email: 'email', type: 'type' },
  { name: '1Password', place: { service: 'onepassword', name: '1Password' }, marks: ['title', 'url', 'username', 'otpauth', 'archived'], site: 'url', username: 'username' },
  { name: 'Apple Passwords', place: { service: 'apple', name: 'Apple' }, marks: ['title', 'url', 'username', 'otpauth'], site: 'url', username: 'username' },
  // Chrome and Edge write the same columns, so the person is asked which one it was.
  { name: 'Chrome or Edge', place: { service: 'google', name: 'Google' }, marks: ['name', 'url', 'username', 'password'], site: 'url', username: 'username' },
];

export function detect(headers: string[]): Format | undefined {
  const names = headers.map(clean);
  const at = (name: string | undefined) => (name === undefined ? undefined : names.indexOf(name));
  const found = KNOWN.find((f) => f.marks.every((m) => names.includes(m)));
  if (!found) return undefined;
  const optional = (name: string | undefined) => {
    const i = at(name);
    return i === undefined || i < 0 ? undefined : i;
  };
  return {
    name: found.name,
    place: found.place,
    columns: { site: at(found.site)!, username: at(found.username)!, email: optional(found.email), type: optional(found.type) },
  };
}

const HEADER_WORDS = new Set([
  'url', 'uri', 'site', 'website', 'web_site', 'domain', 'host', 'hostname', 'address', 'login_uri', 'web_address', 'link',
  'user', 'username', 'user_name', 'login', 'login_name', 'login_username', 'account', 'email', 'e_mail', 'email_address', 'id', 'user_id',
  'name', 'title', 'folder', 'group', 'type', 'category', 'tags', 'created', 'modified', 'favorite', 'favourite',
]);
const SECRET_WORDS = /pass|pwd|secret|otp|totp|2fa|pin|note|extra|comment|key|cvv|card|code|recovery/;

export interface ColumnLabel {
  index: number;
  label: string;
  /** Secret-looking columns can't be picked at all. */
  allowed: boolean;
}

/**
 * Labels for choosing columns by hand. A file with no header row starts with real data, so a cell
 * is only repeated back when it is a word we already know. Everything else is just "Column 3".
 */
export function columnLabels(headers: string[]): ColumnLabel[] {
  // Addresses in the first line mean there is no header row, so its words say nothing about columns.
  const isData = headers.some((h) => /:\/\/|@|\w\.\w/.test(h));
  return headers.map((header, index) => {
    const name = clean(header);
    if (!isData && HEADER_WORDS.has(name)) return { index, label: header.trim(), allowed: true };
    const secret = !isData && name.length <= 24 && /^[a-z0-9_]+$/.test(name) && SECRET_WORDS.test(name);
    return { index, label: secret ? `Column ${index + 1} (looks private)` : `Column ${index + 1}`, allowed: !secret };
  });
}
